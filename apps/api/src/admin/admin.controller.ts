import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AdminService } from './admin.service';
import { VisitorsService } from '../visitors/visitors.service';
import { AdminGuard } from './admin.guard';
import { numParam } from '../common/paginated';

/** Все админ-эндпоинты закрыты ключом X-Admin-Key (см. admin.guard.ts и README). */
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly visitors: VisitorsService,
  ) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  /** Демо-данные: категории + продукты из сида, траты за 60 дней (если трат нет). */
  @Post('demo-data')
  seedDemo() {
    return this.admin.seedDemoData();
  }

  /** Очистка всех данных: траты, продукты, категории (в одном transaction). */
  @Delete('all-data')
  clearAll() {
    return this.admin.clearAllData();
  }

  /** CRM: список пользователей с их продуктами/тратами/суммами. */
  @Get('users')
  users(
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

  /** CRM: карточка пользователя. id=system → демо-данные (userId = null). */
  @Get('users/:id')
  async userDetail(@Param('id') id: string) {
    if (id === 'system') return this.visitors.crmDetail(null);
    const num = Number(id);
    if (!Number.isInteger(num) || num <= 0) throw new BadRequestException('Некорректный id пользователя');
    return this.visitors.crmDetail(num);
  }
}
