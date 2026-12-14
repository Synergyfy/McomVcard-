import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToMany, Index } from 'typeorm'
import { MembershipBenefit } from './membership-benefit.entity'
import { Membership } from './membership.entity'

@Entity({ name: 'membership_tiers' })
@Index('uq_membership_tiers_group_variant', ['groupKey', 'variant'], { unique: true, where: '"group_key" IS NOT NULL' })
export class MembershipTier {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column()
  name!: string

  /** Base level (e.g. bronze, silver, gold, platinum) used to group variants. */
  @Column({ name: 'group_key', type: 'varchar', length: 40, nullable: true })
  groupKey!: string | null

  /** Variant within the base level: standard, pro or pro_plus. */
  @Column({ type: 'varchar', length: 20, default: 'standard' })
  variant!: string

  @Column({ type: 'text', nullable: true })
  description!: string | null

  @Column({ name: 'discount_type', default: 'percentage' })
  discountType!: string

  @Column({ name: 'discount_value', type: 'numeric', precision: 10, scale: 2, default: 0, transformer: {
    to: (value: number) => value,
    from: (value: string) => Number(value),
  } })
  discountValue!: number

  @Column({ name: 'sort_order', default: 0 })
  sortOrder!: number

  @Column({ type: 'varchar', length: 80, nullable: true })
  slug!: string | null

  @Column({ name: 'display_order', type: 'int', default: 0 })
  displayOrder!: number

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean

  @Column({ name: 'e_card_allowed', type: 'boolean', default: true })
  eCardAllowed!: boolean

  @Column({ name: 'max_e_cards', type: 'int', default: 5 })
  maxECards!: number

  @Column({
    name: 'e_card_max_value',
    type: 'numeric',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: {
      to: (value: number | null) => value,
      from: (value: string | null) => (value === null ? null : Number(value)),
    },
  })
  eCardMaxValue!: number | null

  @Column({ name: 'permissions_json', type: 'jsonb', default: '{}' })
  permissionsJson!: Record<string, unknown>

  @Column({ default: 'active' })
  status!: string

  /* Default consumer Friends & Family allowance for this membership level.
     Admin can override either value per consumer. */
  @Column({ name: 'family_card_limit', type: 'integer', default: 0 })
  familyCardLimit!: number

  @Column({ name: 'friend_card_limit', type: 'integer', default: 0 })
  friendCardLimit!: number

  @OneToMany(() => MembershipBenefit, (membershipBenefit) => membershipBenefit.tier)
  benefits!: MembershipBenefit[]

  @OneToMany(() => Membership, (membership) => membership.tier)
  memberships!: Membership[]

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}