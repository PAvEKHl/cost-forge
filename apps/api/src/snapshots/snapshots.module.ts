import { Module } from '@nestjs/common';
import { SnapshotsController } from './snapshots.controller';
import { SnapshotsService } from './snapshots.service';
import { VisitorsModule } from '../visitors/visitors.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule, VisitorsModule],
  controllers: [SnapshotsController],
  providers: [SnapshotsService],
})
export class SnapshotsModule {}
