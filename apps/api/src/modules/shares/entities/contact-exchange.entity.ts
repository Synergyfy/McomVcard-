import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm'

export type ContactExchangeStatus = 'pending' | 'completed' | 'expired' | 'cancelled'

@Entity({ name: 'contact_exchanges' })
export class ContactExchange {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'initiator_user_id', type: 'uuid' })
  initiatorUserId!: string

  @Column({ name: 'initiator_card_id', type: 'uuid', nullable: true })
  initiatorCardId!: string | null

  @Column({ name: 'recipient_user_id', type: 'uuid', nullable: true })
  recipientUserId!: string | null

  @Column({ name: 'recipient_card_id', type: 'uuid', nullable: true })
  recipientCardId!: string | null

  @Column({ name: 'business_id', type: 'uuid', nullable: true })
  businessId!: string | null

  @Column({ name: 'exchange_code', type: 'varchar', length: 64, unique: true })
  exchangeCode!: string

  @Column({ type: 'varchar', length: 32, default: 'qr' })
  channel!: string

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: ContactExchangeStatus | string

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt!: Date | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date
}
