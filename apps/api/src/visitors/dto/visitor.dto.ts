import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateVisitorDto {
  @IsString()
  @MinLength(8)
  @MaxLength(64)
  clientId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(48)
  name?: string;
}
