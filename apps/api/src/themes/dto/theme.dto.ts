import { Type } from 'class-transformer';
import {
  IsHexColor,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ThemeColorsDto {
  @IsHexColor() bg!: string;
  @IsHexColor() panel!: string;
  @IsHexColor() panel2!: string;
  @IsHexColor() line!: string;
  @IsHexColor() text!: string;
  @IsHexColor() muted!: string;
  @IsHexColor() neon!: string;
  @IsHexColor() acid!: string;
  @IsHexColor() magenta!: string;
  @IsHexColor() danger!: string;
}

export class CreateThemeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(48)
  name!: string;

  @IsObject()
  @ValidateNested()
  @Type(() => ThemeColorsDto)
  colors!: ThemeColorsDto;
}

export class UpdateThemeDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(48)
  name?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ThemeColorsDto)
  colors?: ThemeColorsDto;
}
