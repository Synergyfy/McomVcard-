import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { DataSource, EntityManager, In, Repository } from 'typeorm'
import { ChildCard, SubcardRelationshipType } from './entities/child-card.entity'
import { Card } from '../cards/entities/card.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { findDefaultTier, findTierByIdentity, isMembershipActive } from '../memberships/utils/tier-resolver'
import { Wallet } from '../finance/entities/wallet.entity'
import { WalletTransaction } from '../finance/entities/wallet-transaction.entity'
import { Voucher } from '../vouchers/entities/voucher.entity'
import { CardsService } from '../cards/cards.service'
import { UsersService } from '../users/users.service'
import { CreateChildCardDto, UpdateChildCardDto } from './dto/child-card.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { ChildCardResponseDto } from './dto/child-card-response.dto'

@Injectable()
export class ChildCardsService {
  constructor(
    @InjectRepository(ChildCard) private childCardsRepo: Repository<ChildCard>,
    @InjectRepository(Membership) private membershipsRepo: Repository<Membership>,
    @InjectRepository(MembershipTier) private tiersRepo: Repository<MembershipTier>,
    private readonly cardsService: CardsService,
    private readonly usersService: UsersService,
    @Optional() @InjectRepository(Voucher) private readonly vouchersRepo?: Repository<Voucher>,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  private async runInTransaction<T>(fn: (manager: EntityManager) => Promise<T>): Promise<T> {
    if (this.dataSource) {
      return this.dataSource.transaction(fn)
    }
    return this.childCardsRepo.manager.transaction(fn)
  }

  private async loadAttachedECardsMap(childCardIds: string[]): Promise<Map<string, Voucher[]>> {
    const map = new Map<string, Voucher[]>()
    if (!childCardIds.length) return map

    const repo =
      this.vouchersRepo ??
      (typeof this.childCardsRepo.manager?.getRepository === 'function'
        ? this.childCardsRepo.manager.getRepository(Voucher)
        : null)
    if (!repo) return map

    const now = Date.now()
    const vouchers = await repo.find({
      where: {
        assignedChildCardId: In(childCardIds),
        status: In(['AVAILABLE', 'ASSIGNED', 'PARTIALLY_REDEEMED', 'partially_redeemed']),
      },
      relations: { business: true },
      order: { createdAt: 'DESC' },
    })

    for (const v of vouchers) {
      if (!v.assignedChildCardId) continue
      if (v.expiresAt && v.expiresAt.getTime() <= now) continue
      const remaining = v.remainingBalance != null ? Number(v.remainingBalance) : Number(v.value)
      if (!(remaining > 0)) continue
      const list = map.get(v.assignedChildCardId) ?? []
      list.push(v)
      map.set(v.assignedChildCardId, list)
    }

    return map
  }

  private resolveRelationshipType(
    explicit?: SubcardRelationshipType,
    label?: string,
  ): SubcardRelationshipType {
    if (explicit === 'FAMILY' || explicit === 'FRIEND') return explicit
    return String(label || '').trim().toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY'
  }

  private async resolveSubcardLimits(parentId: string) {
    const parent = await this.usersService.findById(parentId)
    if (!parent) throw new NotFoundException('Parent user not found')

    const membership = await this.membershipsRepo.findOne({
      where: { userId: parentId, status: 'active' },
      relations: { tier: true },
      order: { startedAt: 'DESC' },
    })

    let tier = isMembershipActive(membership) ? (membership?.tier ?? null) : null
    if (!tier) {
      // Central sends the base level and variant separately (Gold + Pro), so
      // resolve the explicit group/variant before falling back to a name match.
      tier = await findTierByIdentity(
        this.tiersRepo,
        parent.mcomMembershipLevel,
        parent.mcomMembershipTier,
      )
    }
    if (!tier) tier = await findDefaultTier(this.tiersRepo)

    const familyLimit = Math.max(0, Math.floor(parent.familyCardLimit ?? tier?.familyCardLimit ?? 0))
    const friendLimit = Math.max(0, Math.floor(parent.friendCardLimit ?? tier?.friendCardLimit ?? 0))
    const allowFriendWallet = Boolean((tier?.permissionsJson as Record<string, unknown> | undefined)?.allowFriendWallet)

    return { familyLimit, friendLimit, allowFriendWallet }
  }

  async create(parentId: string, dto: CreateChildCardDto) {
    if (dto.child_id === parentId) {
      throw new BadRequestException('Cannot share a card with yourself')
    }

    // The parent must own the card being shared.
    await this.cardsService.findOwned(dto.card_id, parentId)

    // The child must be a real user.
    const child = await this.usersService.findById(dto.child_id)

    if (!child) throw new NotFoundException('Child user not found')

    const relationshipType = this.resolveRelationshipType(dto.relationship_type, dto.relationship)
    const { familyLimit, friendLimit, allowFriendWallet } = await this.resolveSubcardLimits(parentId)

    if (relationshipType === 'FRIEND' && !allowFriendWallet) {
      if (dto.can_use_wallet === true || (dto.wallet_allocation != null && dto.wallet_allocation > 0)) {
        throw new ForbiddenException('Friend subcards cannot draw from the shared cash wallet')
      }
    }

    if (dto.can_use_wallet && dto.wallet_allocation == null) {
      throw new BadRequestException('wallet_allocation is required when can_use_wallet is true')
    }

    const canUseWallet = relationshipType === 'FRIEND' && !allowFriendWallet ? false : (dto.can_use_wallet ?? false)
    const canManage = relationshipType === 'FRIEND' ? false : (dto.can_manage ?? false)
    // Never mint unbacked wallet allocation on create; funds must be transferred via WalletService.allocateToChild.
    const walletAllocation = canUseWallet ? 0 : null

    const saved = await this.runInTransaction(async (manager) => {
      // Lock the parent card row to serialize concurrent subcard creation against allowance limits.
      await manager.findOne(Card, {
        where: { id: dto.card_id },
        lock: { mode: 'pessimistic_write' },
      })

      // A card may be shared with a child at most once.
      const existing = await manager.findOne(ChildCard, {
        where: { cardId: dto.card_id, childId: dto.child_id },
      })

      if (existing) throw new BadRequestException('This card is already shared with this child')

      const existingLinks = await manager.find(ChildCard, {
        where: { card: { ownerId: parentId } },
        relations: { card: true },
      })
      const familyUsed = existingLinks.filter(
        (link) => (link.relationshipType ?? (String(link.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')) === 'FAMILY',
      ).length
      const friendUsed = existingLinks.filter(
        (link) => (link.relationshipType ?? (String(link.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')) === 'FRIEND',
      ).length

      if (relationshipType === 'FAMILY' && familyUsed >= familyLimit) {
        throw new BadRequestException(`Family subcard limit reached (${familyUsed} of ${familyLimit})`)
      }
      if (relationshipType === 'FRIEND' && friendUsed >= friendLimit) {
        throw new BadRequestException(`Friend subcard limit reached (${friendUsed} of ${friendLimit})`)
      }

      return manager.save(
        ChildCard,
        manager.create(ChildCard, {
          cardId: dto.card_id,
          childId: dto.child_id,
          relationship: dto.relationship?.trim() || (relationshipType === 'FRIEND' ? 'Friend' : 'Family'),
          relationshipType,
          canView: dto.can_view ?? true,
          canUseWallet,
          canManage,
          walletAllocation,
        }),
      )
    })

    return ApiResponse.success(ChildCardResponseDto.fromEntity(await this.findOne(parentId, saved.id)), 'Card shared with child', 201)
  }

  async listForUser(userId: string) {
    // Parent sees cards they shared; child sees cards shared with them.
    const records = await this.childCardsRepo.find({
      where: [{ childId: userId }, { card: { ownerId: userId } }],
      relations: { card: true, child: true },
      order: { createdAt: 'DESC' },
    })

    const attachedMap = await this.loadAttachedECardsMap(records.map((r) => r.id))

    return ApiResponse.success(
      records.map((record) => ChildCardResponseDto.fromEntity(record, attachedMap.get(record.id) ?? [])),
      'Child cards retrieved',
      200,
    )
  }

  async findOne(userId: string, id: string) {
    const record = await this.childCardsRepo.findOne({
      where: { id },
      relations: { card: true, child: true },
    })

    if (!record) throw new NotFoundException('Child card not found')

    this.assertPartOf(record, userId)

    const attachedMap = await this.loadAttachedECardsMap([record.id])
    ;(record as ChildCard & { attachedECards?: Voucher[] }).attachedECards = attachedMap.get(record.id) ?? []

    return record
  }

  async update(userId: string, id: string, dto: UpdateChildCardDto) {
    const record = await this.findOne(userId, id)

    // Only the card owner (the parent) may change permissions.
    if (record.card.ownerId !== userId) {
      throw new ForbiddenException('Only the card owner can update permissions')
    }

    const nextRelationshipType = this.resolveRelationshipType(
      dto.relationship_type,
      dto.relationship ?? record.relationshipType ?? record.relationship,
    )
    const { allowFriendWallet } = await this.resolveSubcardLimits(userId)

    if (nextRelationshipType === 'FRIEND' && !allowFriendWallet) {
      if (dto.can_use_wallet === true || (dto.wallet_allocation != null && dto.wallet_allocation > 0)) {
        throw new ForbiddenException('Friend subcards cannot draw from the shared cash wallet')
      }
    }

    await this.runInTransaction(async (manager) => {
      const needsWalletRefundCheck = nextRelationshipType === 'FRIEND' && !allowFriendWallet
      const parentWallet = needsWalletRefundCheck
        ? await manager.findOne(Wallet, {
            where: { userId },
            lock: { mode: 'pessimistic_write' },
          })
        : null

      const locked = await manager.findOne(ChildCard, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      })
      if (!locked) throw new NotFoundException('Child card not found')

      const withCard = locked.card
        ? locked
        : await manager.findOne(ChildCard, {
            where: { id },
            relations: { card: true },
          })
      if (!withCard || withCard.card.ownerId !== userId) {
        throw new ForbiddenException('Only the card owner can update permissions')
      }

      if (locked.isLocked) {
        throw new ForbiddenException(
          'This subcard allocation is locked and cannot be edited. Submit an unlock request for Admin review.',
        )
      }

      if (
        dto.wallet_allocation !== undefined &&
        Number(dto.wallet_allocation) !== Number(locked.walletAllocation ?? 0)
      ) {
        throw new BadRequestException('Wallet allocation cannot be modified directly; use the wallet allocation endpoint')
      }

      if (dto.can_use_wallet === true && dto.wallet_allocation == null && locked.walletAllocation == null) {
        throw new BadRequestException('wallet_allocation is required when enabling can_use_wallet')
      }

      const patch: Partial<ChildCard> = {}
      if (dto.relationship !== undefined) patch.relationship = dto.relationship.trim()
      if (dto.relationship_type !== undefined || dto.relationship !== undefined) {
        patch.relationshipType = nextRelationshipType
      }
      if (dto.can_view !== undefined) patch.canView = dto.can_view
      if (dto.can_use_wallet !== undefined) {
        patch.canUseWallet = nextRelationshipType === 'FRIEND' && !allowFriendWallet ? false : dto.can_use_wallet
      } else if (nextRelationshipType === 'FRIEND' && !allowFriendWallet) {
        patch.canUseWallet = false
      }
      if (dto.can_manage !== undefined) {
        patch.canManage = nextRelationshipType === 'FRIEND' ? false : dto.can_manage
      } else if (nextRelationshipType === 'FRIEND') {
        patch.canManage = false
      }

      if (needsWalletRefundCheck && Number(locked.walletAllocation ?? 0) > 0) {
        const refundAmount = Number(locked.walletAllocation)
        if (parentWallet) {
          const balanceAfter = Number((Number(parentWallet.balance) + refundAmount).toFixed(2))
          await manager.save(
            WalletTransaction,
            manager.create(WalletTransaction, {
              walletId: parentWallet.id,
              type: 'CREDIT',
              amount: refundAmount,
              balanceAfter,
              description: `Subcard ${locked.id} switched to FRIEND — allocation refunded`,
              idempotencyKey: `subcard-friend-switch:${locked.id}:${Date.now()}`,
            }),
          )
          await manager.update(Wallet, { id: parentWallet.id }, { balance: balanceAfter })
        }
        patch.walletAllocation = 0
      }

      await manager.update(ChildCard, { id }, patch as any)
    })

    return ApiResponse.success(ChildCardResponseDto.fromEntity(await this.findOne(userId, id)), 'Child card updated', 200)
  }

  async lock(userId: string, id: string) {
    await this.runInTransaction(async (manager) => {
      const locked = await manager.findOne(ChildCard, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      })
      if (!locked) throw new NotFoundException('Child card not found')

      const withCard = locked.card
        ? locked
        : await manager.findOne(ChildCard, {
            where: { id },
            relations: { card: true },
          })
      if (!withCard || withCard.card.ownerId !== userId) {
        throw new ForbiddenException('Only the card owner can lock this subcard')
      }

      if (!locked.isLocked) {
        await manager.update(ChildCard, { id }, {
          isLocked: true,
          lockedAt: new Date(),
          lockedByUserId: userId,
          unlockStatus: 'none',
        })
      }
    })

    return ApiResponse.success(
      ChildCardResponseDto.fromEntity(await this.findOne(userId, id)),
      'Subcard allocation locked',
      200,
    )
  }

  async requestUnlock(userId: string, id: string, reason: string) {
    await this.runInTransaction(async (manager) => {
      const locked = await manager.findOne(ChildCard, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      })
      if (!locked) throw new NotFoundException('Child card not found')

      const withCard = locked.card
        ? locked
        : await manager.findOne(ChildCard, {
            where: { id },
            relations: { card: true },
          })
      if (!withCard || withCard.card.ownerId !== userId) {
        throw new ForbiddenException('Only the card owner can request an unlock')
      }
      if (!locked.isLocked) {
        throw new BadRequestException('Subcard is not currently locked')
      }
      if (locked.unlockStatus === 'requested') {
        throw new BadRequestException('An unlock request is already pending for this subcard')
      }

      await manager.update(
        ChildCard,
        { id },
        {
          unlockStatus: 'requested',
          unlockReason: reason.trim(),
          unlockRequestedAt: new Date(),
          unlockResolvedByAdminId: null,
          unlockResolvedAt: null,
        },
      )
    })

    return ApiResponse.success(
      ChildCardResponseDto.fromEntity(await this.findOne(userId, id)),
      'Unlock request submitted',
      200,
    )
  }

  async remove(userId: string, id: string) {
    const record = await this.findOne(userId, id)

    // Either the parent (card owner) or the child may remove the share.
    if (record.card.ownerId !== userId && record.childId !== userId) {
      throw new ForbiddenException('You are not part of this share')
    }

    await this.runInTransaction(async (manager) => {
      // Canonical lock order: Wallet FIRST, then ChildCard.
      const parentWallet = await manager.findOne(Wallet, {
        where: { userId: record.card.ownerId },
        lock: { mode: 'pessimistic_write' },
      })

      const locked = await manager.findOne(ChildCard, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      })
      if (!locked) throw new NotFoundException('Child card not found')

      const withCard = locked.card
        ? locked
        : await manager.findOne(ChildCard, {
            where: { id },
            relations: { card: true },
          })
      const ownerId = withCard?.card?.ownerId ?? record.card.ownerId
      if (ownerId !== userId && locked.childId !== userId) {
        throw new ForbiddenException('You are not part of this share')
      }

      if (locked.isLocked) {
        throw new ForbiddenException(
          'This subcard allocation is locked and cannot be deleted. Submit an unlock request for Admin review.',
        )
      }

      const allocation = Number(locked.walletAllocation ?? 0)
      if (allocation > 0 && parentWallet) {
        const balanceAfter = Number((Number(parentWallet.balance) + allocation).toFixed(2))
        await manager.save(
          WalletTransaction,
          manager.create(WalletTransaction, {
            walletId: parentWallet.id,
            type: 'CREDIT',
            amount: allocation,
            balanceAfter,
            description: `Subcard ${locked.id} removed — allocation refunded`,
            idempotencyKey: `subcard-remove:${locked.id}`,
          }),
        )
        await manager.update(Wallet, { id: parentWallet.id }, { balance: balanceAfter })
      }

      await manager.delete(ChildCard, { id })
    })

    return ApiResponse.message('Child card removed', 200)
  }

  private assertPartOf(record: ChildCard, userId: string) {
    if (record.childId !== userId && record.card.ownerId !== userId) {
      throw new ForbiddenException('You are not part of this share')
    }
  }
}