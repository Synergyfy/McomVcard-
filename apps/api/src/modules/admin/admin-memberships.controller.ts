import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { DataSource, Repository } from 'typeorm'
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { Benefit } from '../memberships/entities/benefit.entity'
import { User } from '../users/entities/user.entity'
import { ProgressionRule } from '../consumer/entities/progression-rule.entity'
import { normalizeVariant, parseTierIdentity, variantLabel } from '../memberships/utils/tier-resolver'
import { ConsumerProgressionEvent } from '../consumer/entities/consumer-progression-event.entity'
import { Business } from '../businesses/entities/business.entity'
import { ActivityLog } from '../activity/entities/activity-log.entity'
import { ActivityService } from '../activity/activity.service'
import { ApiResponse } from '../../lib/utils/api-response'
import { AdminPaginatedQueryDto } from './dto/admin-paginated-query.dto'

const PROGRESSION_METRICS = [
  'points',
  'stamps',
  'scans',
  'shares',
  'exchanges',
  'redeems',
  'referrals',
  'connected_businesses',
] as const

class UpdateMembershipStatusBodyDto {
  @ApiProperty({ enum: ['active', 'cancelled', 'expired'], example: 'active', description: 'New status for the membership' })
  @IsIn(['active', 'cancelled', 'expired'])
  status!: 'active' | 'cancelled' | 'expired'
}

class CreateTierBodyDto {
  @ApiProperty({ example: 'Gold', description: 'Tier name' })
  @IsString()
  @MaxLength(100)
  name!: string

  @ApiPropertyOptional({ example: 'gold', description: 'Tier slug' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  slug?: string

  @ApiPropertyOptional({ example: 'gold', description: 'Base level used to group variants' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  group_key?: string

  @ApiPropertyOptional({ enum: ['standard', 'pro', 'pro_plus'], description: 'Variant within the base level' })
  @IsOptional()
  @IsIn(['standard', 'pro', 'pro_plus'])
  variant?: string

  @ApiPropertyOptional({ example: 'Premium tier with exclusive benefits', description: 'Tier description' })
  @IsOptional()
  @IsString()
  description?: string

  @ApiPropertyOptional({ example: 'percentage', description: 'Discount type (percentage or fixed)' })
  @IsOptional()
  @IsIn(['percentage', 'fixed'])
  discount_type?: string

  @ApiPropertyOptional({ example: 15.5, description: 'Discount value' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  discount_value?: number

  @ApiPropertyOptional({ example: 1, description: 'Sort order for display' })
  @IsOptional()
  @IsNumber()
  sort_order?: number

  @ApiPropertyOptional({ example: 1, description: 'Display order for consumer progression' })
  @IsOptional()
  @IsInt()
  @Min(0)
  display_order?: number

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsInt()
  @Min(0)
  family_card_limit?: number

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(0)
  friend_card_limit?: number

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  e_card_allowed?: boolean

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(0)
  max_e_cards?: number

  @ApiPropertyOptional({ example: 250, nullable: true })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  e_card_max_value?: number | null

  @ApiPropertyOptional({ example: {} })
  @IsOptional()
  @IsObject()
  permissions_json?: Record<string, unknown>

  @ApiPropertyOptional({ enum: ['active', 'inactive'] })
  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: string
}

class UpdateTierBodyDto {
  @ApiPropertyOptional({ example: 'Platinum', description: 'Tier name' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string

  @ApiPropertyOptional({ example: 'platinum' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  slug?: string

  @ApiPropertyOptional({ example: 'platinum' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  group_key?: string

  @ApiPropertyOptional({ enum: ['standard', 'pro', 'pro_plus'] })
  @IsOptional()
  @IsIn(['standard', 'pro', 'pro_plus'])
  variant?: string

  @ApiPropertyOptional({ example: 'Updated description', description: 'Tier description' })
  @IsOptional()
  @IsString()
  description?: string

  @ApiPropertyOptional({ example: 'fixed', description: 'Discount type' })
  @IsOptional()
  @IsIn(['percentage', 'fixed'])
  discount_type?: string

  @ApiPropertyOptional({ example: 20, description: 'Discount value' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  discount_value?: number

  @ApiPropertyOptional({ example: 2, description: 'Sort order' })
  @IsOptional()
  @IsNumber()
  sort_order?: number

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  @Min(0)
  display_order?: number

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsInt()
  @Min(0)
  family_card_limit?: number

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(0)
  friend_card_limit?: number

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  e_card_allowed?: boolean

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(0)
  max_e_cards?: number

  @ApiPropertyOptional({ example: 500, nullable: true })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  e_card_max_value?: number | null

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  permissions_json?: Record<string, unknown>

  @ApiPropertyOptional({ enum: ['active', 'inactive'] })
  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: string
}

class CreateBenefitBodyDto {
  @ApiProperty({ example: 'Free Shipping', description: 'Benefit name' })
  @IsString()
  @MaxLength(100)
  name!: string

  @ApiPropertyOptional({ example: 'Free express shipping on all orders', description: 'Benefit description' })
  @IsOptional()
  @IsString()
  description?: string

  @ApiPropertyOptional({ example: 'perk', description: 'Benefit type (perk, discount, access, etc.)' })
  @IsOptional()
  @IsIn(['perk', 'discount', 'access', 'gift'])
  benefit_type?: string
}

class UpdateBenefitBodyDto {
  @ApiPropertyOptional({ example: 'Priority Support', description: 'Benefit name' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string

  @ApiPropertyOptional({ example: 'Updated description', description: 'Benefit description' })
  @IsOptional()
  @IsString()
  description?: string

  @ApiPropertyOptional({ example: 'access', description: 'Benefit type' })
  @IsOptional()
  @IsIn(['perk', 'discount', 'access', 'gift'])
  benefit_type?: string
}

class CreateProgressionRuleDto {
  @ApiPropertyOptional({ description: 'Optional source tier UUID' })
  @IsOptional()
  @IsUUID('4')
  source_tier_id?: string | null

  @ApiProperty({ description: 'Target tier UUID' })
  @IsUUID('4')
  target_tier_id!: string

  @ApiProperty({ enum: PROGRESSION_METRICS })
  @IsIn(PROGRESSION_METRICS)
  metric!: (typeof PROGRESSION_METRICS)[number]

  @ApiProperty({ example: 100 })
  @IsInt()
  @Min(1)
  threshold!: number

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  auto_upgrade?: boolean

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean
}

class UpdateProgressionRuleDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID('4')
  source_tier_id?: string | null

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  target_tier_id?: string

  @ApiPropertyOptional({ enum: PROGRESSION_METRICS })
  @IsOptional()
  @IsIn(PROGRESSION_METRICS)
  metric?: (typeof PROGRESSION_METRICS)[number]

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  threshold?: number

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  auto_upgrade?: boolean

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean
}

class PromoteConsumerDto {
  @ApiProperty({ description: 'Target MembershipTier UUID' })
  @IsUUID('4')
  target_tier_id!: string

  @ApiPropertyOptional({ description: 'Audit reason for promotion' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string
}

@ApiTags('admin-memberships')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiExtraModels(ApiResponse)
@Controller('admin/memberships')
export class AdminMembershipsController {
  constructor(
    @InjectRepository(Membership)
    private readonly membershipRepo: Repository<Membership>,
    @InjectRepository(MembershipTier)
    private readonly tierRepo: Repository<MembershipTier>,
    @InjectRepository(Benefit)
    private readonly benefitRepo: Repository<Benefit>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @Optional()
    @InjectRepository(ProgressionRule)
    private readonly progressionRuleRepo?: Repository<ProgressionRule>,
    @Optional()
    @InjectRepository(ConsumerProgressionEvent)
    private readonly progressionEventRepo?: Repository<ConsumerProgressionEvent>,
    @Optional()
    private readonly activityService?: ActivityService,
    @Optional()
    private readonly dataSource?: DataSource,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List all memberships (admin)',
    description: 'Returns a paginated list of memberships with user and tier relations. Requires ADMIN role.',
  })
  @ApiOkResponse({ description: 'Paginated list of memberships' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN)' })
  async listMemberships(@Query() query: AdminPaginatedQueryDto) {
    const { page = 1, limit = 20, search, status, sort = 'created_at', order = 'DESC' } = query
    const sortMap: Record<string, string> = {
      created_at: 'm.createdAt',
      updated_at: 'm.updatedAt',
      id: 'm.id',
      status: 'm.status',
      started_at: 'm.startedAt',
      expires_at: 'm.expiresAt',
    }
    const sortField = sortMap[sort] || 'm.createdAt'
    const sortOrder: 'ASC' | 'DESC' = String(order).toUpperCase() === 'ASC' ? 'ASC' : 'DESC'

    const qb = this.membershipRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.user', 'u')
      .leftJoinAndSelect('m.tier', 't')

    if (search) {
      qb.andWhere(
        '(u.email ILIKE :search OR u.firstName ILIKE :search OR u.lastName ILIKE :search OR t.name ILIKE :search)',
        { search: `%${search}%` },
      )
    }

    if (status) {
      qb.andWhere('m.status = :status', { status })
    }

    const total = await qb.getCount()

    const memberships = await qb
      .orderBy(sortField, sortOrder)
      .skip((page - 1) * limit)
      .take(limit)
      .getMany()

    const data = memberships.map((m) => ({
      id: m.id,
      user_id: m.userId,
      user: m.user
        ? {
            id: m.user.id,
            email: m.user.email,
            first_name: m.user.firstName ?? null,
            last_name: m.user.lastName ?? null,
          }
        : null,
      tier_id: m.membershipTierId,
      tier: m.tier ? this.serializeTier(m.tier) : null,
      status: m.status,
      started_at: m.startedAt,
      expires_at: m.expiresAt,
      created_at: m.createdAt,
      updated_at: m.updatedAt,
    }))

    return ApiResponse.success(
      {
        data,
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
      'Memberships retrieved',
      200,
    )
  }

  // ── Tiers ──────────────────────────────────────────────────────────────────

  @Get('tiers')
  @ApiOperation({
    summary: 'List all membership tiers',
    description: 'Returns all consumer membership tiers with allowances, permissions_json, and benefits.',
  })
  async listTiers() {
    const tiers = await this.tierRepo.find({
      relations: ['benefits', 'benefits.benefit'],
      order: { displayOrder: 'ASC', sortOrder: 'ASC' },
    })

    const data = tiers.map((tier) => ({
      ...this.serializeTier(tier),
      benefits: (tier.benefits || []).map((mb) => ({
        id: mb.benefit?.id ?? mb.id,
        name: mb.benefit?.name ?? null,
        description: mb.benefit?.description ?? null,
        benefit_type: mb.benefit?.benefitType ?? null,
      })),
    }))

    return ApiResponse.success(data, 'Tiers retrieved', 200)
  }

  @Post('tiers')
  @ApiOperation({ summary: 'Create a membership tier (Admin)' })
  @ApiBody({ type: CreateTierBodyDto })
  @ApiCreatedResponse({ description: 'Created tier' })
  async createTier(@CurrentUser() admin: UserResponseDto, @Body() body: CreateTierBodyDto) {
    const slug = body.slug?.trim().toLowerCase() || body.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const groupKey =
      body.group_key?.trim().toLowerCase() ||
      parseTierIdentity(body.name).groupKey ||
      slug.split('-')[0] ||
      slug
    const variant = normalizeVariant(body.variant ?? body.name)

    const duplicate = await this.tierRepo.findOne({ where: { groupKey, variant } })
    if (duplicate) {
      throw new ConflictException(
        `A ${variantLabel(variant)} variant already exists for ${groupKey}`,
      )
    }

    const tier = this.tierRepo.create({
      name: body.name,
      slug,
      groupKey,
      variant,
      description: body.description ?? null,
      discountType: body.discount_type ?? 'percentage',
      discountValue: body.discount_value ?? 0,
      sortOrder: body.sort_order ?? body.display_order ?? 0,
      displayOrder: body.display_order ?? body.sort_order ?? 0,
      isActive: body.is_active ?? true,
      familyCardLimit: body.family_card_limit ?? 0,
      friendCardLimit: body.friend_card_limit ?? 0,
      eCardAllowed: body.e_card_allowed ?? true,
      maxECards: body.max_e_cards ?? 5,
      eCardMaxValue: body.e_card_max_value ?? null,
      permissionsJson: body.permissions_json ?? {},
      status: body.status ?? 'active',
    })

    const saved = await this.tierRepo.save(tier)
    await this.recordAudit(admin.id, 'membership_tier', `Created tier "${saved.name}"`, { tierId: saved.id })

    return ApiResponse.success(this.serializeTier(saved), 'Tier created', 201)
  }

  @Patch('tiers/:id')
  @ApiOperation({ summary: 'Update a membership tier (Admin)' })
  @ApiParam({ name: 'id', description: 'Tier UUID', type: String })
  @ApiBody({ type: UpdateTierBodyDto })
  async updateTier(
    @CurrentUser() admin: UserResponseDto,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTierBodyDto,
  ) {
    const tier = await this.tierRepo.findOne({ where: { id } })
    if (!tier) throw new NotFoundException('Tier not found')

    if (body.name !== undefined) tier.name = body.name
    if (body.slug !== undefined) tier.slug = body.slug

    const nextGroupKey =
      body.group_key !== undefined
        ? body.group_key.trim().toLowerCase() || null
        : body.name !== undefined
          ? parseTierIdentity(body.name).groupKey ?? tier.groupKey
          : tier.groupKey
    const nextVariant = normalizeVariant(
      body.variant !== undefined
        ? body.variant
        : body.name !== undefined
          ? normalizeVariant(body.name)
          : tier.variant,
    )
    if (
      nextGroupKey &&
      (nextGroupKey !== tier.groupKey || nextVariant !== tier.variant)
    ) {
      const duplicate = await this.tierRepo.findOne({
        where: { groupKey: nextGroupKey, variant: nextVariant },
      })
      if (duplicate && duplicate.id !== tier.id) {
        throw new ConflictException(
          `A ${variantLabel(nextVariant)} variant already exists for ${nextGroupKey}`,
        )
      }
    }
    tier.groupKey = nextGroupKey
    tier.variant = nextVariant

    if (body.description !== undefined) tier.description = body.description ?? null
    if (body.discount_type !== undefined) tier.discountType = body.discount_type
    if (body.discount_value !== undefined) tier.discountValue = body.discount_value
    if (body.sort_order !== undefined) tier.sortOrder = body.sort_order
    if (body.display_order !== undefined) tier.displayOrder = body.display_order
    if (body.is_active !== undefined) tier.isActive = body.is_active
    if (body.family_card_limit !== undefined) tier.familyCardLimit = body.family_card_limit
    if (body.friend_card_limit !== undefined) tier.friendCardLimit = body.friend_card_limit
    if (body.e_card_allowed !== undefined) tier.eCardAllowed = body.e_card_allowed
    if (body.max_e_cards !== undefined) tier.maxECards = body.max_e_cards
    if (body.e_card_max_value !== undefined) tier.eCardMaxValue = body.e_card_max_value
    if (body.permissions_json !== undefined) tier.permissionsJson = body.permissions_json
    if (body.status !== undefined) tier.status = body.status

    const saved = await this.tierRepo.save(tier)
    await this.recordAudit(admin.id, 'membership_tier', `Updated tier "${saved.name}"`, { tierId: saved.id })

    return ApiResponse.success(this.serializeTier(saved), 'Tier updated', 200)
  }

  @Delete('tiers/:id')
  @ApiOperation({ summary: 'Delete a membership tier (Admin)' })
  async deleteTier(@CurrentUser() admin: UserResponseDto, @Param('id', ParseUUIDPipe) id: string) {
    const tier = await this.tierRepo.findOne({ where: { id } })
    if (!tier) throw new NotFoundException('Tier not found')

    await this.tierRepo.remove(tier)
    await this.recordAudit(admin.id, 'membership_tier', `Deleted tier "${tier.name}"`, { tierId: id })

    return ApiResponse.success({ success: true, message: 'Tier deleted' }, 'Tier deleted', 200)
  }

  // ── Progression Rules & Promotion ──────────────────────────────────────────

  @Get('progression-rules')
  @ApiOperation({ summary: 'List consumer tier progression rules (Admin)' })
  async listProgressionRules() {
    if (!this.progressionRuleRepo) {
      return ApiResponse.success([], 'Progression rules retrieved', 200)
    }
    const rules = await this.progressionRuleRepo.find({
      relations: { sourceTier: true, targetTier: true },
      order: { threshold: 'ASC', createdAt: 'ASC' },
    })
    return ApiResponse.success(rules.map((r) => this.serializeRule(r)), 'Progression rules retrieved', 200)
  }

  @Post('progression-rules')
  @ApiOperation({ summary: 'Create a consumer tier progression rule (Admin)' })
  async createProgressionRule(@CurrentUser() admin: UserResponseDto, @Body() body: CreateProgressionRuleDto) {
    if (!this.progressionRuleRepo) {
      throw new BadRequestException('Progression rules repository unavailable')
    }
    const targetTier = await this.tierRepo.findOne({ where: { id: body.target_tier_id } })
    if (!targetTier) throw new NotFoundException('Target tier not found')

    if (body.source_tier_id) {
      const sourceTier = await this.tierRepo.findOne({ where: { id: body.source_tier_id } })
      if (!sourceTier) throw new NotFoundException('Source tier not found')
    }

    const saved = await this.progressionRuleRepo.save(
      this.progressionRuleRepo.create({
        sourceTierId: body.source_tier_id ?? null,
        targetTierId: body.target_tier_id,
        metric: body.metric,
        threshold: body.threshold,
        autoUpgrade: body.auto_upgrade ?? true,
        isActive: body.is_active ?? true,
      }),
    )

    await this.recordAudit(admin.id, 'progression_rule', `Created progression rule (${saved.metric} >= ${saved.threshold})`, {
      ruleId: saved.id,
      targetTierId: saved.targetTierId,
    })

    const full = await this.progressionRuleRepo.findOne({
      where: { id: saved.id },
      relations: { sourceTier: true, targetTier: true },
    })
    return ApiResponse.success(this.serializeRule(full ?? saved), 'Progression rule created', 201)
  }

  @Patch('progression-rules/:id')
  @ApiOperation({ summary: 'Update a consumer tier progression rule (Admin)' })
  async updateProgressionRule(
    @CurrentUser() admin: UserResponseDto,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateProgressionRuleDto,
  ) {
    if (!this.progressionRuleRepo) {
      throw new BadRequestException('Progression rules repository unavailable')
    }
    const rule = await this.progressionRuleRepo.findOne({ where: { id } })
    if (!rule) throw new NotFoundException('Progression rule not found')

    if (body.source_tier_id !== undefined) {
      if (body.source_tier_id) {
        const src = await this.tierRepo.findOne({ where: { id: body.source_tier_id } })
        if (!src) throw new NotFoundException('Source tier not found')
      }
      rule.sourceTierId = body.source_tier_id
    }
    if (body.target_tier_id !== undefined) {
      const tgt = await this.tierRepo.findOne({ where: { id: body.target_tier_id } })
      if (!tgt) throw new NotFoundException('Target tier not found')
      rule.targetTierId = body.target_tier_id
    }
    if (body.metric !== undefined) rule.metric = body.metric
    if (body.threshold !== undefined) rule.threshold = body.threshold
    if (body.auto_upgrade !== undefined) rule.autoUpgrade = body.auto_upgrade
    if (body.is_active !== undefined) rule.isActive = body.is_active

    const saved = await this.progressionRuleRepo.save(rule)
    await this.recordAudit(admin.id, 'progression_rule', `Updated progression rule ${saved.id}`, { ruleId: saved.id })

    const full = await this.progressionRuleRepo.findOne({
      where: { id: saved.id },
      relations: { sourceTier: true, targetTier: true },
    })
    return ApiResponse.success(this.serializeRule(full ?? saved), 'Progression rule updated', 200)
  }

  @Delete('progression-rules/:id')
  @ApiOperation({ summary: 'Delete a progression rule (Admin)' })
  async deleteProgressionRule(@CurrentUser() admin: UserResponseDto, @Param('id', ParseUUIDPipe) id: string) {
    if (!this.progressionRuleRepo) {
      throw new BadRequestException('Progression rules repository unavailable')
    }
    const rule = await this.progressionRuleRepo.findOne({ where: { id } })
    if (!rule) throw new NotFoundException('Progression rule not found')

    await this.progressionRuleRepo.remove(rule)
    await this.recordAudit(admin.id, 'progression_rule', `Deleted progression rule ${id}`, { ruleId: id })

    return ApiResponse.message('Progression rule deleted', 200)
  }

  @Post('users/:userId/promote')
  @ApiOperation({ summary: 'Manually promote or assign a consumer membership tier (Admin)' })
  async promoteUser(
    @CurrentUser() admin: UserResponseDto,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: PromoteConsumerDto,
  ) {
    const user = await this.userRepo.findOne({ where: { id: userId } })
    if (!user) throw new NotFoundException('User not found')

    const targetTier = await this.tierRepo.findOne({ where: { id: body.target_tier_id } })
    if (!targetTier) throw new NotFoundException('Target membership tier not found')

    if (!this.dataSource) {
      throw new BadRequestException('Database transaction context unavailable')
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const active = await manager.findOne(Membership, {
        where: { userId, status: 'active' },
        order: { startedAt: 'DESC' },
      })

      const fromTierId = active?.membershipTierId ?? null
      let savedMembership: Membership

      if (active) {
        active.membershipTierId = targetTier.id
        savedMembership = await manager.save(active)
      } else {
        savedMembership = await manager.save(
          manager.create(Membership, {
            userId,
            membershipTierId: targetTier.id,
            status: 'active',
            startedAt: new Date(),
          }),
        )
      }

      user.mcomMembershipLevel = targetTier.name
      user.mcomMembershipStatus = 'active'
      await manager.save(user)

      const event = await manager.save(
        manager.create(ConsumerProgressionEvent, {
          userId,
          fromTierId,
          toTierId: targetTier.id,
          method: 'admin',
          reason: body.reason ?? `Promoted to ${targetTier.name} by admin`,
          approvedByUserId: admin.id,
        }),
      )

      const fallbackBiz = await manager.getRepository(Business).findOne({
        where: {},
        order: { createdAt: 'ASC' },
        select: ['id'],
      })
      if (fallbackBiz) {
        await manager.save(
          manager.create(ActivityLog, {
            businessId: fallbackBiz.id,
            userId: admin.id,
            type: 'membership',
            title: `Promoted user ${user.email} to ${targetTier.name}`,
            description: body.reason ?? null,
            metadata: { targetUserId: userId, fromTierId, toTierId: targetTier.id },
          }),
        )
      }

      return { membership: savedMembership, event }
    })

    return ApiResponse.success(
      {
        user_id: userId,
        membership_id: result.membership.id,
        tier: this.serializeTier(targetTier),
        progression_event_id: result.event.id,
      },
      `User promoted to ${targetTier.name}`,
      200,
    )
  }

  // ── Benefits ───────────────────────────────────────────────────────────────

  @Get('benefits')
  @ApiOperation({ summary: 'List all benefits' })
  async listBenefits() {
    const benefits = await this.benefitRepo.find({ order: { createdAt: 'ASC' } })

    const data = benefits.map((b) => ({
      id: b.id,
      name: b.name,
      description: b.description,
      benefit_type: b.benefitType,
      status: b.status,
      created_at: b.createdAt,
      updated_at: b.updatedAt,
    }))

    return ApiResponse.success(data, 'Benefits retrieved', 200)
  }

  @Post('benefits')
  @ApiOperation({ summary: 'Create a benefit' })
  @ApiBody({ type: CreateBenefitBodyDto })
  async createBenefit(@Body() body: CreateBenefitBodyDto) {
    const benefit = this.benefitRepo.create({
      name: body.name,
      description: body.description ?? null,
      benefitType: body.benefit_type ?? 'perk',
    })

    const saved = await this.benefitRepo.save(benefit)

    return ApiResponse.success(
      {
        id: saved.id,
        name: saved.name,
        description: saved.description,
        benefit_type: saved.benefitType,
        status: saved.status,
        created_at: saved.createdAt,
        updated_at: saved.updatedAt,
      },
      'Benefit created',
      201,
    )
  }

  @Patch('benefits/:id')
  @ApiOperation({ summary: 'Update a benefit' })
  async updateBenefit(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateBenefitBodyDto) {
    const benefit = await this.benefitRepo.findOne({ where: { id } })
    if (!benefit) throw new NotFoundException('Benefit not found')

    if (body.name !== undefined) benefit.name = body.name
    if (body.description !== undefined) benefit.description = body.description ?? null
    if (body.benefit_type !== undefined) benefit.benefitType = body.benefit_type

    const saved = await this.benefitRepo.save(benefit)

    return ApiResponse.success(
      {
        id: saved.id,
        name: saved.name,
        description: saved.description,
        benefit_type: saved.benefitType,
        status: saved.status,
        created_at: saved.createdAt,
        updated_at: saved.updatedAt,
      },
      'Benefit updated',
      200,
    )
  }

  @Delete('benefits/:id')
  @ApiOperation({ summary: 'Delete a benefit' })
  async deleteBenefit(@Param('id', ParseUUIDPipe) id: string) {
    const benefit = await this.benefitRepo.findOne({ where: { id } })
    if (!benefit) throw new NotFoundException('Benefit not found')

    await this.benefitRepo.remove(benefit)

    return ApiResponse.success({ success: true, message: 'Benefit deleted' }, 'Benefit deleted', 200)
  }

  // ── Membership Status & Delete (param routes after literals) ───────────────

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update membership status' })
  async updateMembershipStatus(
    @CurrentUser() admin: UserResponseDto,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateMembershipStatusBodyDto,
  ) {
    const membership = await this.membershipRepo.findOne({
      where: { id },
      relations: ['user', 'tier'],
    })
    if (!membership) throw new NotFoundException('Membership not found')

    membership.status = body.status
    await this.membershipRepo.save(membership)
    await this.recordAudit(admin.id, 'membership', `Updated membership ${id} status to ${body.status}`, {
      membershipId: id,
      status: body.status,
    })

    const data = {
      id: membership.id,
      user_id: membership.userId,
      user: membership.user
        ? {
            id: membership.user.id,
            email: membership.user.email,
            first_name: membership.user.firstName ?? null,
            last_name: membership.user.lastName ?? null,
          }
        : null,
      tier_id: membership.membershipTierId,
      tier: membership.tier ? this.serializeTier(membership.tier) : null,
      status: membership.status,
      started_at: membership.startedAt,
      expires_at: membership.expiresAt,
      created_at: membership.createdAt,
      updated_at: membership.updatedAt,
    }

    return ApiResponse.success(data, 'Membership status updated', 200)
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a membership' })
  async deleteMembership(@CurrentUser() admin: UserResponseDto, @Param('id', ParseUUIDPipe) id: string) {
    const membership = await this.membershipRepo.findOne({ where: { id } })
    if (!membership) throw new NotFoundException('Membership not found')

    await this.membershipRepo.remove(membership)
    await this.recordAudit(admin.id, 'membership', `Deleted membership ${id}`, { membershipId: id })

    return ApiResponse.success({ success: true, message: 'Membership deleted' }, 'Membership deleted', 200)
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private serializeTier(tier: MembershipTier) {
    return {
      id: tier.id,
      name: tier.name,
      slug: tier.slug ?? null,
      group_key: tier.groupKey ?? null,
      variant: tier.variant ?? 'standard',
      description: tier.description,
      discount_type: tier.discountType,
      discount_value: tier.discountValue,
      sort_order: tier.sortOrder,
      display_order: tier.displayOrder ?? tier.sortOrder,
      is_active: tier.isActive !== false,
      family_card_limit: tier.familyCardLimit ?? 0,
      friend_card_limit: tier.friendCardLimit ?? 0,
      e_card_allowed: tier.eCardAllowed !== false,
      max_e_cards: tier.maxECards ?? 5,
      e_card_max_value: tier.eCardMaxValue !== null && tier.eCardMaxValue !== undefined ? Number(tier.eCardMaxValue) : null,
      permissions_json: tier.permissionsJson ?? {},
      status: tier.status,
      created_at: tier.createdAt,
      updated_at: tier.updatedAt,
    }
  }

  private serializeRule(rule: ProgressionRule) {
    return {
      id: rule.id,
      source_tier_id: rule.sourceTierId,
      source_tier: rule.sourceTier ? { id: rule.sourceTier.id, name: rule.sourceTier.name } : null,
      target_tier_id: rule.targetTierId,
      target_tier: rule.targetTier ? { id: rule.targetTier.id, name: rule.targetTier.name } : null,
      metric: rule.metric,
      threshold: rule.threshold,
      auto_upgrade: rule.autoUpgrade,
      is_active: rule.isActive,
      created_at: rule.createdAt,
      updated_at: rule.updatedAt,
    }
  }

  private async recordAudit(userId: string, type: string, title: string, metadata?: Record<string, unknown>) {
    await this.activityService?.logAdminAction({
      userId,
      type,
      title,
      metadata: metadata ?? null,
    })
  }
}
