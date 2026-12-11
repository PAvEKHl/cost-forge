import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';
import { findVisibleByName, visibleCategories } from '../common/categories';

/**
 * Категории по посетителям: каждый видит встроенные (только чтение) и свои; переименовать/удалить
 * можно только свою. Чужая категория — «не найдена», встроенная — запрет.
 */
@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(userId: number | null) {
    const rows = await this.prisma.category.findMany({
      where: visibleCategories(userId),
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: {
            // счётчики — только по данным самого посетителя
            products: { where: userId ? { userId } : { userId: -1 } },
            expenses: { where: userId ? { userId } : { userId: -1 } },
          },
        },
      },
    });
    return rows.map(({ userId: owner, ...c }) => ({ ...c, builtin: owner === null }));
  }

  async create(dto: CreateCategoryDto, userId: number | null) {
    if (!userId) throw new BadRequestException('Посетитель не определён (нет X-Client-Id)');
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Название категории не может быть пустым');
    // дубликат без учёта регистра среди видимых (встроенных и своих)
    const exists = await findVisibleByName(this.prisma, userId, name);
    if (exists) throw new ConflictException(`Категория «${exists.name}» уже существует`);
    const { userId: _o, ...cat } = await this.prisma.category.create({ data: { ...dto, name, userId } });
    return { ...cat, builtin: false };
  }

  private async ownOrThrow(id: number, userId: number | null) {
    const cat = await this.prisma.category.findUnique({ where: { id } });
    if (!cat || (cat.userId !== null && cat.userId !== userId)) throw new NotFoundException('Категория не найдена');
    if (cat.userId === null) throw new ForbiddenException('Встроенную категорию нельзя изменить или удалить');
    return cat;
  }

  async update(id: number, dto: UpdateCategoryDto, userId: number | null) {
    const cat = await this.ownOrThrow(id, userId);
    const name = dto.name?.trim();
    if (dto.name !== undefined && !name) throw new BadRequestException('Название категории не может быть пустым');
    if (name && name !== cat.name) {
      const dup = await findVisibleByName(this.prisma, userId, name);
      if (dup && dup.id !== id) throw new ConflictException(`Категория «${dup.name}» уже существует`);
    }
    const { userId: _o, ...res } = await this.prisma.category.update({ where: { id }, data: { ...dto, name } });
    return { ...res, builtin: false };
  }

  async remove(id: number, userId: number | null) {
    await this.ownOrThrow(id, userId);
    await this.prisma.category.delete({ where: { id } });
    return { ok: true };
  }
}
