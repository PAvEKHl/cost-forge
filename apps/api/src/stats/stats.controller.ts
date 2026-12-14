import { Controller, Get, Headers, Query } from '@nestjs/common';
import { StatsService } from './stats.service';
import { VisitorsService } from '../visitors/visitors.service';
import { numParam } from '../common/paginated';
import { currencyParam } from '../common/money';

@Controller('stats')
export class StatsController {
  constructor(
    private readonly stats: StatsService,
    private readonly visitors: VisitorsService,
  ) {}

  @Get('summary')
  async summary(@Query('days') days?: string, @Query('currency') currency?: string, @Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.stats.summary(numParam(days), userId ?? undefined, currencyParam(currency));
  }

  @Get('heatmap')
  async heatmap(@Query('days') days?: string, @Query('currency') currency?: string, @Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.stats.heatmap(numParam(days), userId ?? undefined, currencyParam(currency));
  }
}
