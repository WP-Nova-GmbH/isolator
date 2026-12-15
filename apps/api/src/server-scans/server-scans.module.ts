import { Module } from '@nestjs/common';
import { ServerScanReportsController, ServerScansController } from './server-scans.controller';
import { ServerScansService } from './server-scans.service';

@Module({
  controllers: [ServerScanReportsController, ServerScansController],
  providers: [ServerScansService],
})
export class ServerScansModule {}
