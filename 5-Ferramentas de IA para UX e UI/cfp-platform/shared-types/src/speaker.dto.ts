import { IsEmail, IsString, Matches } from 'class-validator';

export class SpeakerDTO {
  @IsString()
  @Matches(/\S/)
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @Matches(/\S/)
  title!: string;

  @IsString()
  @Matches(/\S/)
  abstract!: string;
}
