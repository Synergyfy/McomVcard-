import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { DataSource, ILike, In, IsNull, Repository } from 'typeorm'
import { UsersService } from '../users/users.service'
import { User } from '../users/entities/user.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { findDefaultTier, findTierByIdentity, isMembershipActive } from '../memberships/utils/tier-resolver'
import { FamilyInvitation } from './entities/family-invitation.entity'
import { CreateFamilyInvitationDto } from './dto/family-invitation.dto'
import { randomBytes } from 'crypto'
import { Card, CardAudience, CardProduct, CardType } from '../cards/entities/card.entity'
import { CardSection } from '../cards/entities/card-section.entity'
import { CardCentreControl } from '../cards/entities/card-centre-control.entity'
import { Template } from '../cards/entities/template.entity'
import { ChildCard } from '../child-cards/entities/child-card.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { SubscribedPlan } from '../subscriptions/entities/subscribed-plan.entity'
import { SubscriptionsService } from '../subscriptions/subscriptions.service'
import { PlansService } from '../plans/plans.service'
import { Wallet } from '../finance/entities/wallet.entity'
import { WalletTransaction } from '../finance/entities/wallet-transaction.entity'
import { RewardBalance } from '../finance/entities/reward-balance.entity'
import { RewardTransaction } from '../finance/entities/reward-transaction.entity'
import { CashbackAccount } from '../finance/entities/cashback-account.entity'
import { Voucher } from '../vouchers/entities/voucher.entity'
import { VoucherTransaction } from '../vouchers/entities/voucher-transaction.entity'
import { Referral } from '../affiliates/entities/referral.entity'
import { Share } from '../shares/entities/share.entity'
import { ContactExchange } from '../shares/entities/contact-exchange.entity'
import { Notification } from '../notifications/entities/notification.entity'
import { Appointment } from '../appointments/entities/appointment.entity'
import { Campaign, CampaignStatus } from '../campaigns/entities/campaign.entity'
import { Offer } from '../campaigns/entities/offer.entity'
import { Business } from '../businesses/entities/business.entity'
import { McomWalletService } from '../mcom/mcom-wallet.service'
import { CapabilitiesService } from '../capabilities/capabilities.service'
import { CacheService } from '../../lib/cache/cache.service'
import { MailService } from '../mail/mail.service'
import { escapeHtml } from '../mail/html-escape.util'
import { ConsumerWishlistItem } from './entities/consumer-wishlist-item.entity'
import { ConsumerCardIssuance } from './entities/consumer-card-issuance.entity'
import { ProgressionRule } from './entities/progression-rule.entity'
import { ConsumerProgressionEvent } from './entities/consumer-progression-event.entity'
import {
  ConsumerActivityQueryDto,
  ConsumerClaimCardDto,
  ConsumerNotificationQueryDto,
  ConsumerPageQueryDto,
  ConsumerRewardQueryDto,
} from './dto/consumer-query.dto'
import {
  CreateConsumerWishlistItemDto,
  UpdateConsumerWishlistItemDto,
} from './dto/consumer-wishlist.dto'
import { UpdateConsumerProfileDto } from './dto/update-consumer-profile.dto'

const CACHE_TTL = 30

const iso = (value?: Date | string | null): string => {
  if (!value) return ''
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

const money = (value: unknown): number => Math.round((Number(value) || 0) * 100) / 100

function baseMembershipLevel(level: string): string {
  return level.trim().toLowerCase().replace(/\s+(pro\+?|standard)$/i, '')
}

type PageMeta = { page: number; limit: number; total: number; totalPages: number }

export interface ActivityItem {
  id: string
  action: string
  time: string
  type: string
  status: string
  value?: string
  source?: string
  detailTo?: string
}

@Injectable()
export class ConsumerService {
  constructor(
    private readonly usersService: UsersService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly plansService: PlansService,
    private readonly capabilities: CapabilitiesService,
    private readonly mcomWallet: McomWalletService,
    private readonly cache: CacheService,
    private readonly mail: MailService,
    @InjectRepository(Card) private readonly cardsRepo: Repository<Card>,
    @InjectRepository(ConsumerCardIssuance) private readonly cardIssuancesRepo: Repository<ConsumerCardIssuance>,
    @InjectRepository(CardSection) private readonly cardSectionsRepo: Repository<CardSection>,
    @InjectRepository(CardCentreControl) private readonly cardCentreControlsRepo: Repository<CardCentreControl>,
    @InjectRepository(Template) private readonly templatesRepo: Repository<Template>,
    @InjectRepository(ChildCard) private readonly childCardsRepo: Repository<ChildCard>,
    @InjectRepository(Membership) private readonly membershipsRepo: Repository<Membership>,
    @InjectRepository(MembershipTier) private readonly membershipTiersRepo: Repository<MembershipTier>,
    @InjectRepository(FamilyInvitation) private readonly familyInvitationsRepo: Repository<FamilyInvitation>,
    @InjectRepository(SubscribedPlan) private readonly subscribedPlansRepo: Repository<SubscribedPlan>,
    @InjectRepository(Wallet) private readonly walletsRepo: Repository<Wallet>,
    @InjectRepository(WalletTransaction) private readonly walletTxRepo: Repository<WalletTransaction>,
    @InjectRepository(RewardBalance) private readonly rewardBalancesRepo: Repository<RewardBalance>,
    @InjectRepository(RewardTransaction) private readonly rewardTxRepo: Repository<RewardTransaction>,
    @InjectRepository(CashbackAccount) private readonly cashbackRepo: Repository<CashbackAccount>,
    @InjectRepository(Voucher) private readonly vouchersRepo: Repository<Voucher>,
    @InjectRepository(VoucherTransaction) private readonly voucherTxRepo: Repository<VoucherTransaction>,
    @InjectRepository(Referral) private readonly referralsRepo: Repository<Referral>,
    @InjectRepository(Share) private readonly sharesRepo: Repository<Share>,
    @InjectRepository(ContactExchange) private readonly contactExchangesRepo: Repository<ContactExchange>,
    @InjectRepository(Notification) private readonly notificationsRepo: Repository<Notification>,
    @InjectRepository(Appointment) private readonly appointmentsRepo: Repository<Appointment>,
    @InjectRepository(Campaign) private readonly campaignsRepo: Repository<Campaign>,
    @InjectRepository(Offer) private readonly offersRepo: Repository<Offer>,
    @InjectRepository(Business) private readonly businessesRepo: Repository<Business>,
    @InjectRepository(ConsumerWishlistItem) private readonly wishlistRepo: Repository<ConsumerWishlistItem>,
    @InjectRepository(ProgressionRule) private readonly progressionRulesRepo: Repository<ProgressionRule>,
    @InjectRepository(ConsumerProgressionEvent) private readonly progressionEventsRepo: Repository<ConsumerProgressionEvent>,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  async getProfile(userId: string) {
    return this.cache.getOrSet(this.cacheKey(userId, 'profile'), CACHE_TTL, () => this.buildProfile(userId))
  }

  async updateProfile(userId: string, dto: UpdateConsumerProfileDto) {
    const user = await this.requireUser(userId)
    const patch: Partial<User> = {}

    if (dto.first_name !== undefined) patch.firstName = dto.first_name.trim() || null
    if (dto.last_name !== undefined) patch.lastName = dto.last_name.trim() || null
    if (dto.phone !== undefined) patch.phone = dto.phone.trim() || null
    if (dto.address !== undefined) patch.address = dto.address.trim() || null
    if (dto.postcode !== undefined) patch.postcode = dto.postcode.trim() || null
    if (dto.country !== undefined) patch.country = dto.country.trim() || null

    if (dto.email !== undefined) {
      const email = dto.email.trim().toLowerCase()
      if (email !== user.email) {
        const existing = await this.usersService.findByEmail(email)
        if (existing && existing.id !== userId) {
          throw new BadRequestException('That email address is already registered')
        }
        patch.email = email
        patch.isVerified = false
        patch.emailVerifiedAt = null
      }
    }

    await this.usersService.update(userId, patch)
    await this.invalidate(userId)
    return this.buildProfile(userId)
  }

  async getAccess(userId: string) {
    const user = await this.requireUser(userId)
    return { allowed: true, profile_type: user.mcomProfileType ?? null, role: user.mcomRole ?? null }
  }

  async getDashboard(userId: string) {
    const cached = await this.cache.get<Record<string, unknown>>(this.cacheKey(userId, 'dashboard'))
    if (cached) return cached

    const profile = await this.buildProfile(userId)
    const offers = await this.getNearbyOffers({ page: 1, limit: 6 } as never)
    const payload = {
      profile,
      wallet: profile.wallet,
      stats: profile.stats,
      saved_cards: profile.savedCards,
      recent_activity: profile.recentActivity.slice(0, 10),
      nearby_offers: offers.items,
      membership: profile.membership,
      membership_status: profile.membershipStatus,
    }

    await this.cache.set(this.cacheKey(userId, 'dashboard'), payload, CACHE_TTL)
    return payload
  }

  async buildProfile(userId: string) {
    const user = await this.requireUser(userId)
    const [cards, childCards, memberships, subscription] = await Promise.all([
      this.cardsRepo.find({
        where: { ownerId: userId },
        relations: { business: true, template: true },
        order: { createdAt: 'DESC' },
      }),
      this.childCardsRepo.find({
        where: [{ childId: userId }, { card: { ownerId: userId } }],
        relations: { card: true, child: true },
      }),
      this.membershipsRepo.find({
        where: { userId },
        relations: { tier: true },
        order: { createdAt: 'DESC' },
      }),
      this.subscriptionsService.findActiveForUser(userId).catch(() => null),
    ])

    const wallet = await this.loadWallet(user)
    const [rewardBalance, rewardFeed, referrals, recentActivity, progression] = await Promise.all([
      this.rewardBalancesRepo.findOne({ where: { userId } }),
      this.getRewards(userId, { page: 1, limit: 20 } as ConsumerRewardQueryDto).catch(() => ({ items: [] })),
      this.loadReferrals(userId, 1, 5),
      this.loadActivity(userId, user, 1, 10),
      this.getProgression(userId).catch(() => null),
    ])

    const activeMembership = memberships.find((m) => isMembershipActive(m)) ?? null
    const plan = subscription?.plan ?? null
    const primary = cards[0] ?? null
    const familyMembers = childCards.filter(
      (c) => (c.relationshipType ?? (String(c.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')) === 'FAMILY',
    )
    const friendMembers = childCards.filter(
      (c) => (c.relationshipType ?? (String(c.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')) === 'FRIEND',
    )

    const entitlements = await this.resolveFamilyEntitlements(user, memberships)
    const familyQuota = entitlements.familyCards
    const friendQuota = entitlements.friendCards
    const additionalEntitlements = familyQuota + friendQuota

    const membershipName =
      plan?.name ??
      activeMembership?.tier?.name ??
      user.mcomMembershipLevel ??
      entitlements.membershipLevel ??
      (user.mcomMembershipTier ? `MCOM ${user.mcomMembershipTier}` : 'No membership')
    const membershipStatus =
      subscription?.status ??
      activeMembership?.status ??
      (user.mcomMembershipStatus
        ? user.mcomMembershipStatus
        : entitlements.membershipLevel
          ? 'active'
          : user.mcomCanAccessVcard ? 'active' : 'Not assigned')

    const cardId = primary?.slug ?? primary?.urlSlug ?? ''
    const businessName = primary?.business?.name ?? user.companyName ?? ''
    const firstECard = wallet.eCards?.[0] ?? null

    return {
      id: user.id,
      name: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email,
      email: user.email,
      phone: user.phone ?? '',
      location: [user.address, user.postcode, user.country].filter(Boolean).join(', '),
      status: user.status as 'active' | 'inactive' | 'suspended',
      joined: iso(user.createdAt),
      consumerId: `MC-CNS-${user.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`,
      centralUserId: user.mcomUserId ?? '',
      membership: membershipName,
      membershipStatus: String(membershipStatus).charAt(0).toUpperCase() + String(membershipStatus).slice(1),
      vcardStatus: primary && primary.status === 'active' ? 'Active' : user.mcomCanAccessVcard ? 'Active' : 'Inactive',
      cardStatus: primary ? String(primary.status).charAt(0).toUpperCase() + String(primary.status).slice(1) : 'No card',
      additionalEntitlements,
      familyCardLimit: familyQuota,
      friendCardLimit: friendQuota,
      allocatedAdditionalCards: childCards.length,
      familyAllocations: familyMembers.length,
      friendAllocations: friendMembers.length,
      unallocatedEntitlements: Math.max(additionalEntitlements - childCards.length, 0),
      primaryIssuingBusiness: businessName,
      primaryIssuingBusinessId: primary?.businessId ?? '',
      businessCount: new Set(cards.map((c) => c.businessId).filter(Boolean)).size,
      registrationSource: user.mcomUserId ? 'MCOM Solutions' : 'MCOMVCard',
      lastActivityAt: iso(user.updatedAt),
      allocationType: childCards.length ? (friendMembers.length ? 'Family & Friends' : 'Family') : 'None',
      wallet,
      cardBalance: money(wallet.cardBalance),
      stats: {
        cards: cards.length,
        rewards: money(rewardBalance?.balance ?? 0),
        referrals: referrals.total,
        scans: cards.reduce((sum, card) => sum + (Number(card.scans) || 0), 0),
      },
      savedCards: cards.map((card) => this.mapCard(card)),
      rewardHistory: rewardFeed.items,
      progression,
      referrals: referrals.items,
      recentActivity: recentActivity.items,
      cardId,
      cardTemplate: primary?.template?.name ?? primary?.name ?? '',
      cardCreated: iso(primary?.createdAt),
      cardUpdated: iso(primary?.updatedAt),
      cardSource: primary?.business ? 'Business' : 'MCOMVCard',
      cardAcquisitionMethod: primary?.acquisitionSource ?? (primary?.businessId ? 'Issued' : 'Self-created'),
      cardSourcePlatform: primary?.business?.name ?? '',
      qrStatus: primary ? 'Active' : 'Not issued',
      qrId: primary ? `QR-${primary.id.slice(0, 6).toUpperCase()}` : '',
      qrLastScanned: '',
      qrUpdateFrequency: 'On change',
      qrLastContentUpdate: iso(primary?.updatedAt),
      eCardStatus: firstECard ? firstECard.status : 'None',
      eCardFaceValue: firstECard ? `£${money(firstECard.faceValue).toFixed(2)}` : '',
      eCardSource: firstECard?.businessName ?? '',
      eCardId: firstECard?.id ?? '',
      eCardIssueDate: firstECard?.assignedAt ?? '',
      eCardExpiryDate: firstECard?.expiresAt ?? '',
      additionalCards: childCards.map((child) => ({
        id: child.id,
        name: [child.child?.firstName, child.child?.lastName].filter(Boolean).join(' ') || child.child?.email || 'Family member',
        relationship: child.relationship ?? 'Family',
        relationshipType: child.relationshipType ?? (String(child.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY'),
        status: child.canUseWallet ? 'Active' : 'Suspended',
        locked: Boolean(child.isLocked),
        unlockStatus: child.unlockStatus ?? 'none',
        allocatedAt: iso(child.createdAt),
      })),
      shareContent: await this.loadShareContent(userId, cards),
      cardActivity: recentActivity.items.map((item) => ({
        action: item.action,
        time: item.time,
        type: item.type,
        actor: 'You',
        source: item.source ?? 'MCOMVCard',
        status: item.status,
      })),
      membershipHistory: memberships.map((m) => ({
        state: m.tier?.name ?? membershipName,
        date: iso(m.startedAt),
      })),
      plan: plan ? this.mapPlan(plan, subscription) : null,
      expiresAt: subscription?.expiresAt ? iso(subscription.expiresAt) : null,
    }
  }

  /* Membership levels selected by Admin for a Consumer template. Empty means
     the template is open to every level. */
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

  private async assertConsumerTemplateEligibility(userId: string, template: Template) {
    const allowedNames = this.templateAssignmentTiers(template)
    const required = template.requiredMembershipLevel?.trim()
    if (allowedNames.length === 0 && !required) return

    const membership = await this.membershipsRepo.findOne({
      where: { userId, status: 'active' },
      relations: { tier: true },
    })

    let currentName = ''
    if (membership?.tier) {
      if (!isMembershipActive(membership)) {
        throw new ForbiddenException(
          allowedNames.length
            ? `This template is available to ${allowedNames.join(', ')} memberships.`
            : `This template requires a ${required} membership`,
        )
      }
      currentName = membership.tier.name.trim()
    } else {
      /* Central Hub can carry a membership level before the local
         membership record exists (e.g. a freshly linked account). */
      const user = await this.usersService.findById(userId)
      currentName = (user?.mcomMembershipTier || user?.mcomMembershipLevel || '').trim()
    }

    if (!currentName) {
      throw new ForbiddenException(
        allowedNames.length
          ? `This template is available to ${allowedNames.join(', ')} memberships.`
          : `This template requires a ${required} membership`,
      )
    }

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
    }

    if (!required) return

    const requiredTier = await this.membershipTiersRepo.findOne({
      where: { name: ILike(required) },
      order: { sortOrder: 'ASC' },
    })
    if (!requiredTier) {
      throw new ForbiddenException(`This template is restricted to the ${required} membership tier`)
    }
    const currentTier = membership?.tier ?? await this.membershipTiersRepo.findOne({
      where: { name: ILike(currentName) },
      order: { sortOrder: 'ASC' },
    })
    if (Number(currentTier?.sortOrder ?? 0) < Number(requiredTier.sortOrder ?? 0)) {
      throw new ForbiddenException(
        `This template requires ${requiredTier.name} membership or higher. Your current tier: ${currentName}`,
      )
    }
  }

  /**
   * Add an existing business card (or a published template) to the customer's
   * account. This is the customer-safe alternative to the business-only
   * /cards/claim endpoint and powers invite links (?card=<slug>).
   */
  async claimCard(userId: string, dto: ConsumerClaimCardDto, options?: { skipQuota?: boolean }) {
    let source: Card | null = null
    let template: Template | null = null

    if (dto.card_id) {
      // A card id can arrive as a UUID (normal) or as a public slug/invite
      // code. Querying `id` with a slug makes Postgres throw a uuid cast
      // error, so branch before touching the UUID column.
      const looksLikeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(dto.card_id)
      source = looksLikeUuid
        ? await this.cardsRepo.findOne({ where: { id: dto.card_id } })
        : await this.cardsRepo.findOne({ where: [{ slug: dto.card_id }, { urlSlug: dto.card_id }] })
      if (!source) throw new NotFoundException('Card not found')
      if (source.status !== 'active') {
        throw new BadRequestException('This card is not active and cannot be claimed')
      }
      if (
        (source.type === CardType.CONSUMER_VCARD || source.type === CardType.CONSUMER_STORE_CARD) &&
        source.ownerId !== userId &&
        !source.businessId
      ) {
        throw new ForbiddenException('Cannot claim another consumer\'s personal card')
      }
    }

    if (!source && dto.template_id) {
      template = await this.templatesRepo.findOne({ where: { id: dto.template_id } })
      if (!template) template = await this.templatesRepo.findOne({ where: { slug: dto.template_id } })
      if (!template) throw new NotFoundException('Template not found')
      if (template.status !== 'published') {
        throw new BadRequestException('This template is not published')
      }
      if (dto.business_id && template.isConsumer === false) {
        throw new BadRequestException('Consumer cards must use a published consumer template')
      }
    }

    if (!source && !template) throw new NotFoundException('Card not found')

    /* Enforce the Admin's membership assignment for the Consumer template.
       A card claimed by id follows the template it was built from. */
    let eligibilityTemplate = template
    if (!eligibilityTemplate && source?.templateId) {
      eligibilityTemplate = await this.templatesRepo.findOne({ where: { id: source.templateId } })
    }
    if (eligibilityTemplate) {
      await this.assertConsumerTemplateEligibility(userId, eligibilityTemplate)
    }

    const templateId = source?.templateId ?? template?.id ?? null
    const businessId = source?.businessId ?? dto.business_id ?? null

    if (!source && template && !businessId) {
      throw new ForbiddenException(
        'Consumer cards must be issued via a participating business, campaign, or verified invite',
      )
    }

    let issuingBusiness: Business | null = null
    if (businessId) {
      const biz = await this.businessesRepo.findOne({ where: { id: businessId } })
      if (!biz || biz.status !== 'active') {
        throw new BadRequestException('Issuing business is not active or does not exist')
      }
      issuingBusiness = biz
    }

    const name = source?.name ?? template?.name ?? 'My MCOM card'
    const where: Record<string, unknown> = { ownerId: userId }
    if (templateId) where.templateId = templateId
    if (businessId) where.businessId = businessId
    if (!templateId && !businessId) where.name = name

    const existing = await this.cardsRepo.findOne({
      where: where as never,
      relations: { business: true, template: true },
    })
    if (existing) {
      await this.materializeClaimedContent(existing.id, source?.id ?? null, templateId)
      return this.mapCard(existing)
    }

    if (issuingBusiness && !options?.skipQuota) {
      await this.assertConsumerIssuanceQuota(issuingBusiness)
    }

    const card = await this.cardsRepo.save(
      this.cardsRepo.create({
        ownerId: userId,
        businessId,
        templateId,
        type: CardType.CONSUMER_STORE_CARD,
        cardProduct: CardProduct.CARD,
        audience: CardAudience.CONSUMER,
        slug: `customer-${randomBytes(5).toString('hex')}`,
        name,
        description: source?.description ?? null,
        category: source?.category ?? template?.category ?? null,
        acquisitionSource: 'business_issuance',
        acquisitionReferenceId: source?.id ?? template?.id ?? businessId ?? null,
        issuedByBusinessId: businessId,
        status: 'active',
        assignedAt: new Date(),
      }),
    )

    await this.materializeClaimedContent(card.id, source?.id ?? null, templateId)

    await this.invalidate(userId)
    return this.mapCard(await this.cardsRepo.findOne({ where: { id: card.id }, relations: { business: true, template: true } }) as Card)
  }

  private async loadClaimableIssuance(userId: string, token: string) {
    const issuance = await this.cardIssuancesRepo.findOne({ where: { token } })
    if (!issuance) throw new NotFoundException('Card invitation not found')
    if (issuance.status !== 'pending') {
      throw new BadRequestException('This card invitation is no longer active')
    }
    if (issuance.expiresAt.getTime() <= Date.now()) {
      issuance.status = 'expired'
      await this.cardIssuancesRepo.save(issuance).catch(() => undefined)
      throw new BadRequestException('This card invitation has expired')
    }

    const user = await this.requireUser(userId)
    if (String(user.email).trim().toLowerCase() !== String(issuance.email).trim().toLowerCase()) {
      throw new ForbiddenException('This invitation was issued to a different email address')
    }
    return { issuance, user }
  }

  /** Authenticated claim-page details for a business-issued card invitation. */
  async getCardIssuance(userId: string, token: string) {
    const { issuance } = await this.loadClaimableIssuance(userId, token)
    const [business, template] = await Promise.all([
      this.businessesRepo.findOne({ where: { id: issuance.businessId } }),
      issuance.templateId ? this.templatesRepo.findOne({ where: { id: issuance.templateId } }) : null,
    ])
    return {
      id: issuance.id,
      email: issuance.email,
      status: issuance.status,
      expires_at: issuance.expiresAt,
      can_claim: true,
      business: business ? { id: business.id, name: business.name, slug: business.slug } : null,
      template: template ? { id: template.id, name: template.name } : null,
    }
  }

  /**
   * Claim a business-issued Consumer VCard. The pending issuance reserved a
   * slot when it was created, so the claim skips the quota check (otherwise it
   * would count itself and reject the last available slot).
   */
  async claimCardIssuance(userId: string, token: string) {
    const { issuance } = await this.loadClaimableIssuance(userId, token)
    const card = await this.claimCard(
      userId,
      { template_id: issuance.templateId ?? undefined, business_id: issuance.businessId },
      { skipQuota: true },
    )

    issuance.status = 'claimed'
    issuance.claimedByUserId = userId
    issuance.claimedCardId = card.id
    await this.cardIssuancesRepo.save(issuance)
    await this.invalidate(userId)

    return { card, issuance: this.serializeCardIssuance(issuance) }
  }

  private serializeCardIssuance(issuance: ConsumerCardIssuance) {
    const base = String(process.env.WEB_PUBLIC_URL || process.env.API_PUBLIC_URL || 'http://localhost:9023')
      .replace(/\/+$/, '')
      .replace(/\/api$/, '')
    return {
      id: issuance.id,
      business_id: issuance.businessId,
      email: issuance.email,
      template_id: issuance.templateId,
      status: issuance.status,
      claim_url: `${base}/claim-card/${issuance.token}`,
      expires_at: issuance.expiresAt,
      claimed_by_user_id: issuance.claimedByUserId,
      claimed_card_id: issuance.claimedCardId,
      created_at: issuance.createdAt,
      updated_at: issuance.updatedAt,
    }
  }

  /**
   * Enforce the business plan's consumer-card issuance quota. The Admin plan
   * capability `maxConsumerCardsIssued` is authoritative; when an older plan
   * predates the key, a conservative default applies so issuance can never be
   * unbounded by accident.
   */
  private async assertConsumerIssuanceQuota(business: Business): Promise<void> {
    const resolved = await this.capabilities.resolveForUser(business.ownerId).catch(() => null)
    const configured = resolved?.quotas?.maxConsumerCardsIssued
    const limit = typeof configured === 'number' ? configured : 50
    if (limit < 0) return

    const issued = await this.cardsRepo.count({
      where: [
        { issuedByBusinessId: business.id, audience: CardAudience.CONSUMER },
        { businessId: business.id, audience: CardAudience.CONSUMER },
      ],
    })
    if (issued >= limit) {
      throw new ForbiddenException(
        `This business has reached its consumer VCard issuance limit (${limit}). Ask MCOM Support to increase the plan allowance.`,
      )
    }
  }

  /**
   * A consumer card must carry the same section content as the business card
   * or Admin template it was claimed from. Without this the consumer VCard
   * falls back to a generic layout and the Admin design is lost.
   */
  private async materializeClaimedContent(cardId: string, sourceCardId: string | null, templateId: string | null) {
    const existing = await this.cardSectionsRepo.count({ where: { cardId } })
    if (existing > 0) return

    /* Prefer a copy of the business card the consumer just claimed. */
    if (sourceCardId) {
      const sourceSections = await this.cardSectionsRepo.find({ where: { cardId: sourceCardId }, order: { sortOrder: 'ASC' } })
      if (sourceSections.length) {
        await this.cardSectionsRepo.save(sourceSections.map((section) => this.cardSectionsRepo.create({
          cardId,
          schemaId: section.schemaId,
          face: typeof section.content?.face === 'string' ? section.content.face : (section.face ?? 'front'),
          name: section.name,
          locked: section.locked,
          enabled: section.enabled,
          sortOrder: section.sortOrder,
          content: section.content,
        })))
        const sourceCentres = await this.cardCentreControlsRepo.find({ where: { cardId: sourceCardId } })
        if (sourceCentres.length) {
          await this.cardCentreControlsRepo.save(sourceCentres.map((centre) => this.cardCentreControlsRepo.create({
            cardId,
            centreId: centre.centreId,
            enabled: centre.enabled,
            editAllowed: false,
            settings: centre.settings,
          })))
        }
        return
      }
    }

    /* Otherwise materialise the Admin template's builder payload. */
    if (!templateId) return
    const template = await this.templatesRepo.findOne({ where: { id: templateId } })
    const content = (template?.content ?? null) as { sections?: Record<string, unknown>[]; centres?: Record<string, unknown>[] } | null
    const sections = Array.isArray(content?.sections)
      ? content!.sections.filter((section) => section && section.enabled !== false)
      : []

    if (sections.length) {
      await this.cardSectionsRepo.save(sections.map((section, index) => this.cardSectionsRepo.create({
        cardId,
        schemaId: String(section.schemaId ?? section.id ?? `section-${index}`),
        face: typeof section.face === 'string' ? section.face : 'front',
        name: String(section.name ?? section.schemaId ?? `Section ${index + 1}`),
        locked: Boolean(section.locked),
        enabled: true,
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
      })))
    }

    const centres = Array.isArray(content?.centres)
      ? content!.centres.filter((centre) => centre && centre.id)
      : ['share', 'exchange', 'redeem'].map((id) => ({ id, enabled: true }))

    if (centres.length) {
      await this.cardCentreControlsRepo.save(centres.map((centre) => this.cardCentreControlsRepo.create({
        cardId,
        centreId: String(centre.id),
        enabled: centre.enabled !== false,
        editAllowed: false,
        settings: centre,
      })))
    }
  }

  async getWallet(userId: string) {
    const user = await this.requireUser(userId)
    return this.loadWallet(user)
  }

  private mapECard(voucher: Voucher) {
    const faceValue = money(voucher.value)
    const remainingBalance = voucher.remainingBalance != null ? money(voucher.remainingBalance) : faceValue
    return {
      id: voucher.id,
      code: voucher.code,
      title: voucher.title,
      description: voucher.description ?? '',
      faceValue,
      remainingBalance,
      minimumSpend: money(voucher.minimumSpend ?? 0),
      currency: voucher.currency ?? 'GBP',
      status: voucher.status,
      validFrom: voucher.validFrom ? iso(voucher.validFrom) : null,
      expiresAt: voucher.expiresAt ? iso(voucher.expiresAt) : null,
      assignedAt: voucher.assignedAt ? iso(voucher.assignedAt) : null,
      businessId: voucher.businessId ?? null,
      businessName: voucher.business?.name ?? '',
      allowedBusinessIds: voucher.allowedBusinessIds ?? [],
      allowedProductIds: voucher.allowedProductIds ?? [],
      allowedLocationIds: voucher.allowedLocationIds ?? [],
      allowFamilySubcard: voucher.allowFamilySubcard !== false,
      allowFriendSubcard: voucher.allowFriendSubcard !== false,
      assignedChildCardId: voucher.assignedChildCardId ?? null,
    }
  }

  private async loadWallet(user: User) {
    const now = Date.now()
    const [localWallet, reward, cashback, assignedVouchers, ownedSubcards, primaryCard, memberships, offersCount] = await Promise.all([
      this.walletsRepo.findOne({ where: { userId: user.id } }),
      this.rewardBalancesRepo.findOne({ where: { userId: user.id } }),
      this.cashbackRepo.findOne({ where: { userId: user.id } }),
      this.vouchersRepo.find({
        where: {
          assignedToUserId: user.id,
          status: In(['AVAILABLE', 'ASSIGNED', 'PARTIALLY_REDEEMED', 'partially_redeemed']),
        },
        relations: { business: true },
        order: { createdAt: 'DESC' },
      }),
      this.childCardsRepo.find({
        where: { card: { ownerId: user.id } },
        relations: { card: true, child: true },
        order: { createdAt: 'DESC' },
      }),
      this.cardsRepo.findOne({ where: { ownerId: user.id }, order: { createdAt: 'ASC' } }),
      this.membershipsRepo.find({ where: { userId: user.id }, relations: { tier: true }, order: { createdAt: 'DESC' } }),
      this.offersRepo.count({ where: { isActive: true } }),
    ])

    const activeECards = assignedVouchers
      .filter((v) => (!v.expiresAt || v.expiresAt.getTime() > now) && (v.remainingBalance ?? v.value) > 0)
      .map((v) => this.mapECard(v))

    const entitlements = await this.resolveFamilyEntitlements(user, memberships)
    const subcards = ownedSubcards.map((child) => {
      const relType = child.relationshipType ?? (String(child.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')
      const attachedECards = activeECards.filter((e) => e.assignedChildCardId === child.id)
      return {
        id: child.id,
        cardId: child.cardId,
        childId: child.childId,
        childName: [child.child?.firstName, child.child?.lastName].filter(Boolean).join(' ') || child.child?.email || 'Member',
        childEmail: child.child?.email ?? '',
        relationship: child.relationship ?? 'Family',
        relationshipType: relType,
        canView: child.canView,
        canUseWallet: child.canUseWallet,
        canManage: child.canManage,
        walletAllocation: money(child.walletAllocation ?? 0),
        isLocked: Boolean(child.isLocked),
        lockedAt: child.lockedAt ? iso(child.lockedAt) : null,
        unlockStatus: child.unlockStatus ?? 'none',
        unlockReason: child.unlockReason ?? null,
        attachedECardsCount: attachedECards.length,
        attachedECards,
      }
    })

    const familyUsed = subcards.filter((s) => s.relationshipType === 'FAMILY').length
    const friendUsed = subcards.filter((s) => s.relationshipType === 'FRIEND').length
    const lockedAllocation = money(
      subcards.filter((s) => s.isLocked).reduce((sum, s) => sum + s.walletAllocation, 0),
    )

    let centralBalance = 0
    let centralAvailable = 0
    let centralCurrency = ''

    if (user.mcomUserId && this.mcomWallet.enabled) {
      try {
        const balance = await this.mcomWallet.getBalance(user.mcomUserId)
        centralBalance = money(balance.balance)
        centralAvailable = money(balance.availableBalance)
        centralCurrency = balance.currency || 'MCOM'
      } catch {
        // Central wallet unavailable — fall back to the local ledger.
      }
    }

    const balance = centralBalance || money(localWallet?.balance ?? 0)
    const cardBalance = money(localWallet?.balance ?? 0)
    const eCardsTotalBalance = money(activeECards.reduce((sum, e) => sum + e.remainingBalance, 0))

    return {
      balance,
      available: centralBalance ? centralAvailable : balance,
      currency: centralCurrency || localWallet?.currency || 'GBP',
      points: money(reward?.balance ?? 0),
      cashback: money(cashback?.balance ?? 0),
      giftCards: activeECards.length,
      coupons: offersCount,
      vouchers: activeECards.length,
      eCardsBalance: eCardsTotalBalance,
      eCards: activeECards,
      subcards,
      unallocatedSubcardAllowance: {
        familyLimit: entitlements.familyCards,
        familyUsed,
        familyRemaining: Math.max(0, entitlements.familyCards - familyUsed),
        friendLimit: entitlements.friendCards,
        friendUsed,
        friendRemaining: Math.max(0, entitlements.friendCards - friendUsed),
      },
      mainCard: primaryCard
        ? {
            id: primaryCard.id,
            slug: primaryCard.slug,
            type: primaryCard.type,
            status: primaryCard.status,
            name: primaryCard.name ?? primaryCard.slug,
          }
        : null,
      pending: centralBalance ? Math.max(centralBalance - centralAvailable, 0) : 0,
      locked: lockedAllocation,
      cardBalance,
    }
  }

  async attachECardToSubcard(userId: string, voucherId: string, childCardId: string) {
    const voucher = await this.vouchersRepo.findOne({
      where: { id: voucherId },
      relations: { business: true },
    })
    if (!voucher) throw new NotFoundException('eCard not found')
    if (voucher.assignedToUserId !== userId) {
      throw new ForbiddenException('You do not own this eCard')
    }
    const activeStatuses = new Set(['AVAILABLE', 'ASSIGNED', 'PARTIALLY_REDEEMED', 'partially_redeemed'])
    if (!activeStatuses.has(voucher.status)) {
      throw new BadRequestException('Only active eCards can be attached to a subcard')
    }
    if (voucher.expiresAt && voucher.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('Expired eCards cannot be attached to a subcard')
    }
    const remaining = voucher.remainingBalance != null ? money(voucher.remainingBalance) : money(voucher.value)
    if (remaining <= 0) {
      throw new BadRequestException('eCard has no remaining balance')
    }

    const childCard = await this.childCardsRepo.findOne({
      where: { id: childCardId },
      relations: { card: true },
    })
    if (!childCard) throw new NotFoundException('Subcard not found')
    if (childCard.card.ownerId !== userId) {
      throw new ForbiddenException('You do not own the target subcard')
    }

    const relType = childCard.relationshipType ?? (String(childCard.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')
    if (relType === 'FRIEND' && voucher.allowFriendSubcard === false) {
      throw new ForbiddenException('This eCard does not allow attachment to Friend subcards')
    }
    if (relType === 'FAMILY' && voucher.allowFamilySubcard === false) {
      throw new ForbiddenException('This eCard does not allow attachment to Family subcards')
    }

    await this.vouchersRepo.update({ id: voucher.id }, { assignedChildCardId: childCard.id })
    await this.invalidate(userId)
    const updated = await this.vouchersRepo.findOne({ where: { id: voucher.id }, relations: { business: true } })
    return this.mapECard(updated ?? voucher)
  }

  async detachECardFromSubcard(userId: string, voucherId: string) {
    const voucher = await this.vouchersRepo.findOne({
      where: { id: voucherId },
      relations: { business: true },
    })
    if (!voucher) throw new NotFoundException('eCard not found')
    if (voucher.assignedToUserId !== userId) {
      throw new ForbiddenException('You do not own this eCard')
    }

    await this.vouchersRepo.update({ id: voucher.id }, { assignedChildCardId: null })
    await this.invalidate(userId)
    const updated = await this.vouchersRepo.findOne({ where: { id: voucher.id }, relations: { business: true } })
    return this.mapECard(updated ?? voucher)
  }

  private async computeProgressionMetrics(userId: string): Promise<Record<string, number>> {
    const [rewardBalance, sharesCount, cards, referralsCount, redeemsCount, exchangesCount, rewardTxCount] = await Promise.all([
      this.rewardBalancesRepo.findOne({ where: { userId } }),
      this.sharesRepo.count({ where: { userId } }),
      this.cardsRepo.find({ where: { ownerId: userId } }),
      this.referralsRepo
        .createQueryBuilder('r')
        .innerJoin('r.affiliate', 'a')
        .where('a.userId = :userId', { userId })
        .getCount()
        .catch(() => 0),
      this.voucherTxRepo
        .createQueryBuilder('vt')
        .innerJoin('vt.voucher', 'v')
        .where('v.assignedToUserId = :userId', { userId })
        .andWhere('vt.type IN (:...types)', { types: ['REDEEM', 'REDEEMED', 'PARTIALLY_REDEEMED'] })
        .getCount()
        .catch(() => 0),
      this.contactExchangesRepo
        .createQueryBuilder('ce')
        .where('(ce.initiatorUserId = :userId OR ce.recipientUserId = :userId)', { userId })
        .andWhere('ce.status = :status', { status: 'completed' })
        .getCount()
        .catch(() => 0),
      this.rewardTxRepo
        .createQueryBuilder('rt')
        .innerJoin('rt.balance', 'rb')
        .where('rb.userId = :userId', { userId })
        .andWhere('rt.type = :type', { type: 'EARN' })
        .getCount()
        .catch(() => 0),
    ])

    const scans = cards.reduce((sum, c) => sum + (Number(c.scans) || 0), 0)
    const connectedBusinesses = new Set(cards.map((c) => c.businessId).filter(Boolean)).size

    return {
      points: Math.floor(money(rewardBalance?.balance ?? 0)),
      stamps: rewardTxCount,
      scans,
      shares: sharesCount,
      exchanges: exchangesCount,
      redeems: redeemsCount,
      referrals: referralsCount,
      connected_businesses: connectedBusinesses,
    }
  }

  async getProgression(userId: string) {
    const user = await this.requireUser(userId)
    const [memberships, tiers, rules, events, metrics] = await Promise.all([
      this.membershipsRepo.find({ where: { userId }, relations: { tier: true }, order: { createdAt: 'DESC' } }),
      this.membershipTiersRepo.find({ where: { isActive: true }, order: { displayOrder: 'ASC', sortOrder: 'ASC' } }),
      this.progressionRulesRepo.find({
        where: { isActive: true },
        relations: { sourceTier: true, targetTier: true },
        order: { threshold: 'ASC' },
      }),
      this.progressionEventsRepo.find({
        where: { userId },
        relations: { fromTier: true, toTier: true },
        order: { createdAt: 'DESC' },
        take: 20,
      }),
      this.computeProgressionMetrics(userId),
    ])

    const activeMembership = memberships.find((m) => isMembershipActive(m)) ?? null
    let currentTier: MembershipTier | null = activeMembership?.tier ?? null
    if (!currentTier && user.mcomMembershipLevel) {
      currentTier = tiers.find((t) => t.name.toLowerCase() === user.mcomMembershipLevel!.toLowerCase()) ?? null
    }
    if (!currentTier && tiers.length > 0) {
      currentTier = tiers[0]
    }

    const currentOrder = currentTier ? Number(currentTier.displayOrder ?? currentTier.sortOrder ?? 0) : -1
    const nextTier = tiers.find((t) => Number(t.displayOrder ?? t.sortOrder ?? 0) > currentOrder) ?? null

    const mappedRules = rules.map((rule) => {
      const currentValue = metrics[rule.metric] ?? 0
      const threshold = Math.max(1, Number(rule.threshold) || 1)
      const applicable = !rule.sourceTierId || rule.sourceTierId === currentTier?.id
      return {
        id: rule.id,
        source_tier_id: rule.sourceTierId,
        source_tier_name: rule.sourceTier?.name ?? null,
        target_tier_id: rule.targetTierId,
        target_tier_name: rule.targetTier?.name ?? null,
        metric: rule.metric,
        threshold,
        current_value: currentValue,
        progress_percent: Math.min(100, Math.round((currentValue / threshold) * 100)),
        met: currentValue >= threshold,
        applicable,
        auto_upgrade: Boolean(rule.autoUpgrade),
      }
    })

    return {
      current_tier: currentTier
        ? {
            id: currentTier.id,
            name: currentTier.name,
            slug: currentTier.slug,
            group_key: currentTier.groupKey,
            variant: currentTier.variant,
            family_card_limit: currentTier.familyCardLimit,
            friend_card_limit: currentTier.friendCardLimit,
            e_card_allowed: currentTier.eCardAllowed,
            max_e_cards: currentTier.maxECards,
            e_card_max_value: currentTier.eCardMaxValue,
          }
        : null,
      next_tier: nextTier
        ? {
            id: nextTier.id,
            name: nextTier.name,
            slug: nextTier.slug,
          }
        : null,
      tiers: tiers.map((t) => ({
        id: t.id,
        name: t.name,
        slug: t.slug,
        group_key: t.groupKey,
        variant: t.variant,
        display_order: t.displayOrder ?? t.sortOrder,
        family_card_limit: t.familyCardLimit,
        friend_card_limit: t.friendCardLimit,
        e_card_allowed: t.eCardAllowed,
        max_e_cards: t.maxECards,
        e_card_max_value: t.eCardMaxValue,
      })),
      metrics,
      rules: mappedRules,
      events: events.map((e) => ({
        id: e.id,
        from_tier_id: e.fromTierId,
        from_tier_name: e.fromTier?.name ?? null,
        to_tier_id: e.toTierId,
        to_tier_name: e.toTier?.name ?? null,
        method: e.method,
        reason: e.reason,
        created_at: iso(e.createdAt),
      })),
    }
  }

  async evaluateProgression(userId: string) {
    const before = await this.getProgression(userId)
    const currentTierId = before.current_tier?.id ?? null
    const currentTierMeta = before.tiers.find((t) => t.id === currentTierId)
    const currentOrder = currentTierMeta ? currentTierMeta.display_order : -1

    const eligibleRules = before.rules.filter(
      (r) =>
        r.applicable &&
        r.auto_upgrade &&
        r.met &&
        (before.tiers.find((t) => t.id === r.target_tier_id)?.display_order ?? 0) > currentOrder,
    )

    if (eligibleRules.length === 0) {
      return {
        upgraded: false,
        previous_tier: before.current_tier,
        current_tier: before.current_tier,
        event: null,
        progression: before,
      }
    }

    // Pick the highest target tier whose auto-upgrade rule threshold is met.
    eligibleRules.sort((a, b) => {
      const orderA = before.tiers.find((t) => t.id === a.target_tier_id)?.display_order ?? 0
      const orderB = before.tiers.find((t) => t.id === b.target_tier_id)?.display_order ?? 0
      return orderB - orderA
    })
    const winningRule = eligibleRules[0]

    const event = await this.membershipsRepo.manager.transaction(async (manager) => {
      const existingMembership = await manager.findOne(Membership, {
        where: { userId, status: 'active' },
        order: { startedAt: 'DESC' },
      })

      if (existingMembership) {
        await manager.update(Membership, { id: existingMembership.id }, { membershipTierId: winningRule.target_tier_id })
      } else {
        await manager.save(
          manager.create(Membership, {
            userId,
            membershipTierId: winningRule.target_tier_id,
            status: 'active',
            startedAt: new Date(),
            expiresAt: null,
          }),
        )
      }

      return manager.save(
        manager.create(ConsumerProgressionEvent, {
          userId,
          fromTierId: currentTierId,
          toTierId: winningRule.target_tier_id,
          method: 'auto',
          reason: `Met progression threshold (${winningRule.metric} >= ${winningRule.threshold})`,
          approvedByUserId: null,
        }),
      )
    })

    await this.invalidate(userId)
    const after = await this.getProgression(userId)

    return {
      upgraded: true,
      previous_tier: before.current_tier,
      current_tier: after.current_tier,
      event: {
        id: event.id,
        from_tier_id: event.fromTierId,
        to_tier_id: event.toTierId,
        method: event.method,
        reason: event.reason,
        created_at: iso(event.createdAt),
      },
      progression: after,
    }
  }

  async getWalletTransactions(userId: string, query: ConsumerPageQueryDto) {
    const { page, limit } = this.page(query)
    const wallet = await this.walletsRepo.findOne({ where: { userId } })
    if (!wallet) return { items: [], meta: this.meta(page, limit, 0) }

    const [rows, total] = await this.walletTxRepo.findAndCount({
      where: { walletId: wallet.id },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: (page - 1) * limit,
    })

    return {
      items: rows.map((tx) => ({
        id: tx.id,
        type: tx.type,
        amount: money(tx.amount),
        balance_after: money(tx.balanceAfter),
        description: tx.description,
        created_at: iso(tx.createdAt),
      })),
      meta: this.meta(page, limit, total),
    }
  }

  async getCards(userId: string, query: ConsumerPageQueryDto) {
    const { page, limit } = this.page(query)
    const [rows, total] = await this.cardsRepo.findAndCount({
      where: { ownerId: userId },
      relations: { business: true, template: true },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: (page - 1) * limit,
    })

    return { items: rows.map((card) => this.mapCard(card)), meta: this.meta(page, limit, total) }
  }

  private mapCard(card: Card) {
    return {
      id: card.id,
      slug: card.slug,
      name: card.name ?? card.slug,
      business: card.business?.name ?? 'MCOMVCard',
      type: this.cardCategory(card),
      source: card.businessId ? 'Issuing Business' : 'MCOMVCard',
      editable: true,
      status: card.status,
      audience: card.audience,
      template: card.template?.name ?? null,
      views: card.views,
      scans: card.scans,
      shares: card.shares,
      created_at: iso(card.createdAt),
      updated_at: iso(card.updatedAt),
    }
  }

  private cardCategory(card: Card) {
    const type = String(card.type || '').toUpperCase()
    if (type.includes('STORE')) return 'Loyalty'
    if (type.includes('EVENT')) return 'Rewards'
    return 'Membership'
  }

  async getMembership(userId: string) {
    const user = await this.requireUser(userId)
    const [subscription, memberships] = await Promise.all([
      this.subscriptionsService.findActiveForUser(userId).catch(() => null),
      this.membershipsRepo.find({ where: { userId }, relations: { tier: true }, order: { createdAt: 'DESC' } }),
    ])

    let tier: MembershipTier | null = memberships.find((m) => isMembershipActive(m))?.tier ?? null
    if (!tier) {
      tier = await findTierByIdentity(
        this.membershipTiersRepo,
        user.mcomMembershipLevel,
        user.mcomMembershipTier,
      )
    }
    if (!tier) tier = await findDefaultTier(this.membershipTiersRepo)

    return {
      active: subscription ? this.mapPlan(subscription.plan, subscription) : null,
      tier: tier
        ? {
            id: tier.id,
            name: tier.name,
            slug: tier.slug,
            group_key: tier.groupKey,
            variant: tier.variant,
            description: tier.description,
            discount_type: tier.discountType,
            discount_value: tier.discountValue,
            family_card_limit: tier.familyCardLimit,
            friend_card_limit: tier.friendCardLimit,
            e_card_allowed: tier.eCardAllowed,
            max_e_cards: tier.maxECards,
            e_card_max_value: tier.eCardMaxValue,
            display_order: tier.displayOrder ?? tier.sortOrder,
            is_active: tier.isActive,
          }
        : null,
      history: memberships.map((m) => ({
        id: m.id,
        state: m.tier?.name ?? user.mcomMembershipLevel ?? 'Membership',
        status: m.status,
        started_at: iso(m.startedAt),
        expires_at: m.expiresAt ? iso(m.expiresAt) : null,
      })),
      central: {
        level: user.mcomMembershipLevel,
        tier: user.mcomMembershipTier,
        status: user.mcomMembershipStatus,
        can_access_vcard: user.mcomCanAccessVcard,
      },
    }
  }

  private mapPlan(plan: SubscribedPlan['plan'], subscription: SubscribedPlan | null) {
    const config = (plan?.configuration ?? null) as {
      quotas?: Record<string, number | boolean>
      featureFlags?: Record<string, boolean>
    } | null

    return {
      id: plan?.id ?? subscription?.planId ?? '',
      name: plan?.name ?? 'MCOM VCard plan',
      level: plan?.level ?? null,
      audience: plan?.audience ?? null,
      status: subscription?.status ?? plan?.status ?? 'active',
      started_at: subscription?.startedAt ? iso(subscription.startedAt) : null,
      expires_at: subscription?.expiresAt ? iso(subscription.expiresAt) : null,
      quotas: config?.quotas ?? {},
      feature_flags: config?.featureFlags ?? {},
      features: Array.isArray(plan?.features) ? plan.features.map((f) => f.text).filter(Boolean) : [],
    }
  }

  async getRewards(userId: string, query: ConsumerRewardQueryDto) {
    const { page, limit } = this.page(query)
    const balance = await this.rewardBalancesRepo.findOne({ where: { userId } })
    if (!balance) return { items: [], meta: this.meta(page, limit, 0), balance: 0 }

    const qb = this.rewardTxRepo
      .createQueryBuilder('tx')
      .where('tx.rewardBalanceId = :balanceId', { balanceId: balance.id })

    const status = query.status && query.status !== 'all' ? query.status : undefined
    if (status === 'available') qb.andWhere('tx.type = :type', { type: 'EARN' })
    if (status === 'redeemed') qb.andWhere('tx.type = :type', { type: 'REDEEM' })
    if (status === 'expired') qb.andWhere('tx.type = :type', { type: 'EXPIRE' })

    const total = await qb.getCount()
    const rows = await qb.orderBy('tx.createdAt', 'DESC').skip((page - 1) * limit).take(limit).getMany()

    return {
      items: rows.map((tx) => ({
        id: tx.id,
        reward: tx.description || `${tx.type} reward points`,
        points: money(tx.amount),
        date: iso(tx.createdAt),
        status: tx.type === 'REDEEM' ? 'redeemed' : tx.type === 'EXPIRE' ? 'expired' : 'available',
        type: tx.type,
        balance_after: money(tx.balanceAfter),
      })),
      meta: this.meta(page, limit, total),
      balance: money(balance.balance),
    }
  }

  async getActivity(userId: string, query: ConsumerActivityQueryDto) {
    const { page, limit } = this.page(query)
    const user = await this.requireUser(userId)
    return this.loadActivity(userId, user, page, limit, query.type)
  }

  private async loadActivity(userId: string, user: User, page: number, limit: number, filter?: string) {
    const activity: ActivityItem[] = []

    const [walletTx, rewardTx, shares, children, memberships, appointments, vouchers] = await Promise.all([
      this.walletTxRepo
        .createQueryBuilder('tx')
        .innerJoin(Wallet, 'w', 'w.id = tx.walletId')
        .where('w.userId = :userId', { userId })
        .orderBy('tx.createdAt', 'DESC')
        .limit(100)
        .getMany()
        .catch(() => []),
      this.rewardTxRepo
        .createQueryBuilder('tx')
        .innerJoin(RewardBalance, 'rb', 'rb.id = tx.rewardBalanceId')
        .where('rb.userId = :userId', { userId })
        .orderBy('tx.createdAt', 'DESC')
        .limit(100)
        .getMany()
        .catch(() => []),
      this.sharesRepo.find({ where: { userId }, relations: { card: true }, order: { createdAt: 'DESC' }, take: 100 }).catch(() => []),
      this.childCardsRepo.find({
        where: [{ childId: userId }, { card: { ownerId: userId } }],
        relations: { child: true },
        order: { createdAt: 'DESC' },
        take: 50,
      }).catch(() => []),
      this.membershipsRepo.find({ where: { userId }, relations: { tier: true }, order: { createdAt: 'DESC' }, take: 50 }).catch(() => []),
      this.appointmentsRepo.find({ where: { customerEmail: user.email }, order: { createdAt: 'DESC' }, take: 100 }).catch(() => []),
      this.vouchersRepo.find({ where: { assignedToUserId: userId }, order: { createdAt: 'DESC' }, take: 100 }).catch(() => []),
    ])

    for (const tx of walletTx) {
      activity.push({
        id: `wallet-${tx.id}`,
        action: tx.description || (tx.type === 'CREDIT' ? 'Wallet credited' : 'Wallet debited'),
        time: iso(tx.createdAt),
        type: tx.type === 'CREDIT' ? 'funding' : 'wallet',
        status: 'Completed',
        value: `${tx.type === 'CREDIT' ? '+' : '−'}${money(tx.amount).toFixed(2)}`,
        source: 'MCOM Wallet',
        detailTo: '/c/wallet',
      })
    }

    for (const tx of rewardTx) {
      activity.push({
        id: `reward-${tx.id}`,
        action: tx.description || `${tx.type} reward points`,
        time: iso(tx.createdAt),
        type: tx.type === 'REDEEM' ? 'reward' : 'earn',
        status: tx.type === 'EXPIRE' ? 'Expired' : 'Completed',
        value: `${tx.type === 'REDEEM' || tx.type === 'EXPIRE' ? '−' : '+'}${money(tx.amount).toFixed(0)} pts`,
        source: 'MCOM Rewards',
        detailTo: '/c/rewards',
      })
    }

    for (const share of shares) {
      activity.push({
        id: `share-${share.id}`,
        action: `Shared ${share.card?.name ?? 'your card'} via ${share.platform}`,
        time: iso(share.createdAt),
        type: 'share',
        status: 'Completed',
        source: 'MCOMVCard',
        detailTo: '/c/cards',
      })
    }

    for (const child of children) {
      activity.push({
        id: `family-${child.id}`,
        action: `Family card linked for ${[child.child?.firstName, child.child?.lastName].filter(Boolean).join(' ') || child.child?.email || 'a family member'}`,
        time: iso(child.createdAt),
        type: 'family',
        status: child.canUseWallet ? 'Active' : 'Suspended',
        source: 'Family',
        detailTo: '/c/family',
      })
    }

    for (const membership of memberships) {
      activity.push({
        id: `membership-${membership.id}`,
        action: `Membership ${membership.status}: ${membership.tier?.name ?? 'MCOM membership'}`,
        time: iso(membership.startedAt),
        type: 'membership',
        status: membership.status,
        source: 'MCOMVCard',
        detailTo: '/c/membership',
      })
    }

    for (const appointment of appointments) {
      activity.push({
        id: `booking-${appointment.id}`,
        action: `Appointment booked for ${appointment.date} at ${appointment.startTime}`,
        time: iso(appointment.createdAt),
        type: 'booking',
        status: appointment.status,
        source: 'Booking',
        detailTo: '/c/bookings',
      })
    }

    for (const voucher of vouchers) {
      activity.push({
        id: `voucher-${voucher.id}`,
        action: `Voucher ${voucher.title}`,
        time: iso(voucher.createdAt),
        type: 'voucher',
        status: voucher.status,
        value: `${money(voucher.value).toFixed(2)} ${voucher.currency}`,
        source: 'Voucher',
        detailTo: '/c/wallet',
      })
    }

    const filtered = filter && filter !== 'all' ? activity.filter((item) => item.type === filter) : activity
    filtered.sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0))

    const total = filtered.length
    const start = (page - 1) * limit
    return { items: filtered.slice(start, start + limit), meta: this.meta(page, limit, total) }
  }

  async getReferrals(userId: string, query: ConsumerPageQueryDto) {
    const { page, limit } = this.page(query)
    return this.loadReferrals(userId, page, limit)
  }

  private async loadReferrals(userId: string, page: number, limit: number) {
    const qb = this.referralsRepo
      .createQueryBuilder('referral')
      .innerJoin('referral.affiliate', 'affiliate')
      .leftJoinAndSelect('referral.referredUser', 'referredUser')
      .where('affiliate.userId = :userId', { userId })

    const total = await qb.getCount()
    const rows = await qb.orderBy('referral.createdAt', 'DESC').skip((page - 1) * limit).take(limit).getMany()

    return {
      items: rows.map((referral) => ({
        id: referral.id,
        name: [referral.referredUser?.firstName, referral.referredUser?.lastName].filter(Boolean).join(' ') || referral.referredUser?.email || 'Friend',
        email: referral.referredUser?.email ?? '',
        joined: iso(referral.createdAt),
        reward: referral.status === 'REWARDED' ? '200 pts' : 'Pending',
        status: referral.status,
        source: referral.source,
      })),
      meta: this.meta(page, limit, total),
      total,
    }
  }

  async inviteReferral(userId: string, email: string) {
    const user = await this.requireUser(userId)
    const trimmed = email.trim().toLowerCase()
    if (trimmed === user.email) throw new BadRequestException('You cannot refer yourself')

    const existing = await this.usersService.findByEmail(trimmed)
    if (existing) throw new BadRequestException('That person already has an MCOM account')

    const inviter = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email
    await this.mail.sendReferralInvite(trimmed, inviter)
    return { message: 'Invitation sent', email: trimmed }
  }

  async getNotifications(userId: string, query: ConsumerNotificationQueryDto) {
    const { page, limit } = this.page(query)
    const qb = this.notificationsRepo.createQueryBuilder('n').where('n.userId = :userId', { userId })

    if (query.filter === 'unread') qb.andWhere('n.readAt IS NULL')
    if (query.filter === 'read') qb.andWhere('n.readAt IS NOT NULL')

    const total = await qb.getCount()
    const rows = await qb.orderBy('n.createdAt', 'DESC').skip((page - 1) * limit).take(limit).getMany()
    const unread = await this.notificationsRepo.count({ where: { userId, readAt: IsNull() } })

    return { items: rows.map((n) => this.mapNotification(n)), meta: this.meta(page, limit, total), unread }
  }

  async markNotification(userId: string, id: string, read: boolean) {
    const notification = await this.notificationsRepo.findOne({ where: { id, userId } })
    if (!notification) throw new NotFoundException('Notification not found')

    notification.readAt = read ? new Date() : null
    await this.notificationsRepo.save(notification)
    return this.mapNotification(notification)
  }

  async markAllNotificationsRead(userId: string) {
    await this.notificationsRepo
      .createQueryBuilder()
      .update(Notification)
      .set({ readAt: new Date() })
      .where('user_id = :userId', { userId })
      .andWhere('read_at IS NULL')
      .execute()

    return { message: 'All notifications marked as read' }
  }

  async removeNotification(userId: string, id: string) {
    const notification = await this.notificationsRepo.findOne({ where: { id, userId } })
    if (!notification) throw new NotFoundException('Notification not found')

    await this.notificationsRepo.delete(id)
    return { message: 'Notification removed' }
  }

  private mapNotification(n: Notification) {
    const type = String(n.type || 'system').toLowerCase()
    const category = ['cashback', 'reward', 'offer', 'voucher', 'family'].includes(type) ? type : 'reward'

    return {
      id: n.id,
      title: n.title,
      message: n.message ?? '',
      time: iso(n.createdAt),
      type: category,
      read: !!n.readAt,
      icon: this.notificationIcon(category),
      color: this.notificationColor(category),
      action: this.notificationAction(category),
    }
  }

  private notificationIcon(type: string) {
    const icons: Record<string, string> = {
      cashback: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
      offer: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
      voucher: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z',
      family: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
      reward: 'M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z',
    }
    return icons[type] ?? icons.reward
  }

  private notificationColor(type: string) {
    const colors: Record<string, string> = {
      cashback: 'text-green-600 bg-green-50 dark:bg-green-900/20',
      offer: 'text-pink-600 bg-pink-50 dark:bg-pink-900/20',
      voucher: 'text-amber-600 bg-amber-50 dark:bg-amber-900/20',
      family: 'text-blue-600 bg-blue-50 dark:bg-blue-900/20',
      reward: 'text-purple-600 bg-purple-50 dark:bg-purple-900/20',
    }
    return colors[type] ?? colors.reward
  }

  private notificationAction(type: string) {
    const actions: Record<string, { label: string; to: string }> = {
      cashback: { label: 'View Wallet', to: '/c/wallet' },
      offer: { label: 'View Offers', to: '/c/dashboard' },
      voucher: { label: 'Use Voucher', to: '/c/wallet' },
      family: { label: 'View Family', to: '/c/family' },
      reward: { label: 'View Rewards', to: '/c/rewards' },
    }
    return actions[type] ?? actions.reward
  }

  async getBookings(userId: string, query: ConsumerPageQueryDto) {
    const { page, limit } = this.page(query)
    const user = await this.requireUser(userId)

    const [rows, total] = await this.appointmentsRepo.findAndCount({
      where: { customerEmail: user.email },
      relations: { business: true, service: true },
      order: { date: 'DESC', startTime: 'DESC' },
      take: limit,
      skip: (page - 1) * limit,
    })

    return {
      items: rows.map((appointment) => ({
        id: appointment.id,
        business: appointment.business?.name ?? 'Business',
        business_id: appointment.businessId,
        service: appointment.service?.name ?? 'Appointment',
        date: appointment.date,
        time: appointment.startTime,
        status: appointment.status,
        notes: appointment.notes,
        created_at: iso(appointment.createdAt),
      })),
      meta: this.meta(page, limit, total),
    }
  }

  async getNearbyOffers(query: ConsumerPageQueryDto & { category?: string }) {
    const { page, limit } = this.page(query)
    const now = new Date()

    const qb = this.offersRepo
      .createQueryBuilder('offer')
      .innerJoinAndSelect('offer.campaign', 'campaign')
      .innerJoinAndSelect('offer.business', 'business')
      .where('offer.isActive = :active', { active: true })
      .andWhere('campaign.status = :status', { status: CampaignStatus.ACTIVE })
      .andWhere('(campaign.startsAt IS NULL OR campaign.startsAt <= :now)', { now })
      .andWhere('(campaign.endsAt IS NULL OR campaign.endsAt >= :now)', { now })

    if (query.category) {
      qb.andWhere('business.name ILIKE :category', { category: `%${query.category}%` })
    }

    const total = await qb.getCount()
    const rows = await qb.orderBy('offer.createdAt', 'DESC').skip((page - 1) * limit).take(limit).getMany()

    return {
      items: rows.map((offer) => ({
        id: offer.id,
        business: offer.business?.name ?? 'Business',
        category: offer.business?.name ?? 'Offer',
        offer: offer.title,
        description: offer.description ?? '',
        discount:
          offer.discountType === 'PERCENT'
            ? `${offer.discountValue}% off`
            : `${money(offer.discountValue).toFixed(2)} off`,
        discount_type: offer.discountType,
        discount_value: offer.discountValue,
        starts_at: offer.campaign?.startsAt ? iso(offer.campaign.startsAt) : null,
        ends_at: offer.campaign?.endsAt ? iso(offer.campaign.endsAt) : null,
        icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
        gradient: 'from-amber-500 to-orange-600',
      })),
      meta: this.meta(page, limit, total),
    }
  }

  async getExchangeItems(query: ConsumerPageQueryDto) {
    const { page, limit } = this.page(query)

    const qb = this.offersRepo
      .createQueryBuilder('offer')
      .innerJoinAndSelect('offer.business', 'business')
      .where('offer.isActive = :active', { active: true })

    const total = await qb.getCount()
    const rows = await qb.orderBy('offer.createdAt', 'DESC').skip((page - 1) * limit).take(limit).getMany()

    return {
      items: rows.map((offer) => ({
        id: offer.id,
        title: offer.title,
        type: 'Offer',
        business: offer.business?.name ?? 'Business',
        value:
          offer.discountType === 'PERCENT'
            ? `${offer.discountValue}%`
            : `${money(offer.discountValue).toFixed(2)}`,
        expires: offer.updatedAt ? iso(offer.updatedAt) : '',
        icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
        color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20',
      })),
      meta: this.meta(page, limit, total),
    }
  }

  async getRedeemItems(userId: string, query: ConsumerPageQueryDto) {
    const { page, limit } = this.page(query)

    const qb = this.vouchersRepo
      .createQueryBuilder('voucher')
      .where('voucher.assignedToUserId = :userId', { userId })
      .andWhere('voucher.status = :status', { status: 'AVAILABLE' })

    const total = await qb.getCount()
    const rows = await qb.orderBy('voucher.createdAt', 'DESC').skip((page - 1) * limit).take(limit).getMany()

    return {
      items: rows.map((voucher) => ({
        id: voucher.id,
        title: voucher.title,
        type: 'Gift Card',
        business: 'MCOMVCard',
        value: `${money(voucher.value).toFixed(2)} ${voucher.currency}`,
        expires: voucher.expiresAt ? iso(voucher.expiresAt) : '',
        icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z',
        color: 'text-blue-600 bg-blue-50 dark:bg-blue-900/20',
      })),
      meta: this.meta(page, limit, total),
    }
  }

  async getWishlist(userId: string) {
    const rows = await this.wishlistRepo.find({ where: { userId }, order: { createdAt: 'DESC' } })
    return rows.map((item) => this.mapWish(item))
  }

  async addWish(userId: string, dto: CreateConsumerWishlistItemDto) {
    const saved = await this.wishlistRepo.save(
      this.wishlistRepo.create({
        userId,
        title: dto.title.trim(),
        price: dto.price?.trim() || null,
        image: dto.image || null,
        emoji: dto.emoji || '🎁',
        gradient: dto.gradient || 'from-rose-50 to-pink-100 dark:from-rose-500/10 dark:to-pink-500/10',
      }),
    )
    await this.invalidate(userId)
    return this.mapWish(saved)
  }

  async updateWish(userId: string, id: string, dto: UpdateConsumerWishlistItemDto) {
    const item = await this.wishlistRepo.findOne({ where: { id, userId } })
    if (!item) throw new NotFoundException('Wish list item not found')

    if (dto.title !== undefined) item.title = dto.title.trim()
    if (dto.price !== undefined) item.price = dto.price.trim() || null
    if (dto.image !== undefined) item.image = dto.image || null
    if (dto.emoji !== undefined) item.emoji = dto.emoji || '🎁'
    if (dto.gradient !== undefined) item.gradient = dto.gradient

    const saved = await this.wishlistRepo.save(item)
    await this.invalidate(userId)
    return this.mapWish(saved)
  }

  async removeWish(userId: string, id: string) {
    const item = await this.wishlistRepo.findOne({ where: { id, userId } })
    if (!item) throw new NotFoundException('Wish list item not found')

    await this.wishlistRepo.delete({ id, userId })
    await this.invalidate(userId)
    return { message: 'Wish list item removed' }
  }

  private mapWish(item: ConsumerWishlistItem) {
    return {
      id: item.id,
      title: item.title,
      price: item.price ?? undefined,
      image: item.image ?? undefined,
      emoji: item.emoji,
      gradient: item.gradient,
      created_at: iso(item.createdAt),
    }
  }

  private async loadShareContent(userId: string, cards: Card[]) {
    const shares = await this.sharesRepo.find({
      where: { userId },
      relations: { card: true },
      order: { createdAt: 'DESC' },
      take: 20,
    })

    if (shares.length) {
      return shares.map((share) => ({
        id: share.id,
        title: share.card?.name ?? 'Shared card',
        source: share.platform || 'MCOMVCard',
        status: 'Active',
        availableUntil: '',
      }))
    }

    return cards.slice(0, 5).map((card) => ({
      id: card.id,
      title: card.name ?? card.slug,
      source: card.business?.name ?? 'MCOMVCard',
      status: String(card.status) === 'active' ? 'Active' : 'Inactive',
      availableUntil: '',
    }))
  }

  /* Consumers do not buy plans. The allowance comes from the Admin-set
     per-consumer override first, then the assigned membership tier default. */
  private async resolveFamilyEntitlements(user: User, memberships?: Membership[]) {
    const list = memberships ?? await this.membershipsRepo.find({
      where: { userId: user.id },
      relations: { tier: true },
      order: { createdAt: 'DESC' },
    })

    let tier: MembershipTier | null = list.find((membership) => isMembershipActive(membership))?.tier ?? null

    if (!tier) {
      // Central Hub sends level and variant separately (e.g. Gold + Pro), so
      // resolve the explicit group/variant before falling back to a name match.
      tier = await findTierByIdentity(
        this.membershipTiersRepo,
        user.mcomMembershipLevel,
        user.mcomMembershipTier,
      )
    }

    // Consumers enter through a business and never buy a plan. When Central has
    // not assigned a level yet, the Admin-defined entry tier is their base level
    // (so the wallet, subcards and eCard allowance are not silently zero).
    if (!tier) {
      tier = await findDefaultTier(this.membershipTiersRepo)
    }

    const familyDefault = tier?.familyCardLimit ?? 0
    const friendDefault = tier?.friendCardLimit ?? 0
    const familyCards = user.familyCardLimit ?? familyDefault
    const friendCards = user.friendCardLimit ?? friendDefault

    return {
      familyCards: Math.max(0, Math.floor(familyCards)),
      friendCards: Math.max(0, Math.floor(friendCards)),
      source: user.familyCardLimit !== null || user.friendCardLimit !== null ? 'admin_override' : 'membership_default',
      membershipLevel: tier?.name ?? user.mcomMembershipLevel ?? null,
    }
  }

  private async familyUsage(userId: string, excludeInvitationId?: string) {
    const [links, pending] = await Promise.all([
      this.childCardsRepo.find({
        where: { card: { ownerId: userId } },
        relations: { child: true },
      }),
      this.familyInvitationsRepo.find({
        where: { inviterUserId: userId, status: 'pending' },
      }),
    ])

    const live = pending.filter(
      (invitation) => invitation.id !== excludeInvitationId && invitation.expiresAt.getTime() > Date.now(),
    )
    const familyMembers = links.filter(
      (link) => (link.relationshipType ?? (String(link.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')) === 'FAMILY',
    ).length
    const friendMembers = links.filter(
      (link) => (link.relationshipType ?? (String(link.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')) === 'FRIEND',
    ).length
    const familyPending = live.filter((invitation) => invitation.kind !== 'Friend').length
    const friendPending = live.filter((invitation) => invitation.kind === 'Friend').length

    return {
      family: familyMembers + familyPending,
      friend: friendMembers + friendPending,
      members: links.length,
    }
  }

  private invitationResponse(invitation: FamilyInvitation, inviterName?: string) {
    return {
      id: invitation.id,
      name: invitation.name,
      email: invitation.email,
      phone: invitation.phone,
      relationship: invitation.relationship,
      kind: invitation.kind,
      status: invitation.status,
      token: invitation.token,
      invite_url: this.familyInviteUrl(invitation.token),
      expires_at: iso(invitation.expiresAt),
      accepted_at: iso(invitation.acceptedAt),
      created_at: iso(invitation.createdAt),
      inviter_name: inviterName ?? null,
    }
  }

  private familyInviteUrl(token: string) {
    const base = String(process.env.WEB_PUBLIC_URL || process.env.API_PUBLIC_URL || 'http://localhost:9023')
      .replace(/\/+$/, '')
      .replace(/\/api$/, '')
    return `${base}/family/invite/${token}`
  }

  async listFamilyInvitations(userId: string) {
    const invitations = await this.familyInvitationsRepo.find({
      where: { inviterUserId: userId, status: 'pending' },
      order: { createdAt: 'DESC' },
    })

    return invitations
      .filter((invitation) => invitation.expiresAt.getTime() > Date.now())
      .map((invitation) => this.invitationResponse(invitation))
  }

  async createFamilyInvitation(userId: string, dto: CreateFamilyInvitationDto) {
    const user = await this.requireUser(userId)
    const email = dto.email.trim().toLowerCase()

    if (email === user.email.trim().toLowerCase()) {
      throw new BadRequestException('You cannot invite your own email address')
    }

    const primaryCard = await this.cardsRepo.findOne({ where: { ownerId: userId }, order: { createdAt: 'ASC' } })
    if (!primaryCard) {
      throw new BadRequestException('You need a card before you can invite a family member or friend')
    }

    const kind = dto.kind ?? (dto.relationship.trim().toLowerCase() === 'friend' ? 'Friend' : 'Family')
    const entitlements = await this.resolveFamilyEntitlements(user)
    const usage = await this.familyUsage(userId)
    const limit = kind === 'Friend' ? entitlements.friendCards : entitlements.familyCards
    const used = kind === 'Friend' ? usage.friend : usage.family

    if (used >= limit) {
      throw new BadRequestException(
        kind === 'Friend'
          ? `Your friend-card allowance is used up (${used} of ${limit}). Contact MCOM Support to increase it.`
          : `Your family-card allowance is used up (${used} of ${limit}). Contact MCOM Support to increase it.`,
      )
    }

    const duplicate = await this.familyInvitationsRepo
      .createQueryBuilder('invitation')
      .where('invitation.inviter_user_id = :userId', { userId })
      .andWhere('LOWER(invitation.email) = :email', { email })
      .andWhere('invitation.status = :status', { status: 'pending' })
      .andWhere('invitation.expires_at > now()')
      .getOne()

    if (duplicate) {
      throw new BadRequestException('An invitation is already pending for this email address')
    }

    const invitation = await this.familyInvitationsRepo.save(
      this.familyInvitationsRepo.create({
        inviterUserId: userId,
        email,
        name: dto.name.trim(),
        phone: dto.phone?.trim() || null,
        relationship: dto.relationship.trim(),
        kind,
        status: 'pending',
        token: randomBytes(32).toString('hex'),
        expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      }),
    )

    const link = this.familyInviteUrl(invitation.token)
    const inviterName = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email

    const safeInviter = escapeHtml(inviterName)
    const safeLink = escapeHtml(link)

    /* Email is best-effort: the invitation is valid even when mail is not
       configured, and the consumer can copy the link from the dashboard. */
    this.mail.sendMail({
      to: invitation.email,
      subject: `${inviterName} invited you to MCOM VCard`,
      text: `${inviterName} invited you to join their Friends & Family on MCOM VCard.\n\nAccept the invitation: ${link}\n\nThis link expires in 14 days.`,
      html: `<p>${safeInviter} invited you to join their Friends &amp; Family on MCOM VCard.</p><p><a href="${safeLink}">Accept the invitation</a></p><p>This link expires in 14 days.</p>`,
    }).catch(() => undefined)

    await this.invalidate(userId)
    return this.invitationResponse(invitation, inviterName)
  }

  async revokeFamilyInvitation(userId: string, invitationId: string) {
    const invitation = await this.familyInvitationsRepo.findOne({ where: { id: invitationId, inviterUserId: userId } })
    if (!invitation) throw new NotFoundException('Invitation not found')
    if (invitation.status === 'accepted') throw new BadRequestException('Accepted invitations cannot be revoked')

    invitation.status = 'revoked'
    await this.familyInvitationsRepo.save(invitation)
    await this.invalidate(userId)
    return { revoked: true }
  }

  async getFamilyInvitation(userId: string, token: string) {
    const user = await this.requireUser(userId)
    const invitation = await this.familyInvitationsRepo.findOne({
      where: { token },
      relations: { inviter: true },
    })

    if (!invitation) throw new NotFoundException('Invitation not found')
    if (invitation.status !== 'pending') throw new BadRequestException('This invitation is no longer active')
    if (invitation.expiresAt.getTime() <= Date.now()) throw new BadRequestException('This invitation has expired')

    return {
      ...this.invitationResponse(invitation, [invitation.inviter?.firstName, invitation.inviter?.lastName].filter(Boolean).join(' ') || invitation.inviter?.email),
      can_accept: invitation.email.trim().toLowerCase() === user.email.trim().toLowerCase(),
      signed_in_email: user.email,
    }
  }

  async acceptFamilyInvitation(userId: string, token: string) {
    const runTx = this.dataSource
      ? this.dataSource.transaction.bind(this.dataSource)
      : this.familyInvitationsRepo.manager.transaction.bind(this.familyInvitationsRepo.manager)

    const { invitation, inviter } = await runTx(async (manager) => {
      const user = await manager.findOne(User, { where: { id: userId } })
      if (!user) throw new NotFoundException('Customer account not found')

      const invitation = await manager.findOne(FamilyInvitation, {
        where: { token },
        lock: { mode: 'pessimistic_write' },
      })

      if (!invitation) throw new NotFoundException('Invitation not found')
      if (invitation.status !== 'pending') throw new BadRequestException('This invitation is no longer active')
      if (invitation.expiresAt.getTime() <= Date.now()) throw new BadRequestException('This invitation has expired')

      if (invitation.email.trim().toLowerCase() !== user.email.trim().toLowerCase()) {
        throw new BadRequestException(`This invitation is for ${invitation.email}. Sign in with that account to accept it.`)
      }

      const inviter = await manager.findOne(User, { where: { id: invitation.inviterUserId } })
      if (!inviter) throw new NotFoundException('Customer account not found')

      const primaryCard = await manager.findOne(Card, {
        where: { ownerId: inviter.id },
        order: { createdAt: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      })

      if (!primaryCard) throw new BadRequestException('The inviter does not have a card to share yet')

      const inviterMemberships = await manager.find(Membership, {
        where: { userId: inviter.id },
        relations: { tier: true },
        order: { createdAt: 'DESC' },
      })
      const entitlements = await this.resolveFamilyEntitlements(inviter, inviterMemberships)

      const [links, pending] = await Promise.all([
        manager.find(ChildCard, {
          where: { card: { ownerId: inviter.id } },
          relations: { card: true },
        }),
        manager.find(FamilyInvitation, {
          where: { inviterUserId: inviter.id, status: 'pending' },
        }),
      ])

      const live = pending.filter(
        (pendingInv) => pendingInv.id !== invitation.id && pendingInv.expiresAt.getTime() > Date.now(),
      )
      const familyMembers = links.filter(
        (link) => (link.relationshipType ?? (String(link.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')) === 'FAMILY',
      ).length
      const friendMembers = links.filter(
        (link) => (link.relationshipType ?? (String(link.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')) === 'FRIEND',
      ).length
      const familyPending = live.filter((pendingInv) => pendingInv.kind !== 'Friend').length
      const friendPending = live.filter((pendingInv) => pendingInv.kind === 'Friend').length

      const isFriend = invitation.kind === 'Friend' || String(invitation.relationship || '').trim().toLowerCase() === 'friend'
      const limit = isFriend ? entitlements.friendCards : entitlements.familyCards
      const used = isFriend ? friendMembers + friendPending : familyMembers + familyPending

      if (used >= limit) {
        throw new BadRequestException('The inviter has no allowance left for this invitation. Ask them to contact MCOM Support.')
      }

      const existing = await manager.findOne(ChildCard, {
        where: { cardId: primaryCard.id, childId: user.id },
      })

      if (!existing) {
        await manager.save(
          ChildCard,
          manager.create(ChildCard, {
            cardId: primaryCard.id,
            childId: user.id,
            relationship: invitation.relationship,
            relationshipType: isFriend ? 'FRIEND' : 'FAMILY',
            canView: true,
            canUseWallet: !isFriend,
            canManage: false,
            walletAllocation: isFriend ? null : 0,
            // The invitation is the consumer's allocation confirmation. Lock it
            // immediately so it cannot be moved between FAMILY/FRIEND without
            // the Admin unlock workflow.
            isLocked: true,
            lockedAt: new Date(),
            lockedByUserId: inviter.id,
            unlockStatus: 'none',
          }),
        )
      }

      invitation.status = 'accepted'
      invitation.acceptedBy = user.id
      invitation.acceptedAt = new Date()
      await manager.save(FamilyInvitation, invitation)

      return { invitation, inviter }
    })

    await Promise.all([this.invalidate(inviter.id), this.invalidate(userId)])

    return {
      accepted: true,
      invitation: this.invitationResponse(invitation),
      relationship: invitation.relationship,
      inviter_name: [inviter.firstName, inviter.lastName].filter(Boolean).join(' ') || inviter.email,
    }
  }

  private async requireUser(userId: string): Promise<User> {
    const user = await this.usersService.findById(userId)
    if (!user) throw new NotFoundException('Customer account not found')
    return user
  }

  async invalidate(userId: string) {
    await Promise.all([
      this.cache.del(this.cacheKey(userId, 'profile')),
      this.cache.del(this.cacheKey(userId, 'dashboard')),
    ])
  }

  private cacheKey(userId: string, suffix: string) {
    return `consumer:${userId}:${suffix}`
  }

  private page(query: ConsumerPageQueryDto) {
    const page = Math.max(1, Number(query.page) || 1)
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20))
    return { page, limit }
  }

  private meta(page: number, limit: number, total: number): PageMeta {
    return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  }
}
