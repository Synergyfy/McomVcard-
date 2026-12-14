import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import * as crypto from 'crypto'
import { DataSource, In, Not, Repository } from 'typeorm'
import { VoucherVendor } from './entities/voucher-vendor.entity'
import { Voucher } from './entities/voucher.entity'
import { VoucherTransaction } from './entities/voucher-transaction.entity'
import {
  ClaimECardDto,
  CreateVoucherDto,
  CreateVoucherVendorDto,
  RedeemECardByCodeDto,
  RedeemVoucherDto,
  UpdateVoucherVendorDto,
  VerifyECardDto,
} from './dto/voucher.dto'
import {
  VoucherResponseDto,
  VoucherTransactionResponseDto,
  VoucherVendorDetailDto,
  VoucherVendorResponseDto,
  ecardClaimUrl,
} from './dto/voucher-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { RedeemableItemResponseDto } from './dto/redeemable-item-response.dto'
import { Business } from '../businesses/entities/business.entity'
import { ChildCard } from '../child-cards/entities/child-card.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { findDefaultTier, findTierByIdentity, isMembershipActive } from '../memberships/utils/tier-resolver'
import { User } from '../users/entities/user.entity'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { CapabilitiesService } from '../capabilities/capabilities.service'
import { MailService } from '../mail/mail.service'
import { escapeHtml } from '../mail/html-escape.util'

export type VoucherActor = UserResponseDto & { roles?: string[] }

const VALID_STATUSES = [
  'AVAILABLE',
  'ASSIGNED',
  'PARTIALLY_REDEEMED',
  'partially_redeemed',
  'REDEEMED',
  'EXPIRED',
  'CANCELLED',
]

@Injectable()
export class VouchersService {
  constructor(
    @InjectRepository(VoucherVendor) private vendorsRepo: Repository<VoucherVendor>,
    @InjectRepository(Voucher) private vouchersRepo: Repository<Voucher>,
    @InjectRepository(VoucherTransaction) private transactionsRepo: Repository<VoucherTransaction>,
    private readonly dataSource: DataSource,
    @Optional() @InjectRepository(Business) private readonly businessesRepo?: Repository<Business>,
    @Optional() @InjectRepository(ChildCard) private readonly childCardsRepo?: Repository<ChildCard>,
    @Optional() private readonly capabilities?: CapabilitiesService,
    @Optional() private readonly mail?: MailService,
  ) {}

  private isAdmin(actor?: VoucherActor | string): boolean {
    if (!actor || typeof actor === 'string') return false
    if (Array.isArray(actor.roles) && actor.roles.some((r) => String(r).toUpperCase() === 'ADMIN')) {
      return true
    }
    return String(actor.role ?? '').toUpperCase() === 'ADMIN'
  }

  private actorId(actor: VoucherActor | string): string {
    return typeof actor === 'string' ? actor : actor.id
  }

  private normalizeEmail(email?: string | null): string | null {
    const value = String(email ?? '').trim().toLowerCase()
    return value || null
  }

  private createClaimToken(): string {
    return crypto.randomBytes(24).toString('hex')
  }

  /**
   * Business plan eCard entitlements live on the business owner's plan.
   * Admin remains exempt so support can intervene.
   */
  async assertBusinessCanIssueECard(
    actor: VoucherActor | undefined,
    businessId: string | null,
    faceValue: number,
  ): Promise<void> {
    return this.assertBusinessECardEntitlement(actor, businessId, faceValue)
  }

  private async assertBusinessECardEntitlement(
    actor: VoucherActor | undefined,
    businessId: string | null,
    faceValue: number,
  ): Promise<void> {
    if (!actor || this.isAdmin(actor) || !businessId || !this.businessesRepo || !this.capabilities) {
      return
    }

    const business = await this.businessesRepo.findOne({
      where: { id: businessId },
      select: ['id', 'ownerId'],
    })
    if (!business) return

    const resolved = await this.capabilities.resolveForUser(business.ownerId)
    if (!resolved.allowed) {
      throw new ForbiddenException('An active business plan is required to issue eCards')
    }

    const feature = resolved.capabilities['eCards']
    if (!feature || feature.mode === 'disabled') {
      throw new ForbiddenException('Your current business plan does not include eCards')
    }

    const valueCap = resolved.capabilities['maxECardValue']
    if (valueCap?.mode === 'disabled') {
      throw new ForbiddenException('Your current business plan does not allow eCard face values')
    }
    if (valueCap?.mode === 'limited' && valueCap.limit !== null && Number(faceValue) > valueCap.limit) {
      throw new BadRequestException(
        `eCard face value exceeds your plan limit of ${valueCap.limit.toFixed(2)}`,
      )
    }

    const countCap = resolved.capabilities['maxECardsIssued']
    if (countCap?.mode === 'disabled') {
      throw new ForbiddenException('Your current business plan does not allow issuing eCards')
    }
    if (countCap?.mode === 'limited' && countCap.limit !== null) {
      const liveCount = await this.vouchersRepo.count({
        where: {
          businessId,
          status: Not(In(['REDEEMED', 'EXPIRED', 'CANCELLED'])),
        },
      })
      if (liveCount >= countCap.limit) {
        throw new ForbiddenException(
          `Your plan allows at most ${countCap.limit} live eCards — cancel or redeem an existing eCard first`,
        )
      }
    }
  }

  private async sendECardClaimEmail(voucher: Voucher): Promise<void> {
    if (!this.mail || !voucher.recipientEmail) return

    const base = String(
      process.env.WEB_PUBLIC_URL || process.env.API_PUBLIC_URL || 'http://localhost:9023',
    )
      .replace(/\/+$/, '')
      .replace(/\/api$/, '')
    const claimUrl = voucher.claimToken
      ? ecardClaimUrl(voucher.claimToken)
      : `${base}/c/ecards`
    if (!claimUrl) return

    let businessName = 'MCOM eCard'
    if (voucher.businessId && this.businessesRepo) {
      const business = await this.businessesRepo.findOne({
        where: { id: voucher.businessId },
        select: ['id', 'name'],
      })
      if (business?.name) businessName = business.name
    }

    const safeBusiness = escapeHtml(businessName)
    const safeTitle = escapeHtml(voucher.title)
    const safeUrl = escapeHtml(claimUrl)
    const expiry = voucher.expiresAt
      ? `This eCard expires on ${voucher.expiresAt.toLocaleDateString('en-GB')}.`
      : 'This eCard has no expiry date.'
    const action = voucher.claimToken ? 'Claim your eCard' : 'Open your eCard wallet'
    const intro = voucher.claimToken
      ? `${businessName} sent you ${voucher.title}.\n\nClaim it: ${claimUrl}\n\n${expiry}`
      : `${businessName} added ${voucher.title} to your MCOM VCard wallet.\n\nOpen it: ${claimUrl}\n\n${expiry}`

    await this.mail
      .sendMail({
        to: voucher.recipientEmail,
        subject: `${businessName} sent you an eCard`,
        text: intro,
        html: `<p><strong>${safeBusiness}</strong> sent you <strong>${safeTitle}</strong>.</p><p><a href="${safeUrl}">${action}</a></p><p>${escapeHtml(expiry)}</p>`,
      })
      .catch(() => undefined)
  }

  /**
   * Enforce the consumer's VCard level eCard allowance before an eCard is
   * assigned to them (direct issuance or self-claim). Admin tiers define
   * `e_card_allowed`, `max_e_cards` and `e_card_max_value`; this is the
   * server-side counterpart to the chips shown on /c/progress.
   */
  async assertConsumerECardAllowance(userId: string, faceValue: number): Promise<void> {
    if (!userId) return
    const userRepo = this.dataSource.getRepository(User)
    const user = await userRepo.findOne({
      where: { id: userId },
      select: ['id', 'mcomMembershipLevel', 'mcomMembershipTier'],
    })

    let tier: MembershipTier | null = null
    try {
      const membership = await this.dataSource.getRepository(Membership).findOne({
        where: { userId, status: 'active' },
        relations: { tier: true },
        order: { startedAt: 'DESC' },
      })
      tier = isMembershipActive(membership) ? (membership?.tier ?? null) : null
    } catch {
      tier = null
    }

    if (!tier) {
      tier = await findTierByIdentity(
        this.dataSource.getRepository(MembershipTier),
        user?.mcomMembershipLevel,
        user?.mcomMembershipTier,
      )
    }

    // Consumers enter through a business and may not have an explicit
    // membership row yet; apply the Admin-defined entry level so the eCard
    // allowance is never silently unbounded.
    if (!tier) {
      tier = await findDefaultTier(this.dataSource.getRepository(MembershipTier))
    }

    // No configured level means no configured cap; do not invent one here.
    if (!tier) return

    if (tier.eCardAllowed === false) {
      throw new ForbiddenException(`Your ${tier.name} VCard level does not include eCards`)
    }

    if (tier.eCardMaxValue != null && Number(faceValue) > Number(tier.eCardMaxValue)) {
      throw new BadRequestException(
        `This eCard value exceeds the ${tier.name} level limit of ${Number(tier.eCardMaxValue).toFixed(2)}`,
      )
    }

    if (tier.maxECards != null && Number(tier.maxECards) >= 0) {
      const activeCount = await this.vouchersRepo.count({
        where: {
          assignedToUserId: userId,
          status: Not(In(['REDEEMED', 'EXPIRED', 'CANCELLED'])),
        },
      })
      if (activeCount >= Number(tier.maxECards)) {
        throw new ForbiddenException(
          `Your ${tier.name} VCard level allows at most ${tier.maxECards} active eCards`,
        )
      }
    }
  }

  private async getOwnedBusinessIds(userId: string): Promise<string[]> {
    if (!this.businessesRepo) return []
    const rows = await this.businessesRepo.find({
      where: { ownerId: userId },
      select: ['id'],
    })
    return rows.map((b) => b.id)
  }

  private async assertCanCreate(actor: VoucherActor, dto: CreateVoucherDto): Promise<{ businessId: string | null }> {
    const admin = this.isAdmin(actor)
    if (dto.business_id) {
      if (!this.businessesRepo) {
        if (!admin) throw new ForbiddenException('Only admins or owning business owners can issue eCards')
        return { businessId: dto.business_id }
      }
      const business = await this.businessesRepo.findOne({ where: { id: dto.business_id } })
      if (!business) throw new NotFoundException('Business not found')
      if (!admin && business.ownerId !== actor.id) {
        throw new ForbiddenException('You do not own this business')
      }
      return { businessId: business.id }
    }

    if (admin) {
      return { businessId: null }
    }

    const roles = Array.isArray(actor.roles) ? actor.roles.map((r) => String(r).toUpperCase()) : []
    const ownedIds = await this.getOwnedBusinessIds(actor.id)
    if (!roles.includes('BUSINESS_OWNER') && ownedIds.length === 0) {
      throw new ForbiddenException('Only admins or business owners can issue eCards')
    }
    if (ownedIds.length === 0) {
      throw new ForbiddenException('You must own a business to issue eCards')
    }
    return { businessId: ownedIds[0] }
  }

  private async resolveVendorId(dto: CreateVoucherDto, businessId: string | null): Promise<string> {
    if (dto.vendor_id) {
      await this.findVendor(dto.vendor_id)
      return dto.vendor_id
    }

    let vendorName = 'MCOM eCard'
    if (businessId && this.businessesRepo) {
      const business = await this.businessesRepo.findOne({ where: { id: businessId } })
      if (business?.name) vendorName = business.name
    }

    let vendor = await this.vendorsRepo.findOne({ where: { name: vendorName } })
    if (!vendor) {
      vendor = await this.vendorsRepo.save(
        this.vendorsRepo.create({
          name: vendorName,
          description: 'Auto-provisioned eCard issuer vendor',
          status: 'active',
        }),
      )
    }
    return vendor.id
  }

  private async assertCanView(voucher: Voucher, actor: VoucherActor): Promise<void> {
    if (this.isAdmin(actor)) return
    if (voucher.assignedToUserId === actor.id) return
    if (voucher.issuerUserId === actor.id) return
    if (voucher.businessId) {
      const ownedIds = await this.getOwnedBusinessIds(actor.id)
      if (ownedIds.includes(voucher.businessId)) return
    }
    throw new ForbiddenException('You do not have access to this eCard')
  }

  // ── Vendors ──────────────────────────────────────────────────────────────

  async createVendor(dto: CreateVoucherVendorDto) {
    const saved = await this.vendorsRepo.save(
      this.vendorsRepo.create({
        name: dto.name,
        description: dto.description ?? null,
        website: dto.website ?? null,
      }),
    )

    return ApiResponse.success(VoucherVendorResponseDto.fromEntity(saved), 'Voucher vendor created', 201)
  }

  async listVendors() {
    const vendors = await this.vendorsRepo.find({ order: { name: 'ASC' } })

    return ApiResponse.success(
      vendors.map((vendor) => VoucherVendorResponseDto.fromEntity(vendor)),
      'Voucher vendors retrieved',
      200,
    )
  }

  async getVendor(id: string) {
    const vendor = await this.findVendor(id)
    const voucherCount = await this.vouchersRepo.count({ where: { vendorId: id } })

    return ApiResponse.success(VoucherVendorDetailDto.fromEntity(vendor, voucherCount), 'Voucher vendor retrieved', 200)
  }

  async updateVendor(id: string, dto: UpdateVoucherVendorDto) {
    await this.findVendor(id)

    await this.vendorsRepo.update({ id }, {
      name: dto.name,
      description: dto.description,
      website: dto.website,
      status: dto.status,
    })

    const updated = await this.findVendor(id)

    return ApiResponse.success(VoucherVendorResponseDto.fromEntity(updated), 'Voucher vendor updated', 200)
  }

  async removeVendor(id: string) {
    await this.findVendor(id)

    await this.vendorsRepo.delete({ id })

    return ApiResponse.message('Voucher vendor removed', 200)
  }

  // ── Vouchers / eCards ────────────────────────────────────────────────────

  async createVoucher(dto: CreateVoucherDto, actor?: VoucherActor) {
    let businessId = dto.business_id ?? null
    let issuerUserId: string | null = null

    if (actor) {
      const resolved = await this.assertCanCreate(actor, dto)
      businessId = resolved.businessId
      issuerUserId = actor.id
    } else if (!dto.vendor_id && !dto.business_id) {
      throw new BadRequestException('vendor_id or business_id is required')
    }

    if (dto.open_claim && dto.assigned_to_user_id) {
      throw new BadRequestException('open_claim cannot be combined with assigned_to_user_id')
    }

    if (dto.assigned_child_card_id && !dto.assigned_to_user_id && !dto.recipient_email) {
      throw new BadRequestException(
        'assigned_to_user_id or recipient_email is required when assigned_child_card_id is provided',
      )
    }

    await this.assertBusinessECardEntitlement(actor, businessId, Number(dto.value))

    const vendorId = await this.resolveVendorId(dto, businessId)

    const code = (dto.code?.trim().toUpperCase()) || `ECARD-${crypto.randomBytes(5).toString('hex').toUpperCase()}`
    const existing = await this.vouchersRepo.findOne({ where: { code } })
    if (existing) throw new BadRequestException('A voucher with this code already exists')

    const validFrom = dto.valid_from ? new Date(dto.valid_from) : null
    const expiresAt = dto.expires_at ? new Date(dto.expires_at) : null
    if (validFrom && expiresAt && expiresAt <= validFrom) {
      throw new BadRequestException('expires_at must be after valid_from')
    }

    const recipientEmail = this.normalizeEmail(dto.recipient_email)
    let assignedUserId = dto.assigned_to_user_id ?? null
    const usersRepo = this.dataSource.getRepository(User)

    if (recipientEmail) {
      const recipient = await usersRepo.findOne({
        where: { email: recipientEmail },
        select: ['id', 'email'],
      })
      if (recipient) {
        if (assignedUserId && assignedUserId !== recipient.id) {
          throw new BadRequestException('recipient_email does not match assigned_to_user_id')
        }
        assignedUserId = recipient.id
      }
    }

    if (assignedUserId && recipientEmail) {
      const assigned = await usersRepo.findOne({
        where: { id: assignedUserId },
        select: ['id', 'email'],
      })
      if (assigned && this.normalizeEmail(assigned.email) !== recipientEmail) {
        throw new BadRequestException('recipient_email does not match assigned_to_user_id')
      }
    }

    if (dto.assigned_child_card_id) {
      if (!assignedUserId) {
        throw new BadRequestException(
          'assigned_to_user_id or a registered recipient_email is required when assigned_child_card_id is provided',
        )
      }
      const childCardsRepo = this.childCardsRepo ?? this.dataSource.getRepository(ChildCard)
      const subcard = await childCardsRepo.findOne({
        where: { id: dto.assigned_child_card_id },
        relations: { card: true },
      })
      if (!subcard) throw new NotFoundException('Assigned subcard not found')
      if (!subcard.card || subcard.card.ownerId !== assignedUserId) {
        throw new ForbiddenException('The eCard recipient does not own the assigned subcard')
      }
      const rel = String(subcard.relationshipType ?? 'FAMILY').toUpperCase()
      if (rel === 'FAMILY' && dto.allow_family_subcard === false) {
        throw new BadRequestException('This eCard does not allow FAMILY subcard attachment')
      }
      if (rel === 'FRIEND' && dto.allow_friend_subcard === false) {
        throw new BadRequestException('This eCard does not allow FRIEND subcard attachment')
      }
    }

    const isPreAssigned = Boolean(assignedUserId)
    // Every eCard gets a claim token so the issuer can always share a claim
    // link. For pre-assigned cards the token is mostly a convenience; the
    // recipient already sees it in their wallet.
    const claimToken = this.createClaimToken()

    if (assignedUserId) {
      await this.assertConsumerECardAllowance(assignedUserId, Number(dto.value))
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const voucher = await manager.save(
        this.vouchersRepo.create({
          vendorId,
          businessId,
          issuerUserId,
          assignedChildCardId: dto.assigned_child_card_id ?? null,
          code,
          title: dto.title,
          description: dto.description ?? null,
          value: dto.value,
          remainingBalance: dto.value,
          minimumSpend: dto.minimum_spend ?? 0,
          validFrom,
          allowedBusinessIds: dto.allowed_business_ids ?? [],
          allowedProductIds: dto.allowed_product_ids ?? [],
          allowedLocationIds: dto.allowed_location_ids ?? [],
          allowFamilySubcard: dto.allow_family_subcard ?? true,
          allowFriendSubcard: dto.allow_friend_subcard ?? true,
          currency: dto.currency ?? 'GBP',
          expiresAt,
          status: isPreAssigned ? 'ASSIGNED' : 'AVAILABLE',
          assignedToUserId: assignedUserId,
          assignedAt: isPreAssigned ? new Date() : null,
          recipientEmail,
          claimToken,
          claimedAt: null,
        }),
      )

      await manager.save(
        this.transactionsRepo.create({
          voucherId: voucher.id,
          type: 'CREATED',
          userId: issuerUserId,
          businessId,
          note: 'eCard created',
        }),
      )

      if (isPreAssigned) {
        await manager.save(
          this.transactionsRepo.create({
            voucherId: voucher.id,
            type: 'ASSIGNED',
            userId: assignedUserId,
            businessId,
            note: 'eCard assigned on issuance',
          }),
        )
      }

      return voucher
    })

    const voucher = await this.loadVoucher(saved.id)
    await this.sendECardClaimEmail(voucher)

    return ApiResponse.success(VoucherResponseDto.fromEntity(voucher, voucher.vendor), 'Voucher created', 201)
  }

  async listVouchers(actorOrUserId: VoucherActor | string, status?: string, businessId?: string) {
    if (status && !VALID_STATUSES.includes(status)) {
      throw new BadRequestException('Invalid voucher status filter')
    }

    const userId = this.actorId(actorOrUserId)
    const admin = this.isAdmin(actorOrUserId)
    const ownedBusinessIds = admin ? [] : await this.getOwnedBusinessIds(userId)

    const qb = this.vouchersRepo
      .createQueryBuilder('v')
      .leftJoinAndSelect('v.vendor', 'vendor')
      .orderBy('v.createdAt', 'DESC')

    if (status) {
      qb.andWhere('v.status = :status', { status })
    }

    if (businessId) {
      if (!admin && !ownedBusinessIds.includes(businessId)) {
        throw new ForbiddenException('You do not have access to this business eCards')
      }
      qb.andWhere('v.businessId = :businessId', { businessId })
    } else if (!admin) {
      if (ownedBusinessIds.length > 0) {
        qb.andWhere(
          '(v.assignedToUserId = :userId OR v.issuerUserId = :userId OR v.businessId IN (:...ownedBusinessIds))',
          { userId, ownedBusinessIds },
        )
      } else {
        qb.andWhere('v.assignedToUserId = :userId', { userId })
      }
    }

    const vouchers = await qb.getMany()

    const enriched = await Promise.all(
      vouchers.map(async (voucher) => {
        const current = await this.applyExpiry(voucher.id)
        return VoucherResponseDto.fromEntity(current, current.vendor)
      }),
    )

    return ApiResponse.success(enriched, 'Vouchers retrieved', 200)
  }

  async getVoucher(id: string, actor?: VoucherActor) {
    const current = await this.applyExpiry(id)
    const voucher = await this.loadVoucher(current.id)
    if (actor) {
      await this.assertCanView(voucher, actor)
    }

    return ApiResponse.success(VoucherResponseDto.fromEntity(voucher, voucher.vendor), 'Voucher retrieved', 200)
  }

  async claimVoucher(userId: string, id: string, idempotencyKey?: string) {
    const cleanKey = idempotencyKey?.trim() || null

    // Enforce the consumer's level allowance before claiming. Re-checked
    // against the persisted status count, not a client-supplied number.
    const claimable = await this.vouchersRepo.findOne({ where: { id }, select: ['id', 'value'] })
    if (claimable) {
      await this.assertConsumerECardAllowance(userId, Number(claimable.value ?? 0))
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        const voucher = await manager.findOne(Voucher, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        })
        if (!voucher) throw new NotFoundException('Voucher not found')

        if (cleanKey) {
          const existingTx = await manager.findOne(VoucherTransaction, {
            where: { idempotencyKey: cleanKey },
          })
          if (existingTx) {
            if (existingTx.userId !== userId) {
              throw new ForbiddenException('Idempotency key belongs to a different user')
            }
            if (existingTx.voucherId !== id) {
              throw new ConflictException('Idempotency key already used for a different eCard')
            }
            if (voucher.assignedToUserId && voucher.assignedToUserId !== userId) {
              throw new ForbiddenException('You do not have access to this eCard')
            }
            return
          }
        }

        if (voucher.expiresAt && new Date(voucher.expiresAt) < new Date()) {
          throw new BadRequestException('Voucher has expired')
        }

        if (voucher.recipientEmail) {
          const user = await manager.findOne(User, { where: { id: userId }, select: ['id', 'email'] })
          if (!user || this.normalizeEmail(user.email) !== this.normalizeEmail(voucher.recipientEmail)) {
            throw new ForbiddenException('This eCard was issued to a different email address')
          }
        }

        if (voucher.status === 'ASSIGNED' && voucher.assignedToUserId === userId) {
          return
        }

        if (voucher.status !== 'AVAILABLE') {
          throw new BadRequestException('Voucher is not available to claim')
        }

        await manager.save(
          this.transactionsRepo.create({
            voucherId: voucher.id,
            type: 'ASSIGNED',
            userId,
            idempotencyKey: cleanKey,
            businessId: voucher.businessId ?? null,
            note: 'Voucher claimed by user',
          }),
        )

        await manager.update(
          Voucher,
          { id: voucher.id },
          {
            status: 'ASSIGNED',
            assignedToUserId: userId,
            assignedAt: new Date(),
            claimedAt: new Date(),
          },
        )
      })
    } catch (err) {
      if (cleanKey && this.isUniqueViolation(err, 'uq_voucher_transactions_idempotency_key')) {
        const existingTx =
          typeof this.transactionsRepo.findOne === 'function'
            ? await this.transactionsRepo.findOne({ where: { idempotencyKey: cleanKey } })
            : null
        if (!existingTx) throw err
        if (existingTx.userId !== userId) {
          throw new ForbiddenException('Idempotency key belongs to a different user')
        }
        if (existingTx.voucherId !== id) {
          throw new ConflictException('Idempotency key already used for a different eCard')
        }
        const updated = await this.loadVoucher(id)
        if (updated.assignedToUserId && updated.assignedToUserId !== userId) {
          throw new ForbiddenException('You do not have access to this eCard')
        }
        return ApiResponse.success(VoucherResponseDto.fromEntity(updated, updated.vendor), 'Voucher claimed', 200)
      }
      throw err
    }

    const updated = await this.loadVoucher(id)

    return ApiResponse.success(VoucherResponseDto.fromEntity(updated, updated.vendor), 'Voucher claimed', 200)
  }

  /**
   * Claim an eCard using the code shared by the business or the token embedded
   * in a claim email. This closes the gap where unassigned eCards had no
   * consumer-facing discovery/claim path.
   */
  async claimVoucherByCode(userId: string, dto: ClaimECardDto) {
    const code = dto.code?.trim().toUpperCase() || null
    const token = dto.token?.trim() || null

    if ((code && token) || (!code && !token)) {
      throw new BadRequestException('Provide exactly one of code or token')
    }

    const voucher = await this.vouchersRepo.findOne({
      where: code ? { code } : { claimToken: token as string },
      select: ['id', 'assignedToUserId', 'status'],
    })
    if (!voucher) throw new NotFoundException('eCard not found or claim link has expired')

    if (voucher.assignedToUserId === userId) {
      const current = await this.loadVoucher(voucher.id)
      return ApiResponse.success(
        VoucherResponseDto.fromEntity(current, current.vendor),
        'eCard already claimed',
        200,
      )
    }

    return this.claimVoucher(userId, voucher.id, dto.idempotency_key)
  }

  private async assertCanManage(voucher: Voucher, actor: VoucherActor): Promise<void> {
    if (this.isAdmin(actor)) return
    if (voucher.issuerUserId === actor.id) return
    if (voucher.businessId) {
      const ownedIds = await this.getOwnedBusinessIds(actor.id)
      if (ownedIds.includes(voucher.businessId)) return
    }
    throw new ForbiddenException('You do not manage this eCard')
  }

  async getClaimLink(id: string, actor: VoucherActor) {
    const voucher = await this.loadVoucher(id)
    await this.assertCanManage(voucher, actor)

    return ApiResponse.success(
      {
        id: voucher.id,
        status: voucher.status,
        recipient_email: voucher.recipientEmail ?? null,
        claim_url: ecardClaimUrl(voucher.claimToken),
        claimed_at: voucher.claimedAt ? voucher.claimedAt.toISOString() : null,
      },
      'eCard claim link retrieved',
      200,
    )
  }

  async resendClaim(id: string, actor: VoucherActor) {
    const voucher = await this.loadVoucher(id)
    await this.assertCanManage(voucher, actor)

    if (!voucher.recipientEmail) {
      throw new BadRequestException('This eCard has no recipient email')
    }
    if (voucher.status === 'REDEEMED' || voucher.status === 'CANCELLED' || voucher.status === 'EXPIRED') {
      throw new BadRequestException('This eCard can no longer be claimed')
    }

    voucher.claimToken = voucher.claimToken ?? this.createClaimToken()
    await this.vouchersRepo.update({ id: voucher.id }, { claimToken: voucher.claimToken })
    await this.sendECardClaimEmail(voucher)

    return ApiResponse.success(
      {
        id: voucher.id,
        recipient_email: voucher.recipientEmail,
        claim_url: ecardClaimUrl(voucher.claimToken),
      },
      'eCard claim email resent',
      200,
    )
  }

  private async assertBusinessRedeemAccess(actor: VoucherActor, businessId: string): Promise<void> {
    if (this.isAdmin(actor)) return
    const ownedIds = await this.getOwnedBusinessIds(actor.id)
    if (!ownedIds.includes(businessId)) {
      throw new ForbiddenException('You do not manage this business')
    }
  }

  private evaluateECardEligibility(
    voucher: Voucher,
    dto: VerifyECardDto,
  ): { eligible: boolean; reason: string | null } {
    const now = new Date()
    const allowedStates = ['ASSIGNED', 'PARTIALLY_REDEEMED', 'partially_redeemed']
    if (!allowedStates.includes(voucher.status)) {
      return { eligible: false, reason: 'This eCard is not assigned or is no longer redeemable' }
    }
    if (voucher.validFrom && new Date(voucher.validFrom) > now) {
      return { eligible: false, reason: 'This eCard is not valid yet' }
    }
    if (voucher.expiresAt && new Date(voucher.expiresAt) < now) {
      return { eligible: false, reason: 'This eCard has expired' }
    }

    const minSpend = Number(voucher.minimumSpend ?? 0)
    if (
      minSpend > 0 &&
      (dto.order_amount === undefined || dto.order_amount === null || Number(dto.order_amount) < minSpend)
    ) {
      return {
        eligible: false,
        reason: `Minimum order spend of ${minSpend.toFixed(2)} is required`,
      }
    }

    const allowedBiz = Array.isArray(voucher.allowedBusinessIds) ? voucher.allowedBusinessIds : []
    if (allowedBiz.length > 0 && !allowedBiz.includes(dto.business_id)) {
      return { eligible: false, reason: 'This eCard is not valid for this business' }
    }

    const allowedProd = Array.isArray(voucher.allowedProductIds) ? voucher.allowedProductIds : []
    if (allowedProd.length > 0 && (!dto.product_id || !allowedProd.includes(dto.product_id))) {
      return { eligible: false, reason: 'This eCard is not valid for this product' }
    }

    const allowedLoc = Array.isArray(voucher.allowedLocationIds) ? voucher.allowedLocationIds : []
    if (allowedLoc.length > 0 && (!dto.location_id || !allowedLoc.includes(dto.location_id))) {
      return { eligible: false, reason: 'This eCard is not valid at this location' }
    }

    const balance =
      voucher.remainingBalance !== null && voucher.remainingBalance !== undefined
        ? Number(voucher.remainingBalance)
        : Number(voucher.value)
    if (balance <= 0) {
      return { eligible: false, reason: 'This eCard has no remaining balance' }
    }

    return { eligible: true, reason: null }
  }

  async verifyECard(actor: VoucherActor, dto: VerifyECardDto) {
    await this.assertBusinessRedeemAccess(actor, dto.business_id)

    const found = await this.vouchersRepo.findOne({
      where: { code: dto.code.trim().toUpperCase() },
      relations: { vendor: true },
    })
    if (!found) throw new NotFoundException('eCard not found')

    const voucher = await this.applyExpiry(found.id)
    const eligibility = this.evaluateECardEligibility(voucher, dto)

    if (!this.isAdmin(actor)) {
      const ownedBusinesses = await this.getOwnedBusinessIds(actor.id)
      const isIssuingOwner = Boolean(
        voucher.issuerUserId === actor.id ||
          (voucher.businessId && ownedBusinesses.includes(voucher.businessId)),
      )
      const allowedBusinesses = Array.isArray(voucher.allowedBusinessIds)
        ? voucher.allowedBusinessIds
        : []
      if (!isIssuingOwner && !allowedBusinesses.includes(dto.business_id)) {
        throw new ForbiddenException('This eCard was not issued by your business and is not valid here')
      }
    }

    let holder: { id: string; name: string; email: string } | null = null
    if (voucher.assignedToUserId) {
      const user = await this.dataSource.getRepository(User).findOne({
        where: { id: voucher.assignedToUserId },
        select: ['id', 'email', 'firstName', 'lastName'],
      })
      if (user) {
        holder = {
          id: user.id,
          name: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email,
          email: user.email,
        }
      }
    }

    return ApiResponse.success(
      {
        eligible: eligibility.eligible,
        reason: eligibility.reason,
        eCard: {
          id: voucher.id,
          code: voucher.code,
          title: voucher.title,
          description: voucher.description,
          currency: voucher.currency,
          value: Number(voucher.value),
          remaining_balance:
            voucher.remainingBalance !== null && voucher.remainingBalance !== undefined
              ? Number(voucher.remainingBalance)
              : Number(voucher.value),
          minimum_spend: Number(voucher.minimumSpend ?? 0),
          status: voucher.status,
          expires_at: voucher.expiresAt ? voucher.expiresAt.toISOString() : null,
        },
        holder,
      },
      eligibility.eligible ? 'eCard is eligible' : 'eCard is not eligible',
      200,
    )
  }

  async redeemECardByCode(
    actor: VoucherActor,
    dto: RedeemECardByCodeDto,
    headerIdempotencyKey?: string,
  ) {
    await this.assertBusinessRedeemAccess(actor, dto.business_id)

    const found = await this.vouchersRepo.findOne({
      where: { code: dto.code.trim().toUpperCase() },
      select: ['id'],
    })
    if (!found) throw new NotFoundException('eCard not found')

    const result = await this.redeemVoucher(
      actor,
      found.id,
      {
        amount: dto.amount,
        order_amount: dto.order_amount,
        business_id: dto.business_id,
        product_id: dto.product_id,
        location_id: dto.location_id,
        idempotency_key: dto.idempotency_key,
      },
      dto.idempotency_key ?? headerIdempotencyKey,
    )

    return result
  }

  async listBusinessRedemptions(actor: VoucherActor, businessId: string) {
    await this.assertBusinessRedeemAccess(actor, businessId)

    const transactions = await this.transactionsRepo.find({
      where: {
        businessId,
        type: In(['REDEEMED', 'PARTIALLY_REDEEMED']),
      },
      relations: { voucher: true },
      order: { createdAt: 'DESC' },
      take: 100,
    })

    return ApiResponse.success(
      transactions.map((tx) => ({
        id: tx.id,
        voucher_id: tx.voucherId,
        code: tx.voucher?.code ?? null,
        title: tx.voucher?.title ?? null,
        type: tx.type,
        order_amount: tx.orderAmount,
        note: tx.note,
        created_at: tx.createdAt ? tx.createdAt.toISOString() : null,
      })),
      'eCard redemptions retrieved',
      200,
    )
  }

  async redeemVoucher(
    actorOrUserId: VoucherActor | string,
    id: string,
    dto?: RedeemVoucherDto,
    headerIdempotencyKey?: string,
  ) {
    const userId = this.actorId(actorOrUserId)
    const actorObj: VoucherActor | undefined = typeof actorOrUserId === 'string' ? undefined : actorOrUserId
    const admin = this.isAdmin(actorOrUserId)
    const ownedBusinessIds = admin ? [] : await this.getOwnedBusinessIds(userId)
    const cleanKey = (dto?.idempotency_key || headerIdempotencyKey)?.trim() || null

    try {
      await this.dataSource.transaction(async (manager) => {
        const voucher = await manager.findOne(Voucher, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        })
        if (!voucher) throw new NotFoundException('Voucher not found')

        if (cleanKey) {
          const existingTx = await manager.findOne(VoucherTransaction, {
            where: { idempotencyKey: cleanKey },
          })
          if (existingTx) {
            if (existingTx.userId !== userId) {
              throw new ForbiddenException('Idempotency key belongs to a different user')
            }
            if (existingTx.voucherId !== id) {
              throw new ConflictException('Idempotency key already used for a different eCard')
            }
            if (actorObj) {
              await this.assertCanView(voucher, actorObj)
            } else if (voucher.assignedToUserId !== userId && voucher.issuerUserId !== userId) {
              throw new ForbiddenException('You do not have access to this eCard')
            }
            return
          }
        }

        const isIssuingOwner = Boolean(
          voucher.issuerUserId === userId ||
            (voucher.businessId && ownedBusinessIds.includes(voucher.businessId)),
        )
        const allowedBusinesses = Array.isArray(voucher.allowedBusinessIds)
          ? voucher.allowedBusinessIds
          : []
        const isAllowedBusiness = Boolean(
          dto?.business_id && allowedBusinesses.includes(dto.business_id),
        )

        if (voucher.assignedToUserId) {
          if (
            voucher.assignedToUserId !== userId &&
            !admin &&
            !isIssuingOwner &&
            !isAllowedBusiness
          ) {
            throw new ForbiddenException('You can only redeem vouchers assigned to you or your business')
          }
        } else if (!admin && !isIssuingOwner) {
          throw new BadRequestException('Voucher is not assigned')
        }

        const allowedStates = ['ASSIGNED', 'PARTIALLY_REDEEMED', 'partially_redeemed']
        if (!allowedStates.includes(voucher.status)) {
          throw new BadRequestException('Voucher is not redeemable in its current status')
        }

        const now = new Date()
        if (voucher.validFrom && new Date(voucher.validFrom) > now) {
          throw new BadRequestException('eCard is not valid yet')
        }
        if (voucher.expiresAt && new Date(voucher.expiresAt) < now) {
          throw new BadRequestException('Voucher has expired')
        }

        const minSpend = Number(voucher.minimumSpend ?? 0)
        if (minSpend > 0) {
          if (dto?.order_amount === undefined || dto?.order_amount === null || Number(dto.order_amount) < minSpend) {
            throw new BadRequestException(`Minimum order spend of ${minSpend} is required to redeem this eCard`)
          }
        }

        const allowedBiz = Array.isArray(voucher.allowedBusinessIds) ? voucher.allowedBusinessIds : []
        if (allowedBiz.length > 0) {
          const targetBiz = dto?.business_id ?? voucher.businessId
          if (!targetBiz || !allowedBiz.includes(targetBiz)) {
            throw new BadRequestException('eCard is not valid for this business')
          }
        }

        const allowedProd = Array.isArray(voucher.allowedProductIds) ? voucher.allowedProductIds : []
        if (allowedProd.length > 0) {
          if (!dto?.product_id || !allowedProd.includes(dto.product_id)) {
            throw new BadRequestException('eCard is not valid for this product')
          }
        }

        const allowedLoc = Array.isArray(voucher.allowedLocationIds) ? voucher.allowedLocationIds : []
        if (allowedLoc.length > 0) {
          if (!dto?.location_id || !allowedLoc.includes(dto.location_id)) {
            throw new BadRequestException('eCard is not valid for this location')
          }
        }

        const currentBalance = Number(
          voucher.remainingBalance !== null && voucher.remainingBalance !== undefined
            ? voucher.remainingBalance
            : voucher.value,
        )
        if (currentBalance <= 0) {
          throw new BadRequestException('eCard has no remaining balance')
        }

        const redeemAmount = dto?.amount !== undefined ? Number(dto.amount) : currentBalance
        if (!Number.isFinite(redeemAmount) || redeemAmount <= 0) {
          throw new BadRequestException('Redemption amount must be positive')
        }
        if (redeemAmount > currentBalance) {
          throw new BadRequestException('Redemption amount exceeds remaining eCard balance')
        }

        const nextBalance = Number((currentBalance - redeemAmount).toFixed(2))
        const fullyRedeemed = nextBalance <= 0

        await manager.save(
          this.transactionsRepo.create({
            voucherId: voucher.id,
            type: fullyRedeemed ? 'REDEEMED' : 'PARTIALLY_REDEEMED',
            userId,
            idempotencyKey: cleanKey,
            businessId: dto?.business_id ?? voucher.businessId ?? null,
            productId: dto?.product_id ?? null,
            locationId: dto?.location_id ?? null,
            orderAmount: dto?.order_amount ?? null,
            note: fullyRedeemed ? 'eCard redeemed in full' : `eCard partially redeemed (${redeemAmount})`,
          }),
        )

        await manager.update(
          Voucher,
          { id: voucher.id },
          {
            remainingBalance: nextBalance,
            status: fullyRedeemed ? 'REDEEMED' : 'partially_redeemed',
            redeemedAt: fullyRedeemed ? now : voucher.redeemedAt,
          },
        )
      })
    } catch (err) {
      if (cleanKey && this.isUniqueViolation(err, 'uq_voucher_transactions_idempotency_key')) {
        const existingTx =
          typeof this.transactionsRepo.findOne === 'function'
            ? await this.transactionsRepo.findOne({ where: { idempotencyKey: cleanKey } })
            : null
        if (!existingTx) throw err
        if (existingTx.userId !== userId) {
          throw new ForbiddenException('Idempotency key belongs to a different user')
        }
        if (existingTx.voucherId !== id) {
          throw new ConflictException('Idempotency key already used for a different eCard')
        }
        const updated = await this.loadVoucher(id)
        if (actorObj) {
          await this.assertCanView(updated, actorObj)
        } else if (updated.assignedToUserId !== userId && updated.issuerUserId !== userId) {
          throw new ForbiddenException('You do not have access to this eCard')
        }
        return ApiResponse.success(VoucherResponseDto.fromEntity(updated, updated.vendor), 'Voucher redeemed', 200)
      }
      throw err
    }

    const updated = await this.loadVoucher(id)

    return ApiResponse.success(VoucherResponseDto.fromEntity(updated, updated.vendor), 'Voucher redeemed', 200)
  }

  async cancelVoucher(actorOrUserId: VoucherActor | string, id: string) {
    const userId = this.actorId(actorOrUserId)
    const admin = this.isAdmin(actorOrUserId)
    const ownedBusinessIds = admin ? [] : await this.getOwnedBusinessIds(userId)

    await this.dataSource.transaction(async (manager) => {
      const voucher = await manager.findOne(Voucher, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      })
      if (!voucher) throw new NotFoundException('Voucher not found')

      if (voucher.status === 'REDEEMED') {
        throw new BadRequestException('Redeemed vouchers cannot be cancelled')
      }
      if (voucher.status === 'CANCELLED') {
        throw new BadRequestException('Voucher is already cancelled')
      }

      const isIssuingOwner = Boolean(
        voucher.issuerUserId === userId ||
          (voucher.businessId && ownedBusinessIds.includes(voucher.businessId)),
      )
      const isAssignee = Boolean(voucher.assignedToUserId && voucher.assignedToUserId === userId)

      if (!admin && !isIssuingOwner && !isAssignee) {
        throw new ForbiddenException('You are not authorized to cancel this eCard')
      }

      await manager.update(Voucher, { id: voucher.id }, { status: 'CANCELLED' })

      await manager.save(
        this.transactionsRepo.create({
          voucherId: voucher.id,
          type: 'CANCELLED',
          userId,
          businessId: voucher.businessId ?? null,
          note: isAssignee && !admin ? 'Voucher cancelled by assignee' : 'Voucher cancelled',
        }),
      )
    })

    const updated = await this.loadVoucher(id)

    return ApiResponse.success(VoucherResponseDto.fromEntity(updated, updated.vendor), 'Voucher cancelled', 200)
  }

  async listTransactions(id: string, actor?: VoucherActor) {
    const voucher = await this.applyExpiry(id)
    if (actor) {
      await this.assertCanView(voucher, actor)
    }

    const transactions = await this.transactionsRepo.find({
      where: { voucherId: id },
      order: { createdAt: 'ASC' },
    })

    return ApiResponse.success(
      transactions.map((transaction) => VoucherTransactionResponseDto.fromEntity(transaction)),
      'Voucher transactions retrieved',
      200,
    )
  }

  // ── Redeemable items (consumer discovery) ────────────────────────────────

  async listRedeemableItems() {
    const vouchers = await this.vouchersRepo.find({
      where: { status: 'AVAILABLE' as const },
      relations: { vendor: true },
      order: { createdAt: 'DESC' },
      take: 20,
    })

    const enriched = await Promise.all(
      vouchers.map(async (voucher) => {
        const current = await this.applyExpiry(voucher.id)
        return RedeemableItemResponseDto.fromEntity(current, current.vendor)
      }),
    )

    return ApiResponse.success(enriched, 'Redeemable items retrieved', 200)
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private isUniqueViolation(err: unknown, constraint?: string): boolean {
    const e = err as { code?: string; constraint?: string; driverError?: { code?: string; constraint?: string } } | null
    const code = e?.code ?? e?.driverError?.code
    if (code !== '23505') return false
    if (!constraint) return true
    const errConstraint = e?.constraint ?? e?.driverError?.constraint
    return !errConstraint || errConstraint === constraint
  }

  private async findVendor(id: string) {
    const vendor = await this.vendorsRepo.findOne({ where: { id } })

    if (!vendor) throw new NotFoundException('Voucher vendor not found')

    return vendor
  }

  private async loadVoucher(id: string) {
    const voucher = await this.vouchersRepo.findOne({ where: { id }, relations: { vendor: true } })

    if (!voucher) throw new NotFoundException('Voucher not found')

    return voucher
  }

  // Marks AVAILABLE/ASSIGNED/PARTIALLY_REDEEMED vouchers as EXPIRED (with a ledger row) when their expiry has passed.
  private async applyExpiry(id: string) {
    const voucher = await this.loadVoucher(id)

    if (!voucher.expiresAt) return voucher

    const expirable = ['AVAILABLE', 'ASSIGNED', 'PARTIALLY_REDEEMED', 'partially_redeemed']
    if (!expirable.includes(voucher.status)) return voucher

    if (new Date(voucher.expiresAt) >= new Date()) return voucher

    await this.dataSource.transaction(async (manager) => {
      const locked = await manager.findOne(Voucher, {
        where: { id: voucher.id },
        lock: { mode: 'pessimistic_write' },
      })
      if (!locked || !expirable.includes(locked.status)) return

      await manager.update(Voucher, { id: locked.id }, { status: 'EXPIRED' })

      await manager.save(
        this.transactionsRepo.create({
          voucherId: locked.id,
          type: 'EXPIRED',
          userId: locked.assignedToUserId,
          businessId: locked.businessId ?? null,
          note: 'Voucher expired',
        }),
      )
    })

    return this.loadVoucher(id)
  }
}
