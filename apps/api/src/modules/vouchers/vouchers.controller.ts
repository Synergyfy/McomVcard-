import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { CurrentUser } from '../auth/current-user.decorator'
import { CapabilityGuard } from '../capabilities/capability.guard'
import { RequireCapability } from '../capabilities/require-capability.decorator'
import { ApiResponse } from '../../lib/utils/api-response'
import { VouchersService, type VoucherActor } from './vouchers.service'
import { ClaimVoucherDto, CreateVoucherDto, RedeemVoucherDto } from './dto/voucher.dto'
import { VoucherResponseDto, VoucherTransactionResponseDto } from './dto/voucher-response.dto'
import { RedeemableItemResponseDto } from './dto/redeemable-item-response.dto'

@ApiTags('vouchers')
@ApiExtraModels(ApiResponse, VoucherResponseDto, VoucherTransactionResponseDto, RedeemableItemResponseDto)
@UseGuards(JwtAuthGuard)
@Controller('vouchers')
export class VouchersController {
  constructor(private readonly vouchersService: VouchersService) {}

  @Post()
  @UseGuards(CapabilityGuard)
  @RequireCapability('eCards')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create a voucher / eCard',
    description: 'Creates a voucher or configurable eCard. Restricted to ADMIN or owning BUSINESS_OWNER.',
  })
  @ApiBody({
    type: CreateVoucherDto,
    examples: { default: { summary: 'Create a voucher', value: { vendor_id: 'b9e0e8d4-6f1a-4c4e-9b1d-2c3d4e5f6a7b', code: 'TESCO-GIFT-100', title: '£100 Gift Card', value: 100, currency: 'GBP', expires_at: '2027-08-19T00:00:00.000Z' } } },
  })
  @ApiCreatedResponse({
    description: 'Voucher created',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        { properties: { data: { $ref: getSchemaPath(VoucherResponseDto) } } },
      ],
    },
  })
  @ApiNotFoundResponse({ description: 'Voucher vendor or business not found' })
  @ApiBadRequestResponse({ description: 'Invalid input or duplicate voucher code' })
  @ApiForbiddenResponse({ description: 'Only admins or business owners can issue eCards' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  async createVoucher(@CurrentUser() user: VoucherActor, @Body() body: CreateVoucherDto) {
    return this.vouchersService.createVoucher(body, user)
  }

  @Get()
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List vouchers / eCards',
    description: 'Scoped strictly by role: assigned eCards for CUSTOMER, issued/owned business eCards for BUSINESS_OWNER, all for ADMIN.',
  })
  @ApiQuery({ name: 'status', required: false, enum: ['AVAILABLE', 'ASSIGNED', 'PARTIALLY_REDEEMED', 'partially_redeemed', 'REDEEMED', 'EXPIRED', 'CANCELLED'], description: 'Filter by voucher status' })
  @ApiQuery({ name: 'business_id', required: false, description: 'Filter by business ID' })
  @ApiOkResponse({
    description: 'Vouchers',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        {
          properties: {
            data: { type: 'array', items: { $ref: getSchemaPath(VoucherResponseDto) } },
          },
        },
      ],
    },
  })
  @ApiBadRequestResponse({ description: 'Invalid status filter' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  async listVouchers(
    @CurrentUser() user: VoucherActor,
    @Query('status') status?: string,
    @Query('business_id') businessId?: string,
  ) {
    return this.vouchersService.listVouchers(user, status, businessId)
  }

  // --- Redeemable items (consumer discovery) ---

  @Get('redeem/items')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List redeemable items',
    description: 'Returns the 20 most recent vouchers with AVAILABLE status, ready for redemption.',
  })
  @ApiOkResponse({
    description: 'Redeemable items',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        {
          properties: {
            data: { type: 'array', items: { $ref: getSchemaPath(RedeemableItemResponseDto) } },
          },
        },
      ],
    },
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  async listRedeemableItems() {
    return this.vouchersService.listRedeemableItems()
  }

  @Get(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get a voucher', description: 'Returns a single voucher if the caller is ADMIN, issuer/business owner, or assigned recipient.' })
  @ApiOkResponse({
    description: 'Voucher found',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        { properties: { data: { $ref: getSchemaPath(VoucherResponseDto) } } },
      ],
    },
  })
  @ApiNotFoundResponse({ description: 'Voucher not found' })
  @ApiForbiddenResponse({ description: 'Not authorized to view this eCard' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  async getVoucher(@CurrentUser() user: VoucherActor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.vouchersService.getVoucher(id, user)
  }

  @Post(':id/claim')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Claim a voucher', description: 'Claims an AVAILABLE voucher for the authenticated user (→ ASSIGNED) inside a locked transaction.' })
  @ApiCreatedResponse({
    description: 'Voucher claimed',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        { properties: { data: { $ref: getSchemaPath(VoucherResponseDto) } } },
      ],
    },
  })
  @ApiNotFoundResponse({ description: 'Voucher not found' })
  @ApiBadRequestResponse({ description: 'Voucher is not available, already claimed, or expired' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  async claimVoucher(
    @CurrentUser() user: VoucherActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body?: ClaimVoucherDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.vouchersService.claimVoucher(user.id, id, body?.idempotency_key ?? idempotencyKey)
  }

  @Post(':id/redeem')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Redeem a voucher / eCard',
    description: 'Transactionally redeems an eCard (full or partial) with pessimistic locking, idempotency key, validity window, minimum spend, and allowlist enforcement.',
  })
  @ApiCreatedResponse({
    description: 'Voucher redeemed',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        { properties: { data: { $ref: getSchemaPath(VoucherResponseDto) } } },
      ],
    },
  })
  @ApiNotFoundResponse({ description: 'Voucher not found' })
  @ApiBadRequestResponse({ description: 'Voucher is not assigned, expired, or violates redemption rules' })
  @ApiForbiddenResponse({ description: 'Voucher is assigned to a different user' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  async redeemVoucher(
    @CurrentUser() user: VoucherActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body?: RedeemVoucherDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.vouchersService.redeemVoucher(user, id, body, idempotencyKey)
  }

  @Post(':id/cancel')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cancel a voucher', description: 'Cancels a voucher (→ CANCELLED). Restricted to ADMIN, issuing business owner, or assigned recipient.' })
  @ApiCreatedResponse({
    description: 'Voucher cancelled',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        { properties: { data: { $ref: getSchemaPath(VoucherResponseDto) } } },
      ],
    },
  })
  @ApiNotFoundResponse({ description: 'Voucher not found' })
  @ApiBadRequestResponse({ description: 'Voucher is redeemed or already cancelled' })
  @ApiForbiddenResponse({ description: 'Not authorized to cancel this eCard' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  async cancelVoucher(@CurrentUser() user: VoucherActor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.vouchersService.cancelVoucher(user, id)
  }

  @Get(':id/transactions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List voucher transactions', description: 'Returns the transaction/history ledger for a voucher. Restricted to ADMIN, issuer, or assigned recipient.' })
  @ApiOkResponse({
    description: 'Voucher transactions',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        {
          properties: {
            data: { type: 'array', items: { $ref: getSchemaPath(VoucherTransactionResponseDto) } },
          },
        },
      ],
    },
  })
  @ApiNotFoundResponse({ description: 'Voucher not found' })
  @ApiForbiddenResponse({ description: 'Not authorized to view transactions for this eCard' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  async listTransactions(@CurrentUser() user: VoucherActor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.vouchersService.listTransactions(id, user)
  }
}
