import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { IsEmail, IsOptional, IsUUID } from 'class-validator'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RequireDashboardPage } from '../dashboard-access/decorators/require-dashboard-page.decorator'
import { DashboardAccessGuard } from '../dashboard-access/guards/dashboard-access.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { BusinessConsumerDistributionService } from './business-consumer-distribution.service'

class IssueConsumerCardBodyDto {
  @IsEmail()
  email!: string

  @IsOptional()
  @IsUUID()
  template_id?: string
}

@ApiTags('business-consumer-distribution')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, DashboardAccessGuard)
@Roles('BUSINESS_OWNER')
@RequireDashboardPage('business.distribution')
@Controller('businesses')
export class BusinessConsumerDistributionController {
  constructor(private readonly distribution: BusinessConsumerDistributionService) {}

  @Post(':id/consumer-cards/issue')
  @ApiOperation({ summary: 'Issue a Consumer VCard invitation to a customer email' })
  async issue(
    @CurrentUser() user: UserResponseDto,
    @Param('id', ParseUUIDPipe) businessId: string,
    @Body() body: IssueConsumerCardBodyDto,
  ) {
    return ApiResponse.success(
      await this.distribution.issue(user.id, businessId, body),
      'Consumer card invitation created',
      201,
    )
  }

  @Get(':id/consumer-card-issuances')
  @ApiOperation({ summary: 'List consumer card issuances for a business' })
  async list(
    @CurrentUser() user: UserResponseDto,
    @Param('id', ParseUUIDPipe) businessId: string,
  ) {
    return ApiResponse.success(
      await this.distribution.list(user.id, businessId),
      'Consumer card issuances retrieved',
      200,
    )
  }

  @Post(':id/consumer-card-issuances/:issuanceId/resend')
  @ApiOperation({ summary: 'Resend a pending consumer card invitation' })
  async resend(
    @CurrentUser() user: UserResponseDto,
    @Param('id', ParseUUIDPipe) businessId: string,
    @Param('issuanceId', ParseUUIDPipe) issuanceId: string,
  ) {
    return ApiResponse.success(
      await this.distribution.resend(user.id, businessId, issuanceId),
      'Consumer card invitation resent',
      200,
    )
  }

  @Post(':id/consumer-card-issuances/:issuanceId/revoke')
  @ApiOperation({ summary: 'Revoke a pending consumer card invitation' })
  async revoke(
    @CurrentUser() user: UserResponseDto,
    @Param('id', ParseUUIDPipe) businessId: string,
    @Param('issuanceId', ParseUUIDPipe) issuanceId: string,
  ) {
    return ApiResponse.success(
      await this.distribution.revoke(user.id, businessId, issuanceId),
      'Consumer card invitation revoked',
      200,
    )
  }
}
