import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import * as crypto from 'crypto'
import { DataSource, Repository } from 'typeorm'
import { GiftCard, GiftCardStatus } from './entities/gift-card.entity'
import { CreateGiftCardDto } from './dto/create-gift-card.dto'
import { UpdateGiftCardDto } from './dto/update-gift-card.dto'
import { IssueGiftCardECardDto } from './dto/issue-gift-card.dto'
import { BusinessesService } from '../businesses/businesses.service'
import { Voucher } from '../vouchers/entities/voucher.entity'
import { VoucherVendor } from '../vouchers/entities/voucher-vendor.entity'
import { VoucherTransaction } from '../vouchers/entities/voucher-transaction.entity'
import { VoucherResponseDto } from '../vouchers/dto/voucher-response.dto'
import { ChildCard } from '../child-cards/entities/child-card.entity'
import { VouchersService } from '../vouchers/vouchers.service'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'

type GiftCardActor = UserResponseDto & { roles?: string[] }

@Injectable()
export class GiftCardsService {
  constructor(
    @InjectRepository(GiftCard) private readonly giftCardsRepo: Repository<GiftCard>,
    private readonly businessesService: BusinessesService,
    private readonly vouchersService: VouchersService,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  private isAdmin(actor?: GiftCardActor | string): boolean {
    if (!actor || typeof actor === 'string') return false
    if (Array.isArray(actor.roles) && actor.roles.some((r) => String(r).toUpperCase() === 'ADMIN')) {
      return true
    }
    return String(actor.role ?? '').toUpperCase() === 'ADMIN'
  }

  private async assertBusinessOwnership(businessId: string, actor: GiftCardActor | string): Promise<void> {
    if (this.isAdmin(actor)) return
    const userId = typeof actor === 'string' ? actor : actor.id
    await this.businessesService.findOwned(businessId, userId)
  }

  async create(actor: GiftCardActor | string, dto: CreateGiftCardDto): Promise<GiftCard> {
    await this.assertBusinessOwnership(dto.business_id, actor)

    const giftCard = this.giftCardsRepo.create({
      businessId: dto.business_id,
      title: dto.title,
      value: dto.value,
      price: dto.price,
      status: dto.status,
    })

    return this.giftCardsRepo.save(giftCard)
  }

  async listForBusiness(businessId: string, actor: GiftCardActor | string): Promise<GiftCard[]> {
    await this.assertBusinessOwnership(businessId, actor)
    return this.giftCardsRepo.find({ where: { businessId }, order: { createdAt: 'DESC' } })
  }

  async listForOwner(actor: GiftCardActor | string): Promise<GiftCard[]> {
    if (this.isAdmin(actor)) {
      return this.giftCardsRepo.find({ order: { createdAt: 'DESC' } })
    }
    const userId = typeof actor === 'string' ? actor : actor.id
    const businessesResponse = await this.businessesService.listForOwner(userId)
    const businesses = businessesResponse.data as Array<{ id: string }>
    const businessIds = businesses.map((b) => b.id)
    if (businessIds.length === 0) return []

    return this.giftCardsRepo
      .createQueryBuilder('gc')
      .where('gc.business_id IN (:...businessIds)', { businessIds })
      .orderBy('gc.created_at', 'DESC')
      .getMany()
  }

  async findOne(id: string): Promise<GiftCard> {
    const giftCard = await this.giftCardsRepo.findOne({ where: { id }, relations: ['business'] })
    if (!giftCard) throw new NotFoundException('Gift card not found')
    return giftCard
  }

  async findOwned(id: string, actor: GiftCardActor | string): Promise<GiftCard> {
    const giftCard = await this.findOne(id)
    await this.assertBusinessOwnership(giftCard.businessId, actor)
    return giftCard
  }

  async update(actor: GiftCardActor | string, id: string, dto: UpdateGiftCardDto): Promise<GiftCard> {
    const giftCard = await this.findOwned(id, actor)

    if (dto.business_id !== undefined && dto.business_id !== giftCard.businessId) {
      await this.assertBusinessOwnership(dto.business_id, actor)
      giftCard.businessId = dto.business_id
    }
    if (dto.title !== undefined) giftCard.title = dto.title
    if (dto.value !== undefined) giftCard.value = dto.value
    if (dto.price !== undefined) giftCard.price = dto.price
    if (dto.status !== undefined) giftCard.status = dto.status

    return this.giftCardsRepo.save(giftCard)
  }

  async remove(actor: GiftCardActor | string, id: string): Promise<void> {
    const giftCard = await this.findOwned(id, actor)
    await this.giftCardsRepo.remove(giftCard)
  }

  async issueECard(actor: GiftCardActor, id: string, dto: IssueGiftCardECardDto): Promise<VoucherResponseDto> {
    if (!this.dataSource) {
      throw new BadRequestException('Database transaction context unavailable')
    }
    const giftCard = await this.findOwned(id, actor)
    if (giftCard.status !== GiftCardStatus.ACTIVE) {
      throw new BadRequestException('Gift card template is paused')
    }

    const validFrom = dto.valid_from ? new Date(dto.valid_from) : null
    const expiresAt = dto.expires_at ? new Date(dto.expires_at) : null
    if (validFrom && expiresAt && expiresAt <= validFrom) {
      throw new BadRequestException('expires_at must be after valid_from')
    }

    const value = dto.value ?? Number(giftCard.value)
    const code = dto.code?.trim().toUpperCase() || `ECARD-${crypto.randomBytes(5).toString('hex').toUpperCase()}`

    await this.vouchersService.assertBusinessCanIssueECard(actor, giftCard.businessId, value)

    if (dto.assigned_to_user_id) {
      await this.vouchersService.assertConsumerECardAllowance(dto.assigned_to_user_id, value)
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      if (dto.assigned_child_card_id) {
        if (!dto.assigned_to_user_id) {
          throw new BadRequestException('assigned_to_user_id is required when assigned_child_card_id is provided')
        }
        const subcard = await manager.findOne(ChildCard, {
          where: { id: dto.assigned_child_card_id },
          relations: { card: true },
        })
        if (!subcard) throw new NotFoundException('Assigned subcard not found')
        if (!subcard.card || subcard.card.ownerId !== dto.assigned_to_user_id) {
          throw new ForbiddenException('assigned_to_user_id does not match the subcard owner')
        }
        const rel = String(subcard.relationshipType ?? 'FAMILY').toUpperCase()
        if (rel === 'FAMILY' && dto.allow_family_subcard === false) {
          throw new BadRequestException('This eCard does not allow FAMILY subcard attachment')
        }
        if (rel === 'FRIEND' && dto.allow_friend_subcard === false) {
          throw new BadRequestException('This eCard does not allow FRIEND subcard attachment')
        }
      }

      const existing = await manager.findOne(Voucher, { where: { code } })
      if (existing) throw new BadRequestException('A voucher/eCard with this code already exists')

      const vendorName = giftCard.business?.name || 'MCOM eCard'
      let vendor = await manager.findOne(VoucherVendor, { where: { name: vendorName } })
      if (!vendor) {
        vendor = await manager.save(
          manager.create(VoucherVendor, {
            name: vendorName,
            description: 'Business gift card issuer',
            status: 'active',
          }),
        )
      }

      const preAssigned = Boolean(dto.assigned_to_user_id)
      const voucher = await manager.save(
        manager.create(Voucher, {
          vendorId: vendor.id,
          businessId: giftCard.businessId,
          issuerUserId: actor.id,
          assignedChildCardId: dto.assigned_child_card_id ?? null,
          code,
          title: dto.title ?? giftCard.title,
          description: `Issued from gift card ${giftCard.title}`,
          value,
          remainingBalance: value,
          minimumSpend: dto.minimum_spend ?? 0,
          validFrom,
          allowedBusinessIds: dto.allowed_business_ids ?? [giftCard.businessId],
          allowedProductIds: dto.allowed_product_ids ?? [],
          allowedLocationIds: dto.allowed_location_ids ?? [],
          allowFamilySubcard: dto.allow_family_subcard ?? true,
          allowFriendSubcard: dto.allow_friend_subcard ?? true,
          currency: dto.currency ?? 'GBP',
          expiresAt,
          status: preAssigned ? 'ASSIGNED' : 'AVAILABLE',
          assignedToUserId: dto.assigned_to_user_id ?? null,
          assignedAt: preAssigned ? new Date() : null,
        }),
      )

      await manager.save(
        manager.create(VoucherTransaction, {
          voucherId: voucher.id,
          type: 'CREATED',
          userId: actor.id,
          businessId: giftCard.businessId,
          note: `Issued from gift card template ${giftCard.id}`,
        }),
      )

      if (preAssigned) {
        await manager.save(
          manager.create(VoucherTransaction, {
            voucherId: voucher.id,
            type: 'ASSIGNED',
            userId: dto.assigned_to_user_id ?? null,
            businessId: giftCard.businessId,
            note: 'Assigned on gift card eCard issuance',
          }),
        )
      }

      await manager.increment(GiftCard, { id: giftCard.id }, 'sold', 1)

      return { voucher, vendor }
    })

    return VoucherResponseDto.fromEntity(saved.voucher, saved.vendor)
  }
}
