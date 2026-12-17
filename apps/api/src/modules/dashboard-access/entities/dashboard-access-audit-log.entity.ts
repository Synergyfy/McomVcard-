import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm'

@Entity({ name: 'dashboard_access_audit_logs' })
export class DashboardAccessAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ type: 'integer' })
  version!: number

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId!: string | null

  @Column({ name: 'actor_name', type: 'text', nullable: true })
  actorName!: string | null

  @Column({ name: 'actor_email', type: 'text', nullable: true })
  actorEmail!: string | null

  @Column({ name: 'catalog_version', type: 'varchar', length: 80 })
  catalogVersion!: string

  @Column({ name: 'raw_changes', type: 'jsonb', default: () => "'[]'::jsonb" })
  rawChanges!: unknown[]

  @Column({ name: 'effective_summary', type: 'jsonb', default: () => "'{}'::jsonb" })
  effectiveSummary!: Record<string, unknown>

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date
}
