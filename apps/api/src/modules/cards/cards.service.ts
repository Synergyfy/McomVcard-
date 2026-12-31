import { Injectable, BadRequestException, ForbiddenException, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository, LessThanOrEqual, MoreThanOrEqual, ILike } from 'typeorm'
import * as bcrypt from 'bcryptjs'
import { createHmac, randomBytes } from 'crypto'
import { JwtService } from '@nestjs/jwt'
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
import { isMembershipActive, resolveEffectiveLevel } from '../memberships/utils/tier-resolver'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { MembershipBenefit } from '../memberships/entities/membership-benefit.entity'
import { Benefit } from '../memberships/entities/benefit.entity'
import { Season } from '../seasons/entities/season.entity'
import { Wallet } from '../finance/entities/wallet.entity'
import { RewardBalance } from '../finance/entities/reward-balance.entity'
import { Campaign, CampaignStatus } from '../campaigns/entities/campaign.entity'
import { Offer } from '../campaigns/entities/offer.entity'
import { FamilyInvitation } from '../consumer/entities/family-invitation.entity'
import { ConsumerProgressionEvent } from '../consumer/entities/consumer-progression-event.entity'
import { Voucher } from '../vouchers/entities/voucher.entity'
import { CreateCardDto, AcquisitionSource } from './dto/create-card.dto'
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
  PublicCardResponseDto,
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
  business: { locations: true, category: true, brands: true, owner: true },
} as const

/* "Gold Pro+" and "Gold" share the same base level. An assignment that
   allows the base level also covers its plan variants. */
function baseMembershipLevel(level: string): string {
  return level.trim().toLowerCase().replace(/\s+(pro\+?|standard)$/i, '')
}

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
    @Optional() private readonly jwtService?: JwtService,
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

  private getRepo<T extends object>(entity: new () => T): Repository<T> | null {
    if (typeof this.cardsRepo?.manager?.getRepository === 'function') {
      return this.cardsRepo.manager.getRepository(entity)
    }
    return null
  }

  private async verifyConsumerAcquisition(
    ownerId: string,
    dto: {
      acquisition_source?: AcquisitionSource | string | null
      acquisition_reference_id?: string | null
      business_id?: string | null
    },
  ): Promise<{ issuedByBusinessId: string | null; acquisitionReferenceId: string | null }> {
    if (!dto.acquisition_source) {
      throw new ForbiddenException(
        'Consumers cannot self-create cards directly; cards must be issued via a business, campaign, loyalty milestone, competition, or family invitation',
      )
    }
    if (dto.acquisition_source === 'admin_grant') {
      throw new ForbiddenException('Admin grant acquisition requires ADMIN privileges')
    }

    const now = Date.now()

    if (dto.acquisition_source === 'campaign') {
      if (!dto.acquisition_reference_id) {
        throw new BadRequestException('acquisition_reference_id is required for consumer card acquisition')
      }
      const campaignsRepo = this.getRepo(Campaign)
      const campaign = campaignsRepo
        ? await campaignsRepo.findOne({ where: { id: dto.acquisition_reference_id } })
        : null
      if (
        !campaign ||
        campaign.status !== CampaignStatus.ACTIVE ||
        (campaign.startsAt && campaign.startsAt.getTime() > now) ||
        (campaign.endsAt && campaign.endsAt.getTime() < now)
      ) {
        throw new ForbiddenException('Campaign acquisition requires a valid active campaign')
      }
      if (dto.business_id && campaign.businessId !== dto.business_id) {
        throw new ForbiddenException('Campaign does not belong to the specified business')
      }
      return { issuedByBusinessId: campaign.businessId, acquisitionReferenceId: campaign.id }
    }

    if (dto.acquisition_source === 'family_invitation') {
      if (!dto.acquisition_reference_id) {
        throw new BadRequestException('acquisition_reference_id is required for consumer card acquisition')
      }
      const invitationsRepo = this.getRepo(FamilyInvitation)
      const invitation = invitationsRepo
        ? await invitationsRepo.findOne({
            where: {
              id: dto.acquisition_reference_id,
              status: 'accepted',
              acceptedBy: ownerId,
            },
          })
        : null
      if (!invitation) {
        throw new ForbiddenException('Family invitation acquisition requires an accepted invitation for your account')
      }
      return { issuedByBusinessId: null, acquisitionReferenceId: invitation.id }
    }

    if (dto.acquisition_source === 'loyalty_milestone') {
      if (!dto.acquisition_reference_id) {
        throw new BadRequestException('acquisition_reference_id is required for consumer card acquisition')
      }
      const progressionRepo = this.getRepo(ConsumerProgressionEvent)
      const progression = progressionRepo
        ? await progressionRepo.findOne({ where: { id: dto.acquisition_reference_id, userId: ownerId } })
        : null
      const membership = progression
        ? null
        : await this.membershipsRepo.findOne({
            where: { id: dto.acquisition_reference_id, userId: ownerId, status: 'active' },
          })
      if (!progression && !membership) {
        throw new ForbiddenException(
          'Loyalty milestone acquisition requires a verified progression or membership record',
        )
      }
      return { issuedByBusinessId: null, acquisitionReferenceId: dto.acquisition_reference_id }
    }

    if (dto.acquisition_source === 'competition') {
      if (!dto.acquisition_reference_id) {
        throw new BadRequestException('acquisition_reference_id is required for consumer card acquisition')
      }
      const vouchersRepo = this.getRepo(Voucher)
      const voucher = vouchersRepo
        ? await vouchersRepo.findOne({ where: { id: dto.acquisition_reference_id, assignedToUserId: ownerId } })
        : null
      const campaignsRepo = this.getRepo(Campaign)
      const campaign =
        !voucher && campaignsRepo
          ? await campaignsRepo.findOne({ where: { id: dto.acquisition_reference_id } })
          : null
      const activeCampaign =
        campaign &&
        campaign.status === CampaignStatus.ACTIVE &&
        (!campaign.startsAt || campaign.startsAt.getTime() <= now) &&
        (!campaign.endsAt || campaign.endsAt.getTime() >= now)
          ? campaign
          : null
      if (!voucher && !activeCampaign) {
        throw new ForbiddenException(
          'Competition acquisition requires a verified active competition or awarded voucher',
        )
      }
      return {
        issuedByBusinessId: voucher?.businessId ?? activeCampaign?.businessId ?? null,
        acquisitionReferenceId: dto.acquisition_reference_id,
      }
    }

    if (dto.acquisition_source === 'business_issuance') {
      if (!dto.business_id && !dto.acquisition_reference_id) {
        throw new BadRequestException('business_id or acquisition_reference_id is required for business issuance')
      }

      const offersRepo = this.getRepo(Offer)
      const campaignsRepo = this.getRepo(Campaign)
      const vouchersRepo = this.getRepo(Voucher)

      let businessId = dto.business_id ?? null
      let verifiedRefId: string | null = null

      if (dto.acquisition_reference_id) {
        const offer = offersRepo
          ? await offersRepo.findOne({
              where: { id: dto.acquisition_reference_id, isActive: true },
              relations: { campaign: true },
            })
          : null
        if (
          offer &&
          (!offer.campaign ||
            (offer.campaign.status === CampaignStatus.ACTIVE &&
              (!offer.campaign.startsAt || offer.campaign.startsAt.getTime() <= now) &&
              (!offer.campaign.endsAt || offer.campaign.endsAt.getTime() >= now)))
        ) {
          if (!businessId) businessId = offer.businessId
          if (offer.businessId === businessId) verifiedRefId = offer.id
        }

        if (!verifiedRefId && campaignsRepo) {
          const campaign = await campaignsRepo.findOne({ where: { id: dto.acquisition_reference_id } })
          if (
            campaign &&
            campaign.status === CampaignStatus.ACTIVE &&
            (!campaign.startsAt || campaign.startsAt.getTime() <= now) &&
            (!campaign.endsAt || campaign.endsAt.getTime() >= now)
          ) {
            if (!businessId) businessId = campaign.businessId
            if (campaign.businessId === businessId) verifiedRefId = campaign.id
          }
        }

        if (!verifiedRefId && vouchersRepo) {
          const voucher = await vouchersRepo.findOne({
            where: { id: dto.acquisition_reference_id, assignedToUserId: ownerId },
          })
          if (voucher && voucher.businessId) {
            if (!businessId) businessId = voucher.businessId
            if (voucher.businessId === businessId) verifiedRefId = voucher.id
          }
        }

        if (!verifiedRefId) {
          throw new ForbiddenException(
            'Business issuance acquisition_reference_id does not match a verified active offer, campaign, or issued entitlement',
          )
        }
      }

      if (!businessId) {
        throw new ForbiddenException(
          'Business issuance requires a business issuer role or a verified active offer, campaign, or issued entitlement',
        )
      }

      const issuingBusiness = await this.businessesService.findOne(businessId)
      if (issuingBusiness.status !== 'active') {
        throw new BadRequestException('Issuing business is not active')
      }

      if (!verifiedRefId) {
        const voucher = vouchersRepo
          ? await vouchersRepo.findOne({
              where: { assignedToUserId: ownerId, businessId: issuingBusiness.id },
            })
          : null
        if (voucher) {
          verifiedRefId = voucher.id
        } else {
          const activeOffer = offersRepo
            ? await offersRepo.findOne({ where: { businessId: issuingBusiness.id, isActive: true } })
            : null
          const activeCampaign =
            !activeOffer && campaignsRepo
              ? await campaignsRepo.findOne({
                  where: { businessId: issuingBusiness.id, status: CampaignStatus.ACTIVE },
                })
              : null
          if (activeOffer) {
            verifiedRefId = activeOffer.id
          } else if (
            activeCampaign &&
            (!activeCampaign.startsAt || activeCampaign.startsAt.getTime() <= now) &&
            (!activeCampaign.endsAt || activeCampaign.endsAt.getTime() >= now)
          ) {
            verifiedRefId = activeCampaign.id
          }
        }
      }

      if (!verifiedRefId) {
        throw new ForbiddenException(
          'Business issuance requires a business issuer role or a verified active offer, campaign, or issued entitlement',
        )
      }

      return { issuedByBusinessId: issuingBusiness.id, acquisitionReferenceId: verifiedRefId }
    }

    throw new ForbiddenException('Unsupported consumer card acquisition source')
  }

  // --- Cards ---

  async create(ownerId: string, dto: CreateCardDto, callerContext?: { roles?: string[] }) {
    if (dto.template_id) await this.assertTemplateExists(dto.template_id)

    const type = dto.type ?? CardType.CONSUMER_VCARD
    const cardProduct = dto.card_product ?? CardProduct.VCARD
    const audience = dto.audience ?? CardAudience.CONSUMER

    this.validateCardTypeConsistency(type, cardProduct, audience)

    const roles = (callerContext?.roles ?? []).map((r) => String(r).toUpperCase())
    const isAdmin = roles.includes('ADMIN')
    const isBusiness = roles.includes('BUSINESS_OWNER') || roles.includes('STAFF') || roles.includes('BUSINESS')
    let issuedByBusinessId: string | null = null
    let verifiedAcquisitionRefId: string | null = dto.acquisition_reference_id ?? null

    if (callerContext?.roles && !isAdmin && !isBusiness) {
      if (
        type === CardType.BUSINESS_VCARD ||
        type === CardType.BUSINESS_CARD ||
        type === CardType.EVENT ||
        audience === CardAudience.BUSINESS
      ) {
        throw new ForbiddenException('Only business accounts or administrators can create business or event cards')
      }

      if (type === CardType.CONSUMER_VCARD || type === CardType.CONSUMER_STORE_CARD || audience === CardAudience.CONSUMER) {
        const verified = await this.verifyConsumerAcquisition(ownerId, dto)
        issuedByBusinessId = verified.issuedByBusinessId
        verifiedAcquisitionRefId = verified.acquisitionReferenceId
      }
    }

    if (dto.business_id && !issuedByBusinessId) {
      await this.businessesService.findOwned(dto.business_id, ownerId)
    }

    await this.assertCardQuota(ownerId, type, dto.business_id ?? null)

    if (type === CardType.CONSUMER_STORE_CARD && !dto.business_id && !issuedByBusinessId) {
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
        businessId: dto.business_id ?? issuedByBusinessId ?? null,
        acquisitionSource: dto.acquisition_source ?? (isAdmin ? 'admin_grant' : isBusiness ? 'business_issuance' : null),
        acquisitionReferenceId: verifiedAcquisitionRefId,
        issuedByBusinessId: issuedByBusinessId ?? (isBusiness ? (dto.business_id ?? null) : null),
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

  private isAdminUser(user?: { id: string; roles?: string[] }): boolean {
    return Array.isArray(user?.roles) && user.roles.some((r) => String(r).toUpperCase() === 'ADMIN')
  }

  async findOwnedOrAdmin(id: string, user: { id: string; roles?: string[] }) {
    const card = await this.findOne(id)
    if (!this.isAdminUser(user) && card.ownerId !== user.id) {
      throw new ForbiddenException('You do not have access to this card')
    }
    return card
  }

  async findBySlug(slug: string) {
    const card = await this.cardsRepo.findOne({ where: { slug }, relations: { ...CARD_RELATIONS } })
    if (!card) throw new NotFoundException('Card not found')
    return card
  }

  async findBySlugOwnedOrAdmin(slug: string, user: { id: string; roles?: string[] }) {
    const card = await this.findBySlug(slug)
    if (!this.isAdminUser(user) && card.ownerId !== user.id) {
      throw new ForbiddenException('You do not have access to this card')
    }
    return card
  }

  /* Resolve {placeholders} using the card owner, business, profile, card
     metadata and the active season. Used by public/private card endpoints
     so every issued card shows real recipient data. */
  private async resolveCardPayload(card: Card, includeContext = false, isPublic = false) {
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
    const dto = isPublic ? PublicCardResponseDto.fromEntity(card) : CardResponseDto.fromEntity(card)
    if (!isPublic && includeContext) {
      ;(dto as CardResponseDto).personalization = context
    }
    return resolvePersonalizationDeep(dto, context)
  }

  private isCardAccessActive(access: CardAccess | null | undefined): boolean {
    if (!access || !access.isEnabled) return false
    if (access.accessExpiry === 'until' && access.expiresAt) {
      return new Date(access.expiresAt).getTime() > Date.now()
    }
    return true
  }

  private stripProtectedSections(resolved: PublicCardResponseDto, access: CardAccess): PublicCardResponseDto {
    const protectedIds = new Set(access.protectedSectionIds ?? [])
    const protectedMap = access.protectedSections ?? {}
    const publicSet = new Set(access.publicSections ?? [])
    const hasExplicitProtection = protectedIds.size > 0 || Object.values(protectedMap).some(Boolean)

    resolved.sections = (resolved.sections ?? []).map((sec: any) => {
      const schemaId = sec.schema_id ?? sec.schemaId
      const id = sec.id
      const isPublic = publicSet.has(schemaId) || publicSet.has(id)
      const isProtected = !isPublic && (
        hasExplicitProtection
          ? protectedIds.has(schemaId) || protectedIds.has(id) || Boolean(protectedMap[schemaId]) || Boolean(protectedMap[id])
          : true
      )
      if (!isProtected) return sec
      return {
        ...sec,
        locked: true,
        protected: true,
        content: {},
      }
    })
    return resolved
  }

  async findResolvedOne(id: string, user?: { id: string; roles?: string[] }) {
    const card = await this.cardsRepo.findOne({ where: { id }, relations: { ...RESOLVED_CARD_RELATIONS } })
    if (!card) throw new NotFoundException('Card not found')
    if (user && !this.isAdminUser(user) && card.ownerId !== user.id) {
      throw new ForbiddenException('You do not have access to this card')
    }
    const resolved = await this.resolveCardPayload(card, true, false)
    return ApiResponse.success(resolved, 'Card retrieved', 200)
  }

  async findResolvedBySlug(slug: string) {
    const card = await this.cardsRepo.findOne({ where: { slug }, relations: { ...RESOLVED_CARD_RELATIONS } })
    if (!card || card.status !== 'active') throw new NotFoundException('Card not found')
    const resolved = (await this.resolveCardPayload(card, false, true)) as PublicCardResponseDto
    resolved.membership_level = await this.resolveOwnerMembershipLevel(card)
    if (card.access && this.isCardAccessActive(card.access)) {
      this.stripProtectedSections(resolved, card.access)
    }
    return ApiResponse.success(resolved, 'Card retrieved', 200)
  }

  /**
   * Resolve the owner's consumer VCard level for the public card badge. Reads
   * the persisted tier first, then falls back to the Central Hub membership
   * level mirrored onto the user. Never exposes the membership record itself.
   */
  private async resolveOwnerMembershipLevel(card: Card): Promise<string | null> {
    if (!card.ownerId) return null
    const membership = await this.membershipsRepo.findOne({
      where: { userId: card.ownerId, status: 'active' },
      relations: { tier: true },
      order: { startedAt: 'DESC' },
    })
    const level =
      (isMembershipActive(membership) ? membership?.tier?.name : null) ??
      card.owner?.mcomMembershipLevel ??
      card.owner?.mcomMembershipTier ??
      null
    if (level) return String(level)

    // A business-issued consumer card starts at the Admin-defined entry level
    // even before Central assigns a membership. Business cards are unaffected.
    if (card.audience === CardAudience.CONSUMER) {
      const fallback = await this.tiersRepo.findOne({
        where: { isActive: true },
        order: { displayOrder: 'ASC', sortOrder: 'ASC', createdAt: 'ASC' },
      })
      if (fallback?.name) return fallback.name
    }
    return null
  }

  async unlockPublicCard(slug: string, password: string) {
    const card = await this.cardsRepo.findOne({ where: { slug }, relations: { ...RESOLVED_CARD_RELATIONS } })
    if (!card || card.status !== 'active') throw new NotFoundException('Card not found')
    if (!card.access || !this.isCardAccessActive(card.access)) {
      throw new BadRequestException('Card passcode protection is not enabled')
    }
    if (!card.access.passwordHash) {
      throw new UnauthorizedException('Invalid passcode')
    }

    const ok = await bcrypt.compare(password, card.access.passwordHash)
    if (!ok) {
      throw new UnauthorizedException('Invalid passcode')
    }

    const resolved = (await this.resolveCardPayload(card, false, true)) as PublicCardResponseDto
    const unlockToken = this.jwtService
      ? this.jwtService.sign({ type: 'card_unlock', cardId: card.id, slug: card.slug }, { expiresIn: '15m' })
      : createHmac('sha256', process.env.JWT_SECRET || 'unlock-secret')
          .update(`${card.id}:${card.slug}:${Math.floor(Date.now() / 60000)}`)
          .digest('hex')

    return ApiResponse.success(
      {
        unlocked: true,
        unlock_token: unlockToken,
        expires_in: 900,
        sections: resolved.sections,
      },
      'Card unlocked',
      200,
    )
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

  /**
   * Consumer VCards this business has issued to its customers. Business owners
   * use this for the distribution screen (quota, claim link and issued list).
   */
  async listConsumerCardsForBusiness(businessId: string, ownerId: string) {
    await this.businessesService.findOwned(businessId, ownerId)
    const cards = await this.cardsRepo.find({
      where: [
        { issuedByBusinessId: businessId, audience: CardAudience.CONSUMER },
        { businessId, audience: CardAudience.CONSUMER },
      ],
      order: { createdAt: 'DESC' },
      relations: { ...CARD_RELATIONS, owner: true },
    })
    return ApiResponse.success(cards.map(CardResponseDto.fromEntity), 'Issued consumer cards retrieved', 200)
  }

  async update(id: string, ownerId: string, dto: UpdateCardDto, callerContext?: { roles?: string[] }) {
    const existing = await this.findOwned(id, ownerId)
    if (dto.template_id) await this.assertTemplateExists(dto.template_id)
    if (dto.business_id) await this.businessesService.findOwned(dto.business_id, ownerId)

    const patch: Partial<Card> = {}
    if (dto.slug !== undefined) patch.slug = await this.generateUniqueSlug(dto.slug, id)
    if (dto.type !== undefined) patch.type = dto.type
    if (dto.card_product !== undefined) patch.cardProduct = dto.card_product
    if (dto.audience !== undefined) patch.audience = dto.audience
    if (dto.template_id !== undefined) patch.templateId = dto.template_id
    if (dto.business_id !== undefined) patch.businessId = dto.business_id
    if (dto.name !== undefined) patch.name = dto.name
    if (dto.description !== undefined) patch.description = dto.description
    if (dto.category !== undefined) patch.category = dto.category
    if (dto.status !== undefined) patch.status = dto.status

    const finalType = patch.type ?? existing.type
    const finalProduct = patch.cardProduct ?? existing.cardProduct
    const finalAudience = patch.audience ?? existing.audience
    const finalBusinessId = patch.businessId ?? existing.businessId
    this.validateCardTypeConsistency(finalType, finalProduct, finalAudience)

    if (dto.type !== undefined && dto.type !== existing.type) {
      const roles = (callerContext?.roles ?? []).map((r) => String(r).toUpperCase())
      const isAdmin = roles.includes('ADMIN')
      const isBusiness = roles.includes('BUSINESS_OWNER') || roles.includes('STAFF') || roles.includes('BUSINESS')

      if (callerContext?.roles && !isAdmin && !isBusiness) {
        if (
          finalType === CardType.BUSINESS_VCARD ||
          finalType === CardType.BUSINESS_CARD ||
          finalType === CardType.EVENT ||
          finalAudience === CardAudience.BUSINESS
        ) {
          throw new ForbiddenException('Only business accounts or administrators can convert to business or event cards')
        }
        if (
          finalType === CardType.CONSUMER_VCARD ||
          finalType === CardType.CONSUMER_STORE_CARD ||
          finalAudience === CardAudience.CONSUMER
        ) {
          const verified = await this.verifyConsumerAcquisition(ownerId, {
            acquisition_source: dto.acquisition_source ?? existing.acquisitionSource,
            acquisition_reference_id: dto.acquisition_reference_id ?? existing.acquisitionReferenceId,
            business_id: dto.business_id ?? existing.businessId,
          })
          if (verified.issuedByBusinessId && !patch.businessId) {
            patch.issuedByBusinessId = verified.issuedByBusinessId
          }
        }
      }

      if (finalType === CardType.CONSUMER_STORE_CARD && !finalBusinessId && !existing.issuedByBusinessId) {
        throw new BadRequestException('Consumer store cards must be linked to a business')
      }

      await this.assertCardQuota(ownerId, finalType, finalBusinessId ?? null)
    }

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
            face: typeof section.face === 'string' ? section.face : 'front',
            content: {
              values: (section.values as Record<string, unknown>) ?? {},
              items: (section.items as Record<string, unknown>) ?? {},
              blocks: Array.isArray(section.blocks) ? section.blocks : [],
              order: Array.isArray(section.order) ? section.order : [],
              fieldAccess: (section.fieldAccess && typeof section.fieldAccess === 'object') ? section.fieldAccess : null,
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
            face: 'front',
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
          face: row.face,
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
        const patch: Partial<CardSection> = { enabled: true, sortOrder: row.sortOrder, name: row.name, face: rowFace }
        if (!match.content || Object.keys(match.content).length === 0) patch.content = row.content
        await this.sectionsRepo.update({ id: match.id }, patch as any)
      } else {
        await this.sectionsRepo.save(
          this.sectionsRepo.create({
            cardId,
            schemaId: row.schemaId,
            face: rowFace,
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
            face: rowFace,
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
              face: rowFace,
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
            face: typeof s.content?.face === 'string' ? s.content.face : (s.face ?? 'front'),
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

  async getCardStats(cardId: string, user?: { id: string; roles?: string[] }) {
    const card = user ? await this.findOwnedOrAdmin(cardId, user) : await this.findOne(cardId)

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

  async getProfile(cardId: string, user?: { id: string; roles?: string[] }) {
    if (user) await this.findOwnedOrAdmin(cardId, user)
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

  async getCustomization(cardId: string, user?: { id: string; roles?: string[] }) {
    if (user) await this.findOwnedOrAdmin(cardId, user)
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

  async listSocialLinks(cardId: string, user?: { id: string; roles?: string[] }) {
    if (user) await this.findOwnedOrAdmin(cardId, user)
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

  async getAccess(cardId: string, user?: { id: string; roles?: string[] }) {
    if (user) await this.findOwnedOrAdmin(cardId, user)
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

  async getCardActivity(cardId: string, user?: { id: string; roles?: string[] }) {
    const card = user ? await this.findOwnedOrAdmin(cardId, user) : await this.findOne(cardId)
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

  async listSections(cardId: string, user?: { id: string; roles?: string[] }) {
    if (user) await this.findOwnedOrAdmin(cardId, user)
    const sections = await this.sectionsRepo.find({ where: { cardId }, order: { sortOrder: 'ASC' } })
    return ApiResponse.success(sections.map(CardSectionResponseDto.fromEntity), 'Sections retrieved', 200)
  }

  async upsertSections(cardId: string, ownerId: string, dtos: UpsertCardSectionDto[]) {
    await this.findOwned(cardId, ownerId)

    const results: CardSection[] = []
    for (const dto of dtos) {
      const face = dto.face === 'back' || dto.content?.face === 'back' ? 'back' : 'front'
      const existing = await this.sectionsRepo.findOne({ where: { cardId, schemaId: dto.schema_id, face } })
      if (existing) {
        /* Admin-locked sections are immutable to the business. Editors send the
           full section list back on every save, so preserve the stored values
           instead of rejecting the request. */
        if (existing.locked) {
          results.push(existing)
          continue
        }

        const patch: Partial<CardSection> = { face }
        if (dto.name !== undefined) patch.name = dto.name
        if (dto.locked !== undefined) patch.locked = dto.locked
        if (dto.enabled !== undefined) patch.enabled = dto.enabled
        if (dto.sort_order !== undefined) patch.sortOrder = dto.sort_order
        if (dto.content !== undefined) patch.content = { ...dto.content, face }
        await this.sectionsRepo.update({ id: existing.id }, patch as any)
        results.push(await this.sectionsRepo.findOneBy({ id: existing.id }) as CardSection)
      } else {
        const saved = await this.sectionsRepo.save(
          this.sectionsRepo.create({
            cardId,
            schemaId: dto.schema_id,
            face,
            name: dto.name,
            locked: dto.locked ?? false,
            enabled: dto.enabled ?? true,
            sortOrder: dto.sort_order ?? 0,
            content: { ...(dto.content ?? {}), face },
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

  async listCentreControls(cardId: string, user?: { id: string; roles?: string[] }) {
    if (user) await this.findOwnedOrAdmin(cardId, user)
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

  async getStoreData(cardId: string, user?: { id: string; roles?: string[] }) {
    const card = user ? await this.findOwnedOrAdmin(cardId, user) : await this.findOne(cardId)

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

  /* Membership levels selected in the Admin template builder. Stored in the
     template content so multiple exact levels can be supported without a
     schema change; an empty list means "all levels". */
  private templateAssignmentTiers(template: Template): string[] {
    const content = template.content as { assignment?: { requiredTierNames?: unknown } } | null
    const raw = content?.assignment?.requiredTierNames
    if (!Array.isArray(raw)) return []
    return [...new Set(
      raw
        .filter((name): name is string => typeof name === 'string' && name.trim().length > 0)
        .map(name => name.trim()),
    )]
  }

  /* Resolve the membership gate on a template. Returns null when the template
     is open to every tier. Unknown required tiers are denied rather than
     silently allowed, and tiers are compared by their configured sort order so
     arbitrary tier names (Bronze/Silver/Gold/…) work without a hard-coded list. */
  private async resolveTemplateMembership(userId: string, template: Template) {
    const required = template.requiredMembershipLevel?.trim()
    const allowedNames = this.templateAssignmentTiers(template)
    if (!required && allowedNames.length === 0) return null

    /* The member's level can come from a purchased plan (the commercial
       catalog), a legacy membership tier, or the Central Hub mirror — same
       priority as the capabilities service. */
    const audience = template.isConsumer ? 'consumer' : template.isBusiness ? 'business' : null
    const level = await resolveEffectiveLevel(this.membershipsRepo.manager, userId, audience)

    if (!level) {
      throw new ForbiddenException(
        allowedNames.length
          ? `This template is available to ${allowedNames.join(', ')} memberships.`
          : `This template requires a ${required} membership`,
      )
    }

    const currentName = level.name
    if (allowedNames.length) {
      const currentLower = currentName.toLowerCase()
      const currentBase = baseMembershipLevel(currentName)
      const allowed = allowedNames.some(name => {
        const allowedName = name.toLowerCase()
        return allowedName === currentLower || allowedName === currentBase
      })
      if (!allowed) {
        throw new ForbiddenException(
          `This template is available to ${allowedNames.join(', ')} memberships. Your current level: ${currentName}`,
        )
      }
      if (!required) return { level, requiredTier: null, allowedNames }
    }

    const requiredTier = await this.tiersRepo.findOne({
      where: { name: ILike(required as string) },
      order: { sortOrder: 'ASC' },
    })

    if (!requiredTier) {
      throw new ForbiddenException(`This template is restricted to the ${required} membership tier`)
    }

    const currentTier =
      level.tier ??
      (await this.tiersRepo.findOne({
        where: { name: ILike(currentName) },
        order: { sortOrder: 'ASC' },
      }))
    const userRank = Number(currentTier?.sortOrder ?? 0)
    const requiredRank = Number(requiredTier.sortOrder ?? 0)

    if (userRank < requiredRank) {
      throw new ForbiddenException(
        `This template requires ${requiredTier.name} membership or higher. Your current tier: ${currentName}`,
      )
    }

    return { level, requiredTier, allowedNames }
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
            user_tier: gate.level.name,
            required_tier: gate.requiredTier?.name ?? null,
            allowed_tiers: gate.allowedNames,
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
