import { Controller, Get, Optional, Query, UseGuards } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiExtraModels } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { In, IsNull, MoreThanOrEqual, Not, Repository } from 'typeorm'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { ApiResponse } from '../../lib/utils/api-response'
import { CacheService } from '../../lib/cache/cache.service'
import { User } from '../users/entities/user.entity'
import { Business } from '../businesses/entities/business.entity'
import { Card, CardType } from '../cards/entities/card.entity'
import { Template } from '../cards/entities/template.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { ActivityLog } from '../activity/entities/activity-log.entity'
import { ChildCard } from '../child-cards/entities/child-card.entity'
import { Voucher } from '../vouchers/entities/voucher.entity'
import { QrCode } from '../qr-codes/entities/qr-code.entity'
import { McomWebhookEvent } from '../mcom/webhooks/mcom-webhook-event.entity'

type TrendRow = { day: string; count: string }
type DateRange = 'today' | '7d' | '30d' | '90d'
type Granularity = 'hour' | 'day' | 'week'
type TrendBucket = { key: string; label: string }

const DATE_RANGES: Record<DateRange, { days: number; granularity: Granularity }> = {
  today: { days: 1, granularity: 'hour' },
  '7d': { days: 7, granularity: 'day' },
  '30d': { days: 30, granularity: 'day' },
  '90d': { days: 90, granularity: 'week' },
}

@ApiTags('admin')
@ApiExtraModels(ApiResponse)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(Business) private businessRepo: Repository<Business>,
    @InjectRepository(Card) private cardRepo: Repository<Card>,
    @InjectRepository(Template) private templateRepo: Repository<Template>,
    @InjectRepository(Membership) private membershipRepo: Repository<Membership>,
    @InjectRepository(ActivityLog) private activityRepo: Repository<ActivityLog>,
    private readonly cache: CacheService,
    @Optional() @InjectRepository(ChildCard) private readonly childCardRepo?: Repository<ChildCard>,
    @Optional() @InjectRepository(Voucher) private readonly voucherRepo?: Repository<Voucher>,
    @Optional() @InjectRepository(QrCode) private readonly qrCodeRepo?: Repository<QrCode>,
    @Optional() @InjectRepository(McomWebhookEvent) private readonly webhookEventRepo?: Repository<McomWebhookEvent>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Admin dashboard health check' })
  @ApiOkResponse({ description: 'Admin API healthy' })
  async healthCheck() {
    return ApiResponse.success({ status: 'ok', message: 'Admin API is operational' }, 'Admin dashboard', 200)
  }

  @Get('dashboard')
  @ApiOperation({
    summary: 'Admin dashboard stats',
    description: 'Live aggregate counts, recent registrations/activity and trend charts for the requested range (today, 7d, 30d, 90d). Cached in Redis for 30 seconds.',
  })
  @ApiOkResponse({ description: 'Dashboard stats' })
  async getDashboard(@Query('range') range?: string) {
    const dateRange = this.normalizeRange(range)
    const stats = await this.cache.getOrSet(`admin:dashboard:${dateRange}`, 30, () => this.buildDashboard(dateRange))
    return ApiResponse.success(stats, 'Dashboard stats retrieved', 200)
  }

  @Get('integrations/activity')
  @ApiOperation({
    summary: 'Get MCOM ecosystem integration activity (Admin)',
    description: 'Reads live mcom_webhook_events and linked users.mcom_user_id stats.',
  })
  async getIntegrationActivity(@Query('limit') limit?: string) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200)

    const [events, totalEvents, linkedUsersCount, activeMcomAccessCount, recentLinkedUsers] = await Promise.all([
      this.webhookEventRepo
        ? this.webhookEventRepo.find({ order: { createdAt: 'DESC' }, take: safeLimit })
        : Promise.resolve([]),
      this.webhookEventRepo ? this.webhookEventRepo.count() : Promise.resolve(0),
      this.userRepo.count({ where: { mcomUserId: Not(IsNull()) } }),
      this.userRepo.count({ where: { mcomUserId: Not(IsNull()), mcomCanAccessVcard: true } }),
      this.userRepo.find({
        where: { mcomUserId: Not(IsNull()) },
        order: { mcomLastSyncAt: 'DESC', createdAt: 'DESC' },
        take: 15,
        select: [
          'id',
          'email',
          'firstName',
          'lastName',
          'mcomUserId',
          'mcomRole',
          'mcomProfileType',
          'mcomMembershipLevel',
          'mcomMembershipStatus',
          'mcomCanAccessVcard',
          'mcomLastSyncAt',
        ],
      }),
    ])

    return ApiResponse.success(
      {
        summary: {
          total_webhook_events: totalEvents,
          linked_users: linkedUsersCount,
          active_entitled_users: activeMcomAccessCount,
          mcom_central_configured: Boolean(process.env.MCOM_SOLUTIONS_URL),
        },
        webhook_events: events.map((e) => ({
          event_hash: e.eventHash,
          event: e.event,
          platform: e.platform,
          package_id: e.packageId,
          created_at: e.createdAt,
        })),
        recent_linked_users: recentLinkedUsers.map((u) => ({
          id: u.id,
          email: u.email,
          name: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email,
          mcom_user_id: u.mcomUserId,
          mcom_role: u.mcomRole,
          mcom_profile_type: u.mcomProfileType,
          membership_level: u.mcomMembershipLevel,
          membership_status: u.mcomMembershipStatus,
          can_access_vcard: u.mcomCanAccessVcard,
          last_sync_at: u.mcomLastSyncAt,
        })),
      },
      'Integration activity retrieved',
      200,
    )
  }

  @Get('integrations/connected')
  @ApiOperation({ summary: 'Get connected ecosystem integrations status (Admin)' })
  async getConnectedIntegrations() {
    const [linkedUsersCount, webhookCount] = await Promise.all([
      this.userRepo.count({ where: { mcomUserId: Not(IsNull()) } }),
      this.webhookEventRepo ? this.webhookEventRepo.count() : Promise.resolve(0),
    ])

    return ApiResponse.success(
      {
        integrations: [
          {
            key: 'mcom_central_sso',
            name: 'MCOM Solutions Central SSO',
            status: process.env.MCOM_SOLUTIONS_URL ? 'connected' : 'not-configured',
            linked_users: linkedUsersCount,
          },
          {
            key: 'mcom_webhooks',
            name: 'MCOM Lifecycle Webhooks',
            status: webhookCount > 0 || process.env.MCOM_WEBHOOK_SECRET ? 'connected' : 'ready',
            events_processed: webhookCount,
          },
          {
            key: 'resend_email',
            name: 'Resend / SMTP Email',
            status: process.env.RESEND_API_KEY || process.env.MAIL_HOST ? 'connected' : 'not-configured',
          },
          {
            key: 'redis_cache',
            name: 'Redis Response Cache',
            status: this.cache.isRedisConnected() ? 'connected' : 'in-memory',
          },
        ],
      },
      'Connected integrations retrieved',
      200,
    )
  }

  private normalizeRange(range?: string): DateRange {
    const value = (range ?? '').toLowerCase()
    return value === 'today' || value === '30d' || value === '90d' || value === '7d' ? value : '7d'
  }

  private async buildDashboard(range: DateRange) {
    const { since, granularity, buckets } = this.rangeWindow(range)
    const cardTypes = {
      businessVcard: CardType.BUSINESS_VCARD,
      businessCard: CardType.BUSINESS_CARD,
      consumerVcard: CardType.CONSUMER_VCARD,
      consumerCard: CardType.CONSUMER_STORE_CARD,
    } as const

    const [
      totalUsers,
      totalConsumers,
      totalBusinesses,
      totalCards,
      totalTemplates,
      activeMemberships,
      newConsumers,
      newBusinesses,
      bizVcards,
      bizCards,
      conVcards,
      conCards,
      activeBizVcards,
      activeBizCards,
      activeConVcards,
      activeConCards,
      pendingBizVcards,
      pendingBizCards,
      pendingConVcards,
      pendingConCards,
    ] = await Promise.all([
      this.userRepo.count(),
      this.consumerQuery().getCount(),
      this.businessRepo.count(),
      this.cardRepo.count(),
      this.templateRepo.count(),
      this.membershipRepo.count({ where: { status: 'active' } }),
      this.consumerQuery().andWhere('u.createdAt >= :since', { since }).getCount(),
      this.businessRepo.count({ where: { createdAt: MoreThanOrEqual(since) } }),
      this.cardRepo.count({ where: { type: cardTypes.businessVcard } }),
      this.cardRepo.count({ where: { type: cardTypes.businessCard } }),
      this.cardRepo.count({ where: { type: cardTypes.consumerVcard } }),
      this.cardRepo.count({ where: { type: cardTypes.consumerCard } }),
      this.cardRepo.count({ where: { type: cardTypes.businessVcard, status: 'active' } }),
      this.cardRepo.count({ where: { type: cardTypes.businessCard, status: 'active' } }),
      this.cardRepo.count({ where: { type: cardTypes.consumerVcard, status: 'active' } }),
      this.cardRepo.count({ where: { type: cardTypes.consumerCard, status: 'active' } }),
      this.cardRepo.count({ where: { type: cardTypes.businessVcard, status: 'pending' } }),
      this.cardRepo.count({ where: { type: cardTypes.businessCard, status: 'pending' } }),
      this.cardRepo.count({ where: { type: cardTypes.consumerVcard, status: 'pending' } }),
      this.cardRepo.count({ where: { type: cardTypes.consumerCard, status: 'pending' } }),
    ])

    const [recentUsers, recentConsumers, recentBusinesses, recentActivity, registrationTrend, cardTrend] = await Promise.all([
      this.userRepo.find({ order: { createdAt: 'DESC' }, take: 5, select: ['id', 'firstName', 'lastName', 'email', 'createdAt'] }),
      this.consumerQuery()
        .select(['u.id', 'u.firstName', 'u.lastName', 'u.email', 'u.createdAt', 'u.status', 'u.mcomMembershipLevel'])
        .orderBy('u.createdAt', 'DESC')
        .take(5)
        .getMany(),
      this.businessRepo.find({ order: { createdAt: 'DESC' }, take: 5, select: ['id', 'name', 'slug', 'createdAt'] }),
      this.activityRepo.find({ order: { createdAt: 'DESC' }, take: 12, relations: { business: true, user: true } }),
      this.registrationTrend(since, granularity),
      this.cardTrend(since, granularity),
    ])

    const [
      allocatedChildCards,
      activeChildCards,
      pendingUnlockChildCards,
      activeMembershipsWithTiers,
      totalECards,
      activeECards,
      redeemedECards,
      totalQrCodes,
      activeQrCodes,
      qrScanAgg,
    ] = await Promise.all([
      this.childCardRepo ? this.childCardRepo.count() : Promise.resolve(0),
      this.childCardRepo ? this.childCardRepo.count({ where: { canView: true, isLocked: false } }) : Promise.resolve(0),
      this.childCardRepo ? this.childCardRepo.count({ where: { unlockStatus: 'requested' } }) : Promise.resolve(0),
      this.membershipRepo.find({ where: { status: 'active' }, relations: { tier: true } }),
      this.voucherRepo ? this.voucherRepo.count() : Promise.resolve(0),
      this.voucherRepo ? this.voucherRepo.count({ where: { status: In(['AVAILABLE', 'ASSIGNED', 'partially_redeemed', 'PARTIALLY_REDEEMED']) } }) : Promise.resolve(0),
      this.voucherRepo ? this.voucherRepo.count({ where: { status: 'REDEEMED' } }) : Promise.resolve(0),
      this.qrCodeRepo ? this.qrCodeRepo.count() : Promise.resolve(0),
      this.qrCodeRepo ? this.qrCodeRepo.count({ where: { isActive: true } }) : Promise.resolve(0),
      this.cardRepo
        .createQueryBuilder('c')
        .select('COALESCE(SUM(c.scans), 0)', 'totalScans')
        .getRawOne<{ totalScans: string }>(),
    ])

    const totalAllowance = activeMembershipsWithTiers.reduce((sum, m) => {
      const fam = Number(m.tier?.familyCardLimit ?? 0)
      const fri = Number(m.tier?.friendCardLimit ?? 0)
      return sum + fam + fri
    }, 0)
    const availableEntitlements = Math.max(0, totalAllowance - allocatedChildCards)

    const consumerIds = recentConsumers.map((c) => c.id)
    const consumerCards =
      consumerIds.length > 0
        ? await this.cardRepo.find({
            where: { ownerId: In(consumerIds) },
            select: ['id', 'ownerId', 'type', 'status', 'slug'],
          })
        : []

    const consumerCardIds = consumerCards.map((c) => c.id)
    const consumerSubcards =
      this.childCardRepo && consumerCardIds.length > 0
        ? await this.childCardRepo.find({
            where: { cardId: In(consumerCardIds) },
            select: ['id', 'cardId'],
          })
        : []

    const cardCountByCardId = new Map<string, number>()
    for (const sc of consumerSubcards) {
      cardCountByCardId.set(sc.cardId, (cardCountByCardId.get(sc.cardId) ?? 0) + 1)
    }

    const userTrendByDay = this.indexTrend(registrationTrend.users)
    const businessTrendByDay = this.indexTrend(registrationTrend.businesses)
    const cardTrendByDay = this.indexCardTrend(cardTrend)

    const activity = recentActivity.map((entry) => ({
      type: entry.type,
      name: entry.user
        ? [entry.user.firstName, entry.user.lastName].filter(Boolean).join(' ') || entry.user.email
        : entry.business?.name ?? 'Platform',
      action: entry.title,
      detail: entry.description ?? '',
      time: entry.createdAt,
    }))

    return {
      total_users: totalUsers,
      total_businesses: totalBusinesses,
      total_cards: totalCards,
      total_templates: totalTemplates,
      businesses: totalBusinesses,
      consumers: totalConsumers,
      totalVCards: bizVcards + conVcards,
      totalCards: bizCards + conCards,
      activeVCards: activeBizVcards + activeConVcards,
      activeCards: activeBizCards + activeConCards,
      pendingVCards: pendingBizVcards + pendingConVcards,
      pendingCards: pendingBizCards + pendingConCards,
      activeMemberships,
      newBusinesses,
      newConsumers,
      businessVCards: { total: bizVcards, active: activeBizVcards, pending: pendingBizVcards },
      consumerVCards: { total: conVcards, active: activeConVcards, pending: pendingConVcards },
      businessCards: { total: bizCards, active: activeBizCards, pending: pendingBizCards },
      consumerCards: { total: conCards, active: activeConCards, pending: pendingConCards },
      additionalEntitlements: {
        available: availableEntitlements,
        allocated: allocatedChildCards,
        active: activeChildCards,
        pending: pendingUnlockChildCards,
      },
      eCards: {
        total: totalECards,
        active: activeECards,
        redeemed: redeemedECards,
      },
      qrCodes: {
        total: totalQrCodes,
        active: activeQrCodes,
        totalScans: Number(qrScanAgg?.totalScans ?? 0),
      },
      subcardUnlockRequests: pendingUnlockChildCards,
      regTrend: buckets.map((bucket) => ({
        period: bucket.label,
        businesses: businessTrendByDay.get(bucket.key) ?? 0,
        consumers: userTrendByDay.get(bucket.key) ?? 0,
      })),
      cardGrowth: buckets.map((bucket) => ({
        period: bucket.label,
        bizVcards: cardTrendByDay.get(`${bucket.key}:${cardTypes.businessVcard}`) ?? 0,
        bizCards: cardTrendByDay.get(`${bucket.key}:${cardTypes.businessCard}`) ?? 0,
        conVcards: cardTrendByDay.get(`${bucket.key}:${cardTypes.consumerVcard}`) ?? 0,
        conCards: cardTrendByDay.get(`${bucket.key}:${cardTypes.consumerCard}`) ?? 0,
      })),
      recent_users: recentUsers.map((u) => ({
        id: u.id,
        name: [u.firstName, u.lastName].filter(Boolean).join(' ') || null,
        email: u.email,
        created_at: u.createdAt,
      })),
      recent_businesses: recentBusinesses.map((b) => ({ id: b.id, name: b.name, slug: b.slug, created_at: b.createdAt })),
      recentConsumers: recentConsumers.map((u) => {
        const ownedCards = consumerCards.filter((c) => c.ownerId === u.id)
        const vcard = ownedCards.find((c) => c.type === CardType.CONSUMER_VCARD)
        const storeCard = ownedCards.find((c) => c.type === CardType.CONSUMER_STORE_CARD)
        const subcardTotal = ownedCards.reduce((sum, c) => sum + (cardCountByCardId.get(c.id) ?? 0), 0)
        return {
          id: u.id,
          name: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email,
          membership: u.mcomMembershipLevel ?? 'None',
          vcard: vcard ? (vcard.status === 'active' ? 'Active' : vcard.status) : 'None',
          card: storeCard ? (storeCard.status === 'active' ? 'Active' : storeCard.status) : 'None',
          additional: String(subcardTotal),
          status: u.status,
          registered: u.createdAt,
        }
      }),
      businessActivity: activity.filter((a) => a.type === 'business'),
      consumerActivity: activity.filter((a) => a.type === 'consumer' || a.type === 'user'),
      vcardActivity: activity.filter((a) => a.type === 'vcard' || a.type === 'card'),
      cardActivity: activity.filter((a) => a.type === 'card'),
      membershipActivity: activity.filter((a) => a.type === 'membership'),
      integrations: [
        { name: 'MCOM Solutions Central Auth', status: process.env.MCOM_SOLUTIONS_URL ? 'connected' : 'not-configured' },
        { name: 'Resend transactional email', status: process.env.RESEND_API_KEY ? 'connected' : 'not-configured' },
        { name: 'Redis response cache', status: this.cache.isRedisConnected() ? 'connected' : 'in-memory' },
      ],
    }
  }

  /**
   * Query builder scoped to Central CUSTOMER accounts — the only identity that
   * represents a consumer.
   *
   * Central's synthetic profile type is the source of truth when present; the
   * local CUSTOMER role is the fallback for accounts with no Central snapshot
   * yet. This excludes business, staff, admin and every other Central role,
   * even when a stale local role has not been reconciled.
   */
  private consumerQuery(alias = 'u') {
    return this.userRepo.createQueryBuilder(alias).where(
      `(
        UPPER(${alias}.mcomProfileType) = 'CUSTOMER'
        OR (
          NULLIF(TRIM(${alias}.mcomProfileType), '') IS NULL
          AND EXISTS (
            SELECT 1 FROM user_roles ur_consumer
            INNER JOIN roles r_consumer ON r_consumer.id = ur_consumer.role_id
            WHERE ur_consumer.user_id = ${alias}.id AND UPPER(r_consumer.name) = 'CUSTOMER'
          )
        )
      )`,
    )
  }

  private async registrationTrend(since: Date, granularity: Granularity) {
    const [users, businesses] = await Promise.all([
      this.consumerQuery()
        .select(this.trendKey('u.createdAt', granularity), 'day')
        .addSelect('COUNT(*)', 'count')
        .andWhere('u.createdAt >= :since', { since })
        .groupBy(`date_trunc('${granularity}', u.createdAt)`)
        .getRawMany<TrendRow>(),
      this.businessRepo
        .createQueryBuilder('b')
        .select(this.trendKey('b.createdAt', granularity), 'day')
        .addSelect('COUNT(*)', 'count')
        .where('b.createdAt >= :since', { since })
        .groupBy(`date_trunc('${granularity}', b.createdAt)`)
        .getRawMany<TrendRow>(),
    ])
    return { users, businesses }
  }

  private async cardTrend(since: Date, granularity: Granularity) {
    return this.cardRepo
      .createQueryBuilder('c')
      .select(this.trendKey('c.createdAt', granularity), 'day')
      .addSelect('c.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .where('c.createdAt >= :since', { since })
      .groupBy(`date_trunc('${granularity}', c.createdAt)`)
      .addGroupBy('c.type')
      .getRawMany<TrendRow & { type: string }>()
  }

  private trendKey(column: string, granularity: Granularity): string {
    const format = granularity === 'hour' ? 'YYYY-MM-DD HH24' : 'YYYY-MM-DD'
    return `to_char(date_trunc('${granularity}', ${column}), '${format}')`
  }

  private indexTrend(rows: TrendRow[]): Map<string, number> {
    return new Map(rows.map((row) => [row.day, Number(row.count)]))
  }

  private indexCardTrend(rows: Array<TrendRow & { type: string }>): Map<string, number> {
    return new Map(rows.map((row) => [`${row.day}:${row.type}`, Number(row.count)]))
  }

  private rangeWindow(range: DateRange): { since: Date; granularity: Granularity; buckets: TrendBucket[] } {
    const { days, granularity } = DATE_RANGES[range]
    const now = new Date()

    if (granularity === 'hour') {
      const start = new Date(now)
      start.setHours(0, 0, 0, 0)
      const buckets = Array.from({ length: 24 }, (_, hour) => {
        const date = new Date(start)
        date.setHours(hour)
        return {
          key: this.formatKey(date, 'hour'),
          label: hour % 3 === 0 ? `${String(hour).padStart(2, '0')}:00` : '',
        }
      })
      return { since: start, granularity, buckets }
    }

    if (granularity === 'week') {
      const start = new Date(now)
      start.setHours(0, 0, 0, 0)
      const mondayOffset = (start.getDay() + 6) % 7
      const weeks = Math.ceil(days / 7)
      start.setDate(start.getDate() - mondayOffset - (weeks - 1) * 7)
      const buckets = Array.from({ length: weeks }, (_, index) => {
        const date = new Date(start)
        date.setDate(date.getDate() + index * 7)
        return {
          key: this.formatKey(date, 'day'),
          label: date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
        }
      })
      return { since: start, granularity, buckets }
    }

    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    start.setDate(start.getDate() - (days - 1))
    const buckets = Array.from({ length: days }, (_, index) => {
      const date = new Date(start)
      date.setDate(date.getDate() + index)
      const sparse = days > 14 && index % 5 !== 0
      return {
        key: this.formatKey(date, 'day'),
        label: sparse
          ? ''
          : days > 14
            ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
            : date.toLocaleDateString('en-GB', { weekday: 'short' }),
      }
    })
    return { since: start, granularity, buckets }
  }

  private formatKey(date: Date, granularity: Granularity): string {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    if (granularity === 'hour') return `${year}-${month}-${day} ${String(date.getHours()).padStart(2, '0')}`
    return `${year}-${month}-${day}`
  }
}
