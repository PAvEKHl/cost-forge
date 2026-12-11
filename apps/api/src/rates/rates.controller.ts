import { Controller, Get } from '@nestjs/common';
import { RatesService } from './rates.service';

@Controller()
export class RatesController {
  constructor(private readonly rates: RatesService) {}

  /** Курсы пересчёта базы ₽ в валюты отображения (BYN — по умолчанию). */
  @Get('rates')
  get() {
    return this.rates.getRates();
  }
}
