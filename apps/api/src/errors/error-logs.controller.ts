import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ErrorLogsService } from './error-logs.service';
import { CreateErrorLogDto } from './dto/error-log.dto';
import { numParam } from '../common/paginated';
import { AdminGuard } from '../admin/admin.guard';

@Controller('errors')
export class ErrorLogsController {
  constructor(private readonly errorLogs: ErrorLogsService) {}

  @Get()
  findAll(
    @Query('source') source?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.errorLogs.findAll({
      source: source || undefined,
      search: search || undefined,
      page: numParam(page),
      limit: numParam(limit),
    });
  }

  @Post()
  create(@Body() dto: CreateErrorLogDto) {
    return this.errorLogs.create(dto);
  }

  /** Схлопнуть дубликаты (админ-ключ обязателен): оставить по одной записи на message+source. */
  @Delete('duplicates')
  @UseGuards(AdminGuard)
  dedupe() {
    return this.errorLogs.dedupe();
  }

  @Delete()
  clear() {
    return this.errorLogs.clear();
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.errorLogs.remove(id);
  }
}
