import { Controller, Delete, Headers, Post } from '@nestjs/common';
import { DemoService } from './demo.service';

@Controller()
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  /** Демо-данные для текущего посетителя (по X-Client-Id): его продукты и его траты. */
  @Post('demo-data')
  seed(@Headers('x-client-id') clientId?: string) {
    return this.demo.seedForMe(clientId);
  }

  /** Очистить данные текущего посетителя: его траты и его продукты (категории/темы/юзеры — общие, не трогаем). */
  @Delete('my-data')
  clear(@Headers('x-client-id') clientId?: string) {
    return this.demo.clearMine(clientId);
  }
}
