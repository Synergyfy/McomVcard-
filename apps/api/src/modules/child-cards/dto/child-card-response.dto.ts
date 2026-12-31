import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ChildCard } from '../entities/child-card.entity'
import { Voucher } from '../../vouchers/entities/voucher.entity'

export interface ChildCardAttachedECardDto {
  id: string
  code: string
  title: string
  description: string
  faceValue: number
  remainingBalance: number
  minimumSpend: number
  currency: string
  status: string
  validFrom: string | null
  expiresAt: string | null
  assignedAt: string | null
  businessId: string | null
  businessName: string
  allowedBusinessIds: string[]
  allowedProductIds: string[]
  allowedLocationIds: string[]
  allowFamilySubcard: boolean
  allowFriendSubcard: boolean
  assignedChildCardId: string | null
}

export class ChildCardUserSummaryDto {
  @ApiProperty({ description: 'User ID', example: 'd36e1d51-2c53-4b8c-9e6c-4f1b2a3c4d5e' })
  id!: string

  @ApiProperty({ description: 'First name', example: 'Charlie', nullable: true })
  first_name!: string | null

  @ApiProperty({ description: 'Last name', example: 'Doe', nullable: true })
  last_name!: string | null

  @ApiProperty({ description: 'Email', example: 'charlie@example.com' })
  email!: string

  @ApiPropertyOptional({ description: 'Phone', example: '+44 7700 900123', nullable: true })
  phone!: string | null
}

export class ChildCardCardSummaryDto {
  @ApiProperty({ description: 'Card ID', example: 'b9e0e8d4-6f1a-4c4e-9b1d-2c3d4e5f6a7b' })
  id!: string

  @ApiProperty({ description: 'Card slug', example: 'alice-wedding' })
  slug!: string

  @ApiProperty({ description: 'Card type', enum: ['PERSONAL', 'BUSINESS'], example: 'PERSONAL' })
  type!: string
}

export class ChildCardResponseDto {
  @ApiProperty({ description: 'ChildCard ID', example: 'a1b2c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d' })
  id!: string

  @ApiProperty({ description: 'Card being shared', type: ChildCardCardSummaryDto })
  card!: ChildCardCardSummaryDto

  @ApiProperty({ description: 'Child user with access', type: ChildCardUserSummaryDto })
  child!: ChildCardUserSummaryDto

  @ApiProperty({ description: 'Relationship label', example: 'Family' })
  relationship!: string

  @ApiProperty({ description: 'Canonical subcard relationship type', enum: ['FAMILY', 'FRIEND'], example: 'FAMILY' })
  relationship_type!: string

  @ApiProperty({ description: 'Whether the subcard allocation is locked', example: false })
  is_locked!: boolean

  @ApiPropertyOptional({ description: 'When the subcard was locked', nullable: true })
  locked_at!: string | null

  @ApiPropertyOptional({ description: 'User who locked the subcard', nullable: true })
  locked_by_user_id!: string | null

  @ApiProperty({ description: 'Unlock request status', enum: ['none', 'requested', 'approved', 'rejected'], example: 'none' })
  unlock_status!: string

  @ApiPropertyOptional({ description: 'Unlock request reason', nullable: true })
  unlock_reason!: string | null

  @ApiPropertyOptional({ description: 'When unlock was requested', nullable: true })
  unlock_requested_at!: string | null

  @ApiPropertyOptional({ description: 'Admin who resolved unlock request', nullable: true })
  unlock_resolved_by_admin_id!: string | null

  @ApiPropertyOptional({ description: 'When unlock request was resolved', nullable: true })
  unlock_resolved_at!: string | null

  @ApiProperty({ description: 'Child may view the card', example: true })
  can_view!: boolean

  @ApiProperty({ description: 'Child may use the parent wallet', example: false })
  can_use_wallet!: boolean

  @ApiProperty({ description: 'Child may manage the card', example: false })
  can_manage!: boolean

  @ApiPropertyOptional({ description: 'Wallet amount allocated to the child', example: 50.0, nullable: true })
  wallet_allocation!: number | null

  @ApiPropertyOptional({ description: 'Active eCards attached to this subcard', type: 'array', items: { type: 'object' } })
  attached_ecards!: ChildCardAttachedECardDto[]

  @ApiProperty({ description: 'Created at', example: '2026-08-20T09:00:00.000Z' })
  created_at!: string

  @ApiProperty({ description: 'Updated at', example: '2026-08-20T09:00:00.000Z' })
  updated_at!: string

  private static summarizeUser(user: { id: string; firstName: string | null; lastName: string | null; email: string; phone?: string | null }): ChildCardUserSummaryDto {
    return { id: user.id, first_name: user.firstName, last_name: user.lastName, email: user.email, phone: user.phone ?? null }
  }

  private static summarizeCard(card: { id: string; slug: string; type: string }): ChildCardCardSummaryDto {
    return { id: card.id, slug: card.slug, type: card.type }
  }

  private static mapVoucher(voucher: Voucher): ChildCardAttachedECardDto {
    const faceValue = Math.round((Number(voucher.value) || 0) * 100) / 100
    const remainingBalance =
      voucher.remainingBalance != null ? Math.round((Number(voucher.remainingBalance) || 0) * 100) / 100 : faceValue
    const iso = (val?: Date | string | null) =>
      !val ? null : val instanceof Date ? val.toISOString() : new Date(val).toISOString()
    return {
      id: voucher.id,
      code: voucher.code,
      title: voucher.title,
      description: voucher.description ?? '',
      faceValue,
      remainingBalance,
      minimumSpend: Math.round((Number(voucher.minimumSpend ?? 0) || 0) * 100) / 100,
      currency: voucher.currency ?? 'GBP',
      status: voucher.status,
      validFrom: iso(voucher.validFrom),
      expiresAt: iso(voucher.expiresAt),
      assignedAt: iso(voucher.assignedAt),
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

  static fromEntity(entity: ChildCard, attachedVouchers?: Voucher[]): ChildCardResponseDto {
    const dto = new ChildCardResponseDto()

    dto.id = entity.id
    dto.card = this.summarizeCard(entity.card)
    dto.child = this.summarizeUser(entity.child)
    dto.relationship = entity.relationship ?? 'Family'
    dto.relationship_type = entity.relationshipType ?? (String(entity.relationship ?? '').toLowerCase() === 'friend' ? 'FRIEND' : 'FAMILY')
    dto.is_locked = Boolean(entity.isLocked)
    dto.locked_at = entity.lockedAt ? (entity.lockedAt instanceof Date ? entity.lockedAt.toISOString() : String(entity.lockedAt)) : null
    dto.locked_by_user_id = entity.lockedByUserId ?? null
    dto.unlock_status = entity.unlockStatus ?? 'none'
    dto.unlock_reason = entity.unlockReason ?? null
    dto.unlock_requested_at = entity.unlockRequestedAt ? (entity.unlockRequestedAt instanceof Date ? entity.unlockRequestedAt.toISOString() : String(entity.unlockRequestedAt)) : null
    dto.unlock_resolved_by_admin_id = entity.unlockResolvedByAdminId ?? null
    dto.unlock_resolved_at = entity.unlockResolvedAt ? (entity.unlockResolvedAt instanceof Date ? entity.unlockResolvedAt.toISOString() : String(entity.unlockResolvedAt)) : null
    dto.can_view = entity.canView
    dto.can_use_wallet = entity.canUseWallet
    dto.can_manage = entity.canManage
    dto.wallet_allocation = entity.walletAllocation
    const rawAttached = attachedVouchers ?? (entity as ChildCard & { attachedECards?: Voucher[] }).attachedECards ?? []
    dto.attached_ecards = rawAttached.map((v) => this.mapVoucher(v))
    dto.created_at = entity.createdAt instanceof Date ? entity.createdAt.toISOString() : entity.createdAt
    dto.updated_at = entity.updatedAt instanceof Date ? entity.updatedAt.toISOString() : entity.updatedAt

    return dto
  }
}