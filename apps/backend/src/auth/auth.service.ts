import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { verifyTelegramInitData } from './telegram-init-data';
import { UserRole, CurrentUser } from '@psychology/types';
import { PrismaService } from '../database/prisma.service';
import { LoginDto } from './dto/login.dto';
import { AuditService } from '../audit/audit.service';
import * as bcrypt from 'bcryptjs';
import { LoginLinks } from './login-links';

const INVALID_CREDENTIAL_HASH =
  '$2a$12$ESQ9vA5u/DHWvRGpft80beC4wB36MvG0N1Nai2U.MR0BSNeUyTYSO';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
    private readonly config: ConfigService,
    private readonly links: LoginLinks,
  ) {}

  /** A one-time link for the bot's "Brauzerda ochish" button: `/kirish#<code>`. */
  issueLoginLink(userId: string) {
    return this.links.issue(userId);
  }

  /** Signs in with a code from that link. The code works once and for 5 minutes. */
  async linkLogin(code: string): Promise<{ user: CurrentUser; token: string }> {
    const userId = this.links.redeem(code);
    const user = userId ? await this.prisma.user.findUnique({ where: { id: userId } }) : null;
    if (!user || !user.isActive || (user.role !== UserRole.STAFF && user.role !== UserRole.ADMIN)) {
      throw new UnauthorizedException('Havola eskirgan yoki ishlatilgan. Botda «Panelni ochish» ni qayta bosing.');
    }
    const token = this.jwtService.sign({ sub: user.id, role: user.role, credentialVersion: user.credentialVersion });
    await this.auditService.record({ actorId: user.id, action: 'STAFF_LOGIN', targetType: 'USER', targetId: user.id, metadata: { method: 'BOT_LINK' } });
    return {
      user: {
        id: user.id,
        telegramId: user.telegramId,
        email: user.email,
        role: user.role,
        staffRoleId: user.staffRoleId,
        displayName: user.displayName,
        studentIdentifier: user.studentIdentifier,
      },
      token,
    };
  }

  /**
   * Sign-in for the dashboard opened inside the bot (Telegram Mini App).
   * Telegram signs the launch data with the bot token, so only a real, active staff
   * account added in Sozlamalar gets in — no password, no role picker.
   */
  async telegramLogin(initData: string): Promise<{ user: CurrentUser; token: string }> {
    const botToken = (this.config.get<string>('BOT_TOKEN') || this.config.get<string>('STUDENT_BOT_TOKEN'))?.trim();
    const telegramId = botToken ? verifyTelegramInitData(initData, botToken) : null;
    if (!telegramId) throw new UnauthorizedException('Telegram orqali kirish tasdiqlanmadi. Panelni botdan qayta oching.');

    const user = await this.prisma.user.findUnique({ where: { telegramId } });
    if (!user || !user.isActive || (user.role !== UserRole.STAFF && user.role !== UserRole.ADMIN)) {
      throw new UnauthorizedException('Bu Telegram hisobi xodim sifatida qo‘shilmagan.');
    }

    const token = this.jwtService.sign({ sub: user.id, role: user.role, credentialVersion: user.credentialVersion });
    await this.auditService.record({
      actorId: user.id,
      action: 'STAFF_LOGIN',
      targetType: 'USER',
      targetId: user.id,
      metadata: { method: 'TELEGRAM_MINI_APP' },
    });

    return {
      user: {
        id: user.id,
        telegramId: user.telegramId,
        email: user.email,
        role: user.role,
        staffRoleId: user.staffRoleId,
        displayName: user.displayName,
        studentIdentifier: user.studentIdentifier,
      },
      token,
    };
  }

  async validateStaffLogin(dto: LoginDto): Promise<{ user: CurrentUser; token: string }> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    const passwordMatches = await bcrypt
      .compare(dto.password, user?.passwordHash ?? INVALID_CREDENTIAL_HASH)
      .catch(() => false);

    if (
      !user ||
      !passwordMatches ||
      !user.isActive ||
      (user.role !== UserRole.STAFF && user.role !== UserRole.ADMIN)
    ) {
      throw new UnauthorizedException('Pochta yoki parol noto\u2018g\u2018ri.');
    }

    const payload = {
      sub: user.id,
      role: user.role,
      credentialVersion: user.credentialVersion,
    };
    const token = this.jwtService.sign(payload);

    await this.auditService.record({
      actorId: user.id,
      action: 'STAFF_LOGIN',
      targetType: 'USER',
      targetId: user.id,
      metadata: { method: 'WEB_DASHBOARD' },
    });

    return {
      user: {
        id: user.id,
        telegramId: user.telegramId,
        email: user.email,
        role: user.role,
        staffRoleId: user.staffRoleId,
        displayName: user.displayName,
        studentIdentifier: user.studentIdentifier,
      },
      token,
    };
  }
}
