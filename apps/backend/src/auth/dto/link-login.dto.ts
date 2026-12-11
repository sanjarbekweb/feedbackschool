import { IsString, Matches } from 'class-validator';

/** The one-time code from the bot's "Brauzerda ochish" link (`LoginLinks`). */
export class LinkLoginDto {
  @IsString()
  @Matches(/^[\w-]{20,64}$/)
  code!: string;
}
