import {
  IsIn,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CURRENCY_CODES, CurrencyCode } from '../../common/money';

export class CreateExpenseDto {
  @IsOptional()
  @IsInt()
  productId?: number;

  @IsOptional()
  @IsInt()
  categoryId?: number;

  @IsInt()
  @Min(1)
  @Max(9999)
  qty!: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  @Max(9_999_999_999)
  unitPrice?: number;

  /** Валюта, в которой указана цена. Без неё — ₽. */
  @IsOptional()
  @IsIn(CURRENCY_CODES)
  currency?: CurrencyCode;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  @Max(9_999_999_999)
  total?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  /** «Активно до» / best-before этой партии (ручная пометка на карточке продукта). */
  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;

}

/** Частичная правка траты (PATCH /expenses/:id): «активно до», кол-во, цена, заметка, дата. */
export class UpdateExpenseDto {
  /** «Активно до»: строка ISO — установить, null — сбросить (вернуть расчёт по окну). */
  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;


  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(9999)
  qty?: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  @Max(9_999_999_999)
  unitPrice?: number;

  /** Валюта, в которой указана цена. Без неё — ₽. */
  @IsOptional()
  @IsIn(CURRENCY_CODES)
  currency?: CurrencyCode;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string | null;

  @IsOptional()
  @IsDateString()
  date?: string;
}

/** Вынести трату в продукты (POST /expenses/:id/product): из траты создаётся продукт-шаблон. */
export class ExpenseToProductDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsInt()
  categoryId?: number;

  /** «Активно до» нового продукта — ОБЯЗАТЕЛЬНО (становится сроком первой покупки и самого продукта). */
  @IsNotEmpty({ message: 'Укажите «Активно до» — дата обязательна' })
  @IsDateString({}, { message: '«Активно до» должна быть корректной датой' })
  expiresAt!: string;
}
