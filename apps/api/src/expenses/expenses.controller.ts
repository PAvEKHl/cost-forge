import { Body, Controller, Delete, Get, Headers, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ExpensesService } from './expenses.service';
import { VisitorsService } from '../visitors/visitors.service';
import { CreateExpenseDto, ExpenseToProductDto, UpdateExpenseDto } from './dto/expense.dto';
import { numParam } from '../common/paginated';

@Controller('expenses')
export class ExpensesController {
  constructor(
    private readonly expenses: ExpensesService,
    private readonly visitors: VisitorsService,
  ) {}

  @Get()
  async findAll(
    @Query('days') days?: string,
    @Query('categoryId') categoryId?: string,
    @Query('search') search?: string,
    @Query('minTotal') minTotal?: string,
    @Query('maxTotal') maxTotal?: string,
    @Query('sort') sort?: string,
    @Query('order') order?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Headers('x-client-id') clientId?: string,
  ) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.expenses.findAll({
      days: numParam(days),
      categoryId: numParam(categoryId),
      search,
      minTotal: numParam(minTotal),
      maxTotal: numParam(maxTotal),
      sort,
      order,
      page: numParam(page),
      limit: numParam(limit),
      userId: userId ?? undefined,
    });
  }

  @Post()
  async create(@Body() dto: CreateExpenseDto, @Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.expenses.create(dto, userId ?? undefined);
  }

  /** Частичная правка траты текущим пользователем (владельцем строки). */
  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateExpenseDto,
    @Headers('x-client-id') clientId?: string,
  ) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.expenses.update(id, dto, userId);
  }

  /** Вынести трату в продукты: создаёт продукт-шаблон из траты и привязывает её как первую покупку. */
  @Post(':id/product')
  async toProduct(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ExpenseToProductDto,
    @Headers('x-client-id') clientId?: string,
  ) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.expenses.toProduct(id, dto, userId);
  }

  /** Удаление — тоже только владельцем строки (как PATCH). */
  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number, @Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.expenses.remove(id, userId);
  }
}
