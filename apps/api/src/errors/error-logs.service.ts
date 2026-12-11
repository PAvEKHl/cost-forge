import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateErrorLogDto } from './dto/error-log.dto';
import { normalizePage, Paginated } from '../common/paginated';

@Injectable()
export class ErrorLogsService {
  constructor(private readonly prisma: PrismaService) {}

  /** «Суть» ошибки: отбрасываем служебный путь — одинаковые ошибки из разных
   *  мест приложения (разные метод/путь) считаются одной и той же. */
  private essence(message: string): string {
    return message
      .replace(/^API unreachable: [^ ]+ [^ ]+ — /, 'API unreachable: ')
      .replace(/^(GET|POST|PATCH|DELETE|PUT) [^ ]+ → /, '');
  }

  async findAll(opts: { source?: string; search?: string; page?: number; limit?: number }): Promise<Paginated<unknown>> {
    const page = Math.max(Math.floor(opts.page ?? 1) || 1, 1);
    const limit = Math.min(Math.max(Math.floor(opts.limit ?? 25) || 25, 1), 200);
    const skip = (page - 1) * limit;
    const where: Prisma.ErrorLogWhereInput = {
      ...(opts.source ? { source: opts.source } : {}),
      ...(opts.search?.trim()
        ? {
            OR: [
              { message: { contains: opts.search.trim(), mode: 'insensitive' } },
              { path: { contains: opts.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.errorLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.errorLog.count({ where }),
    ]);

    return { items, total, page, limit, pages: Math.max(Math.ceil(total / limit), 1) };
  }

  /**
   * Схлопывание дубликатов: оставляем самую свежую запись на уникальную пару
   * (суть ошибки, source). «Суть» — сообщение без служебного префикса
   * «GET /path → » (у web-ошибок путь зависит от страницы) и без конкретного
   * пути у «API unreachable: …». Сообщения без этих префиксов группируются как есть.
   */
  async dedupe(): Promise<{ ok: boolean; deleted: number; kept: number }> {
    const deleted = await this.prisma.$executeRawUnsafe<number>(`
      DELETE FROM "error_logs"
      WHERE "id" NOT IN (
        SELECT DISTINCT ON (norm, "source") "id"
        FROM (
          SELECT "id", "source", "createdAt",
            CASE
              WHEN "message" LIKE 'API unreachable:%'
                THEN regexp_replace("message", '^API unreachable: [^ ]+ [^ ]+ — ', 'API unreachable: ')
              ELSE regexp_replace("message", '^(GET|POST|PATCH|DELETE|PUT) [^ ]+ → ', '')
            END AS norm
          FROM "error_logs"
        ) t
        ORDER BY norm, "source", "createdAt" DESC, "id" DESC
      )
    `);
    const kept = await this.prisma.errorLog.count();
    return { ok: true, deleted, kept };
  }

  async create(dto: CreateErrorLogDto) {
    const source = dto.source ?? 'web';
    // троттлинг повторов: та же суть ошибки от того же источника за последние 60 секунд
    // не пишется повторно — флуд (расхлопавшийся таб, зацикленный запрос) не захламляет журнал
    const recent = await this.prisma.errorLog.findMany({
      where: { source, createdAt: { gte: new Date(Date.now() - 60_000) } },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { message: true },
    });
    const essence = this.essence(dto.message);
    if (recent.some((r) => this.essence(r.message) === essence)) {
      return { ok: false, throttled: true };
    }
    return this.prisma.errorLog.create({
      data: {
        message: dto.message,
        source,
        stack: dto.stack,
        path: dto.path,
        meta: (dto.meta ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async clear(): Promise<{ ok: boolean; deleted: number }> {
    const res = await this.prisma.errorLog.deleteMany({});
    return { ok: true, deleted: res.count };
  }

  async remove(id: number) {
    const row = await this.prisma.errorLog.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Запись не найдена');
    await this.prisma.errorLog.delete({ where: { id } });
    return { ok: true };
  }
}
