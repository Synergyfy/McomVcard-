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
import { DataSource, In, Repository } from 'typeorm'
import { Share } from './entities/share.entity'
import { ShareableContent } from './entities/shareable-content.entity'
import { ContactExchange } from './entities/contact-exchange.entity'
import { CardsService } from '../cards/cards.service'
import { Affiliate } from '../affiliates/entities/affiliate.entity'
import {
  AcceptExchangeDto,
  CreateShareableContentDto,
  CreateShareDto,
  InitiateExchangeDto,
  RedeemConfirmDto,
  RedeemVerifyDto,
  UpdateShareableContentDto,
} from './dto/share.dto'
import { ShareResponseDto, ShareStatsResponseDto } from './dto/share-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { Voucher } from '../vouchers/entities/voucher.entity'
import { VoucherTransaction } from '../vouchers/entities/voucher-transaction.entity'
import { Coupon, CouponStatus } from '../campaigns/entities/coupon.entity'
import { Card } from '../cards/entities/card.entity'
import { Business } from '../businesses/entities/business.entity'
import { ProgressionRule } from '../consumer/entities/progression-rule.entity'
import { ConsumerProgressionEvent } from '../consumer/entities/consumer-progression-event.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'

export type ShareActor = UserResponseDto & { roles?: string[] }

@Injectable()
export class SharesService {
  constructor(
    @InjectRepository(Share) private sharesRepo: Repository<Share>,
    @InjectRepository(Affiliate) private affiliatesRepo: Repository<Affiliate>,
    private readonly cardsService: CardsService,
    @Optional() private readonly dataSource?: DataSource,
    @Optional() @InjectRepository(ShareableContent) private readonly contentRepo?: Repository<ShareableContent>,
    @Optional() @InjectRepository(ContactExchange) private readonly exchangesRepo?: Repository<ContactExchange>,
    @Optional() @InjectRepository(Voucher) private readonly vouchersRepo?: Repository<Voucher>,
    @Optional() @InjectRepository(VoucherTransaction) private readonly voucherTxRepo?: Repository<VoucherTransaction>,
    @Optional() @InjectRepository(Coupon) private readonly couponsRepo?: Repository<Coupon>,
    @Optional() @InjectRepository(Card) private readonly cardsRepo?: Repository<Card>,
    @Optional() @InjectRepository(Business) private readonly businessesRepo?: Repository<Business>,
    @Optional() @InjectRepository(ProgressionRule) private readonly rulesRepo?: Repository<ProgressionRule>,
    @Optional() @InjectRepository(ConsumerProgressionEvent) private readonly eventsRepo?: Repository<ConsumerProgressionEvent>,
    @Optional() @InjectRepository(Membership) private readonly membershipsRepo?: Repository<Membership>,
    @Optional() @InjectRepository(MembershipTier) private readonly tiersRepo?: Repository<MembershipTier>,
  ) {}

  private isAdmin(user?: ShareActor): boolean {
    if (!user) return false
    if (Array.isArray(user.roles) && user.roles.some((r) => String(r).toUpperCase() === 'ADMIN')) {
      return true
    }
    return String(user.role ?? '').toUpperCase() === 'ADMIN'
  }

  // ── Shares ────────────────────────────────────────────────────────────────

  async create(user: ShareActor, dto: CreateShareDto) {
    let cardId = dto.card_id

    if (cardId) {
      await this.cardsService.findOwned(cardId, user.id)
    } else if (dto.shareable_content_id) {
      if (this.contentRepo) {
        const content = await this.contentRepo.findOne({ where: { id: dto.shareable_content_id } })
        if (!content) throw new NotFoundException('Shareable content not found')
      }
      if (this.cardsRepo) {
        const primaryCard = await this.cardsRepo.findOne({
          where: { ownerId: user.id },
          order: { createdAt: 'DESC' },
        })
        if (!primaryCard) {
          throw new BadRequestException('card_id is required when you have no active card')
        }
        cardId = primaryCard.id
      } else {
        throw new BadRequestException('card_id is required')
      }
    } else {
      throw new BadRequestException('card_id or shareable_content_id is required')
    }

    const affiliate = await this.affiliatesRepo.findOne({
      where: { userId: user.id, status: 'active' },
    })

    const saved = await this.sharesRepo.save(
      this.sharesRepo.create({
        userId: user.id,
        cardId,
        platform: dto.platform,
        affiliateId: affiliate?.id ?? null,
        referralCode: affiliate?.affiliateCode ?? null,
      }),
    )

    if (this.cardsRepo && cardId) {
      await this.cardsRepo.increment({ id: cardId }, 'shares', 1)
    }

    await this.evaluateProgressionSafe(user.id, 'shares')

    return ApiResponse.success(
      {
        ...ShareResponseDto.fromEntity(saved),
        shareable_content_id: dto.shareable_content_id ?? null,
      },
      'Share recorded',
      201,
    )
  }

  async listForUser(user: UserResponseDto) {
    const shares = await this.sharesRepo.find({
      where: { userId: user.id },
      order: { createdAt: 'DESC' },
    })

    return ApiResponse.success(
      shares.map((share) => ShareResponseDto.fromEntity(share)),
      'Shares retrieved',
      200,
    )
  }

  async statsForCard(user: UserResponseDto, cardId: string) {
    await this.cardsService.findOwned(cardId, user.id)

    const shares = await this.sharesRepo.find({ where: { cardId } })

    const byPlatform = shares.reduce<Record<string, number>>((acc, share) => {
      acc[share.platform] = (acc[share.platform] ?? 0) + 1
      return acc
    }, {})

    const attributed = shares.filter((share) => share.affiliateId).length

    return ApiResponse.success(
      ShareStatsResponseDto.fromData(cardId, shares.length, byPlatform, attributed),
      'Share stats retrieved',
      200,
    )
  }

  async resolveReferralCode(referralCode: string) {
    const affiliate = await this.affiliatesRepo.findOne({ where: { affiliateCode: referralCode, status: 'active' } })
    if (!affiliate) throw new NotFoundException('Referral code not found')
    return affiliate
  }

  // ── Shareable Content CRUD ────────────────────────────────────────────────

  async listShareableContent(filters: {
    businessId?: string
    contentType?: string
    includeInactive?: boolean
    actor?: ShareActor
  }) {
    if (!this.contentRepo) {
      return ApiResponse.success([], 'Shareable content retrieved', 200)
    }

    const qb = this.contentRepo.createQueryBuilder('sc').orderBy('sc.createdAt', 'DESC')

    let allowAllInactive = false
    let ownedBusinessIds: string[] = []
    if (filters.includeInactive && filters.actor) {
      if (this.isAdmin(filters.actor)) {
        allowAllInactive = true
      } else if (this.businessesRepo) {
        if (filters.businessId) {
          const owned = await this.businessesRepo.findOne({
            where: { id: filters.businessId, ownerId: filters.actor.id },
            select: ['id'],
          })
          if (owned) allowAllInactive = true
        } else {
          const owned = await this.businessesRepo.find({
            where: { ownerId: filters.actor.id },
            select: ['id'],
          })
          ownedBusinessIds = owned.map((b) => b.id)
        }
      }
    }

    if (!allowAllInactive) {
      const now = new Date()
      if (ownedBusinessIds.length > 0 && filters.actor) {
        qb.andWhere(
          '((sc.isActive = :active AND (sc.activeFrom IS NULL OR sc.activeFrom <= :now) AND (sc.activeUntil IS NULL OR sc.activeUntil >= :now)) OR sc.businessId IN (:...ownedBusinessIds) OR sc.createdByUserId = :actorId)',
          { active: true, now, ownedBusinessIds, actorId: filters.actor.id },
        )
      } else {
        qb.andWhere('sc.isActive = :active', { active: true })
        qb.andWhere('(sc.activeFrom IS NULL OR sc.activeFrom <= :now)', { now })
        qb.andWhere('(sc.activeUntil IS NULL OR sc.activeUntil >= :now)', { now })
      }
    }

    if (filters.businessId) {
      qb.andWhere('sc.businessId = :businessId', { businessId: filters.businessId })
    }
    if (filters.contentType) {
      qb.andWhere('sc.contentType = :contentType', { contentType: filters.contentType })
    }

    const items = await qb.take(100).getMany()
    return ApiResponse.success(items.map((item) => this.serializeContent(item)), 'Shareable content retrieved', 200)
  }

  async createShareableContent(actor: ShareActor, dto: CreateShareableContentDto) {
    if (!this.contentRepo) throw new BadRequestException('Shareable content repository unavailable')

    const admin = this.isAdmin(actor)
    let businessId: string | null = dto.business_id ?? null

    if (businessId && this.businessesRepo) {
      const biz = await this.businessesRepo.findOne({ where: { id: businessId } })
      if (!biz) throw new NotFoundException('Business not found')
      if (!admin && biz.ownerId !== actor.id) {
        throw new ForbiddenException('You do not own this business')
      }
    } else if (!admin) {
      if (!this.businessesRepo) throw new ForbiddenException('Only admins or business owners can create shareable content')
      const ownedBiz = await this.businessesRepo.findOne({ where: { ownerId: actor.id } })
      if (!ownedBiz) {
        throw new ForbiddenException('Only admins or business owners can create shareable content')
      }
      businessId = ownedBiz.id
    }

    const activeFrom = dto.active_from ? new Date(dto.active_from) : null
    const activeUntil = dto.active_until ? new Date(dto.active_until) : null
    if (activeFrom && activeUntil && activeUntil <= activeFrom) {
      throw new BadRequestException('active_until must be after active_from')
    }

    const saved = await this.contentRepo.save(
      this.contentRepo.create({
        businessId,
        createdByUserId: actor.id,
        contentType: dto.content_type,
        title: dto.title,
        summary: dto.summary ?? null,
        mediaUrl: dto.media_url ?? null,
        targetUrl: dto.target_url ?? null,
        activeFrom,
        activeUntil,
        isActive: dto.is_active ?? true,
      }),
    )

    return ApiResponse.success(this.serializeContent(saved), 'Shareable content created', 201)
  }

  async updateShareableContent(actor: ShareActor, id: string, dto: UpdateShareableContentDto) {
    if (!this.contentRepo) throw new BadRequestException('Shareable content repository unavailable')
    const item = await this.findOwnedContent(actor, id)

    if (dto.content_type !== undefined) item.contentType = dto.content_type
    if (dto.title !== undefined) item.title = dto.title
    if (dto.summary !== undefined) item.summary = dto.summary
    if (dto.media_url !== undefined) item.mediaUrl = dto.media_url
    if (dto.target_url !== undefined) item.targetUrl = dto.target_url
    if (dto.active_from !== undefined) item.activeFrom = dto.active_from ? new Date(dto.active_from) : null
    if (dto.active_until !== undefined) item.activeUntil = dto.active_until ? new Date(dto.active_until) : null
    if (dto.is_active !== undefined) item.isActive = dto.is_active

    if (item.activeFrom && item.activeUntil && item.activeUntil <= item.activeFrom) {
      throw new BadRequestException('active_until must be after active_from')
    }

    const saved = await this.contentRepo.save(item)
    return ApiResponse.success(this.serializeContent(saved), 'Shareable content updated', 200)
  }

  async deleteShareableContent(actor: ShareActor, id: string) {
    if (!this.contentRepo) throw new BadRequestException('Shareable content repository unavailable')
    const item = await this.findOwnedContent(actor, id)
    await this.contentRepo.remove(item)
    return ApiResponse.message('Shareable content deleted', 200)
  }

  private async findOwnedContent(actor: ShareActor, id: string): Promise<ShareableContent> {
    const item = await this.contentRepo!.findOne({ where: { id } })
    if (!item) throw new NotFoundException('Shareable content not found')

    if (this.isAdmin(actor) || item.createdByUserId === actor.id) {
      return item
    }
    if (item.businessId && this.businessesRepo) {
      const biz = await this.businessesRepo.findOne({ where: { id: item.businessId } })
      if (biz && biz.ownerId === actor.id) return item
    }
    throw new ForbiddenException('You do not have permission to modify this shareable content')
  }

  private serializeContent(item: ShareableContent) {
    return {
      id: item.id,
      business_id: item.businessId,
      created_by_user_id: item.createdByUserId,
      content_type: item.contentType,
      title: item.title,
      summary: item.summary,
      media_url: item.mediaUrl,
      target_url: item.targetUrl,
      active_from: item.activeFrom instanceof Date ? item.activeFrom.toISOString() : item.activeFrom,
      active_until: item.activeUntil instanceof Date ? item.activeUntil.toISOString() : item.activeUntil,
      is_active: item.isActive,
      created_at: item.createdAt instanceof Date ? item.createdAt.toISOString() : item.createdAt,
      updated_at: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : item.updatedAt,
    }
  }

  // ── Contact Exchanges ─────────────────────────────────────────────────────

  async listExchanges(user: ShareActor) {
    if (!this.exchangesRepo) return ApiResponse.success([], 'Contact exchanges retrieved', 200)
    const items = await this.exchangesRepo.find({
      where: [{ initiatorUserId: user.id }, { recipientUserId: user.id }],
      order: { createdAt: 'DESC' },
    })
    return ApiResponse.success(items.map((item) => this.serializeExchange(item)), 'Contact exchanges retrieved', 200)
  }

  async initiateExchange(user: ShareActor, dto: InitiateExchangeDto) {
    if (!this.exchangesRepo) throw new BadRequestException('Exchange repository unavailable')

    let initiatorCardId: string | null = dto.initiator_card_id ?? null
    if (initiatorCardId) {
      await this.cardsService.findOwned(initiatorCardId, user.id)
    } else if (this.cardsRepo) {
      const card = await this.cardsRepo.findOne({
        where: { ownerId: user.id, status: 'active' },
        order: { createdAt: 'DESC' },
      })
      initiatorCardId = card?.id ?? null
    }

    const ttlMinutes = dto.ttl_minutes ?? 15
    const exchangeCode = `EXCH-${crypto.randomBytes(8).toString('hex').toUpperCase()}`
    const expiresAt = new Date(Date.now() + ttlMinutes * 60_000)

    const saved = await this.exchangesRepo.save(
      this.exchangesRepo.create({
        initiatorUserId: user.id,
        initiatorCardId,
        businessId: dto.business_id ?? null,
        exchangeCode,
        channel: dto.channel ?? 'qr',
        status: 'pending',
        expiresAt,
      }),
    )

    return ApiResponse.success(
      {
        ...this.serializeExchange(saved),
        qr_payload: `mcom://exchange/${saved.exchangeCode}`,
      },
      'Contact exchange initiated',
      201,
    )
  }

  async acceptExchange(user: ShareActor, dto: AcceptExchangeDto) {
    if (!this.exchangesRepo || !this.dataSource) {
      throw new BadRequestException('Exchange repository unavailable')
    }

    const code = dto.exchange_code.trim().toUpperCase()

    let recipientCardId: string | null = dto.recipient_card_id ?? null
    if (recipientCardId) {
      await this.cardsService.findOwned(recipientCardId, user.id)
    } else if (this.cardsRepo) {
      const card = await this.cardsRepo.findOne({
        where: { ownerId: user.id, status: 'active' },
        order: { createdAt: 'DESC' },
      })
      recipientCardId = card?.id ?? null
    }

    const completed = await this.dataSource.transaction(async (manager) => {
      const exchange = await manager.findOne(ContactExchange, {
        where: { exchangeCode: code },
        lock: { mode: 'pessimistic_write' },
      })
      if (!exchange) throw new NotFoundException('Exchange code not found')

      if (exchange.initiatorUserId === user.id) {
        throw new BadRequestException('You cannot accept your own contact exchange')
      }

      if (exchange.status !== 'pending') {
        throw new BadRequestException(`Exchange is already ${exchange.status}`)
      }

      if (new Date(exchange.expiresAt) < new Date()) {
        exchange.status = 'expired'
        await manager.save(exchange)
        throw new BadRequestException('Exchange code has expired')
      }

      exchange.recipientUserId = user.id
      exchange.recipientCardId = recipientCardId
      exchange.status = 'completed'
      exchange.completedAt = new Date()

      return manager.save(exchange)
    })

    await Promise.all([
      this.evaluateProgressionSafe(completed.initiatorUserId, 'exchanges'),
      this.evaluateProgressionSafe(user.id, 'exchanges'),
    ])

    const [initiatorCard, recipientCard] = await Promise.all([
      completed.initiatorCardId && this.cardsRepo
        ? this.cardsRepo.findOne({ where: { id: completed.initiatorCardId }, select: ['id', 'name', 'slug', 'type'] })
        : Promise.resolve(null),
      completed.recipientCardId && this.cardsRepo
        ? this.cardsRepo.findOne({ where: { id: completed.recipientCardId }, select: ['id', 'name', 'slug', 'type'] })
        : Promise.resolve(null),
    ])

    return ApiResponse.success(
      {
        ...this.serializeExchange(completed),
        initiator_card: initiatorCard,
        recipient_card: recipientCard,
      },
      'Contact exchange completed',
      200,
    )
  }

  async cancelExchange(user: ShareActor, id: string) {
    if (!this.exchangesRepo) throw new BadRequestException('Exchange repository unavailable')
    const exchange = await this.exchangesRepo.findOne({ where: { id } })
    if (!exchange) throw new NotFoundException('Contact exchange not found')
    if (exchange.initiatorUserId !== user.id && !this.isAdmin(user)) {
      throw new ForbiddenException('Only the initiator can cancel this exchange')
    }
    if (exchange.status !== 'pending') {
      throw new BadRequestException(`Exchange is already ${exchange.status}`)
    }
    exchange.status = 'cancelled'
    const saved = await this.exchangesRepo.save(exchange)
    return ApiResponse.success(this.serializeExchange(saved), 'Contact exchange cancelled', 200)
  }

  private serializeExchange(item: ContactExchange) {
    return {
      id: item.id,
      initiator_user_id: item.initiatorUserId,
      initiator_card_id: item.initiatorCardId,
      recipient_user_id: item.recipientUserId,
      recipient_card_id: item.recipientCardId,
      business_id: item.businessId,
      exchange_code: item.exchangeCode,
      channel: item.channel,
      status: item.status,
      expires_at: item.expiresAt instanceof Date ? item.expiresAt.toISOString() : item.expiresAt,
      completed_at: item.completedAt instanceof Date ? item.completedAt.toISOString() : item.completedAt,
      created_at: item.createdAt instanceof Date ? item.createdAt.toISOString() : item.createdAt,
    }
  }

  // ── Unified Redeem (Verify & Confirm) ─────────────────────────────────────

  async verifyRedeem(user: ShareActor, dto: RedeemVerifyDto) {
    const code = dto.code.trim().toUpperCase()
    const now = new Date()

    if (this.vouchersRepo) {
      const voucher = await this.vouchersRepo.findOne({ where: { code } })
      if (voucher) {
        const check = await this.validateVoucherForRedeem(voucher, user, dto, now)
        const remaining = Number(voucher.remainingBalance ?? voucher.value)
        return ApiResponse.success(
          {
            valid: check.valid,
            type: 'ecard',
            id: voucher.id,
            code: voucher.code,
            title: voucher.title,
            value: Number(voucher.value),
            remaining_balance: remaining,
            minimum_spend: Number(voucher.minimumSpend ?? 0),
            currency: voucher.currency,
            status: voucher.status,
            reason: check.reason ?? null,
          },
          check.valid ? 'eCard is valid for redemption' : check.reason ?? 'eCard cannot be redeemed',
          200,
        )
      }
    }

    if (this.couponsRepo) {
      const coupon = await this.couponsRepo.findOne({ where: { code } })
      if (coupon) {
        const reason = this.validateCouponForRedeem(coupon, dto, now)
        return ApiResponse.success(
          {
            valid: !reason,
            type: 'coupon',
            id: coupon.id,
            code: coupon.code,
            discount_type: coupon.discountType,
            discount_value: Number(coupon.discountValue),
            max_uses: coupon.maxUses,
            used_count: coupon.usedCount,
            status: coupon.status,
            reason: reason ?? null,
          },
          !reason ? 'Coupon is valid for redemption' : reason,
          200,
        )
      }
    }

    return ApiResponse.success(
      { valid: false, type: null, code, reason: 'Redeemable code not found' },
      'Redeemable code not found',
      200,
    )
  }

  async confirmRedeem(user: ShareActor, dto: RedeemConfirmDto, headerIdempotencyKey?: string) {
    if (!this.dataSource) throw new BadRequestException('Database transaction context unavailable')

    const code = dto.code.trim().toUpperCase()
    const cleanKey = (dto.idempotency_key || headerIdempotencyKey)?.trim() || null
    const now = new Date()

    if (this.vouchersRepo) {
      const voucherLookup = await this.vouchersRepo.findOne({ where: { code } })
      if (voucherLookup) {
        let redeemedVoucher: Voucher
        try {
          redeemedVoucher = await this.dataSource.transaction(async (manager) => {
            const voucher = await manager.findOne(Voucher, {
              where: { id: voucherLookup.id },
              lock: { mode: 'pessimistic_write' },
            })
            if (!voucher) throw new NotFoundException('eCard not found')

            if (cleanKey) {
              const existingTx = await manager.findOne(VoucherTransaction, {
                where: { idempotencyKey: cleanKey },
              })
              if (existingTx) {
                if (existingTx.userId !== user.id) {
                  throw new ForbiddenException('Idempotency key belongs to a different user')
                }
                if (existingTx.voucherId !== voucher.id) {
                  throw new ConflictException('Idempotency key already used for a different eCard')
                }
                await this.assertCanViewVoucher(voucher, user)
                return voucher
              }
            }

            const check = await this.validateVoucherForRedeem(voucher, user, dto, now, true)
            if (!check.valid) {
              if (check.forbidden) throw new ForbiddenException(check.reason)
              throw new BadRequestException(check.reason)
            }

            const currentBalance = Number(voucher.remainingBalance ?? voucher.value)
            const amount = dto.amount !== undefined ? Number(dto.amount) : currentBalance
            if (!Number.isFinite(amount) || amount <= 0) {
              throw new BadRequestException('Redemption amount must be positive')
            }
            if (amount > currentBalance) {
              throw new BadRequestException('Redemption amount exceeds remaining eCard balance')
            }

            const nextBalance = Number((currentBalance - amount).toFixed(2))
            const fullyRedeemed = nextBalance <= 0

            await manager.save(
              manager.create(VoucherTransaction, {
                voucherId: voucher.id,
                type: fullyRedeemed ? 'REDEEMED' : 'PARTIALLY_REDEEMED',
                userId: user.id,
                idempotencyKey: cleanKey,
                businessId: dto.business_id ?? voucher.businessId ?? null,
                productId: dto.product_id ?? null,
                locationId: dto.location_id ?? null,
                orderAmount: dto.order_amount ?? null,
                note: fullyRedeemed ? 'eCard redeemed via /redeem/confirm' : `eCard partially redeemed (${amount})`,
              }),
            )

            voucher.assignedToUserId = voucher.assignedToUserId ?? user.id
            voucher.assignedAt = voucher.assignedAt ?? now
            voucher.remainingBalance = nextBalance
            voucher.status = fullyRedeemed ? 'REDEEMED' : 'partially_redeemed'
            if (fullyRedeemed) voucher.redeemedAt = now

            await manager.save(voucher)

            return voucher
          })
        } catch (err) {
          if (cleanKey && this.isUniqueViolation(err, 'uq_voucher_transactions_idempotency_key')) {
            const existingTx =
              this.voucherTxRepo && typeof this.voucherTxRepo.findOne === 'function'
                ? await this.voucherTxRepo.findOne({ where: { idempotencyKey: cleanKey } })
                : null
            if (!existingTx) throw err
            if (existingTx.userId !== user.id) {
              throw new ForbiddenException('Idempotency key belongs to a different user')
            }
            if (existingTx.voucherId !== voucherLookup.id) {
              throw new ConflictException('Idempotency key already used for a different eCard')
            }
            const loaded = await this.vouchersRepo.findOne({ where: { id: voucherLookup.id } })
            if (!loaded) throw new NotFoundException('eCard not found')
            await this.assertCanViewVoucher(loaded, user)
            redeemedVoucher = loaded
          } else {
            throw err
          }
        }

        await this.evaluateProgressionSafe(user.id, 'redeems')

        return ApiResponse.success(
          {
            type: 'ecard',
            id: redeemedVoucher.id,
            code: redeemedVoucher.code,
            status: redeemedVoucher.status,
            remaining_balance: Number(redeemedVoucher.remainingBalance ?? 0),
            redeemed_at: redeemedVoucher.redeemedAt,
          },
          'eCard redeemed successfully',
          200,
        )
      }
    }

    if (this.couponsRepo) {
      const couponLookup = await this.couponsRepo.findOne({ where: { code } })
      if (couponLookup) {
        const redeemedCoupon = await this.dataSource.transaction(async (manager) => {
          const coupon = await manager.findOne(Coupon, {
            where: { id: couponLookup.id },
            lock: { mode: 'pessimistic_write' },
          })
          if (!coupon) throw new NotFoundException('Coupon not found')

          const reason = this.validateCouponForRedeem(coupon, dto, now)
          if (reason) throw new ConflictException(reason)

          const res = await manager
            .createQueryBuilder()
            .update(Coupon)
            .set({ usedCount: () => '"used_count" + 1' })
            .where('id = :id AND status = :status AND (max_uses = 0 OR used_count < max_uses)', {
              id: coupon.id,
              status: CouponStatus.ACTIVE,
            })
            .execute()

          if (!res.affected) {
            throw new ConflictException('Coupon usage limit reached')
          }

          return manager.findOneOrFail(Coupon, { where: { id: coupon.id } })
        })

        await this.evaluateProgressionSafe(user.id, 'redeems')

        return ApiResponse.success(
          {
            type: 'coupon',
            id: redeemedCoupon.id,
            code: redeemedCoupon.code,
            discount_type: redeemedCoupon.discountType,
            discount_value: Number(redeemedCoupon.discountValue),
            used_count: redeemedCoupon.usedCount,
            max_uses: redeemedCoupon.maxUses,
          },
          'Coupon redeemed successfully',
          200,
        )
      }
    }

    throw new NotFoundException('Redeemable code not found')
  }

  private async validateVoucherForRedeem(
    voucher: Voucher,
    user: ShareActor,
    dto: RedeemVerifyDto,
    now: Date,
    allowAvailableBearer = false,
  ): Promise<{ valid: boolean; reason?: string; forbidden?: boolean }> {
    const admin = this.isAdmin(user)
    const isIssuingBusiness =
      voucher.businessId && this.businessesRepo
        ? Boolean(await this.businessesRepo.findOne({ where: { id: voucher.businessId, ownerId: user.id } }))
        : false

    if (voucher.assignedToUserId) {
      if (voucher.assignedToUserId !== user.id && !admin && !isIssuingBusiness && voucher.issuerUserId !== user.id) {
        return { valid: false, forbidden: true, reason: 'This eCard is assigned to a different user' }
      }
    } else if (!allowAvailableBearer && voucher.status !== 'AVAILABLE') {
      return { valid: false, reason: 'eCard is not assigned' }
    }

    const redeemableStatuses = allowAvailableBearer
      ? ['AVAILABLE', 'ASSIGNED', 'PARTIALLY_REDEEMED', 'partially_redeemed']
      : ['ASSIGNED', 'PARTIALLY_REDEEMED', 'partially_redeemed', 'AVAILABLE']
    if (!redeemableStatuses.includes(voucher.status)) {
      return { valid: false, reason: `eCard is ${voucher.status}` }
    }

    if (voucher.validFrom && new Date(voucher.validFrom) > now) {
      return { valid: false, reason: 'eCard is not valid yet' }
    }
    if (voucher.expiresAt && new Date(voucher.expiresAt) < now) {
      return { valid: false, reason: 'eCard has expired' }
    }

    const minSpend = Number(voucher.minimumSpend ?? 0)
    if (minSpend > 0 && (dto.order_amount === undefined || dto.order_amount < minSpend)) {
      return { valid: false, reason: `Minimum spend of ${minSpend} is required` }
    }

    const allowedBiz = Array.isArray(voucher.allowedBusinessIds) ? voucher.allowedBusinessIds : []
    if (allowedBiz.length > 0) {
      const bizId = dto.business_id ?? voucher.businessId
      if (!bizId || !allowedBiz.includes(bizId)) {
        return { valid: false, reason: 'eCard is not valid for this business' }
      }
    }

    const allowedProd = Array.isArray(voucher.allowedProductIds) ? voucher.allowedProductIds : []
    if (allowedProd.length > 0 && (!dto.product_id || !allowedProd.includes(dto.product_id))) {
      return { valid: false, reason: 'eCard is not valid for this product' }
    }

    const allowedLoc = Array.isArray(voucher.allowedLocationIds) ? voucher.allowedLocationIds : []
    if (allowedLoc.length > 0 && (!dto.location_id || !allowedLoc.includes(dto.location_id))) {
      return { valid: false, reason: 'eCard is not valid for this location' }
    }

    const remaining = Number(voucher.remainingBalance ?? voucher.value)
    if (remaining <= 0) {
      return { valid: false, reason: 'eCard has no remaining balance' }
    }

    return { valid: true }
  }

  private validateCouponForRedeem(coupon: Coupon, dto: RedeemVerifyDto, now: Date): string | null {
    if (coupon.status !== CouponStatus.ACTIVE) {
      return 'Coupon is not active'
    }
    if (coupon.expiresAt && new Date(coupon.expiresAt) < now) {
      return 'Coupon has expired'
    }
    if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
      return 'Coupon usage limit reached'
    }
    if (dto.business_id && coupon.businessId && dto.business_id !== coupon.businessId) {
      return 'Coupon is not valid for this business'
    }
    return null
  }

  private isUniqueViolation(err: unknown, constraint?: string): boolean {
    const e = err as { code?: string; constraint?: string; driverError?: { code?: string; constraint?: string } } | null
    const code = e?.code ?? e?.driverError?.code
    if (code !== '23505') return false
    if (!constraint) return true
    const errConstraint = e?.constraint ?? e?.driverError?.constraint
    return !errConstraint || errConstraint === constraint
  }

  private async assertCanViewVoucher(voucher: Voucher, user: ShareActor): Promise<void> {
    if (this.isAdmin(user)) return
    if (voucher.assignedToUserId === user.id) return
    if (voucher.issuerUserId === user.id) return
    if (voucher.businessId && this.businessesRepo) {
      const owned = await this.businessesRepo.findOne({ where: { id: voucher.businessId, ownerId: user.id } })
      if (owned) return
    }
    throw new ForbiddenException('This eCard is assigned to a different user')
  }

  // ── Progression Evaluator (best-effort) ───────────────────────────────────

  private async evaluateProgressionSafe(userId: string, metric: 'shares' | 'exchanges' | 'redeems'): Promise<void> {
    if (!this.rulesRepo || !this.membershipsRepo || !this.eventsRepo) return
    try {
      const rules = await this.rulesRepo.find({
        where: { metric, autoUpgrade: true, isActive: true },
        order: { threshold: 'ASC' },
      })
      if (rules.length === 0) return

      let count = 0
      if (metric === 'shares') {
        count = await this.sharesRepo.count({ where: { userId } })
      } else if (metric === 'exchanges' && this.exchangesRepo) {
        count = await this.exchangesRepo.count({
          where: [
            { initiatorUserId: userId, status: 'completed' },
            { recipientUserId: userId, status: 'completed' },
          ],
        })
      } else if (metric === 'redeems' && this.voucherTxRepo) {
        count = await this.voucherTxRepo.count({
          where: {
            userId,
            type: In(['REDEEM', 'REDEEMED', 'PARTIALLY_REDEEMED'] as any),
          },
        })
      }

      let activeMembership = await this.membershipsRepo.findOne({
        where: { userId, status: 'active' },
        order: { startedAt: 'DESC' },
      })

      for (const rule of rules) {
        if (count < rule.threshold) continue
        if (rule.sourceTierId && activeMembership?.membershipTierId !== rule.sourceTierId) continue
        if (activeMembership?.membershipTierId === rule.targetTierId) continue

        const fromTierId = activeMembership?.membershipTierId ?? null
        if (activeMembership) {
          activeMembership.membershipTierId = rule.targetTierId
          activeMembership = await this.membershipsRepo.save(activeMembership)
        } else {
          activeMembership = await this.membershipsRepo.save(
            this.membershipsRepo.create({
              userId,
              membershipTierId: rule.targetTierId,
              status: 'active',
              startedAt: new Date(),
            }),
          )
        }

        await this.eventsRepo.save(
          this.eventsRepo.create({
            userId,
            fromTierId,
            toTierId: rule.targetTierId,
            method: 'auto',
            reason: `Reached ${count} ${metric} (threshold ${rule.threshold})`,
          }),
        )
      }
    } catch {
      // Progression evaluation is best-effort and must not fail core Share/Exchange/Redeem actions.
    }
  }
}
