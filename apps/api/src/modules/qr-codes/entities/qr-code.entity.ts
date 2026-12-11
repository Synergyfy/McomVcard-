import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'
import { Card } from '../../cards/entities/card.entity'

export enum QrDestinationType {
  VCARD = 'VCARD',
  BUSINESS_PROFILE = 'BUSINESS_PROFILE',
  OFFER = 'OFFER',
  CAMPAIGN = 'CAMPAIGN',
}

/**
 * Public QR URL prefix.
 *
 * Resolved at call time so the deployment's WEB_PUBLIC_URL (loaded from the
 * environment) is always authoritative. Never hard-code a marketing domain
 * here again — a QR that does not resolve is worse than no QR.
 */
export function qrPublicBaseUrl(): string {
  const base = String(process.env.WEB_PUBLIC_URL || process.env.API_PUBLIC_URL || 'http://localhost:9023')
    .replace(/\/+$/, '')
    .replace(/\/api$/, '')
  return `${base}/qr`
}

export function qrPublicUrl(id: string): string {
  return `${qrPublicBaseUrl()}/${id}`
}

@Entity({ name: 'qr_codes' })
export class QrCode {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'card_id', type: 'uuid' })
  cardId!: string

  @ManyToOne(() => Card, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'card_id' })
  card!: Card

  @Column({ name: 'destination_type', type: 'varchar', length: 40 })
  destinationType!: QrDestinationType

  @Column({ type: 'varchar', length: 500 })
  destination!: string

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date
}