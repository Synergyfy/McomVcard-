import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'

@Entity({ name: 'coming_soon_modules' })
export class ComingSoonModuleEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ type: 'varchar', length: 64, unique: true })
  key!: string

  @Column({ type: 'varchar', length: 120 })
  title!: string

  @Column({ name: 'badge_text', type: 'varchar', length: 40, default: 'Coming Soon' })
  badgeText!: string

  @Column({ name: 'custom_message', type: 'text' })
  customMessage!: string

  @Column({ name: 'cta_label', type: 'varchar', length: 80, nullable: true })
  ctaLabel!: string | null

  @Column({ name: 'is_visible', type: 'boolean', default: true })
  isVisible!: boolean

  @Column({ name: 'target_audiences', type: 'jsonb', default: '["business","consumer"]' })
  targetAudiences!: string[]

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder!: number

  @Column({ name: 'updated_by_admin_id', type: 'uuid', nullable: true })
  updatedByAdminId!: string | null

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
