import { LoginLinks } from './login-links';
import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UserRole } from '@psychology/types';
import * as bcrypt from 'bcryptjs';
import { createHmac } from 'crypto';
import { ConfigService } from '@nestjs/config';

const TG_TOKEN = '123456:test-token';
/** initData for Telegram user 4242, signed like Telegram does it. */
const tgInitData = () => {
  const fields = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 4242 }) };
  const check = Object.entries(fields).map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(TG_TOKEN).digest();
  return new URLSearchParams({ ...fields, hash: createHmac('sha256', secret).update(check).digest('hex') }).toString();
};

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: { findUnique: jest.Mock; findFirst: jest.Mock; create: jest.Mock };
    staffRole: { upsert: jest.Mock };
  };
  let jwtService: { sign: jest.Mock };
  let auditService: { record: jest.Mock };

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      staffRole: {
        upsert: jest.fn(),
      },
    };
    jwtService = {
      sign: jest.fn().mockReturnValue('mock-jwt-token'),
    };
    auditService = {
      record: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
        { provide: AuditService, useValue: auditService },
        { provide: ConfigService, useValue: { get: (key: string) => (key === 'BOT_TOKEN' ? TG_TOKEN : undefined) } },
        LoginLinks,
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('authenticates an active admin with a stored password hash', async () => {
    const passwordHash = await bcrypt.hash('valid-password', 4);
    const mockStaff = {
      id: 'staff-uuid-1',
      telegramId: null,
      email: 'admin@school.edu',
      passwordHash,
      role: UserRole.ADMIN,
      isActive: true,
      credentialVersion: 1,
      studentIdentifier: null,
    };

    prisma.user.findUnique.mockResolvedValue(mockStaff);

    const result = await service.validateStaffLogin({
      email: ' ADMIN@school.edu ',
      password: 'valid-password',
    });

    expect(result.token).toBe('mock-jwt-token');
    expect(result.user.role).toBe(UserRole.ADMIN);
    expect(result.user.email).toBe('admin@school.edu');
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'admin@school.edu' },
    });
    expect(jwtService.sign).toHaveBeenCalledWith({
      sub: 'staff-uuid-1',
      role: UserRole.ADMIN,
      credentialVersion: 1,
    });
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'STAFF_LOGIN',
        actorId: 'staff-uuid-1',
      }),
    );
  });

  it('should throw UnauthorizedException on invalid credentials', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.validateStaffLogin({
        email: 'wrong@school.edu',
        password: 'bad-password',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an inactive account even when its password is valid', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'disabled-admin',
      telegramId: null,
      email: 'disabled@school.edu',
      passwordHash: await bcrypt.hash('valid-password', 4),
      role: UserRole.ADMIN,
      isActive: false,
      credentialVersion: 2,
      studentIdentifier: null,
    });

    await expect(
      service.validateStaffLogin({
        email: 'disabled@school.edu',
        password: 'valid-password',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  describe('telegramLogin (dashboard opened inside the bot)', () => {
    const staff = { id: 'st-1', telegramId: '4242', email: null, role: UserRole.STAFF, staffRoleId: 'psychologist', displayName: 'Psixolog', isActive: true, credentialVersion: 3, studentIdentifier: null };

    it('signs in the active staff account that owns the Telegram ID', async () => {
      prisma.user.findUnique.mockResolvedValue(staff);
      const result = await service.telegramLogin(tgInitData());
      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { telegramId: '4242' } });
      expect(result.user.staffRoleId).toBe('psychologist');
      expect(jwtService.sign).toHaveBeenCalledWith({ sub: 'st-1', role: UserRole.STAFF, credentialVersion: 3 });
    });

    it('refuses students, disabled staff and unknown accounts', async () => {
      for (const user of [null, { ...staff, role: UserRole.STUDENT }, { ...staff, isActive: false }]) {
        prisma.user.findUnique.mockResolvedValue(user);
        await expect(service.telegramLogin(tgInitData())).rejects.toThrow(UnauthorizedException);
      }
      expect(jwtService.sign).not.toHaveBeenCalled();
    });

    it('refuses forged launch data without touching the database', async () => {
      await expect(service.telegramLogin(tgInitData().replace('4242', '1'))).rejects.toThrow(UnauthorizedException);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });
  });
  describe('linkLogin (bot one-time link)', () => {
    it('signs in the staff member the link was issued to, once', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'staff-1', role: UserRole.STAFF, isActive: true, credentialVersion: 1 });
      const code = service.issueLoginLink('staff-1');
      await expect(service.linkLogin(code)).resolves.toMatchObject({ user: { id: 'staff-1' } });
      await expect(service.linkLogin(code)).rejects.toThrow(UnauthorizedException);
    });

    it('refuses a link for someone who is no longer active staff', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'staff-1', role: UserRole.STAFF, isActive: false, credentialVersion: 1 });
      await expect(service.linkLogin(service.issueLoginLink('staff-1'))).rejects.toThrow(UnauthorizedException);
    });
  });
});
