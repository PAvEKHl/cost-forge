import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class AiChatMessageDto {
  @IsIn(['user', 'assistant'])
  role!: 'user' | 'assistant';

  @IsString()
  @MaxLength(8000)
  content!: string;
}

/** POST /api/ai/chat — история диалога (последние N реплик) + опционально фото чека. */
export class AiChatDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => AiChatMessageDto)
  messages!: AiChatMessageDto[];

  /** Фото чека: data URL (data:image/jpeg;base64,...) или голый base64. ≈ до 8 МБ. */
  @IsOptional()
  @IsString()
  @MaxLength(11_000_000)
  image?: string;

  /** Валюта отображения посетителя (BYN | RUB | USD | EUR) — суммы без явной валюты считаются в ней. */
  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency?: string;

  @IsOptional()
  @IsIn(['ru', 'en'])
  locale?: 'ru' | 'en';
}

/** POST /api/ai/confirm-delete — подтверждение удаления, предложенного ассистентом. */
export class AiConfirmDeleteDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  ids!: number[];
}
