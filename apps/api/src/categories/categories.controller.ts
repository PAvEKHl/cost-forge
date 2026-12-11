import { Body, Controller, Delete, Get, Headers, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';
import { VisitorsService } from '../visitors/visitors.service';

@Controller('categories')
export class CategoriesController {
  constructor(
    private readonly categories: CategoriesService,
    private readonly visitors: VisitorsService,
  ) {}

  @Get()
  async findAll(@Headers('x-client-id') clientId?: string) {
    return this.categories.findAll(await this.visitors.resolveByClientId(clientId));
  }

  @Post()
  async create(@Body() dto: CreateCategoryDto, @Headers('x-client-id') clientId?: string) {
    return this.categories.create(dto, await this.visitors.resolveByClientId(clientId));
  }

  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCategoryDto, @Headers('x-client-id') clientId?: string) {
    return this.categories.update(id, dto, await this.visitors.resolveByClientId(clientId));
  }

  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number, @Headers('x-client-id') clientId?: string) {
    return this.categories.remove(id, await this.visitors.resolveByClientId(clientId));
  }
}
