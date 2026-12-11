import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { VisitorsService } from './visitors.service';
import { CreateVisitorDto } from './dto/visitor.dto';
import { numParam } from '../common/paginated';

@Controller('visitors')
export class VisitorsController {
  constructor(private readonly visitors: VisitorsService) {}

  /** Регистрация/обновление посетителя (clientId из localStorage). */
  @Post()
  register(@Body() dto: CreateVisitorDto) {
    return this.visitors.register(dto);
  }

  /** CRM-список: все пользователи + виртуальная строка SYSTEM (демо-данные). */
  @Get('crm')
  crmList(
    @Query('search') search?: string,
    @Query('sort') sort?: string,
    @Query('order') order?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.visitors.crmList({
      search,
      sort,
      order,
      page: numParam(page),
      limit: numParam(limit),
    });
  }

  /** CRM-карточка. id='system' → данные без владельца (демо-сиды). */
  @Get('crm/system')
  crmDetailSystem() {
    return this.visitors.crmDetail(null);
  }

  @Get('crm/:id')
  crmDetail(@Param('id', ParseIntPipe) id: number) {
    return this.visitors.crmDetail(id);
  }
}
