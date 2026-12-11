import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateSnapshotDto {
  /** Необязательная подпись снимка (пусто — только дата). */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  label?: string;
}
