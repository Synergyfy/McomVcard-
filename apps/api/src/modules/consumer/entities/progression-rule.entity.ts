import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'
import { MembershipTier } from '../../memberships/entities/membership-tier.entity'

export type ProgressionMetric =
  | 'points'
  | 'stamps'
  | 'scans'
  | 'shares'
  | 'exchanges'
  | 'redeems'
  | 'referrals'
  | 'connected_businesses'

@Entity({ name: 'progression_rules' })
export class ProgressionRule {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'source_tier_id', type: 'uuid', nullable: true })
  sourceTierId!: string | null

  @ManyToOne(() => MembershipTier, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'source_tier_id' })
  sourceTier!: MembershipTier | null

  @Column({ name: 'target_tier_id', type: 'uuid' })
  targetTierId!: string

  @ManyToOne(() => MembershipTier, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'target_tier_id' })
  targetTier!: MembershipTier

  @Column({ type: 'varchar', length: 40 })
  metric!: ProgressionMetric | string

  @Column({ type: 'int' })
  threshold!: number

  @Column({ name: 'auto_upgrade', type: 'boolean', default: true })
  autoUpgrade!: boolean

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
