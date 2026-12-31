import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RequireDashboardPage } from '../dashboard-access/decorators/require-dashboard-page.decorator'
import { DashboardAccessGuard } from '../dashboard-access/guards/dashboard-access.guard'
import { CurrentUser } from '../auth/current-user.decorator'
import { CapabilityGuard } from '../capabilities/capability.guard'
import { RequireCapability } from '../capabilities/require-capability.decorator'
import { VouchersService, type VoucherActor } from './vouchers.service'
import {
  ClaimECardDto,
  ClaimVoucherDto,
  CreateVoucherDto,
  RedeemECardByCodeDto,
  RedeemVoucherDto,
  VerifyECardDto,
} from './dto/voucher.dto'

@ApiTags('ecards')
@ApiBearerAuth()
@RequireDashboardPage('business.ecards')
@UseGuards(JwtAuthGuard, DashboardAccessGuard)
@Controller('ecards')
export class EcardsController {
  constructor(private readonly vouchersService: VouchersService) {}

  @Post()
  @UseGuards(CapabilityGuard)
  @RequireCapability('eCards')
  @ApiOperation({ summary: 'Issue a configurable eCard (ADMIN or owning BUSINESS_OWNER)' })
  async create(@CurrentUser() user: VoucherActor, @Body() body: CreateVoucherDto) {
    return this.vouchersService.createVoucher(body, user)
  }

  @Get()
  @ApiOperation({ summary: 'List eCards scoped to caller role/ownership' })
  async list(
    @CurrentUser() user: VoucherActor,
    @Query('status') status?: string,
    @Query('business_id') businessId?: string,
  ) {
    return this.vouchersService.listVouchers(user, status, businessId)
  }

  @Get('redeem/items')
  @ApiOperation({ summary: 'List available redeemable eCards' })
  async listRedeemableItems() {
    return this.vouchersService.listRedeemableItems()
  }

  @Post('claim')
  @HttpCode(200)
  @Throttle(15, 60)
  @ApiOperation({ summary: 'Claim an eCard by code or claim token' })
  async claimByCode(
    @CurrentUser() user: VoucherActor,
    @Body() body: ClaimECardDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.vouchersService.claimVoucherByCode(user.id, {
      ...body,
      idempotency_key: body.idempotency_key ?? idempotencyKey,
    })
  }

  @Get(':id/claim-link')
  @ApiOperation({ summary: 'Get the claim link for an issued eCard (issuer/Admin)' })
  async claimLink(@CurrentUser() user: VoucherActor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.vouchersService.getClaimLink(id, user)
  }

  @Post(':id/resend-claim')
  @ApiOperation({ summary: 'Resend the claim email for an issued eCard (issuer/Admin)' })
  async resendClaim(@CurrentUser() user: VoucherActor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.vouchersService.resendClaim(id, user)
  }

  @Get('redemptions')
  @ApiOperation({ summary: 'List eCard redemptions for a business (issuer/Admin)' })
  async redemptions(
    @CurrentUser() user: VoucherActor,
    @Query('business_id') businessId: string,
  ) {
    return this.vouchersService.listBusinessRedemptions(user, businessId)
  }

  @Post('redeem/verify')
  @HttpCode(200)
  @ApiOperation({ summary: 'Verify an eCard by code for a business redemption' })
  async verifyRedemption(@CurrentUser() user: VoucherActor, @Body() body: VerifyECardDto) {
    return this.vouchersService.verifyECard(user, body)
  }

  @Post('redeem/confirm')
  @HttpCode(200)
  @ApiOperation({ summary: 'Redeem an eCard by code for a business (transactional, idempotent)' })
  async confirmRedemption(
    @CurrentUser() user: VoucherActor,
    @Body() body: RedeemECardByCodeDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.vouchersService.redeemECardByCode(user, body, idempotencyKey)
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an eCard by ID (owner, issuer, or ADMIN)' })
  async getOne(@CurrentUser() user: VoucherActor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.vouchersService.getVoucher(id, user)
  }

  @Post(':id/claim')
  @ApiOperation({ summary: 'Claim an available eCard' })
  async claim(
    @CurrentUser() user: VoucherActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body?: ClaimVoucherDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.vouchersService.claimVoucher(user.id, id, body?.idempotency_key ?? idempotencyKey)
  }

  @Post(':id/redeem')
  @ApiOperation({ summary: 'Redeem an eCard (transactional, idempotent, rule-enforced)' })
  async redeem(
    @CurrentUser() user: VoucherActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body?: RedeemVoucherDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.vouchersService.redeemVoucher(user, id, body, idempotencyKey)
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel an eCard' })
  async cancel(@CurrentUser() user: VoucherActor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.vouchersService.cancelVoucher(user, id)
  }

  @Get(':id/transactions')
  @ApiOperation({ summary: 'List eCard transactions' })
  async listTransactions(@CurrentUser() user: VoucherActor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.vouchersService.listTransactions(id, user)
  }
}
