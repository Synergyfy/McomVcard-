import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm'
import { User } from '../../users/entities/user.entity'
import { Card } from '../../cards/entities/card.entity'

export type SubcardRelationshipType = 'FAMILY' | 'FRIEND'
export type SubcardUnlockStatus = 'none' | 'requested' | 'approved' | 'rejected'

@Entity({ name: 'child_cards' })
@Unique('uq_child_cards_pair', ['cardId', 'childId'])
export class ChildCard {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'card_id', type: 'uuid' })
  cardId!: string

  @ManyToOne(() => Card, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'card_id' })
  card!: Card

  @Column({ name: 'child_id', type: 'uuid' })
  childId!: string

  @ManyToOne(() => User, (user) => user.childCards, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'child_id' })
  child!: User

  /** Relationship used by the customer Friends & Family dashboard. */
  @Column({ type: 'varchar', length: 50, default: 'Family' })
  relationship!: string

  @Column({ name: 'relationship_type', type: 'varchar', length: 20, default: 'FAMILY' })
  relationshipType!: SubcardRelationshipType

  @Column({ name: 'is_locked', type: 'boolean', default: false })
  isLocked!: boolean

  @Column({ name: 'locked_at', type: 'timestamptz', nullable: true })
  lockedAt!: Date | null

  @Column({ name: 'locked_by_user_id', type: 'uuid', nullable: true })
  lockedByUserId!: string | null

  @Column({ name: 'unlock_status', type: 'varchar', length: 20, default: 'none' })
  unlockStatus!: SubcardUnlockStatus

  @Column({ name: 'unlock_reason', type: 'text', nullable: true })
  unlockReason!: string | null

  @Column({ name: 'unlock_requested_at', type: 'timestamptz', nullable: true })
  unlockRequestedAt!: Date | null

  @Column({ name: 'unlock_resolved_by_admin_id', type: 'uuid', nullable: true })
  unlockResolvedByAdminId!: string | null

  @Column({ name: 'unlock_resolved_at', type: 'timestamptz', nullable: true })
  unlockResolvedAt!: Date | null

  @Column({ name: 'can_view', default: true })
  canView!: boolean

  @Column({ name: 'can_use_wallet', default: false })
  canUseWallet!: boolean

  @Column({ name: 'can_manage', default: false })
  canManage!: boolean

  @Column({ name: 'wallet_allocation', type: 'numeric', precision: 12, scale: 2, nullable: true, transformer: {
    to: (value: number | null) => value,
    from: (value: string | null) => (value === null ? null : Number(value)),
  } })
  walletAllocation!: number | null

  /** Last centralized-wallet allocation key (prevents duplicate allocation on retry). */
  @Column({ name: 'last_allocation_key', type: 'varchar', length: 255, nullable: true })
  lastAllocationKey!: string | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}