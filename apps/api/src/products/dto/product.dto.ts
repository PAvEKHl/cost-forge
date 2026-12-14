import {
  IsIn,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CURRENCY_CODES, CurrencyCode } from '../../common/money';

export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsNumber()
  @IsPositive()
  @Min(0.01)
  @Max(9_999_999_999)
  price!: number;

  /** Валюта, в которой указана цена. Без неё — ₽. */
  @IsOptional()
  @IsIn(CURRENCY_CODES)
  currency?: CurrencyCode;

  @IsOptional()
  @IsInt()
  categoryId?: number;

  /** Тип: пресет (food | subscription | asset) или своя строка (ведёт себя как food). */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Тип не может быть пустым' })
  @MaxLength(40)
  kind?: string;

  /** Период обновления подписки, дней (подсказка, обычно 30/365). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  periodDays?: number | null;

  /**
   * «Годен до / Активно до» — ОБЯЗАТЕЛЬНО. У продукта без трат срок хранится в самом продукте
   * (Product.expiresAt); как только появляется трата, действует «активно до» последней траты.
   */
  @IsNotEmpty({ message: 'Укажите «Активно до» — дата обязательна' })
  @IsDateString({}, { message: '«Активно до» должна быть корректной датой' })
  expiresAt!: string;
}

export class UpdateProductDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  @Min(0.01)
  @Max(9_999_999_999)
  price?: number;

  /** Валюта, в которой указана цена. Без неё — ₽. */
  @IsOptional()
  @IsIn(CURRENCY_CODES)
  currency?: CurrencyCode;

  @IsOptional()
  @IsInt()
  categoryId?: number;

  /** Тип: пресет (food | subscription | asset) или своя строка (ведёт себя как food). */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Тип не может быть пустым' })
  @MaxLength(40)
  kind?: string;

  /** Период обновления подписки, дней (подсказка, обычно 30/365; null — сбросить). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  periodDays?: number | null;

  /** «Активно до» продукта: можно менять, но не сбрасывать (поле обязательное). */
  @IsOptional()
  @IsDateString({}, { message: '«Активно до» должна быть корректной датой' })
  expiresAt?: string;
}

/** Лимит хранения архива продуктов (PATCH /products/archive-limit): null/undefined — без лимита. */
export class ArchiveLimitDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  limit?: number | null;
}
