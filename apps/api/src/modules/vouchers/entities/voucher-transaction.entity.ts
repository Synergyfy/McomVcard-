import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm'
import { Voucher } from './voucher.entity'

export type VoucherTransactionType = 'CREATED' | 'ASSIGNED' | 'PARTIALLY_REDEEMED' | 'REDEEMED' | 'EXPIRED' | 'CANCELLED'

@Entity({ name: 'voucher_transactions' })
export class VoucherTransaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'voucher_id', type: 'uuid' })
  voucherId!: string

  @ManyToOne(() => Voucher, (voucher) => voucher.transactions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'voucher_id' })
  voucher!: Voucher

  @Column({ type: 'varchar', length: 20 })
  type!: VoucherTransactionType

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId!: string | null

  @Column({ type: 'text', nullable: true })
  note!: string | null

  @Column({ name: 'idempotency_key', type: 'varchar', length: 128, nullable: true })
  idempotencyKey!: string | null

  @Column({ name: 'business_id', type: 'uuid', nullable: true })
  businessId!: string | null

  @Column({ name: 'product_id', type: 'uuid', nullable: true })
  productId!: string | null

  @Column({ name: 'location_id', type: 'uuid', nullable: true })
  locationId!: string | null

  @Column({
    name: 'order_amount',
    type: 'numeric',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: {
      to: (value: number | null) => value,
      from: (value: string | null) => (value === null ? null : Number(value)),
    },
  })
  orderAmount!: number | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date
}