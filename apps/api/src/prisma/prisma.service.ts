import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    // Интерактивные транзакции (демо-данные, снимки, импорт) делают десятки запросов подряд.
    // Через Supabase pooler каждый запрос — сетевой round-trip, и дефолтных 5 с Prisma не хватает
    // («Transaction not found»). Даём запас: ждать соединение до 10 с, сама транзакция — до 60 с.
    super({ transactionOptions: { maxWait: 10_000, timeout: 60_000 } });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
