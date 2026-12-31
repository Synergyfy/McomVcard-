import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { QrCode, QrDestinationType, qrPublicUrl } from '../entities/qr-code.entity'

export class QrCodeResponseDto {
  @ApiProperty({ description: 'QR code ID', example: 'e1e0e8d4-6f1a-4c4e-9b1d-2c3d4e5f6a7b' })
  id!: string

  @ApiProperty({ description: 'Card the QR belongs to', example: 'b9e0e8d4-6f1a-4c4e-9b1d-2c3d4e5f6a7b' })
  card_id!: string

  @ApiPropertyOptional({ description: 'Business ID', nullable: true })
  business_id!: string | null

  @ApiPropertyOptional({ description: 'QR title', nullable: true })
  title!: string | null

  @ApiProperty({ description: 'What the QR opens', enum: QrDestinationType, example: QrDestinationType.VCARD })
  destination_type!: QrDestinationType

  @ApiProperty({ description: 'Route target the QR resolves to', example: 'john-doe' })
  destination!: string

  @ApiProperty({ description: 'Whether the QR is active', example: true })
  is_active!: boolean

  @ApiProperty({ description: 'Dynamic content payload' })
  content_payload!: Record<string, unknown>

  @ApiPropertyOptional({ description: 'Active from date', nullable: true })
  active_from!: string | null

  @ApiPropertyOptional({ description: 'Active until date', nullable: true })
  active_until!: string | null

  @ApiProperty({ description: 'Schedule rules' })
  schedule_rules!: Record<string, unknown>

  @ApiProperty({ description: 'Whether social share is prompted on scan' })
  enable_social_share_on_scan!: boolean

  @ApiProperty({ description: 'Social share payload' })
  share_payload!: Record<string, unknown>

  @ApiPropertyOptional({ description: 'Maximum allowed scans', nullable: true })
  max_scans!: number | null

  @ApiProperty({ description: 'Public URL a device scans/opens to be routed to the destination', example: 'https://mcomvcard.link/qr/e1e0e8d4-6f1a-4c4e-9b1d-2c3d4e5f6a7b' })
  url!: string

  @ApiProperty({ description: 'Created at', example: '2026-08-20T09:00:00.000Z' })
  created_at!: string

  @ApiProperty({ description: 'Updated at', example: '2026-08-20T09:00:00.000Z' })
  updated_at!: string

  static fromEntity(qr: QrCode): QrCodeResponseDto {
    const dto = new QrCodeResponseDto()

    dto.id = qr.id
    dto.card_id = qr.cardId
    dto.business_id = qr.businessId ?? null
    dto.title = qr.title ?? null
    dto.destination_type = qr.destinationType
    dto.destination = qr.destination
    dto.is_active = qr.isActive
    dto.content_payload = qr.contentPayload ?? {}
    dto.active_from = qr.activeFrom instanceof Date ? qr.activeFrom.toISOString() : (qr.activeFrom ?? null)
    dto.active_until = qr.activeUntil instanceof Date ? qr.activeUntil.toISOString() : (qr.activeUntil ?? null)
    dto.schedule_rules = qr.scheduleRules ?? {}
    dto.enable_social_share_on_scan = Boolean(qr.enableSocialShareOnScan)
    dto.share_payload = qr.sharePayload ?? {}
    dto.max_scans = qr.maxScans ?? null
    dto.url = qrPublicUrl(qr.id)
    dto.created_at = qr.createdAt instanceof Date ? qr.createdAt.toISOString() : qr.createdAt
    dto.updated_at = qr.updatedAt instanceof Date ? qr.updatedAt.toISOString() : qr.updatedAt

    return dto
  }
}

export type QrResolveStatus = 'active' | 'inactive' | 'scheduled' | 'expired' | 'outside_schedule' | 'max_scans_reached'

export class QrResolveResponseDto {
  @ApiProperty({ description: 'QR code ID', example: 'e1e0e8d4-6f1a-4c4e-9b1d-2c3d4e5f6a7b' })
  id!: string

  @ApiProperty({ description: 'Card the QR belongs to', example: 'b9e0e8d4-6f1a-4c4e-9b1d-2c3d4e5f6a7b' })
  card_id!: string

  @ApiPropertyOptional({ description: 'Business ID', nullable: true })
  business_id!: string | null

  @ApiPropertyOptional({ description: 'QR title', nullable: true })
  title!: string | null

  @ApiProperty({ description: 'What the QR opens', enum: QrDestinationType, example: QrDestinationType.VCARD })
  destination_type!: QrDestinationType

  @ApiProperty({ description: 'Route target to send the visitor to', example: 'john-doe' })
  destination!: string

  @ApiProperty({ description: 'Whether the QR resolved inside its active window and cap' })
  active!: boolean

  @ApiProperty({ description: 'Structured resolution status' })
  status!: QrResolveStatus

  @ApiPropertyOptional({ description: 'Inactive/expired reason if active=false', nullable: true })
  reason!: string | null

  @ApiProperty({ description: 'Dynamic content payload' })
  content_payload!: Record<string, unknown>

  @ApiProperty({ description: 'Whether social share prompt is enabled on scan' })
  enable_social_share_on_scan!: boolean

  @ApiProperty({ description: 'Social share payload' })
  share_payload!: Record<string, unknown>

  @ApiPropertyOptional({ description: 'Active from timestamp', nullable: true })
  active_from!: string | null

  @ApiPropertyOptional({ description: 'Active until timestamp', nullable: true })
  active_until!: string | null

  @ApiPropertyOptional({ description: 'Max scans cap', nullable: true })
  max_scans!: number | null

  static fromEntity(
    qr: QrCode,
    state: { active: boolean; status: QrResolveStatus; reason?: string | null } = { active: true, status: 'active' },
  ): QrResolveResponseDto {
    const dto = new QrResolveResponseDto()

    dto.id = qr.id
    dto.card_id = qr.cardId
    dto.business_id = qr.businessId ?? null
    dto.title = qr.title ?? null
    dto.destination_type = qr.destinationType
    dto.destination = qr.destination
    dto.active = state.active
    dto.status = state.status
    dto.reason = state.reason ?? null
    dto.content_payload = state.active ? (qr.contentPayload ?? {}) : {}
    dto.enable_social_share_on_scan = state.active ? Boolean(qr.enableSocialShareOnScan) : false
    dto.share_payload = state.active && qr.enableSocialShareOnScan ? (qr.sharePayload ?? {}) : {}
    dto.active_from = qr.activeFrom instanceof Date ? qr.activeFrom.toISOString() : (qr.activeFrom ?? null)
    dto.active_until = qr.activeUntil instanceof Date ? qr.activeUntil.toISOString() : (qr.activeUntil ?? null)
    dto.max_scans = qr.maxScans ?? null

    return dto
  }
}
