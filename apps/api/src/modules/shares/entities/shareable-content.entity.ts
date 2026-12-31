import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'

export type ShareableContentType = 'business' | 'event' | 'product' | 'offer' | 'local_story'

@Entity({ name: 'shareable_contents' })
export class ShareableContent {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'business_id', type: 'uuid', nullable: true })
  businessId!: string | null

  @Column({ name: 'created_by_user_id', type: 'uuid' })
  createdByUserId!: string

  @Column({ name: 'content_type', type: 'varchar', length: 40 })
  contentType!: ShareableContentType | string

  @Column({ type: 'varchar', length: 200 })
  title!: string

  @Column({ type: 'text', nullable: true })
  summary!: string | null

  @Column({ name: 'media_url', type: 'text', nullable: true })
  mediaUrl!: string | null

  @Column({ name: 'target_url', type: 'text', nullable: true })
  targetUrl!: string | null

  @Column({ name: 'active_from', type: 'timestamptz', nullable: true })
  activeFrom!: Date | null

  @Column({ name: 'active_until', type: 'timestamptz', nullable: true })
  activeUntil!: Date | null

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}
