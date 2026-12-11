import {
  Controller,
  Post,
  Get,
  Body,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { TelegramLoginDto } from './dto/telegram-login.dto';
import { LinkLoginDto } from './dto/link-login.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CurrentUser as CurrentUserType, ApiResponse } from '@psychology/types';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ApiResponse<{ user: CurrentUserType; token: string; expiresAt: string }>> {
    const { user, token } = await this.authService.validateStaffLogin(dto);

    // Set secure HttpOnly cookie
    const isProduction = process.env.NODE_ENV === 'production';
    response.cookie('access_token', token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    });

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    return {
      success: true,
      data: {
        user,
        token,
        expiresAt,
      },
    };
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('telegram')
  @HttpCode(HttpStatus.OK)
  async telegramLogin(
    @Body() dto: TelegramLoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ApiResponse<{ user: CurrentUserType; token: string; expiresAt: string }>> {
    const { user, token } = await this.authService.telegramLogin(dto.initData);
    const isProduction = process.env.NODE_ENV === 'production';
    response.cookie('access_token', token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      maxAge: 24 * 60 * 60 * 1000,
    });
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    return { success: true, data: { user, token, expiresAt } };
  }

  /** The bot's one-time "Brauzerda ochish" link: staff never type a password (owner, 2026-12-11). */
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('link')
  @HttpCode(HttpStatus.OK)
  async linkLogin(
    @Body() dto: LinkLoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ApiResponse<{ user: CurrentUserType; token: string; expiresAt: string }>> {
    const { user, token } = await this.authService.linkLogin(dto.code);
    const isProduction = process.env.NODE_ENV === 'production';
    response.cookie('access_token', token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      maxAge: 24 * 60 * 60 * 1000,
    });
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    return { success: true, data: { user, token, expiresAt } };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) response: Response): ApiResponse {
    const isProduction = process.env.NODE_ENV === 'production';
    response.clearCookie('access_token', {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
    });
    return {
      success: true,
    };
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  getMe(@CurrentUser() user: CurrentUserType): ApiResponse<CurrentUserType> {
    return {
      success: true,
      data: user,
    };
  }
}
