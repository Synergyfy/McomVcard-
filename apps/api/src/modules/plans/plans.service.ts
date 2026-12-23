import { Injectable, NotFoundException, BadRequestException, ForbiddenException, Optional } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'
import {
  Plan,
  PlanAudience,
  PlanFeature,
  PlanRule,
  PlanTierPricingMap,
  PlanVariants,
} from './entities/plan.entity'
import {
  defaultVariants,
  normalizeVariants,
  variantsFromLegacyTiers,
} from './plan-variants'
import { CreatePlanDto, UpdatePlanDto } from './dto/plan.dto'
import { PlanResponseDto } from './dto/plan-response.dto'
import { PLAN_ORDER_MODES, PlanOrderMode } from './dto/plan-order.dto'
import { SettingsService } from '../settings/settings.service'

export type PlanLevel = string
export type { PlanAudience }
export type PlanAccessTier = 'Normal' | 'Pro' | 'Pro+'

const PLAN_AUDIENCES: PlanAudience[] = ['business', 'consumer']
export const PLAN_ORDER_SETTING_KEY = 'plans_order_mode'

@Injectable()
export class PlansService {
  constructor(
    @InjectRepository(Plan)
    private readonly planRepository: Repository<Plan>,
    @Optional()
    private readonly settingsService?: SettingsService,
  ) {}

  async create(dto: CreatePlanDto): Promise<PlanResponseDto> {
    const name = dto.name?.trim()
    if (!name) {
      throw new BadRequestException('Plan name is required')
    }
    if (!PLAN_AUDIENCES.includes(dto.audience)) {
      throw new BadRequestException(`Invalid audience. Must be one of: ${PLAN_AUDIENCES.join(', ')}`)
    }

    // Plans are identified by their free-form name. Duplicates are rejected on
    // name only; the legacy `level` label is optional metadata.
    const existing = await this.planRepository.findOne({ where: { name } })
    if (existing) {
      throw new BadRequestException(`Plan with name "${name}" already exists`)
    }

    if (dto.audience === 'consumer' && dto.isPurchasableByConsumer === true) {
      throw new BadRequestException('Consumer plans cannot be directly purchased')
    }

    const variants = this.resolveVariantsForCreate(dto)
    const description = dto.description ?? dto.tagline ?? ''

    const plan = this.planRepository.create({
      level: dto.level?.trim() || null,
      audience: dto.audience,
      name,
      tagline: description,
      popular: dto.popular ?? false,
      sortOrder: dto.sortOrder ?? 0,
      features: (dto.features ?? []) as PlanFeature[],
      rules: (dto.rules ?? []) as PlanRule[],
      tiers: (dto.tiers ?? null) as PlanTierPricingMap | null,
      variants,
      sections: dto.sections ?? null,
      annualDiscount: dto.annualDiscount ?? null,
      currency: dto.currency ?? 'GBP',
      status: dto.status ?? 'active',
      type: dto.type ?? 'STANDARD',
      seasonId: dto.seasonId ?? null,
      configuration: dto.configuration ?? null,
      isDefault: dto.isDefault ?? false,
      isPurchasableByConsumer: dto.audience === 'consumer' ? false : (dto.isPurchasableByConsumer ?? false),
      displayOrder: dto.displayOrder ?? dto.sortOrder ?? 0,
      audienceRules: dto.audienceRules ?? {},
      stripeMonthlyPriceId: dto.stripeMonthlyPriceId ?? null,
      stripeQuarterlyPriceId: dto.stripeQuarterlyPriceId ?? null,
      stripeAnnualPriceId: dto.stripeAnnualPriceId ?? null,
      paypalMonthlyPlanId: dto.paypalMonthlyPlanId ?? null,
      paypalQuarterlyPlanId: dto.paypalQuarterlyPlanId ?? null,
      paypalAnnualPlanId: dto.paypalAnnualPlanId ?? null,
    })

    const saved = await this.planRepository.save(plan)
    return PlanResponseDto.fromEntity(saved)
  }

  async findAll(audience?: PlanAudience): Promise<PlanResponseDto[]> {
    const where = audience ? { audience } : {}
    const plans = await this.planRepository.find({
      where,
      order: { audience: 'ASC', sortOrder: 'ASC', createdAt: 'ASC' },
    })
    const dtos = plans.map(PlanResponseDto.fromEntity)
    const mode = await this.getOrderMode()
    return this.sortPlans(dtos, mode)
  }

  async getOrderMode(): Promise<PlanOrderMode> {
    const raw = await this.settingsService?.get(PLAN_ORDER_SETTING_KEY)
    return PLAN_ORDER_MODES.includes(raw as PlanOrderMode) ? (raw as PlanOrderMode) : 'custom'
  }

  async setOrderMode(mode: PlanOrderMode): Promise<PlanOrderMode> {
    if (!PLAN_ORDER_MODES.includes(mode)) {
      throw new BadRequestException(`Invalid plan order mode. Must be one of: ${PLAN_ORDER_MODES.join(', ')}`)
    }
    await this.settingsService?.set(PLAN_ORDER_SETTING_KEY, mode, 'plans')
    return mode
  }

  /**
   * Persist a manual plan order and switch the global order mode to custom so
   * every plan fetch in MCOM VCard uses this sequence.
   */
  async reorder(planIds: string[]): Promise<void> {
    const ids = [...new Set((planIds ?? []).map((id) => String(id).trim()).filter(Boolean))]
    if (ids.length === 0) {
      throw new BadRequestException('At least one plan ID is required')
    }

    const found = await this.planRepository.find({ where: { id: In(ids) } })
    const byId = new Map(found.map((plan) => [plan.id, plan]))
    const plans = ids.map((id, index) => {
      const plan = byId.get(id)
      if (!plan) throw new NotFoundException(`Plan not found: ${id}`)
      plan.sortOrder = index
      plan.displayOrder = index
      return plan
    })

    await this.planRepository.save(plans)
    await this.setOrderMode('custom')
  }

  private sortPlans(plans: PlanResponseDto[], mode: PlanOrderMode): PlanResponseDto[] {
    const time = (value: Date | string | null | undefined): number => {
      if (!value) return 0
      const ms = new Date(value).getTime()
      return Number.isFinite(ms) ? ms : 0
    }
    const standardPrice = (plan: PlanResponseDto): number => {
      const variant = (plan.variants ?? []).find((v) => v.key === 'standard')
      return Number(variant?.price ?? 0)
    }

    if (mode === 'price_asc') {
      return [...plans].sort(
        (a, b) =>
          standardPrice(a) - standardPrice(b) ||
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
          time(a.createdAt) - time(b.createdAt),
      )
    }
    if (mode === 'created_at') {
      return [...plans].sort((a, b) => time(b.createdAt) - time(a.createdAt))
    }
    if (mode === 'updated_at') {
      return [...plans].sort((a, b) => time(b.updatedAt) - time(a.updatedAt))
    }
    // custom: sortOrder is the admin-defined rank. The repository query order
    // above is stable, so ties keep the existing audience/created ordering.
    return [...plans].sort(
      (a, b) =>
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
        (a.displayOrder ?? 0) - (b.displayOrder ?? 0),
    )
  }

  async findOne(id: string): Promise<PlanResponseDto> {
    const plan = await this.planRepository.findOne({ where: { id } })
    if (!plan) {
      throw new NotFoundException('Plan not found')
    }
    return PlanResponseDto.fromEntity(plan)
  }

  async findByLevelAndAudience(level: PlanLevel, audience: PlanAudience): Promise<PlanResponseDto> {
    const plan = await this.planRepository.findOne({
      where: { level, audience },
      order: { sortOrder: 'ASC' },
    })
    if (!plan) {
      throw new NotFoundException(`Plan with level ${level} and audience ${audience} not found`)
    }
    return PlanResponseDto.fromEntity(plan)
  }

  async update(id: string, dto: UpdatePlanDto): Promise<PlanResponseDto> {
    const plan = await this.planRepository.findOne({ where: { id } })
    if (!plan) {
      throw new NotFoundException('Plan not found')
    }

    if (dto.name !== undefined) {
      const name = dto.name.trim()
      if (!name) throw new BadRequestException('Plan name cannot be empty')
      if (name !== plan.name) {
        const duplicate = await this.planRepository.findOne({ where: { name } })
        if (duplicate) throw new BadRequestException(`Plan with name "${name}" already exists`)
      }
      plan.name = name
    }
    if (dto.description !== undefined) plan.tagline = dto.description
    else if (dto.tagline !== undefined) plan.tagline = dto.tagline
    if (dto.level !== undefined) plan.level = dto.level?.trim() || null
    if (dto.popular !== undefined) plan.popular = dto.popular
    if (dto.sortOrder !== undefined) plan.sortOrder = dto.sortOrder
    if (dto.features !== undefined) plan.features = dto.features as PlanFeature[]
    if (dto.rules !== undefined) plan.rules = dto.rules as PlanRule[]
    if (dto.tiers !== undefined) plan.tiers = dto.tiers as PlanTierPricingMap
    if (dto.variants !== undefined) {
      plan.variants = normalizeVariants(dto.variants as any)
    } else if (dto.tiers !== undefined) {
      // Legacy client updated the pricing matrix — mirror it into variants.
      plan.variants = variantsFromLegacyTiers(
        dto.tiers as PlanTierPricingMap,
        { quarterly: dto.stripeQuarterlyPriceId, annual: dto.stripeAnnualPriceId },
        { quarterly: dto.paypalQuarterlyPlanId, annual: dto.paypalAnnualPlanId },
      )
    }
    if (dto.sections !== undefined) plan.sections = dto.sections
    if (dto.annualDiscount !== undefined) plan.annualDiscount = dto.annualDiscount
    if (dto.currency !== undefined) plan.currency = dto.currency
    if (dto.status !== undefined) plan.status = dto.status
    if (dto.type !== undefined) plan.type = dto.type
    if (dto.seasonId !== undefined) plan.seasonId = dto.seasonId ?? null
    if (dto.configuration !== undefined) plan.configuration = dto.configuration
    if (dto.isDefault !== undefined) plan.isDefault = dto.isDefault
    if (dto.isPurchasableByConsumer !== undefined) {
      if (plan.audience === 'consumer' && dto.isPurchasableByConsumer === true) {
        throw new BadRequestException('Consumer plans cannot be directly purchased')
      }
      plan.isPurchasableByConsumer = plan.audience === 'consumer' ? false : dto.isPurchasableByConsumer
    }
    if (dto.displayOrder !== undefined) plan.displayOrder = dto.displayOrder
    if (dto.audienceRules !== undefined) plan.audienceRules = dto.audienceRules
    if (dto.stripeMonthlyPriceId !== undefined) plan.stripeMonthlyPriceId = dto.stripeMonthlyPriceId ?? null
    if (dto.stripeQuarterlyPriceId !== undefined) plan.stripeQuarterlyPriceId = dto.stripeQuarterlyPriceId ?? null
    if (dto.stripeAnnualPriceId !== undefined) plan.stripeAnnualPriceId = dto.stripeAnnualPriceId ?? null
    if (dto.paypalMonthlyPlanId !== undefined) plan.paypalMonthlyPlanId = dto.paypalMonthlyPlanId ?? null
    if (dto.paypalQuarterlyPlanId !== undefined) plan.paypalQuarterlyPlanId = dto.paypalQuarterlyPlanId ?? null
    if (dto.paypalAnnualPlanId !== undefined) plan.paypalAnnualPlanId = dto.paypalAnnualPlanId ?? null

    const saved = await this.planRepository.save(plan)
    return PlanResponseDto.fromEntity(saved)
  }

  async assertPurchasableByUser(planId: string, userRoles: string[] = []): Promise<PlanResponseDto> {
    const plan = await this.findOne(planId)
    const isCustomer = userRoles.some((r) => String(r).toUpperCase() === 'CUSTOMER')
    if (plan.audience === 'consumer' || (isCustomer && !plan.isPurchasableByConsumer)) {
      throw new ForbiddenException('Consumer plans cannot be purchased directly')
    }
    return plan
  }

  async remove(id: string): Promise<void> {
    const plan = await this.planRepository.findOne({ where: { id } })
    if (!plan) {
      throw new NotFoundException('Plan not found')
    }
    await this.planRepository.remove(plan)
  }

  /**
   * Seed one sample plan per audience. Each ships with the three fixed
   * variants (Standard 90d, Pro 180d, Pro+ 365d) priced at 0 for the admin to
   * configure.
   */
  async seedDefaults(): Promise<PlanResponseDto[]> {
    const results: PlanResponseDto[] = []

    const definitions: Array<{ audience: PlanAudience; name: string; description: string }> = [
      {
        audience: 'business',
        name: 'Business Membership',
        description: 'Configure what a business receives, then price the Standard, Pro and Pro+ variants.',
      },
      {
        audience: 'consumer',
        name: 'Consumer Membership',
        description: 'Configure what a consumer receives, then price the Standard, Pro and Pro+ variants.',
      },
    ]

    for (const definition of definitions) {
      const existing = await this.planRepository.findOne({
        where: { name: definition.name, audience: definition.audience },
      })
      if (existing) continue

      const plan = this.planRepository.create({
        level: null,
        audience: definition.audience,
        name: definition.name,
        tagline: definition.description,
        popular: false,
        sortOrder: 0,
        features: [],
        rules: [],
        tiers: null,
        variants: defaultVariants(),
        sections: null,
        annualDiscount: null,
        currency: 'GBP',
        status: 'active',
        type: 'STANDARD',
        seasonId: null,
        configuration: null,
        isDefault: false,
      })

      const saved = await this.planRepository.save(plan)
      results.push(PlanResponseDto.fromEntity(saved))
    }

    return results
  }

  private resolveVariantsForCreate(dto: CreatePlanDto): PlanVariants {
    if (dto.variants && dto.variants.length > 0) {
      return normalizeVariants(dto.variants as any)
    }
    if (dto.tiers) {
      return variantsFromLegacyTiers(
        dto.tiers as PlanTierPricingMap,
        { quarterly: dto.stripeQuarterlyPriceId, annual: dto.stripeAnnualPriceId },
        { quarterly: dto.paypalQuarterlyPlanId, annual: dto.paypalAnnualPlanId },
      )
    }
    return defaultVariants()
  }
}
