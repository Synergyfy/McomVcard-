import { Controller, Get, Query, UseGuards } from '@nestjs/common'
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiExtraModels } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { MoreThanOrEqual, Repository } from 'typeorm'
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
      additionalEntitlements: { available: 0, allocated: 0, active: 0, pending: 0 },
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
      recentConsumers: recentConsumers.map((u) => ({
        id: u.id,
        name: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email,
        membership: u.mcomMembershipLevel ?? '—',
        vcard: '—',
        card: '—',
        additional: '—',
        status: u.status,
        registered: u.createdAt,
      })),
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
