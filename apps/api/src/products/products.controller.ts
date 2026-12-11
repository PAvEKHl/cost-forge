import { Body, Controller, Delete, Get, Headers, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ProductsService } from './products.service';
import { VisitorsService } from '../visitors/visitors.service';
import { CreateProductDto, UpdateProductDto, ArchiveLimitDto } from './dto/product.dto';
import { numParam } from '../common/paginated';

@Controller('products')
export class ProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly visitors: VisitorsService,
  ) {}

  @Get()
  async findAll(
    @Query('search') search?: string,
    @Query('categoryId') categoryId?: string,
    @Query('sort') sort?: string,
    @Query('order') order?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Headers('x-client-id') clientId?: string,
  ) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.products.findAll({
      search,
      categoryId: numParam(categoryId),
      sort,
      order,
      page: numParam(page),
      limit: numParam(limit),
      userId: userId ?? undefined,
    });
  }

  /** «ACTIVE NOW»: продукты с окном видимости, статусами и последней тратой (см. ProductsService.findActive). */
  @Get('active')
  async findActive(@Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.products.findActive(userId ?? undefined);
  }

  /** Текущий лимит хранения архива посетителя (null — без лимита). */
  @Get('archive-limit')
  async getArchiveLimit(@Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.products.getArchiveLimit(userId);
  }

  /** Сохранить лимит архива (null — без лимита); излишки старых архивных подрезаются сразу. */
  @Patch('archive-limit')
  async setArchiveLimit(@Body() dto: ArchiveLimitDto, @Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.products.setArchiveLimit(userId, dto.limit ?? null);
  }

  @Post()
  async create(@Body() dto: CreateProductDto, @Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.products.create(dto, userId ?? undefined);
  }

  /** «СКРЫТЬ» с ACTIVE NOW: ручная отправка продукта в архив. */
  @Post(':id/archive')
  async archive(@Param('id', ParseIntPipe) id: number, @Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.products.archive(id, userId);
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductDto,
    @Headers('x-client-id') clientId?: string,
  ) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.products.update(id, dto, userId);
  }

  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number, @Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.products.remove(id, userId);
  }
}
