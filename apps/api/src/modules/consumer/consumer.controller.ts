import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RequireDashboardPage } from '../dashboard-access/decorators/require-dashboard-page.decorator'
import { DashboardAccessGuard } from '../dashboard-access/guards/dashboard-access.guard'
import { CurrentUser } from '../auth/current-user.decorator'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { ConsumerService } from './consumer.service'
import { AppointmentsService } from '../appointments/appointments.service'
import { RescheduleAppointmentDto } from '../appointments/dto/reschedule-appointment.dto'
import { CreateFamilyInvitationDto } from './dto/family-invitation.dto'
import {
  AttachECardSubcardDto,
  ConsumerActivityQueryDto,
  ConsumerClaimCardDto,
  ClaimConsumerCardIssuanceDto,
  ConsumerInviteDto,
  ConsumerNotificationQueryDto,
  ConsumerNotificationUpdateDto,
  ConsumerOffersQueryDto,
  ConsumerPageQueryDto,
  ConsumerRewardQueryDto,
} from './dto/consumer-query.dto'
import {
  CreateConsumerWishlistItemDto,
  UpdateConsumerWishlistItemDto,
} from './dto/consumer-wishlist.dto'
import { UpdateConsumerProfileDto } from './dto/update-consumer-profile.dto'

/**
 * Customer (consumer) dashboard API.
 *
 * Every route is guarded by JwtAuthGuard + RolesGuard and restricted to the
 * CUSTOMER role, so business and admin accounts can never read or mutate a
 * customer's profile, wallet, cards, family, referrals or notifications.
 */
@ApiTags('consumer')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
@Controller('consumer')
export class ConsumerController {
  constructor(
    private readonly consumerService: ConsumerService,
    private readonly appointmentsService: AppointmentsService,
  ) {}

  @Get('access')
  @ApiOperation({
    summary: 'Check customer-dashboard access',
    description: 'Returns 200 only for a CUSTOMER account. Used by the frontend route guard.',
  })
  @ApiOkResponse({ description: 'Access granted' })
  @ApiForbiddenResponse({ description: 'Caller is not a customer account' })
  async access(@CurrentUser() user: UserResponseDto) {
    return ApiResponse.success(await this.consumerService.getAccess(user.id), 'Customer access granted', 200)
  }

  @Get('profile')
  @ApiOperation({
    summary: 'Get my customer profile',
    description: 'Aggregated customer profile: identity, membership, wallet, cards, referrals and activity summary.',
  })
  @ApiOkResponse({ description: 'Customer profile' })
  async profile(@CurrentUser() user: UserResponseDto) {
    return ApiResponse.success(await this.consumerService.getProfile(user.id), 'Customer profile retrieved', 200)
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Update my customer profile', description: 'Updates the editable profile fields after server-side validation.' })
  @ApiBody({ type: UpdateConsumerProfileDto })
  @ApiOkResponse({ description: 'Profile updated' })
  async updateProfile(@CurrentUser() user: UserResponseDto, @Body() body: UpdateConsumerProfileDto) {
    return ApiResponse.success(await this.consumerService.updateProfile(user.id, body), 'Customer profile updated', 200)
  }

  @Get('dashboard')
  @ApiOperation({
    summary: 'Get my customer dashboard',
    description: 'One round trip for profile, wallet, stats, cards, activity and nearby offers (Redis-cached for 30s).',
  })
  @ApiOkResponse({ description: 'Dashboard payload' })
  async dashboard(@CurrentUser() user: UserResponseDto) {
    return ApiResponse.success(await this.consumerService.getDashboard(user.id), 'Dashboard retrieved', 200)
  }

  @Get('wallet')
  @RequireDashboardPage('customer.wallet')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({
    summary: 'Get my customer wallet',
    description: 'Central MCOM Wallet balance plus local card balance, reward points, cashback and voucher counts.',
  })
  @ApiOkResponse({ description: 'Wallet summary' })
  async wallet(@CurrentUser() user: UserResponseDto) {
    return ApiResponse.success(await this.consumerService.getWallet(user.id), 'Wallet retrieved', 200)
  }

  @Get('wallet/transactions')
  @RequireDashboardPage('customer.wallet')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'List my card-ledger transactions', description: 'Paginated local card ledger (separate from the central wallet ledger).' })
  @ApiOkResponse({ description: 'Wallet transactions' })
  async walletTransactions(@CurrentUser() user: UserResponseDto, @Query() query: ConsumerPageQueryDto) {
    return ApiResponse.success(await this.consumerService.getWalletTransactions(user.id, query), 'Wallet transactions retrieved', 200)
  }

  @Get('cards')
  @ApiOperation({ summary: 'List my cards', description: 'Paginated cards owned by the customer with business, template and engagement counters.' })
  @ApiOkResponse({ description: 'Cards' })
  async cards(@CurrentUser() user: UserResponseDto, @Query() query: ConsumerPageQueryDto) {
    return ApiResponse.success(await this.consumerService.getCards(user.id, query), 'Cards retrieved', 200)
  }

  @Post('cards/claim')
  @ApiOperation({ summary: 'Add a card to my account', description: 'Adds an existing card (by ID or public slug) or a published template to the customer account. Used by card invite links.' })
  @ApiBody({ type: ConsumerClaimCardDto })
  @ApiCreatedResponse({ description: 'Card added' })
  async claimCard(@CurrentUser() user: UserResponseDto, @Body() body: ConsumerClaimCardDto) {
    return ApiResponse.success(await this.consumerService.claimCard(user.id, body), 'Card added', 201)
  }

  @Get('card-issuances/:token')
  @ApiOperation({ summary: 'View a business-issued Consumer VCard invitation' })
  async cardIssuance(@CurrentUser() user: UserResponseDto, @Param('token') token: string) {
    return ApiResponse.success(
      await this.consumerService.getCardIssuance(user.id, token),
      'Card invitation retrieved',
      200,
    )
  }

  @Post('cards/claim-issuance')
  @ApiOperation({ summary: 'Claim a business-issued Consumer VCard invitation' })
  @ApiBody({ type: ClaimConsumerCardIssuanceDto })
  @ApiCreatedResponse({ description: 'Card claimed' })
  async claimCardIssuance(
    @CurrentUser() user: UserResponseDto,
    @Body() body: ClaimConsumerCardIssuanceDto,
  ) {
    return ApiResponse.success(
      await this.consumerService.claimCardIssuance(user.id, body.token),
      'Consumer VCard claimed',
      201,
    )
  }

  @Get('membership')
  @RequireDashboardPage('customer.membership')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'Get my membership', description: 'Active purchased plan, membership tier and membership history.' })
  @ApiOkResponse({ description: 'Membership' })
  async membership(@CurrentUser() user: UserResponseDto) {
    return ApiResponse.success(await this.consumerService.getMembership(user.id), 'Membership retrieved', 200)
  }

  @Get('progression')
  @ApiOperation({ summary: 'Get my membership level and progression status', description: 'Returns current tier, live progression metrics, active progression rules, and progression history events.' })
  @ApiOkResponse({ description: 'Progression summary retrieved' })
  async progression(@CurrentUser() user: UserResponseDto) {
    return ApiResponse.success(await this.consumerService.getProgression(user.id), 'Progression retrieved', 200)
  }

  @Post('progression/evaluate')
  @ApiOperation({ summary: 'Evaluate progression rules and auto-upgrade if eligible', description: 'Evaluates DB ProgressionRule records against live consumer metrics and performs an automatic Membership upgrade when autoUpgrade is enabled.' })
  @ApiOkResponse({ description: 'Progression evaluated' })
  async evaluateProgression(@CurrentUser() user: UserResponseDto) {
    return ApiResponse.success(await this.consumerService.evaluateProgression(user.id), 'Progression evaluated', 200)
  }

  @Post('ecards/:id/attach-subcard')
  @ApiOperation({ summary: 'Attach an eligible eCard to a subcard', description: 'Attaches an active, unexpired eCard (Voucher) owned by the consumer to a Family or Friend subcard if allowed.' })
  @ApiBody({ type: AttachECardSubcardDto })
  @ApiOkResponse({ description: 'eCard attached to subcard' })
  async attachECardToSubcard(
    @CurrentUser() user: UserResponseDto,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: AttachECardSubcardDto,
  ) {
    return ApiResponse.success(
      await this.consumerService.attachECardToSubcard(user.id, id, body.child_card_id),
      'eCard attached to subcard',
      200,
    )
  }

  @Delete('ecards/:id/attach-subcard')
  @ApiOperation({ summary: 'Detach an eCard from its subcard' })
  @ApiOkResponse({ description: 'eCard detached from subcard' })
  async detachECardFromSubcard(
    @CurrentUser() user: UserResponseDto,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return ApiResponse.success(
      await this.consumerService.detachECardFromSubcard(user.id, id),
      'eCard detached from subcard',
      200,
    )
  }

  @Get('rewards')
  @RequireDashboardPage('customer.rewards')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'List my reward transactions', description: 'Paginated reward ledger, optionally filtered by status (available / redeemed / expired).' })
  @ApiOkResponse({ description: 'Rewards' })
  async rewards(@CurrentUser() user: UserResponseDto, @Query() query: ConsumerRewardQueryDto) {
    return ApiResponse.success(await this.consumerService.getRewards(user.id, query), 'Rewards retrieved', 200)
  }

  @Get('activity')
  @RequireDashboardPage('customer.activity')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'List my activity', description: 'Paginated, filtered feed merged from wallet, rewards, shares, family, membership, bookings and vouchers.' })
  @ApiOkResponse({ description: 'Activity feed' })
  async activity(@CurrentUser() user: UserResponseDto, @Query() query: ConsumerActivityQueryDto) {
    return ApiResponse.success(await this.consumerService.getActivity(user.id, query), 'Activity retrieved', 200)
  }

  @Get('referrals')
  @RequireDashboardPage('customer.referrals')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'List my referrals', description: 'Paginated referrals attributed to the customer.' })
  @ApiOkResponse({ description: 'Referrals' })
  async referrals(@CurrentUser() user: UserResponseDto, @Query() query: ConsumerPageQueryDto) {
    return ApiResponse.success(await this.consumerService.getReferrals(user.id, query), 'Referrals retrieved', 200)
  }

  @Post('referrals/invite')
  @RequireDashboardPage('customer.referrals')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'Invite a friend by email', description: 'Sends a transactional referral invitation through Resend (or SMTP fallback).' })
  @ApiBody({ type: ConsumerInviteDto })
  @ApiCreatedResponse({ description: 'Invitation queued' })
  async invite(@CurrentUser() user: UserResponseDto, @Body() body: ConsumerInviteDto) {
    return ApiResponse.success(await this.consumerService.inviteReferral(user.id, body.email), 'Invitation sent', 201)
  }

  @Get('notifications')
  @RequireDashboardPage('customer.notifications')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'List my notifications', description: 'Paginated notifications with unread count; filter by all / unread / read.' })
  @ApiQuery({ name: 'filter', required: false, enum: ['all', 'unread', 'read'] })
  @ApiOkResponse({ description: 'Notifications' })
  async notifications(@CurrentUser() user: UserResponseDto, @Query() query: ConsumerNotificationQueryDto) {
    return ApiResponse.success(await this.consumerService.getNotifications(user.id, query), 'Notifications retrieved', 200)
  }

  @Patch('notifications/read-all')
  @RequireDashboardPage('customer.notifications')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'Mark all notifications read' })
  @ApiOkResponse({ description: 'All notifications marked read' })
  async markAllNotificationsRead(@CurrentUser() user: UserResponseDto) {
    return ApiResponse.success(await this.consumerService.markAllNotificationsRead(user.id), 'Notifications updated', 200)
  }

  @Patch('notifications/:id')
  @RequireDashboardPage('customer.notifications')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'Mark a notification read/unread', description: 'Owner-scoped notification update.' })
  @ApiBody({ schema: { properties: { read: { type: 'boolean', example: true } } } })
  @ApiOkResponse({ description: 'Notification updated' })
  async updateNotification(
    @CurrentUser() user: UserResponseDto,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ConsumerNotificationUpdateDto,
  ) {
    return ApiResponse.success(
      await this.consumerService.markNotification(user.id, id, body.read !== false),
      'Notification updated',
      200,
    )
  }

  @Delete('notifications/:id')
  @RequireDashboardPage('customer.notifications')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'Dismiss a notification', description: 'Owner-scoped delete.' })
  @ApiOkResponse({ description: 'Notification removed' })
  async removeNotification(@CurrentUser() user: UserResponseDto, @Param('id', new ParseUUIDPipe()) id: string) {
    return ApiResponse.success(await this.consumerService.removeNotification(user.id, id), 'Notification removed', 200)
  }

  @Get('bookings')
  @RequireDashboardPage('customer.bookings')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'List my appointments', description: 'Paginated appointments booked with the customer email.' })
  @ApiOkResponse({ description: 'Bookings' })
  async bookings(@CurrentUser() user: UserResponseDto, @Query() query: ConsumerPageQueryDto) {
    return ApiResponse.success(await this.consumerService.getBookings(user.id, query), 'Bookings retrieved', 200)
  }

  @Patch('bookings/:id/cancel')
  @RequireDashboardPage('customer.bookings')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'Cancel my appointment', description: 'Cancels an appointment that belongs to the signed-in customer email.' })
  @ApiOkResponse({ description: 'Appointment cancelled' })
  @ApiForbiddenResponse({ description: 'Appointment belongs to another customer' })
  async cancelBooking(@CurrentUser() user: UserResponseDto, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.appointmentsService.cancelForCustomer(id, user.email)
  }

  @Patch('bookings/:id/reschedule')
  @RequireDashboardPage('customer.bookings')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'Request an appointment reschedule', description: 'Moves an appointment belonging to the signed-in customer and returns it to pending for business approval.' })
  @ApiBody({ type: RescheduleAppointmentDto })
  @ApiOkResponse({ description: 'Reschedule requested' })
  @ApiForbiddenResponse({ description: 'Appointment belongs to another customer' })
  @ApiBadRequestResponse({ description: 'Invalid slot or booking rules violated' })
  async rescheduleBooking(
    @CurrentUser() user: UserResponseDto,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: RescheduleAppointmentDto,
  ) {
    return this.appointmentsService.rescheduleForCustomer(id, user.email, body)
  }

  @Get('family-invitations')
  @RequireDashboardPage('customer.family')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'List my pending family invitations' })
  @ApiOkResponse({ description: 'Pending invitations' })
  async familyInvitations(@CurrentUser() user: UserResponseDto) {
    return ApiResponse.success(await this.consumerService.listFamilyInvitations(user.id), 'Invitations retrieved', 200)
  }

  @Post('family-invitations')
  @RequireDashboardPage('customer.family')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'Invite a family member or friend', description: 'Creates a pending invitation. No MCOM account is required until the invitation is accepted.' })
  @ApiBody({ type: CreateFamilyInvitationDto })
  @ApiCreatedResponse({ description: 'Invitation created' })
  @ApiBadRequestResponse({ description: 'Allowance exhausted or duplicate invitation' })
  async createFamilyInvitation(@CurrentUser() user: UserResponseDto, @Body() body: CreateFamilyInvitationDto) {
    return ApiResponse.success(await this.consumerService.createFamilyInvitation(user.id, body), 'Invitation sent', 201)
  }

  @Delete('family-invitations/:id')
  @RequireDashboardPage('customer.family')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'Revoke a pending family invitation' })
  @ApiOkResponse({ description: 'Invitation revoked' })
  async revokeFamilyInvitation(@CurrentUser() user: UserResponseDto, @Param('id', new ParseUUIDPipe()) id: string) {
    return ApiResponse.success(await this.consumerService.revokeFamilyInvitation(user.id, id), 'Invitation revoked', 200)
  }

  @Get('family-invitations/token/:token')
  @ApiOperation({ summary: 'View an invitation', description: 'Returns the invitation details for the signed-in recipient.' })
  @ApiOkResponse({ description: 'Invitation details' })
  async getFamilyInvitation(@CurrentUser() user: UserResponseDto, @Param('token') token: string) {
    return ApiResponse.success(await this.consumerService.getFamilyInvitation(user.id, token), 'Invitation retrieved', 200)
  }

  @Post('family-invitations/token/:token/accept')
  @ApiOperation({ summary: 'Accept a family invitation', description: 'Creates the family/friend card link after the recipient signs in with the invited email.' })
  @ApiOkResponse({ description: 'Invitation accepted' })
  @ApiBadRequestResponse({ description: 'Invitation expired, revoked, or email mismatch' })
  async acceptFamilyInvitation(@CurrentUser() user: UserResponseDto, @Param('token') token: string) {
    return ApiResponse.success(await this.consumerService.acceptFamilyInvitation(user.id, token), 'Invitation accepted', 200)
  }

  @Get('offers')
  @ApiOperation({ summary: 'List nearby offers', description: 'Paginated active offers from active campaigns (public business promotions).' })
  @ApiOkResponse({ description: 'Offers' })
  async offers(@Query() query: ConsumerOffersQueryDto) {
    return ApiResponse.success(await this.consumerService.getNearbyOffers(query), 'Offers retrieved', 200)
  }

  @Get('exchange-items')
  @ApiOperation({ summary: 'List exchangeable offers', description: 'Paginated offers the customer can exchange for.' })
  @ApiOkResponse({ description: 'Exchange items' })
  async exchangeItems(@Query() query: ConsumerPageQueryDto) {
    return ApiResponse.success(await this.consumerService.getExchangeItems(query), 'Exchange items retrieved', 200)
  }

  @Get('redeem-items')
  @ApiOperation({ summary: 'List vouchers ready to redeem', description: 'Paginated vouchers assigned to the customer.' })
  @ApiOkResponse({ description: 'Redeem items' })
  async redeemItems(@CurrentUser() user: UserResponseDto, @Query() query: ConsumerPageQueryDto) {
    return ApiResponse.success(await this.consumerService.getRedeemItems(user.id, query), 'Redeem items retrieved', 200)
  }

  @Get('wishlist')
  @ApiOperation({ summary: 'Get my wish list', description: 'Consumer-owned free-form wish list (separate from business storefront wishlists).' })
  @ApiOkResponse({ description: 'Wish list' })
  async wishlist(@CurrentUser() user: UserResponseDto) {
    return ApiResponse.success(await this.consumerService.getWishlist(user.id), 'Wish list retrieved', 200)
  }

  @Post('wishlist')
  @RequireDashboardPage('customer.wishlist')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'Add a wish-list item' })
  @ApiBody({ type: CreateConsumerWishlistItemDto })
  @ApiCreatedResponse({ description: 'Wish added' })
  async addWish(@CurrentUser() user: UserResponseDto, @Body() body: CreateConsumerWishlistItemDto) {
    return ApiResponse.success(await this.consumerService.addWish(user.id, body), 'Wish added', 201)
  }

  @Patch('wishlist/:id')
  @RequireDashboardPage('customer.wishlist')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'Update a wish-list item' })
  @ApiBody({ type: UpdateConsumerWishlistItemDto })
  @ApiOkResponse({ description: 'Wish updated' })
  async updateWish(
    @CurrentUser() user: UserResponseDto,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateConsumerWishlistItemDto,
  ) {
    return ApiResponse.success(await this.consumerService.updateWish(user.id, id, body), 'Wish updated', 200)
  }

  @Delete('wishlist/:id')
  @RequireDashboardPage('customer.wishlist')
  @UseGuards(DashboardAccessGuard)
  @ApiOperation({ summary: 'Remove a wish-list item' })
  @ApiOkResponse({ description: 'Wish removed' })
  async removeWish(@CurrentUser() user: UserResponseDto, @Param('id', new ParseUUIDPipe()) id: string) {
    return ApiResponse.success(await this.consumerService.removeWish(user.id, id), 'Wish removed', 200)
  }
}
