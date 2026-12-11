import { Body, Controller, Delete, Get, Headers, Param, ParseIntPipe, Post } from '@nestjs/common';
import { SnapshotsService } from './snapshots.service';
import { VisitorsService } from '../visitors/visitors.service';
import { CreateSnapshotDto } from './dto/snapshot.dto';

@Controller('snapshots')
export class SnapshotsController {
  constructor(
    private readonly snapshots: SnapshotsService,
    private readonly visitors: VisitorsService,
  ) {}

  /** Список записей владельца + лимит сохранения (раз в сутки). */
  @Get()
  async list(@Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.snapshots.list(userId);
  }

  /** Сохранить текущие данные владельца (не чаще раза в день). */
  @Post()
  async create(@Body() dto: CreateSnapshotDto, @Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.snapshots.create(dto, userId);
  }

  /** Восстановить данные владельца из записи (заменяет текущие траты и продукты). */
  @Post(':id/restore')
  async restore(@Param('id', ParseIntPipe) id: number, @Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.snapshots.restore(id, userId);
  }

  /** Удалить запись (только свою). */
  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number, @Headers('x-client-id') clientId?: string) {
    const userId = await this.visitors.resolveByClientId(clientId);
    return this.snapshots.remove(id, userId);
  }
}
