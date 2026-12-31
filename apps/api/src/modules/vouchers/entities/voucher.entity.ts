import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'
import { VoucherVendor } from './voucher-vendor.entity'
import { VoucherTransaction } from './voucher-transaction.entity'
import { Business } from '../../businesses/entities/business.entity'
import { ChildCard } from '../../child-cards/entities/child-card.entity'

export type VoucherStatus =
  | 'AVAILABLE'
  | 'ASSIGNED'
  | 'PARTIALLY_REDEEMED'
  | 'partially_redeemed'
  | 'REDEEMED'
  | 'EXPIRED'
  | 'CANCELLED'

@Entity({ name: 'vouchers' })
@Index('uq_vouchers_claim_token', ['claimToken'], { unique: true, where: '"claim_token" IS NOT NULL' })
@Index('idx_vouchers_recipient_email', ['recipientEmail'])
export class Voucher {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'vendor_id', type: 'uuid' })
  vendorId!: string

  @ManyToOne(() => VoucherVendor, (vendor) => vendor.vouchers, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vendor_id' })
  vendor!: VoucherVendor

  @Column({ type: 'varchar', length: 50, unique: true })
  code!: string

  @Column({ type: 'varchar', length: 160 })
  title!: string

  @Column({ type: 'text', nullable: true })
  description!: string | null

  @Column({ type: 'numeric', precision: 12, scale: 2, transformer: {
    to: (value: number) => value,
    from: (value: string) => Number(value),
  } })
  value!: number

  @Column({ name: 'business_id', type: 'uuid', nullable: true })
  businessId!: string | null

  @ManyToOne(() => Business, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'business_id' })
  business!: Business | null

  @Column({ name: 'issuer_user_id', type: 'uuid', nullable: true })
  issuerUserId!: string | null

  @Column({ name: 'assigned_child_card_id', type: 'uuid', nullable: true })
  assignedChildCardId!: string | null

  @ManyToOne(() => ChildCard, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_child_card_id' })
  assignedChildCard!: ChildCard | null

  @Column({
    name: 'remaining_balance',
    type: 'numeric',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: {
      to: (value: number | null) => value,
      from: (value: string | null) => (value === null ? null : Number(value)),
    },
  })
  remainingBalance!: number | null

  @Column({
    name: 'minimum_spend',
    type: 'numeric',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value),
    },
  })
  minimumSpend!: number

  @Column({ name: 'valid_from', type: 'timestamptz', nullable: true })
  validFrom!: Date | null

  @Column({ name: 'allowed_business_ids', type: 'jsonb', default: '[]' })
  allowedBusinessIds!: string[]

  @Column({ name: 'allowed_product_ids', type: 'jsonb', default: '[]' })
  allowedProductIds!: string[]

  @Column({ name: 'allowed_location_ids', type: 'jsonb', default: '[]' })
  allowedLocationIds!: string[]

  @Column({ name: 'allow_family_subcard', type: 'boolean', default: true })
  allowFamilySubcard!: boolean

  @Column({ name: 'allow_friend_subcard', type: 'boolean', default: true })
  allowFriendSubcard!: boolean

  @Column({ type: 'varchar', length: 10, default: 'GBP' })
  currency!: string

  @Column({ type: 'varchar', length: 20, default: 'AVAILABLE' })
  status!: VoucherStatus

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt!: Date | null

  @Column({ name: 'assigned_to_user_id', type: 'uuid', nullable: true })
  assignedToUserId!: string | null

  @Column({ name: 'assigned_at', type: 'timestamptz', nullable: true })
  assignedAt!: Date | null

  /** Intended recipient when the eCard was issued by email but not yet claimed. */
  @Column({ name: 'recipient_email', type: 'varchar', length: 255, nullable: true })
  recipientEmail!: string | null

  /** High-entropy token used by claim links / open-claim eCards. */
  @Column({ name: 'claim_token', type: 'varchar', length: 64, nullable: true })
  claimToken!: string | null

  @Column({ name: 'claimed_at', type: 'timestamptz', nullable: true })
  claimedAt!: Date | null

  @Column({ name: 'redeemed_at', type: 'timestamptz', nullable: true })
  redeemedAt!: Date | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date

  @OneToMany(() => VoucherTransaction, (transaction) => transaction.voucher)
  transactions!: VoucherTransaction[]
}