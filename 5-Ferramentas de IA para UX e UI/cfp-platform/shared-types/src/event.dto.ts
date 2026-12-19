import { IsInt, IsISO8601, IsString, Matches, Max, Min } from 'class-validator';

export class EventDTO {
  @IsString()
  @Matches(/\S/)
  name!: string;

  @IsString()
  @Matches(/\S/)
  address!: string;

  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  capacity!: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  date!: string;
}
