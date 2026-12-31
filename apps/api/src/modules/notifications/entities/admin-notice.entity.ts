import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm'

export type AdminNoticeAudience = 'all' | 'business' | 'consumer'

/* One row per Admin broadcast. The delivery copy lives in `notifications`
   (one row per recipient); this table is the audit/history record. */
@Entity({ name: 'admin_notices' })
export class AdminNotice {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ type: 'varchar', length: 150 })
  title!: string

  @Column({ type: 'text' })
  message!: string

  @Column({ type: 'varchar', length: 20 })
  audience!: AdminNoticeAudience

  @Column({ name: 'sent_by', type: 'uuid', nullable: true })
  sentById!: string | null

  @Column({ type: 'int', default: 0 })
  recipients!: number

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date
}
