import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'

export type ConsumerCardIssuanceStatus = 'pending' | 'claimed' | 'revoked' | 'expired'

@Entity({ name: 'consumer_card_issuances' })
@Index('IDX_consumer_card_issuances_business', ['businessId', 'status'])
@Index('IDX_consumer_card_issuances_email', ['businessId', 'email'])
export class ConsumerCardIssuance {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'business_id', type: 'uuid' })
  businessId!: string

  @Column({ name: 'issued_by_user_id', type: 'uuid' })
  issuedByUserId!: string

  @Column({ type: 'varchar', length: 320 })
  email!: string

  @Column({ name: 'template_id', type: 'uuid', nullable: true })
  templateId!: string | null

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: ConsumerCardIssuanceStatus | string

  @Column({ type: 'varchar', length: 96, unique: true })
  token!: string

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date

  @Column({ name: 'claimed_by_user_id', type: 'uuid', nullable: true })
  claimedByUserId!: string | null

  @Column({ name: 'claimed_card_id', type: 'uuid', nullable: true })
  claimedCardId!: string | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
