import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator'
import { DataSource, Repository } from 'typeorm'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { ChildCard } from '../child-cards/entities/child-card.entity'
import { ActivityLog } from '../activity/entities/activity-log.entity'
import { Card } from '../cards/entities/card.entity'
import { Business } from '../businesses/entities/business.entity'
import { Wallet } from '../finance/entities/wallet.entity'
import { WalletTransaction } from '../finance/entities/wallet-transaction.entity'
import { ApiResponse } from '../../lib/utils/api-response'

class UnlockDecisionDto {
  @IsIn(['approve', 'reject'])
  decision!: 'approve' | 'reject'

  @IsOptional()
  @IsIn(['FAMILY', 'FRIEND'])
  relationship_type?: 'FAMILY' | 'FRIEND'

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string
}

@ApiTags('admin-subcards')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/subcards')
export class AdminSubcardsController {
  constructor(
    @InjectRepository(ChildCard)
    private readonly childCardsRepo: Repository<ChildCard>,
    @InjectRepository(ActivityLog)
    private readonly activityLogsRepo: Repository<ActivityLog>,
    @Optional()
    private readonly dataSource?: DataSource,
  ) {}

  @Get('unlock-requests')
  @ApiOperation({ summary: 'List subcard unlock requests' })
  @ApiQuery({ name: 'status', required: false, enum: ['requested', 'approved', 'rejected', 'none'] })
  async listUnlockRequests(@Query('status') status = 'requested') {
    const items = await this.childCardsRepo.find({
      where: { unlockStatus: status as any },
      relations: { card: true, child: true },
      order: { unlockRequestedAt: 'DESC', createdAt: 'DESC' },
    })
    return ApiResponse.success(items.map((item) => this.serialize(item)), 'Subcard unlock requests retrieved', 200)
  }

  @Get()
  @ApiOperation({ summary: 'List all Friends & Family subcards (Admin)' })
  @ApiQuery({ name: 'relationship_type', required: false, enum: ['FAMILY', 'FRIEND'] })
  @ApiQuery({ name: 'is_locked', required: false })
  @ApiQuery({ name: 'unlock_status', required: false })
  async listAll(
    @Query('relationship_type') relationshipType?: string,
    @Query('is_locked') isLocked?: string,
    @Query('unlock_status') unlockStatus?: string,
  ) {
    const qb = this.childCardsRepo
      .createQueryBuilder('cc')
      .leftJoinAndSelect('cc.card', 'card')
      .leftJoinAndSelect('cc.child', 'child')
      .orderBy('cc.createdAt', 'DESC')

    if (relationshipType) {
      qb.andWhere('cc.relationshipType = :relationshipType', { relationshipType: relationshipType.toUpperCase() })
    }
    if (isLocked === 'true' || isLocked === 'false') {
      qb.andWhere('cc.isLocked = :isLocked', { isLocked: isLocked === 'true' })
    }
    if (unlockStatus) {
      qb.andWhere('cc.unlockStatus = :unlockStatus', { unlockStatus })
    }

    const items = await qb.take(200).getMany()
    return ApiResponse.success(items.map((item) => this.serialize(item)), 'Subcards retrieved', 200)
  }

  @Post(':id/unlock-decision')
  @ApiOperation({
    summary: 'Approve or reject a subcard unlock / reassignment request (transactional)',
  })
  async resolveUnlock(
    @CurrentUser() admin: UserResponseDto,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UnlockDecisionDto,
  ) {
    if (!this.dataSource) {
      throw new BadRequestException('Database transaction context unavailable')
    }

    const updated = await this.dataSource.transaction(async (manager) => {
      const subcardLookup = await manager.findOne(ChildCard, {
        where: { id },
      })
      if (!subcardLookup) throw new NotFoundException('Subcard not found')

      const card = await manager.findOne(Card, { where: { id: subcardLookup.cardId } })
      const precheckAllocation = Number(subcardLookup.walletAllocation ?? 0)

      let parentWallet: Wallet | null = null
      if (
        body.decision === 'approve' &&
        body.relationship_type === 'FRIEND' &&
        precheckAllocation > 0 &&
        card
      ) {
        parentWallet = await manager.findOne(Wallet, {
          where: { userId: card.ownerId },
          lock: { mode: 'pessimistic_write' },
        })
      }

      const subcard = await manager.findOne(ChildCard, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      })
      if (!subcard) throw new NotFoundException('Subcard not found')

      const now = new Date()

      if (body.decision === 'approve') {
        subcard.isLocked = false
        subcard.unlockStatus = 'approved'
        subcard.unlockResolvedByAdminId = admin.id
        subcard.unlockResolvedAt = now

        if (body.relationship_type) {
          subcard.relationshipType = body.relationship_type
          subcard.relationship = body.relationship_type === 'FRIEND' ? 'Friend' : 'Family'

          if (body.relationship_type === 'FRIEND') {
            subcard.canUseWallet = false
            subcard.canManage = false

            const allocation = Number(subcard.walletAllocation ?? 0)
            if (allocation > 0 && card) {
              if (!parentWallet && precheckAllocation <= 0) {
                throw new ConflictException('Subcard wallet allocation changed concurrently; please retry')
              }
              if (parentWallet) {
                parentWallet.balance = Number((Number(parentWallet.balance) + allocation).toFixed(2))
                await manager.save(parentWallet)
                await manager.save(
                  manager.create(WalletTransaction, {
                    walletId: parentWallet.id,
                    type: 'CREDIT',
                    amount: allocation,
                    balanceAfter: parentWallet.balance,
                    description: `Subcard ${subcard.id} reassigned to FRIEND — allocation refunded`,
                    idempotencyKey: `subcard-reassign:${subcard.id}:${now.getTime()}`,
                  }),
                )
              }
              subcard.walletAllocation = 0
            }
          }
        }
      } else {
        subcard.unlockStatus = 'rejected'
        subcard.unlockResolvedByAdminId = admin.id
        subcard.unlockResolvedAt = now
      }

      const saved = await manager.save(subcard)

      let auditBusinessId = card?.businessId ?? null
      if (!auditBusinessId) {
        const fallbackBiz = await manager.getRepository(Business).findOne({
          where: {},
          order: { createdAt: 'ASC' },
          select: ['id'],
        })
        auditBusinessId = fallbackBiz?.id ?? null
      }

      if (auditBusinessId) {
        await manager.save(
          manager.create(ActivityLog, {
            businessId: auditBusinessId,
            userId: admin.id,
            type: 'subcard',
            title: `Subcard unlock ${body.decision}`,
            description: body.note ?? `Admin ${body.decision}d unlock for subcard ${subcard.id}`,
            metadata: {
              childCardId: subcard.id,
              decision: body.decision,
              relationshipType: saved.relationshipType,
              isLocked: saved.isLocked,
              unlockStatus: saved.unlockStatus,
            },
          }),
        )
      }

      return saved
    })

    const full = await this.childCardsRepo.findOne({
      where: { id: updated.id },
      relations: { card: true, child: true },
    })

    return ApiResponse.success(this.serialize(full ?? updated), `Subcard unlock ${body.decision}d`, 200)
  }

  private serialize(item: ChildCard) {
    return {
      id: item.id,
      card_id: item.cardId,
      child_id: item.childId,
      relationship: item.relationship,
      relationship_type: item.relationshipType,
      is_locked: item.isLocked,
      locked_at: item.lockedAt,
      locked_by_user_id: item.lockedByUserId,
      unlock_status: item.unlockStatus,
      unlock_reason: item.unlockReason,
      unlock_requested_at: item.unlockRequestedAt,
      unlock_resolved_by_admin_id: item.unlockResolvedByAdminId,
      unlock_resolved_at: item.unlockResolvedAt,
      can_view: item.canView,
      can_use_wallet: item.canUseWallet,
      can_manage: item.canManage,
      wallet_allocation: item.walletAllocation !== null ? Number(item.walletAllocation) : null,
      card: item.card
        ? { id: item.card.id, name: item.card.name, slug: item.card.slug, owner_id: item.card.ownerId }
        : null,
      child: item.child
        ? {
            id: item.child.id,
            email: item.child.email,
            first_name: item.child.firstName,
            last_name: item.child.lastName,
          }
        : null,
      created_at: item.createdAt,
      updated_at: item.updatedAt,
    }
  }
}
