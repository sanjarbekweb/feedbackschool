import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import { Request } from 'express';
import { UsersService } from '../users/users.service';
import { CurrentUser, UserRole } from '@psychology/types';
import { ConfigService } from '@nestjs/config';

interface CachedUserValidation {
  currentUser: CurrentUser;
  credentialVersion: number;
  expiresAt: number;
}

const SECTION = /^[\w-]{1,64}$/;

/**
 * Where the token comes from, freshest first. The Authorization header is what the dashboard just stored
 * after signing in; a cookie can be an old session left in the same browser (for example a role-picker
 * cookie in Telegram's in-app browser), so it only counts when there is no header (review 2026-12-11).
 * `?token=` is for EventSource, which cannot send headers; request logs strip it (app.module.ts).
 */
export function extractToken(request: Request): string | null {
  const [scheme, value] = (request.headers.authorization ?? '').split(' ');
  if (scheme === 'Bearer' && value) return value;
  const cookie = request.cookies?.['access_token'];
  if (typeof cookie === 'string' && cookie) return cookie;
  return typeof request.query?.token === 'string' ? request.query.token : null;
}

/** The dashboard section an admin is looking at (`X-Section`, or `?section=` for EventSource). Staff: never. */
export function sectionFor(user: CurrentUser, request: Request): string | null {
  if (user.role !== UserRole.ADMIN) return null;
  const raw = request.get?.('x-section') ?? request.query?.section;
  return typeof raw === 'string' && SECTION.test(raw) ? raw : null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly userCache = new Map<string, CachedUserValidation>();

  constructor(
    private readonly usersService: UsersService,
    configService: ConfigService,
  ) {
    super({
      jwtFromRequest: extractToken,
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
      passReqToCallback: true,
    });
  }

  async validate(request: Request, payload: { sub: string; role: UserRole; credentialVersion: number }): Promise<CurrentUser> {
    const user = await this.load(payload);
    // A copy per request: the section belongs to this request, the cached user is shared.
    return { ...user, section: sectionFor(user, request) };
  }

  private async load(payload: { sub: string; credentialVersion: number }): Promise<CurrentUser> {
    const now = Date.now();
    const cached = this.userCache.get(payload.sub);
    if (cached && now < cached.expiresAt) {
      if (cached.credentialVersion === payload.credentialVersion) return cached.currentUser;
      this.userCache.delete(payload.sub);
      throw new UnauthorizedException('Seans tugadi. Qayta kiring.');
    }

    const user = await this.usersService.findById(payload.sub);
    if (
      !user ||
      !user.isActive ||
      user.credentialVersion !== payload.credentialVersion ||
      (user.role !== UserRole.STAFF && user.role !== UserRole.ADMIN)
    ) {
      this.userCache.delete(payload.sub);
      throw new UnauthorizedException('Seans tugadi. Qayta kiring.');
    }

    const currentUser: CurrentUser = {
      id: user.id,
      telegramId: user.telegramId,
      email: user.email,
      role: user.role,
      staffRoleId: user.staffRoleId,
      displayName: user.displayName,
      studentIdentifier: user.studentIdentifier,
    };
    // Only active staff/admins are cached, so a hit needs no further checks than the credential version.
    this.userCache.set(payload.sub, { currentUser, credentialVersion: user.credentialVersion, expiresAt: now + 30_000 });
    return currentUser;
  }
}
