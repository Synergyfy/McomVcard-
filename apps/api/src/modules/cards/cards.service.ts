import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository, LessThanOrEqual, MoreThanOrEqual, ILike } from 'typeorm'
import * as bcrypt from 'bcryptjs'
import { randomBytes } from 'crypto'
import { BusinessesService } from '../businesses/businesses.service'
import { CapabilitiesService } from '../capabilities/capabilities.service'
import { Card, CardType, CardProduct, CardAudience } from './entities/card.entity'
import { CardProfile } from './entities/card-profile.entity'
import { CardCustomization } from './entities/card-customization.entity'
import { SocialLink } from './entities/social-link.entity'
import { CardAccess } from './entities/card-access.entity'
import { CardSection } from './entities/card-section.entity'
import { CardCentreControl } from './entities/card-centre-control.entity'
import { Template } from './entities/template.entity'
import { AnalyticsEvent } from '../analytics/entities/analytics-event.entity'
import { ActivityLog } from '../activity/entities/activity-log.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { MembershipBenefit } from '../memberships/entities/membership-benefit.entity'
import { Benefit } from '../memberships/entities/benefit.entity'
import { Season } from '../seasons/entities/season.entity'
import { Wallet } from '../finance/entities/wallet.entity'
import { RewardBalance } from '../finance/entities/reward-balance.entity'
import { CreateCardDto } from './dto/create-card.dto'
import { UpdateCardDto } from './dto/update-card.dto'
import { CreateCardProfileDto } from './dto/create-card-profile.dto'
import { UpdateCardProfileDto } from './dto/update-card-profile.dto'
import { CreateCardCustomizationDto } from './dto/create-card-customization.dto'
import { UpdateCardCustomizationDto } from './dto/update-card-customization.dto'
import { CreateSocialLinkDto } from './dto/create-social-link.dto'
import { UpdateSocialLinkDto } from './dto/update-social-link.dto'
import { CreateCardAccessDto } from './dto/create-card-access.dto'
import { UpdateCardAccessDto } from './dto/update-card-access.dto'
import { UpsertCardSectionDto } from './dto/upsert-card-section.dto'
import { UpsertCentreControlDto } from './dto/upsert-centre-controls.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import {
  CardResponseDto,
  CardProfileResponseDto,
  CardCustomizationResponseDto,
  SocialLinkResponseDto,
  CardAccessResponseDto,
  TemplateResponseDto,
} from './dto/card-response.dto'
import { CardSectionResponseDto } from './dto/card-section-response.dto'
import { CardCentreControlResponseDto } from './dto/card-centre-control-response.dto'
import { CardActivityResponseDto } from './dto/card-activity-response.dto'
import { buildPersonalizationContext, resolvePersonalizationDeep } from './personalization.util'

const CARD_RELATIONS = {
  profile: true,
  customization: true,
  socialLinks: true,
  access: true,
  sections: true,
  centreControls: true,
  template: { fields: true },
} as const

/* Relations needed to personalise an issued card. */
const RESOLVED_CARD_RELATIONS = {
  ...CARD_RELATIONS,
  owner: true,
  business: { locations: true, category: true },
} as const

@Injectable()
export class CardsService {
  constructor(
    @InjectRepository(Card) private cardsRepo: Repository<Card>,
    @InjectRepository(CardProfile) private profilesRepo: Repository<CardProfile>,
    @InjectRepository(CardCustomization) private customizationsRepo: Repository<CardCustomization>,
    @InjectRepository(SocialLink) private socialLinksRepo: Repository<SocialLink>,
    @InjectRepository(CardAccess) private accessRepo: Repository<CardAccess>,
    @InjectRepository(CardSection) private sectionsRepo: Repository<CardSection>,
    @InjectRepository(CardCentreControl) private centreControlsRepo: Repository<CardCentreControl>,
    @InjectRepository(Template) private templatesRepo: Repository<Template>,
    @InjectRepository(AnalyticsEvent) private analyticsRepo: Repository<AnalyticsEvent>,
    @InjectRepository(ActivityLog) private activityLogsRepo: Repository<ActivityLog>,
    @InjectRepository(Membership) private membershipsRepo: Repository<Membership>,
    @InjectRepository(MembershipTier) private tiersRepo: Repository<MembershipTier>,
    @InjectRepository(MembershipBenefit) private membershipBenefitsRepo: Repository<MembershipBenefit>,
    @InjectRepository(Benefit) private benefitsRepo: Repository<Benefit>,
    @InjectRepository(Season) private seasonsRepo: Repository<Season>,
    @InjectRepository(Wallet) private walletsRepo: Repository<Wallet>,
    @InjectRepository(RewardBalance) private rewardBalancesRepo: Repository<RewardBalance>,
    private readonly businessesService: BusinessesService,
    private readonly capabilities: CapabilitiesService,
  ) {}

  /**
   * Enforce the plan quota before a business card/VCard is created.
   * Consumer card types are not quota-bound here.
   */
  private async assertCardQuota(
    ownerId: string,
    type: CardType,
    businessId?: string | null,
  ): Promise<void> {
    if (type === CardType.BUSINESS_VCARD) {
      const used = await this.cardsRepo.count({
        where: { ownerId, type: CardType.BUSINESS_VCARD },
      })
      await this.capabilities.assertQuota(ownerId, 'maxVCards', used)
      return
    }

    if (type === CardType.BUSINESS_CARD) {
      const used = await this.cardsRepo.count({
        where: businessId
          ? { businessId, type: CardType.BUSINESS_CARD }
          : { ownerId, type: CardType.BUSINESS_CARD },
      })
      await this.capabilities.assertQuota(ownerId, 'maxBusinessCards', used)
    }
  }

  // --- Cards ---

  async create(ownerId: string, dto: CreateCardDto) {
    if (dto.template_id) await this.assertTemplateExists(dto.template_id)
    if (dto.business_id) await this.businessesService.findOwned(dto.business_id, ownerId)

    const type = dto.type ?? CardType.CONSUMER_VCARD
    const cardProduct = dto.card_product ?? CardProduct.VCARD
    const audience = dto.audience ?? CardAudience.CONSUMER

    this.validateCardTypeConsistency(type, cardProduct, audience)
    await this.assertCardQuota(ownerId, type, dto.business_id ?? null)

    if (type === CardType.CONSUMER_STORE_CARD && !dto.business_id) {
      throw new BadRequestException('Consumer store cards must be linked to a business')
    }

    const slug = await this.generateUniqueSlug(dto.slug)
    const saved = await this.cardsRepo.save(
      this.cardsRepo.create({
        ownerId,
        slug,
        type,
        cardProduct,
        audience,
        templateId: dto.template_id ?? null,
        businessId: dto.business_id ?? null,
        status: 'active',
      }),
    )

    return ApiResponse.success(CardResponseDto.fromEntity(await this.findOne(saved.id)), 'Card created', 201)
  }

  async findOne(id: string) {
    const card = await this.cardsRepo.findOne({ where: { id }, relations: { ...CARD_RELATIONS } })
    if (!card) throw new NotFoundException('Card not found')
    return card
  }

  async findOwned(id: string, ownerId: string) {
    const card = await this.findOne(id)
    if (card.ownerId !== ownerId) throw new ForbiddenException('You do not have access to this card')
    return card
  }

  async findBySlug(slug: string) {
    const card = await this.cardsRepo.findOne({ where: { slug }, relations: { ...CARD_RELATIONS } })
    if (!card) throw new NotFoundException('Card not found')
    return card
  }

  /* Resolve {placeholders} using the card owner, business, profile, card
     metadata and the active season. Used by public/private card endpoints
     so every issued card shows real recipient data. */
  private async resolveCardResponse(card: Card, message: string, includeContext = false) {
    const now = new Date()
    /* Prefer the season running today, otherwise the next upcoming one. */
    const season = (await this.seasonsRepo.createQueryBuilder('s')
      .where('s.starts_at <= :now', { now })
      .andWhere('s.ends_at >= :now', { now })
      .orderBy('s.starts_at', 'DESC')
      .getOne()) ?? (await this.seasonsRepo.createQueryBuilder('s')
      .where('s.starts_at > :now', { now })
      .orderBy('s.starts_at', 'ASC')
      .getOne())

    const context = buildPersonalizationContext(card, season)
    const dto = CardResponseDto.fromEntity(card)
    if (includeContext) dto.personalization = context
    const resolved = resolvePersonalizationDeep(dto, context)
    return ApiResponse.success(resolved, message, 200)
  }

  async findResolvedOne(id: string) {
    const card = await this.cardsRepo.findOne({ where: { id }, relations: { ...RESOLVED_CARD_RELATIONS } })
    if (!card) throw new NotFoundException('Card not found')
    return this.resolveCardResponse(card, 'Card retrieved', true)
  }

  async findResolvedBySlug(slug: string) {
    const card = await this.cardsRepo.findOne({ where: { slug }, relations: { ...RESOLVED_CARD_RELATIONS } })
    if (!card) throw new NotFoundException('Card not found')
    return this.resolveCardResponse(card, 'Card retrieved')
  }

  async findPublicTemplateByCode(code: string) {
    const template = await this.templatesRepo.findOne({
      where: { code },
      relations: { fields: true },
    })
    if (!template || template.status !== 'published') {
      throw new NotFoundException('Template not found')
    }
    return ApiResponse.success(TemplateResponseDto.fromEntity(template), 'Template retrieved', 200)
  }

  async listForOwner(ownerId: string) {
    const cards = await this.cardsRepo.find({ where: { ownerId }, order: { createdAt: 'DESC' } })
    return ApiResponse.success(cards.map(CardResponseDto.fromEntity), 'Cards retrieved', 200)
  }

  async listForBusiness(businessId: string, ownerId: string) {
    await this.businessesService.findOwned(businessId, ownerId)
    const cards = await this.cardsRepo.find({ where: { businessId }, order: { createdAt: 'DESC' }, relations: { ...CARD_RELATIONS } })
    return ApiResponse.success(cards.map(CardResponseDto.fromEntity), 'Business cards retrieved', 200)
  }

  async update(id: string, ownerId: string, dto: UpdateCardDto) {
    const existing = await this.findOwned(id, ownerId)
    if (dto.template_id) await this.assertTemplateExists(dto.template_id)
    if (dto.business_id) await this.businessesService.findOwned(dto.business_id, ownerId)

    const patch: Partial<Card> = {}
    if (dto.slug !== undefined) patch.slug = await this.generateUniqueSlug(dto.slug, id)
    if (dto.type !== undefined) patch.type = dto.type
    if (dto.template_id !== undefined) patch.templateId = dto.template_id
    if (dto.business_id !== undefined) patch.businessId = dto.business_id
    if (dto.name !== undefined) patch.name = dto.name
    if (dto.description !== undefined) patch.description = dto.description
    if (dto.category !== undefined) patch.category = dto.category
    if (dto.status !== undefined) patch.status = dto.status

    const finalType = patch.type ?? existing.type
    const finalProduct = dto.card_product ?? existing.cardProduct
    const finalAudience = dto.audience ?? existing.audience
    this.validateCardTypeConsistency(finalType, finalProduct, finalAudience)

    await this.cardsRepo.update({ id }, patch as any)
    return ApiResponse.success(CardResponseDto.fromEntity(await this.findOne(id)), 'Card updated', 200)
  }

  async remove(id: string, ownerId: string) {
    await this.findOwned(id, ownerId)
    await this.cardsRepo.delete({ id })
    return ApiResponse.message('Card deleted', 200)
  }

  // --- Template Claiming ---

  /* Materialise the builder payload into card sections. Newly stored
     templates carry full field values, list items, custom blocks and order;
     legacy platform templates fall back to their enabled-section map. */
  private templateSectionRows(template: Template) {
    const content = template.content as { sections?: Record<string, unknown>[] } | null
    const builderSections = Array.isArray(content?.sections) ? content.sections : []
    const rows = builderSections.length
      ? builderSections
          .filter(section => section.enabled !== false)
          .map((section, index) => ({
            schemaId: String(section.schemaId ?? section.id ?? ''),
            name: String(section.name ?? section.schemaId ?? section.id ?? 'Section'),
            locked: Boolean(section.locked),
            sortOrder: index,
            content: {
              values: (section.values as Record<string, unknown>) ?? {},
              items: (section.items as Record<string, unknown>) ?? {},
              blocks: Array.isArray(section.blocks) ? section.blocks : [],
              order: Array.isArray(section.order) ? section.order : [],
              centre: section.centre ?? null,
              face: section.face ?? null,
              layout: section.layout ?? null,
              fontSize: section.fontSize ?? null,
            },
          }))
      : Object.entries((template.sections ?? {}) as Record<string, boolean>)
          .filter(([, enabled]) => enabled)
          .map(([schemaId], index) => ({
            schemaId,
            name: schemaId.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
            locked: false,
            sortOrder: index,
            content: { values: {}, items: {}, blocks: [], order: [] },
          }))

    return rows.filter(row => !!row.schemaId)
  }

  private templateCentreRows(template: Template) {
    const content = template.content as { centres?: Record<string, unknown>[] } | null
    const centres = Array.isArray(content?.centres) ? content.centres : []
    if (centres.length === 0) {
      return ['share', 'exchange', 'redeem'].map(centreId => ({
        centreId,
        enabled: true,
        editAllowed: true,
        settings: {} as Record<string, unknown>,
      }))
    }
    return centres
      .filter(centre => !!centre.id)
      .map(centre => ({
        centreId: String(centre.id),
        enabled: centre.enabled !== false,
        editAllowed: centre.editAllowed !== false && centre.edit_allowed !== false,
        settings: centre,
      }))
  }

  async claimTemplate(
    ownerId: string,
    businessId: string,
    templateId: string,
    customSlug?: string,
    type: CardType = CardType.BUSINESS_VCARD,
  ) {
    await this.businessesService.findOwned(businessId, ownerId)
    await this.assertTemplateExists(templateId)

    const template = await this.templatesRepo.findOne({ where: { id: templateId }, relations: { fields: true } })
    if (!template) throw new NotFoundException('Template not found')
    if (template.status !== 'published') throw new BadRequestException('Template is not published')

    const cardType = type === CardType.BUSINESS_CARD ? CardType.BUSINESS_CARD : CardType.BUSINESS_VCARD
    const cardProduct = cardType === CardType.BUSINESS_CARD ? CardProduct.CARD : CardProduct.VCARD
    this.validateCardTypeConsistency(cardType, cardProduct, CardAudience.BUSINESS)
    await this.assertTemplateClaimable(ownerId, template, cardType)
    await this.assertCardQuota(ownerId, cardType, businessId)

    const slug = await this.generateUniqueSlug(customSlug ?? template.slug)

    const card = await this.cardsRepo.save(
      this.cardsRepo.create({
        ownerId,
        businessId,
        templateId,
        slug,
        type: cardType,
        cardProduct,
        audience: CardAudience.BUSINESS,
        name: template.name,
        category: template.category,
        status: 'active',
        assignedAt: new Date(),
      }),
    )

    // Increment template usage
    await this.templatesRepo.increment({ id: templateId }, 'usage', 1)

    // Materialise the template builder content onto the new card. Placeholders
    // remain as tokens and are resolved whenever the card is rendered.
    const sectionRows = this.templateSectionRows(template)
    if (sectionRows.length) {
      await this.sectionsRepo.save(
        sectionRows.map(row => this.sectionsRepo.create({
          cardId: card.id,
          schemaId: row.schemaId,
          name: row.name,
          locked: row.locked,
          enabled: true,
          sortOrder: row.sortOrder,
          content: row.content,
        })),
      )
    }

    // Create centre controls from the template's centre configuration.
    await this.centreControlsRepo.save(
      this.templateCentreRows(template).map(centre =>
        this.centreControlsRepo.create({
          cardId: card.id,
          centreId: centre.centreId,
          enabled: centre.enabled,
          editAllowed: centre.editAllowed,
          settings: centre.settings,
        }),
      ),
    )

    return ApiResponse.success(CardResponseDto.fromEntity(await this.findOne(card.id)), 'Template claimed', 201)
  }

  // --- Apply template to an existing card ---

  async applyTemplate(cardId: string, ownerId: string, templateId: string) {
    const card = await this.findOwned(cardId, ownerId)
    const template = await this.templatesRepo.findOne({ where: { id: templateId } })
    if (!template) throw new NotFoundException('Template not found')
    if (template.status !== 'published') throw new BadRequestException('Template is not published')

    await this.assertTemplateClaimable(ownerId, template, card.type)

    // Swap the linked template and mirror its identity onto the card.
    await this.cardsRepo.update({ id: cardId }, {
      templateId,
      name: template.name,
      category: template.category,
      lastAdminUpdate: new Date(),
    })

    const existing = await this.sectionsRepo.find({ where: { cardId } })
    const rows = this.templateSectionRows(template)
    const faceOf = (content: Record<string, unknown> | null | undefined) =>
      typeof content?.face === 'string' ? content.face : 'front'
    const enabledKeys = rows.map(row => `${row.schemaId}:${faceOf(row.content as Record<string, unknown>)}`)

    // Enable/upsert every section the template enables. Content the business
    // already saved is preserved; only empty sections inherit template content.
    for (const row of rows) {
      const rowFace = faceOf(row.content as Record<string, unknown>)
      const match = existing.find(s => s.schemaId === row.schemaId && faceOf(s.content as Record<string, unknown>) === rowFace)
      if (match) {
        const patch: Partial<CardSection> = { enabled: true, sortOrder: row.sortOrder, name: row.name }
        if (!match.content || Object.keys(match.content).length === 0) patch.content = row.content
        await this.sectionsRepo.update({ id: match.id }, patch as any)
      } else {
        await this.sectionsRepo.save(
          this.sectionsRepo.create({
            cardId,
            schemaId: row.schemaId,
            name: row.name,
            locked: row.locked,
            enabled: true,
            sortOrder: row.sortOrder,
            content: row.content,
          }),
        )
      }
    }

    // Sections that are no longer part of the template are disabled, not deleted,
    // so nothing the business typed is silently destroyed.
    for (const sec of existing) {
      const key = `${sec.schemaId}:${faceOf(sec.content as Record<string, unknown>)}`
      if (!enabledKeys.includes(key) && sec.enabled) {
        await this.sectionsRepo.update({ id: sec.id }, { enabled: false })
      }
    }

    // Ensure template centre controls exist and inherit their configuration.
    const controls = await this.centreControlsRepo.find({ where: { cardId } })
    const have = new Set(controls.map(c => c.centreId))
    const centreRows = this.templateCentreRows(template)
    for (const centre of centreRows) {
      if (!have.has(centre.centreId)) {
        await this.centreControlsRepo.save(
          this.centreControlsRepo.create({
            cardId,
            centreId: centre.centreId,
            enabled: centre.enabled,
            editAllowed: centre.editAllowed,
            settings: centre.settings,
          }),
        )
      }
    }

    return ApiResponse.success(CardResponseDto.fromEntity(await this.findOne(cardId)), 'Template applied', 200)
  }

  /**
   * Push a published template update to every card linked to it.
   *
   * Admin-managed structure (name, order, lock state, new fields/items) is
   * refreshed, while values the business already saved win. This keeps an
   * Admin design change visible without wiping approved content.
   */
  async refreshCardsForTemplate(templateId: string): Promise<{ updated: number }> {
    const template = await this.templatesRepo.findOne({ where: { id: templateId } })
    if (!template || template.status !== 'published') return { updated: 0 }

    const cards = await this.cardsRepo.find({ where: { templateId } })
    if (cards.length === 0) return { updated: 0 }

    const rows = this.templateSectionRows(template)
    const faceOf = (content: Record<string, unknown> | null | undefined) =>
      typeof content?.face === 'string' ? content.face : 'front'
    const enabledKeys = rows.map(row => `${row.schemaId}:${faceOf(row.content as Record<string, unknown>)}`)

    for (const card of cards) {
      const existing = await this.sectionsRepo.find({ where: { cardId: card.id } })

      for (const row of rows) {
        const rowFace = faceOf(row.content as Record<string, unknown>)
        const match = existing.find(s => s.schemaId === row.schemaId && faceOf(s.content as Record<string, unknown>) === rowFace)
        const templateContent = (row.content ?? {}) as Record<string, unknown>
        const templateValues = (templateContent.values ?? {}) as Record<string, unknown>
        const templateItems = (templateContent.items ?? {}) as Record<string, unknown>

        if (match) {
          const current = (match.content ?? {}) as Record<string, unknown>
          const currentValues = (current.values ?? current) as Record<string, unknown>
          const currentItems = (current.items ?? {}) as Record<string, unknown>
          await this.sectionsRepo.update({ id: match.id }, {
            name: row.name,
            locked: row.locked,
            sortOrder: row.sortOrder,
            enabled: true,
            content: {
              ...templateContent,
              ...current,
              values: { ...templateValues, ...currentValues },
              items: { ...templateItems, ...currentItems },
              face: rowFace,
            },
          } as any)
        } else {
          await this.sectionsRepo.save(
            this.sectionsRepo.create({
              cardId: card.id,
              schemaId: row.schemaId,
              name: row.name,
              locked: row.locked,
              enabled: true,
              sortOrder: row.sortOrder,
              content: row.content,
            }),
          )
        }
      }

      for (const section of existing) {
        const key = `${section.schemaId}:${faceOf(section.content as Record<string, unknown>)}`
        if (!enabledKeys.includes(key) && section.enabled) {
          await this.sectionsRepo.update({ id: section.id }, { enabled: false })
        }
      }

      await this.cardsRepo.update({ id: card.id }, { lastAdminUpdate: new Date() })
    }

    return { updated: cards.length }
  }

  // --- Duplicate a card ---

  async duplicate(cardId: string, ownerId: string) {
    await this.findOwned(cardId, ownerId)
    const source = await this.findOne(cardId)
    await this.assertCardQuota(ownerId, source.type, source.businessId)

    const slug = await this.generateUniqueSlug(`${source.slug}-copy`)
    const copyName = `${source.name ?? 'Card'} (Copy)`.slice(0, 200)

    const copy = await this.cardsRepo.save(
      this.cardsRepo.create({
        ownerId: source.ownerId,
        businessId: source.businessId,
        templateId: source.templateId,
        type: source.type,
        slug,
        status: 'active',
        name: copyName,
        description: source.description,
        category: source.category,
        urlSlug: null,
        assignedAt: new Date(),
        lastAdminUpdate: null,
        views: 0,
        scans: 0,
        shares: 0,
      }),
    )

    // Copy sections and centre controls. Access settings, profile,
    // customization and social links are intentionally NOT copied —
    // they are identity-specific to the original card.
    const sections = await this.sectionsRepo.find({ where: { cardId } })
    if (sections.length) {
      await this.sectionsRepo.save(
        sections.map(s =>
          this.sectionsRepo.create({
            cardId: copy.id,
            schemaId: s.schemaId,
            name: s.name,
            locked: s.locked,
            enabled: s.enabled,
            sortOrder: s.sortOrder,
            content: s.content,
          }),
        ),
      )
    }

    const controls = await this.centreControlsRepo.find({ where: { cardId } })
    if (controls.length) {
      await this.centreControlsRepo.save(
        controls.map(c =>
          this.centreControlsRepo.create({
            cardId: copy.id,
            centreId: c.centreId,
            enabled: c.enabled,
            editAllowed: c.editAllowed,
            settings: c.settings,
          }),
        ),
      )
    }

    return ApiResponse.success(CardResponseDto.fromEntity(await this.findOne(copy.id)), 'Card duplicated', 201)
  }

  // --- Card Stats ---

  async getCardStats(cardId: string) {
    const card = await this.findOne(cardId)

    const result = await this.analyticsRepo
      .createQueryBuilder('e')
      .select('e.event_type', 'eventType')
      .addSelect('COUNT(*)', 'count')
      .where('e.card_id = :cardId', { cardId })
      .groupBy('e.event_type')
      .getRawMany()

    const stats: Record<string, number> = {}
    for (const row of result) {
      stats[row.eventType] = Number(row.count)
    }

    return ApiResponse.success({
      card_id: cardId,
      views: card.views ?? 0,
      scans: card.scans ?? 0,
      shares: card.shares ?? 0,
      events: stats,
    }, 'Card stats retrieved', 200)
  }

  async incrementCardStat(cardId: string, stat: 'views' | 'scans' | 'shares') {
    await this.cardsRepo.increment({ id: cardId }, stat, 1)
  }

  async trackPublicEvent(slug: string, event: 'view' | 'scan' | 'share') {
    const card = await this.cardsRepo.findOne({ where: { slug } })
    if (!card) throw new NotFoundException('Card not found')

    const stat = event === 'view' ? 'views' : event === 'scan' ? 'scans' : 'shares'
    await this.incrementCardStat(card.id, stat)

    if (card.businessId) {
      await this.analyticsRepo.save(
        this.analyticsRepo.create({
          businessId: card.businessId,
          eventType: `card_${event}`,
          cardId: card.id,
          metadata: null,
        }),
      )
    }

    return ApiResponse.success({ slug, event, tracked: true }, 'Event tracked', 200)
  }

  // --- Profiles ---

  async createProfile(cardId: string, ownerId: string, dto: CreateCardProfileDto) {
    await this.findOwned(cardId, ownerId)
    const existing = await this.profilesRepo.findOneBy({ cardId })
    if (existing) throw new BadRequestException('Card profile already exists for this card')

    const saved = await this.profilesRepo.save(
      this.profilesRepo.create({
        cardId,
        displayName: dto.display_name,
        bio: dto.bio ?? null,
        jobTitle: dto.job_title ?? null,
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        avatar: dto.avatar ?? null,
        coverImage: dto.cover_image ?? null,
        location: dto.location ?? null,
        website: dto.website ?? null,
      }),
    )
    return ApiResponse.success(CardProfileResponseDto.fromEntity(saved), 'Card profile created', 201)
  }

  async getProfile(cardId: string) {
    const profile = await this.profilesRepo.findOne({ where: { cardId } })
    if (!profile) throw new NotFoundException('Card profile not found')
    return ApiResponse.success(CardProfileResponseDto.fromEntity(profile), 'Card profile retrieved', 200)
  }

  async updateProfileByProfile(profileId: string, ownerId: string, dto: UpdateCardProfileDto) {
    const profile = await this.findOwnedProfile(profileId, ownerId)
    const patch: Partial<CardProfile> = {}
    if (dto.display_name !== undefined) patch.displayName = dto.display_name
    if (dto.bio !== undefined) patch.bio = dto.bio
    if (dto.job_title !== undefined) patch.jobTitle = dto.job_title
    if (dto.email !== undefined) patch.email = dto.email
    if (dto.phone !== undefined) patch.phone = dto.phone
    if (dto.avatar !== undefined) patch.avatar = dto.avatar
    if (dto.cover_image !== undefined) patch.coverImage = dto.cover_image
    if (dto.location !== undefined) patch.location = dto.location
    if (dto.website !== undefined) patch.website = dto.website
    await this.profilesRepo.update({ id: profileId }, patch as any)
    const updated = await this.profilesRepo.findOneBy({ id: profileId })
    if (!updated) throw new NotFoundException('Card profile not found')
    return ApiResponse.success(CardProfileResponseDto.fromEntity(updated), 'Card profile updated', 200)
  }

  async removeProfileByProfile(profileId: string, ownerId: string) {
    await this.findOwnedProfile(profileId, ownerId)
    await this.profilesRepo.delete({ id: profileId })
    return ApiResponse.message('Card profile deleted', 200)
  }

  // --- Customizations ---

  async createCustomization(cardId: string, ownerId: string, dto: CreateCardCustomizationDto) {
    await this.findOwned(cardId, ownerId)
    const existing = await this.customizationsRepo.findOneBy({ cardId })
    if (existing) throw new BadRequestException('Card customization already exists for this card')

    const saved = await this.customizationsRepo.save(
      this.customizationsRepo.create({
        cardId,
        logo: dto.logo ?? null,
        heroImage: dto.hero_image ?? null,
        primaryColor: dto.primary_color ?? null,
        secondaryColor: dto.secondary_color ?? null,
        font: dto.font ?? null,
        layout: dto.layout ?? null,
        configuration: dto.configuration ?? null,
      }),
    )
    return ApiResponse.success(CardCustomizationResponseDto.fromEntity(saved), 'Card customization created', 201)
  }

  async getCustomization(cardId: string) {
    const customization = await this.customizationsRepo.findOne({ where: { cardId } })
    if (!customization) throw new NotFoundException('Card customization not found')
    return ApiResponse.success(CardCustomizationResponseDto.fromEntity(customization), 'Card customization retrieved', 200)
  }

  async updateCustomizationByCustomization(customizationId: string, ownerId: string, dto: UpdateCardCustomizationDto) {
    await this.findOwnedCustomization(customizationId, ownerId)
    const patch: Partial<CardCustomization> = {}
    if (dto.logo !== undefined) patch.logo = dto.logo
    if (dto.hero_image !== undefined) patch.heroImage = dto.hero_image
    if (dto.primary_color !== undefined) patch.primaryColor = dto.primary_color
    if (dto.secondary_color !== undefined) patch.secondaryColor = dto.secondary_color
    if (dto.font !== undefined) patch.font = dto.font
    if (dto.layout !== undefined) patch.layout = dto.layout
    if (dto.configuration !== undefined) patch.configuration = dto.configuration
    await this.customizationsRepo.update({ id: customizationId }, patch as any)
    const updated = await this.customizationsRepo.findOneBy({ id: customizationId })
    if (!updated) throw new NotFoundException('Card customization not found')
    return ApiResponse.success(CardCustomizationResponseDto.fromEntity(updated), 'Card customization updated', 200)
  }

  async updateCustomizationByCardId(cardId: string, ownerId: string, dto: UpdateCardCustomizationDto) {
    await this.findOwned(cardId, ownerId)
    const customization = await this.customizationsRepo.findOne({ where: { cardId } })
    if (!customization) throw new NotFoundException('Card customization not found')
    return this.updateCustomizationByCustomization(customization.id, ownerId, dto)
  }

  async removeCustomizationByCustomization(customizationId: string, ownerId: string) {
    await this.findOwnedCustomization(customizationId, ownerId)
    await this.customizationsRepo.delete({ id: customizationId })
    return ApiResponse.message('Card customization deleted', 200)
  }

  // --- Social links ---

  async createSocialLink(cardId: string, ownerId: string, dto: CreateSocialLinkDto) {
    await this.findOwned(cardId, ownerId)
    const saved = await this.socialLinksRepo.save(
      this.socialLinksRepo.create({
        cardId,
        platform: dto.platform,
        url: dto.url,
        displayOrder: dto.display_order ?? 0,
        isActive: dto.is_active ?? true,
      }),
    )
    return ApiResponse.success(SocialLinkResponseDto.fromEntity(saved), 'Social link created', 201)
  }

  async listSocialLinks(cardId: string) {
    const links = await this.socialLinksRepo.find({ where: { cardId }, order: { displayOrder: 'ASC' } })
    return ApiResponse.success(links.map(SocialLinkResponseDto.fromEntity), 'Social links retrieved', 200)
  }

  async updateSocialLinkByLink(linkId: string, ownerId: string, dto: UpdateSocialLinkDto) {
    await this.findOwnedSocialLink(linkId, ownerId)
    const patch: Partial<SocialLink> = {}
    if (dto.platform !== undefined) patch.platform = dto.platform
    if (dto.url !== undefined) patch.url = dto.url
    if (dto.display_order !== undefined) patch.displayOrder = dto.display_order
    if (dto.is_active !== undefined) patch.isActive = dto.is_active
    await this.socialLinksRepo.update({ id: linkId }, patch as any)
    const updated = await this.socialLinksRepo.findOneBy({ id: linkId })
    if (!updated) throw new NotFoundException('Social link not found')
    return ApiResponse.success(SocialLinkResponseDto.fromEntity(updated), 'Social link updated', 200)
  }

  async removeSocialLinkByLink(linkId: string, ownerId: string) {
    await this.findOwnedSocialLink(linkId, ownerId)
    await this.socialLinksRepo.delete({ id: linkId })
    return ApiResponse.message('Social link deleted', 200)
  }

  // --- Card access ---

  async createAccess(cardId: string, ownerId: string, dto: CreateCardAccessDto) {
    await this.findOwned(cardId, ownerId)
    const existing = await this.accessRepo.findOneBy({ cardId })
    if (existing) throw new BadRequestException('Card access already exists for this card')

    const passwordHash = dto.password ? await bcrypt.hash(dto.password, 10) : null
    const expiresAt = this.resolveExpiresAt(dto.access_expiry, dto.expires_at)

    const saved = await this.accessRepo.save(
      this.accessRepo.create({
        cardId,
        isEnabled: dto.is_enabled ?? false,
        passwordHash,
        hint: dto.hint ?? null,
        protectedSections: dto.protected_sections ?? null,
        protectedSectionIds: dto.protected_section_ids ?? null,
        publicSections: dto.public_sections ?? [],
        interactiveSections: dto.interactive_sections ?? [],
        accessExpiry: dto.access_expiry ?? 'never',
        expiresAt,
      }),
    )
    return ApiResponse.success(CardAccessResponseDto.fromEntity(saved), 'Card access created', 201)
  }

  async getAccess(cardId: string) {
    const access = await this.accessRepo.findOne({ where: { cardId } })
    if (!access) throw new NotFoundException('Card access not found')
    return ApiResponse.success(CardAccessResponseDto.fromEntity(access), 'Card access retrieved', 200)
  }

  async updateAccessByAccess(accessId: string, ownerId: string, dto: UpdateCardAccessDto) {
    await this.findOwnedAccess(accessId, ownerId)
    const patch: Partial<CardAccess> = {}
    if (dto.is_enabled !== undefined) patch.isEnabled = dto.is_enabled
    if (dto.password !== undefined) patch.passwordHash = await bcrypt.hash(dto.password, 10)
    if (dto.hint !== undefined) patch.hint = dto.hint
    if (dto.protected_sections !== undefined) patch.protectedSections = dto.protected_sections
    if (dto.protected_section_ids !== undefined) patch.protectedSectionIds = dto.protected_section_ids
    if (dto.public_sections !== undefined) patch.publicSections = dto.public_sections
    if (dto.interactive_sections !== undefined) patch.interactiveSections = dto.interactive_sections
    if (dto.access_expiry !== undefined) patch.accessExpiry = dto.access_expiry
    if (dto.expires_at !== undefined) patch.expiresAt = this.resolveExpiresAt(dto.access_expiry ?? 'never', dto.expires_at)
    await this.accessRepo.update({ id: accessId }, patch as any)
    const updated = await this.accessRepo.findOneBy({ id: accessId })
    if (!updated) throw new NotFoundException('Card access not found')
    return ApiResponse.success(CardAccessResponseDto.fromEntity(updated), 'Card access updated', 200)
  }

  async updateAccessByCardId(cardId: string, ownerId: string, dto: UpdateCardAccessDto) {
    await this.findOwned(cardId, ownerId)
    const access = await this.accessRepo.findOne({ where: { cardId } })
    if (!access) throw new NotFoundException('Card access not found')
    return this.updateAccessByAccess(access.id, ownerId, dto)
  }

  async removeAccessByAccess(accessId: string, ownerId: string) {
    await this.findOwnedAccess(accessId, ownerId)
    await this.accessRepo.delete({ id: accessId })
    return ApiResponse.message('Card access deleted', 200)
  }

  async removeAccessByCardId(cardId: string, ownerId: string) {
    await this.findOwned(cardId, ownerId)
    const access = await this.accessRepo.findOne({ where: { cardId } })
    if (!access) throw new NotFoundException('Card access not found')
    await this.accessRepo.delete({ id: access.id })
    return ApiResponse.message('Card access deleted', 200)
  }

  // --- Card Activity Feed ---

  async getCardActivity(cardId: string) {
    const card = await this.findOne(cardId)
    if (!card.businessId) {
      return ApiResponse.success([], 'Card activity retrieved', 200)
    }

    const logs = await this.activityLogsRepo.find({
      where: { businessId: card.businessId },
      order: { createdAt: 'DESC' },
      take: 50,
    })

    return ApiResponse.success(logs.map(CardActivityResponseDto.fromEntity), 'Card activity retrieved', 200)
  }

  // --- Sections ---

  async listSections(cardId: string) {
    const sections = await this.sectionsRepo.find({ where: { cardId }, order: { sortOrder: 'ASC' } })
    return ApiResponse.success(sections.map(CardSectionResponseDto.fromEntity), 'Sections retrieved', 200)
  }

  async upsertSections(cardId: string, ownerId: string, dtos: UpsertCardSectionDto[]) {
    await this.findOwned(cardId, ownerId)

    const results: CardSection[] = []
    for (const dto of dtos) {
      const existing = await this.sectionsRepo.findOne({ where: { cardId, schemaId: dto.schema_id } })
      if (existing) {
        /* Admin-locked sections are immutable to the business. Editors send the
           full section list back on every save, so preserve the stored values
           instead of rejecting the request. */
        if (existing.locked) {
          results.push(existing)
          continue
        }

        const patch: Partial<CardSection> = {}
        if (dto.name !== undefined) patch.name = dto.name
        if (dto.locked !== undefined) patch.locked = dto.locked
        if (dto.enabled !== undefined) patch.enabled = dto.enabled
        if (dto.sort_order !== undefined) patch.sortOrder = dto.sort_order
        if (dto.content !== undefined) patch.content = dto.content
        await this.sectionsRepo.update({ id: existing.id }, patch as any)
        results.push(await this.sectionsRepo.findOneBy({ id: existing.id }) as CardSection)
      } else {
        const saved = await this.sectionsRepo.save(
          this.sectionsRepo.create({
            cardId,
            schemaId: dto.schema_id,
            name: dto.name,
            locked: dto.locked ?? false,
            enabled: dto.enabled ?? true,
            sortOrder: dto.sort_order ?? 0,
            content: dto.content ?? {},
          }),
        )
        results.push(saved)
      }
    }

    return ApiResponse.success(results.map(CardSectionResponseDto.fromEntity), 'Sections upserted', 200)
  }

  async removeSection(sectionId: string, ownerId: string) {
    const section = await this.sectionsRepo.findOne({ where: { id: sectionId } })
    if (!section) throw new NotFoundException('Section not found')
    await this.findOwned(section.cardId, ownerId)
    if (section.locked) throw new ForbiddenException('Locked sections cannot be removed')
    await this.sectionsRepo.delete({ id: sectionId })
    return ApiResponse.message('Section deleted', 200)
  }

  // --- Centre Controls ---

  async listCentreControls(cardId: string) {
    const controls = await this.centreControlsRepo.find({ where: { cardId } })
    return ApiResponse.success(controls.map(CardCentreControlResponseDto.fromEntity), 'Centre controls retrieved', 200)
  }

  async upsertCentreControls(cardId: string, ownerId: string, dtos: UpsertCentreControlDto[]) {
    await this.findOwned(cardId, ownerId)

    const results: CardCentreControl[] = []
    for (const dto of dtos) {
      const existing = await this.centreControlsRepo.findOne({ where: { cardId, centreId: dto.centre_id } })
      if (existing) {
        /* A centre marked non-editable by Admin cannot be changed by the
           business, including re-enabling itself. Preserve the stored row. */
        if (existing.editAllowed === false) {
          results.push(existing)
          continue
        }

        const patch: Partial<CardCentreControl> = {}
        if (dto.enabled !== undefined) patch.enabled = dto.enabled
        if (dto.edit_allowed !== undefined) patch.editAllowed = dto.edit_allowed
        if (dto.settings !== undefined) patch.settings = dto.settings
        await this.centreControlsRepo.update({ id: existing.id }, patch as any)
        results.push(await this.centreControlsRepo.findOneBy({ id: existing.id }) as CardCentreControl)
      } else {
        const saved = await this.centreControlsRepo.save(
          this.centreControlsRepo.create({
            cardId,
            centreId: dto.centre_id,
            enabled: dto.enabled ?? true,
            editAllowed: dto.edit_allowed ?? true,
            settings: dto.settings ?? {},
          }),
        )
        results.push(saved)
      }
    }

    return ApiResponse.success(results.map(CardCentreControlResponseDto.fromEntity), 'Centre controls upserted', 200)
  }

  // --- Templates (system-defined, read-only) ---

  async listTemplates() {
    const templates = await this.templatesRepo.find({ where: { status: 'published' }, order: { name: 'ASC' }, relations: { fields: true } })
    return ApiResponse.success(templates.map(TemplateResponseDto.fromEntity), 'Templates retrieved', 200)
  }

  async findTemplate(id: string) {
    const template = await this.templatesRepo.findOne({ where: { id }, relations: { fields: true } })
    if (!template) throw new NotFoundException('Template not found')
    return ApiResponse.success(TemplateResponseDto.fromEntity(template), 'Template retrieved', 200)
  }

  // --- Consumer Store Card ---

  async getStoreData(cardId: string) {
    const card = await this.findOne(cardId)

    if (card.type !== CardType.CONSUMER_STORE_CARD) {
      throw new BadRequestException('This endpoint is only available for consumer store cards')
    }

    const ownerId = card.ownerId
    const now = new Date()

    const [membership, wallet, rewardBalance, activeSeason] = await Promise.all([
      this.membershipsRepo.findOne({
        where: { userId: ownerId, status: 'active' },
        relations: { tier: { benefits: { benefit: true } } },
        order: { startedAt: 'DESC' },
      }),
      this.walletsRepo.findOne({ where: { userId: ownerId } }),
      this.rewardBalancesRepo.findOne({ where: { userId: ownerId } }),
      this.seasonsRepo.findOne({
        where: { status: 'active', startsAt: LessThanOrEqual(now), endsAt: MoreThanOrEqual(now) },
        order: { startsAt: 'DESC' },
      }),
    ])

    const tier = membership?.tier ?? null
    const benefits = tier?.benefits?.map((mb: MembershipBenefit & { benefit: Benefit }) => ({
      id: mb.benefit.id,
      name: mb.benefit.name,
      description: mb.benefit.description,
      benefit_type: mb.benefit.benefitType,
    })) ?? []

    return ApiResponse.success({
      card: CardResponseDto.fromEntity(card),
      membership: membership ? {
        id: membership.id,
        status: membership.status,
        started_at: membership.startedAt,
        expires_at: membership.expiresAt,
        tier: tier ? {
          id: tier.id,
          name: tier.name,
          description: tier.description,
          discount_type: tier.discountType,
          discount_value: Number(tier.discountValue),
        } : null,
        benefits,
      } : null,
      wallet: wallet ? {
        id: wallet.id,
        balance: Number(wallet.balance),
        currency: wallet.currency,
        status: wallet.status,
      } : null,
      rewards: rewardBalance ? {
        id: rewardBalance.id,
        balance: Number(rewardBalance.balance),
        status: rewardBalance.status,
      } : null,
      season: activeSeason ? {
        id: activeSeason.id,
        name: activeSeason.name,
        starts_at: activeSeason.startsAt,
        ends_at: activeSeason.endsAt,
      } : null,
    }, 'Store data retrieved', 200)
  }

  // --- Template membership gating ---

  /* Template kinds are different products: a short card template must never be
     claimed as a VCard and vice versa. The web UI filters this, but the API is
     the trust boundary, so enforce it here too. */
  private assertTemplateKind(template: Template, type: CardType) {
    const wantsCard = type === CardType.BUSINESS_CARD
    const kind = String(template.kind ?? 'vcard').toLowerCase()

    if (wantsCard && kind !== 'card') {
      throw new BadRequestException('This is a VCard template and cannot be used for a business card')
    }

    if (!wantsCard && kind === 'card') {
      throw new BadRequestException('This is a card template and cannot be used for a business VCard')
    }

    if (template.isConsumer && !template.isBusiness) {
      throw new BadRequestException('This template is assigned to consumers and cannot be claimed by a business')
    }
  }

  /* Resolve the membership gate on a template. Returns null when the template
     is open to every tier. Unknown required tiers are denied rather than
     silently allowed, and tiers are compared by their configured sort order so
     arbitrary tier names (Bronze/Silver/Gold/…) work without a hard-coded list. */
  private async resolveTemplateMembership(userId: string, template: Template) {
    const required = template.requiredMembershipLevel?.trim()
    if (!required) return null

    const membership = await this.membershipsRepo.findOne({
      where: { userId, status: 'active' },
      relations: { tier: true },
    })

    if (!membership?.tier) {
      throw new ForbiddenException(`This template requires a ${required} membership`)
    }

    const requiredTier = await this.tiersRepo.findOne({
      where: { name: ILike(required) },
      order: { sortOrder: 'ASC' },
    })

    if (!requiredTier) {
      throw new ForbiddenException(`This template is restricted to the ${required} membership tier`)
    }

    const userRank = Number(membership.tier.sortOrder ?? 0)
    const requiredRank = Number(requiredTier.sortOrder ?? 0)

    if (userRank < requiredRank) {
      throw new ForbiddenException(
        `This template requires ${requiredTier.name} membership or higher. Your current tier: ${membership.tier.name}`,
      )
    }

    return { membership, requiredTier }
  }

  private async assertTemplateClaimable(userId: string, template: Template, type: CardType) {
    this.assertTemplateKind(template, type)
    await this.resolveTemplateMembership(userId, template)
  }

  async checkTemplateAccess(templateId: string, userId: string) {
    const template = await this.templatesRepo.findOne({ where: { id: templateId } })
    if (!template) throw new NotFoundException('Template not found')

    const gate = await this.resolveTemplateMembership(userId, template)

    return ApiResponse.success(
      gate
        ? {
            allowed: true,
            reason: 'membership_sufficient',
            user_tier: gate.membership.tier.name,
            required_tier: gate.requiredTier.name,
          }
        : { allowed: true, reason: 'no_membership_required' },
      'Template access checked',
      200,
    )
  }

  // --- Helpers ---

  private async generateUniqueSlug(slug: string | undefined, excludeId?: string): Promise<string> {
    const base = slug ?? randomBytes(4).toString('hex')
    let candidate = base
    let suffix = 2
    const isTaken = async (s: string): Promise<boolean> => {
      const found = await this.cardsRepo.findOne({ where: { slug: s } })
      return found !== null && found.id !== excludeId
    }
    while (await isTaken(candidate)) {
      candidate = `${base}-${suffix}`
      suffix += 1
    }
    return candidate
  }

  private async assertTemplateExists(templateId: string) {
    const template = await this.templatesRepo.findOneBy({ id: templateId })
    if (!template) throw new BadRequestException('Template not found')
  }

  private resolveExpiresAt(accessExpiry: string | undefined, expiresAt: string | undefined): Date | null {
    if (accessExpiry === 'until' && !expiresAt) {
      throw new BadRequestException('expires_at is required when access_expiry is "until"')
    }
    if (expiresAt) return new Date(expiresAt)
    return null
  }

  private async findOwnedProfile(profileId: string, ownerId: string) {
    const profile = await this.profilesRepo.findOne({ where: { id: profileId } })
    if (!profile) throw new NotFoundException('Card profile not found')
    await this.findOwned(profile.cardId, ownerId)
    return profile
  }

  private async findOwnedCustomization(customizationId: string, ownerId: string) {
    const customization = await this.customizationsRepo.findOne({ where: { id: customizationId } })
    if (!customization) throw new NotFoundException('Card customization not found')
    await this.findOwned(customization.cardId, ownerId)
    return customization
  }

  private async findOwnedSocialLink(linkId: string, ownerId: string) {
    const link = await this.socialLinksRepo.findOne({ where: { id: linkId } })
    if (!link) throw new NotFoundException('Social link not found')
    await this.findOwned(link.cardId, ownerId)
    return link
  }

  private async findOwnedAccess(accessId: string, ownerId: string) {
    const access = await this.accessRepo.findOne({ where: { id: accessId } })
    if (!access) throw new NotFoundException('Card access not found')
    await this.findOwned(access.cardId, ownerId)
    return access
  }

  private validateCardTypeConsistency(type: CardType, cardProduct: CardProduct, audience: CardAudience) {
    if (type === CardType.BUSINESS_VCARD || type === CardType.BUSINESS_CARD) {
      if (audience !== CardAudience.BUSINESS) {
        throw new BadRequestException(`Card type ${type} requires audience BUSINESS`)
      }
    }
    if (type === CardType.CONSUMER_VCARD || type === CardType.CONSUMER_STORE_CARD) {
      if (audience !== CardAudience.CONSUMER) {
        throw new BadRequestException(`Card type ${type} requires audience CONSUMER`)
      }
    }
    if (type === CardType.CONSUMER_STORE_CARD && cardProduct !== CardProduct.CARD) {
      throw new BadRequestException('Consumer store cards must use card_product CARD')
    }
    if (type === CardType.EVENT && audience !== CardAudience.BUSINESS) {
      throw new BadRequestException('Event cards require audience BUSINESS')
    }
  }
}
