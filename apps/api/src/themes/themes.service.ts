import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateThemeDto, UpdateThemeDto } from './dto/theme.dto';
import { BUILTIN_THEMES } from './builtin-themes';

@Injectable()
export class ThemesService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  /** Автосев встроенных тем при старте API: только создание отсутствующих —
   *  существующие темы (в т.ч. пользовательские) не перезаписываются и не удаляются. */
  async onModuleInit() {
    for (const t of BUILTIN_THEMES) {
      await this.prisma.theme.upsert({
        where: { name: t.name },
        update: {},
        create: { name: t.name, colors: t.colors as unknown as Prisma.InputJsonValue, isBuiltin: true },
      });
    }
  }

  findAll() {
    return this.prisma.theme.findMany({ orderBy: [{ isBuiltin: 'desc' }, { id: 'asc' }] });
  }

  async create(dto: CreateThemeDto) {
    const exists = await this.prisma.theme.findUnique({ where: { name: dto.name } });
    if (exists) throw new ConflictException(`Тема «${dto.name}» уже существует`);
    return this.prisma.theme.create({
      data: { name: dto.name, colors: dto.colors as unknown as Prisma.InputJsonValue, isBuiltin: false },
    });
  }

  async update(id: number, dto: UpdateThemeDto) {
    const theme = await this.prisma.theme.findUnique({ where: { id } });
    if (!theme) throw new NotFoundException('Тема не найдена');
    if (theme.isBuiltin) throw new BadRequestException('Встроенную тему изменять нельзя');
    if (dto.name && dto.name !== theme.name) {
      const dup = await this.prisma.theme.findUnique({ where: { name: dto.name } });
      if (dup) throw new ConflictException(`Тема «${dto.name}» уже существует`);
    }
    return this.prisma.theme.update({
      where: { id },
      data: {
        name: dto.name,
        colors: (dto.colors ?? undefined) as unknown as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async remove(id: number) {
    const theme = await this.prisma.theme.findUnique({ where: { id } });
    if (!theme) throw new NotFoundException('Тема не найдена');
    if (theme.isBuiltin) throw new BadRequestException('Встроенную тему удалить нельзя');
    await this.prisma.theme.delete({ where: { id } });
    return { ok: true };
  }
}
