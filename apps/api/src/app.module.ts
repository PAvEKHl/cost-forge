import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { CategoriesModule } from './categories/categories.module';
import { ProductsModule } from './products/products.module';
import { ExpensesModule } from './expenses/expenses.module';
import { StatsModule } from './stats/stats.module';
import { ThemesModule } from './themes/themes.module';
import { ErrorLogsModule } from './errors/error-logs.module';
import { AdminModule } from './admin/admin.module';
import { VisitorsModule } from './visitors/visitors.module';
import { DemoModule } from './demo/demo.module';
import { RatesModule } from './rates/rates.module';
import { SnapshotsModule } from './snapshots/snapshots.module';
import { AiModule } from './ai/ai.module';

@Module({
  imports: [PrismaModule, CategoriesModule, ProductsModule, ExpensesModule, StatsModule, ThemesModule, ErrorLogsModule, AdminModule, VisitorsModule, DemoModule, RatesModule, SnapshotsModule, AiModule],
})
export class AppModule {}
