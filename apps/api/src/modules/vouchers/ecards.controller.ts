import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { CurrentUser } from '../auth/current-user.decorator'
import { VouchersService, type VoucherActor } from './vouchers.service'
import { ClaimVoucherDto, CreateVoucherDto, RedeemVoucherDto } from './dto/voucher.dto'

@ApiTags('ecards')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('ecards')
export class EcardsController {
  constructor(private readonly vouchersService: VouchersService) {}

  @Post()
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
