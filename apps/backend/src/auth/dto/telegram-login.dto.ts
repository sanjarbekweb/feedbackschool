import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** The raw `initData` string Telegram passes to the dashboard when it opens inside the bot. */
export class TelegramLoginDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  initData!: string;
}
