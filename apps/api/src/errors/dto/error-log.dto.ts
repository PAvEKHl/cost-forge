import { Type } from 'class-transformer';
import { IsIn, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateErrorLogDto {
  @IsString()
  @MaxLength(2000)
  message!: string;

  @IsOptional()
  @IsIn(['web', 'api', 'window'])
  source?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  stack?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  path?: string;

  @IsOptional()
  @IsObject()
  @Type(() => Object)
  meta?: Record<string, unknown>;
}
