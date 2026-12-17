import { Global, Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { DashboardAccessControl } from './entities/dashboard-access-control.entity'
import { DashboardAccessState } from './entities/dashboard-access-state.entity'
import { DashboardAccessAuditLog } from './entities/dashboard-access-audit-log.entity'
import { DashboardAccessService } from './dashboard-access.service'
import { PreviewTokenService } from './preview-token.service'
import { DashboardAccessGuard } from './guards/dashboard-access.guard'
import { DashboardAccessController } from './dashboard-access.controller'
import { AdminDashboardAccessController } from './admin-dashboard-access.controller'

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      DashboardAccessControl,
      DashboardAccessState,
      DashboardAccessAuditLog,
    ]),
  ],
  controllers: [DashboardAccessController, AdminDashboardAccessController],
  providers: [DashboardAccessService, PreviewTokenService, DashboardAccessGuard],
  exports: [DashboardAccessService, PreviewTokenService, DashboardAccessGuard],
})
export class DashboardAccessModule {}
