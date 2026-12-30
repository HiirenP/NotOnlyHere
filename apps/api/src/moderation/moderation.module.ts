import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module';
import { AuditService } from '../audit/audit.service';
import { AuthModule } from '../auth/auth.module';
import { AdminSafetyController, ModerationController } from './moderation.controller';
import { ModerationService } from './moderation.service';

@Module({
  imports: [AuthModule, AdminModule],
  controllers: [ModerationController, AdminSafetyController],
  providers: [ModerationService, AuditService],
  exports: [ModerationService],
})
export class ModerationModule {}
