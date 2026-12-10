import { Controller, HttpCode, HttpStatus, Param, Post, Req, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { TelegramService } from './telegram.service';

@SkipThrottle()
@Controller('telegram')
export class TelegramController {
  constructor(private readonly telegramService: TelegramService) {}

  /** `bot` is the live path; `student` (old path of the same token) and `staff` (retired bot) are acknowledged. */
  @Post(':path')
  @HttpCode(HttpStatus.OK)
  handleWebhook(@Param('path') path: string, @Req() req: Request, @Res() res: Response) {
    return this.telegramService.handleWebhook(path, req, res);
  }
}
