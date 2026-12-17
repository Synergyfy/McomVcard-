import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { CurrentUser } from '../auth/current-user.decorator'
import { Public } from '../auth/public.decorator'
import { DashboardAccessService, type DashboardAccessActor } from './dashboard-access.service'
import { PreviewTokenService } from './preview-token.service'
import { VerifyPreviewTokenDto } from './dto/dashboard-access.dto'

@ApiTags('dashboard-access')
@Controller('dashboard-access')
export class DashboardAccessController {
  constructor(
    private readonly dashboardAccess: DashboardAccessService,
    private readonly previewTokens: PreviewTokenService,
  ) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async me(@CurrentUser() user: DashboardAccessActor & Record<string, unknown>) {
    const actor: DashboardAccessActor = {
      id: (user as any)?.id ?? null,
      email: (user as any)?.email ?? null,
      name: (user as any)?.name ?? null,
      firstName: (user as any)?.first_name ?? (user as any)?.firstName ?? null,
      lastName: (user as any)?.last_name ?? (user as any)?.lastName ?? null,
      roles: Array.isArray((user as any)?.roles) ? (user as any).roles : [],
    }
    return this.dashboardAccess.getMemberSnapshot(actor)
  }

  @Public()
  @Post('preview/verify')
  @HttpCode(200)
  async verifyPreviewToken(@Body() body: VerifyPreviewTokenDto) {
    return this.previewTokens.verify(body.token)
  }
}
