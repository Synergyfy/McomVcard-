import { Column, Entity, PrimaryColumn } from 'typeorm'

/** One persisted raw switch. Missing rows default to enabled. */
@Entity({ name: 'dashboard_access_states' })
export class DashboardAccessState {
  @PrimaryColumn({ type: 'varchar', length: 32 })
  surface!: string

  @PrimaryColumn({ name: 'entity_type', type: 'varchar', length: 16 })
  entityType!: string

  @PrimaryColumn({ name: 'entity_key', type: 'varchar', length: 128 })
  entityKey!: string

  @Column({ type: 'boolean' })
  enabled!: boolean

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy!: string | null

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date
}
