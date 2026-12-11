import { Module } from '@nestjs/common';
import { DemoController } from './demo.controller';
import { DemoService } from './demo.service';
import { VisitorsModule } from '../visitors/visitors.module';

@Module({
  imports: [VisitorsModule],
  controllers: [DemoController],
  providers: [DemoService],
})
export class DemoModule {}
