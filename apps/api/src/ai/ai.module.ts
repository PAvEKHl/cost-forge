import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { VisitorsModule } from '../visitors/visitors.module';
import { ExpensesModule } from '../expenses/expenses.module';
import { RatesModule } from '../rates/rates.module';

@Module({
  imports: [VisitorsModule, ExpensesModule, RatesModule],
  controllers: [AiController],
  providers: [AiService],
})
export class AiModule {}
