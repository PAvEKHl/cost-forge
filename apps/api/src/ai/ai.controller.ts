import { Body, Controller, Headers, HttpCode, Post, UnauthorizedException } from '@nestjs/common';
import { AiService } from './ai.service';
import { AiChatDto, AiConfirmDeleteDto } from './dto/ai.dto';
import { VisitorsService } from '../visitors/visitors.service';

/**
 * AI-ассистент. Все чтения/записи/удаления — строго в рамках текущего посетителя:
 * userId резолвится из X-Client-Id, анонимный запрос без зарегистрированного посетителя отклоняется.
 */
@Controller('ai')
export class AiController {
  constructor(
    private readonly ai: AiService,
    private readonly visitors: VisitorsService,
  ) {}

  private async requireUser(clientId?: string): Promise<number> {
    const userId = await this.visitors.resolveByClientId(clientId);
    if (!userId) throw new UnauthorizedException('Посетитель не определён (нет X-Client-Id)');
    return userId;
  }

  @Post('chat')
  @HttpCode(200)
  async chat(@Body() dto: AiChatDto, @Headers('x-client-id') clientId?: string) {
    const userId = await this.requireUser(clientId);
    return this.ai.chat(dto, userId, clientId!);
  }

  @Post('confirm-delete')
  @HttpCode(200)
  async confirmDelete(@Body() dto: AiConfirmDeleteDto, @Headers('x-client-id') clientId?: string) {
    const userId = await this.requireUser(clientId);
    return this.ai.confirmDelete(dto.ids, userId);
  }
}
