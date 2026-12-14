import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm'
import { User } from '../../users/entities/user.entity'
import { MembershipTier } from '../../memberships/entities/membership-tier.entity'

export type ProgressionMethod = 'auto' | 'manual' | 'admin'

@Entity({ name: 'consumer_progression_events' })
export class ConsumerProgressionEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User

  @Column({ name: 'from_tier_id', type: 'uuid', nullable: true })
  fromTierId!: string | null

  @ManyToOne(() => MembershipTier, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'from_tier_id' })
  fromTier!: MembershipTier | null

  @Column({ name: 'to_tier_id', type: 'uuid' })
  toTierId!: string

  @ManyToOne(() => MembershipTier, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'to_tier_id' })
  toTier!: MembershipTier

  @Column({ type: 'varchar', length: 20 })
  method!: ProgressionMethod | string

  @Column({ type: 'text', nullable: true })
  reason!: string | null

  @Column({ name: 'approved_by_user_id', type: 'uuid', nullable: true })
  approvedByUserId!: string | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date
}
