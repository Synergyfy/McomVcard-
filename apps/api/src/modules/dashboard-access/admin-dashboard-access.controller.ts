import { Body, Controller, Get, HttpCode, Post, Put, Query, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { DashboardAccessService, type DashboardAccessActor } from './dashboard-access.service'
import { PreviewTokenService } from './preview-token.service'
import {
  AuditQueryDto,
  PreviewDashboardAccessDto,
  PreviewTokenDto,
  SaveDashboardAccessDto,
} from './dto/dashboard-access.dto'

@ApiTags('admin-dashboard-access')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/dashboard-access')
export class AdminDashboardAccessController {
  constructor(
    private readonly dashboardAccess: DashboardAccessService,
    private readonly previewTokens: PreviewTokenService,
  ) {}

  private actorOf(user: any): DashboardAccessActor {
    return {
      id: user?.id ?? null,
      email: user?.email ?? null,
      name: user?.name ?? null,
      firstName: user?.first_name ?? user?.firstName ?? null,
      lastName: user?.last_name ?? user?.lastName ?? null,
      roles: Array.isArray(user?.roles) ? user.roles : [],
    }
  }

  @Get()
  async getSnapshot() {
    return this.dashboardAccess.getFreshSnapshotOrFail()
  }

  @Post('preview')
  @HttpCode(200)
  async preview(@Body() body: PreviewDashboardAccessDto) {
    return this.dashboardAccess.previewChanges(body.changes)
  }

  @Put()
  async save(@Body() body: SaveDashboardAccessDto, @CurrentUser() user: any) {
    return this.dashboardAccess.saveChanges(
      {
        expectedVersion: body.expectedVersion,
        catalogVersion: body.catalogVersion,
        changes: body.changes,
      },
      this.actorOf(user),
    )
  }

  @Get('audit')
  async audit(@Query() query: AuditQueryDto) {
    return this.dashboardAccess.getAuditLogs(query.page ?? 1, query.limit ?? 20)
  }

  @Post('preview-token')
  @HttpCode(200)
  async mintPreviewToken(@Body() body: PreviewTokenDto, @CurrentUser() user: any) {
    const actor = this.actorOf(user)
    const minted = this.previewTokens.mint({ id: actor.id ?? undefined, email: actor.email ?? undefined })
    return {
      ...minted,
      surface: body?.surface ?? null,
    }
  }
}
