import { Column, Entity, PrimaryColumn } from 'typeorm'

/** Global singleton control row (id = 1). */
@Entity({ name: 'dashboard_access_control' })
export class DashboardAccessControl {
  @PrimaryColumn({ type: 'smallint', default: 1 })
  id!: number

  @Column({ type: 'integer', default: 1 })
  version!: number

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy!: string | null

  @Column({ name: 'updated_by_name', type: 'text', nullable: true })
  updatedByName!: string | null

  @Column({ name: 'updated_by_email', type: 'text', nullable: true })
  updatedByEmail!: string | null

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date
}
