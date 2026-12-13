import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator'
import { QrDestinationType } from '../entities/qr-code.entity'

export class CreateQrCodeDto {
  @ApiProperty({ description: 'Card the QR code belongs to', example: 'b9e0e8d4-6f1a-4c4e-9b1d-2c3d4e5f6a7b' })
  @IsUUID('4', { message: 'card_id must be a valid UUID' })
  card_id!: string

  @ApiPropertyOptional({ description: 'Optional business ID owning this dynamic QR' })
  @IsOptional()
  @IsUUID('4', { message: 'business_id must be a valid UUID' })
  business_id?: string

  @ApiPropertyOptional({ description: 'Human-friendly QR title', example: 'Summer Menu QR' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string

  @ApiProperty({ description: 'What the QR should open', enum: QrDestinationType, example: QrDestinationType.VCARD })
  @IsEnum(QrDestinationType, { message: 'destination_type must be VCARD, BUSINESS_PROFILE, OFFER, or CAMPAIGN' })
  destination_type!: QrDestinationType

  @ApiProperty({ description: 'Route target the QR resolves to (card slug/id for VCARD, business slug/id for BUSINESS_PROFILE, offer/campaign id for OFFER/CAMPAIGN)', example: 'john-doe' })
  @IsString()
  @MinLength(1, { message: 'destination is required' })
  @MaxLength(500, { message: 'destination must be at most 500 characters' })
  destination!: string

  @ApiPropertyOptional({ description: 'Dynamic content payload returned on scan' })
  @IsOptional()
  @IsObject()
  content_payload?: Record<string, unknown>

  @ApiPropertyOptional({ description: 'Active start timestamp (ISO 8601)', nullable: true })
  @IsOptional()
  @IsISO8601()
  active_from?: string | null

  @ApiPropertyOptional({ description: 'Active end timestamp (ISO 8601)', nullable: true })
  @IsOptional()
  @IsISO8601()
  active_until?: string | null

  @ApiPropertyOptional({ description: 'Schedule rules: { days_of_week, start_time, end_time, timezone }' })
  @IsOptional()
  @IsObject()
  schedule_rules?: Record<string, unknown>

  @ApiPropertyOptional({ description: 'Whether scanning prompts social share', default: false })
  @IsOptional()
  @IsBoolean()
  enable_social_share_on_scan?: boolean

  @ApiPropertyOptional({ description: 'Social share payload returned when enable_social_share_on_scan is true' })
  @IsOptional()
  @IsObject()
  share_payload?: Record<string, unknown>

  @ApiPropertyOptional({ description: 'Maximum allowed scans before disabling resolution', nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  max_scans?: number | null
}

export class UpdateQrCodeDto {
  @ApiPropertyOptional({ description: 'Business ID' })
  @IsOptional()
  @IsUUID('4')
  business_id?: string | null

  @ApiPropertyOptional({ description: 'QR title' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string | null

  @ApiPropertyOptional({ description: 'New destination type', enum: QrDestinationType, example: QrDestinationType.BUSINESS_PROFILE })
  @IsOptional()
  @IsEnum(QrDestinationType, { message: 'destination_type must be VCARD, BUSINESS_PROFILE, OFFER, or CAMPAIGN' })
  destination_type?: QrDestinationType

  @ApiPropertyOptional({ description: 'New route target', example: 'acme-corp' })
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'destination cannot be empty' })
  @MaxLength(500, { message: 'destination must be at most 500 characters' })
  destination?: string

  @ApiPropertyOptional({ description: 'Toggle the QR code active/inactive', example: false })
  @IsOptional()
  @IsBoolean({ message: 'is_active must be a boolean' })
  is_active?: boolean

  @ApiPropertyOptional({ description: 'Dynamic content payload' })
  @IsOptional()
  @IsObject()
  content_payload?: Record<string, unknown>

  @ApiPropertyOptional({ description: 'Active start timestamp (ISO 8601)', nullable: true })
  @IsOptional()
  @IsISO8601()
  active_from?: string | null

  @ApiPropertyOptional({ description: 'Active end timestamp (ISO 8601)', nullable: true })
  @IsOptional()
  @IsISO8601()
  active_until?: string | null

  @ApiPropertyOptional({ description: 'Schedule rules' })
  @IsOptional()
  @IsObject()
  schedule_rules?: Record<string, unknown>

  @ApiPropertyOptional({ description: 'Enable social share prompt on scan' })
  @IsOptional()
  @IsBoolean()
  enable_social_share_on_scan?: boolean

  @ApiPropertyOptional({ description: 'Social share payload' })
  @IsOptional()
  @IsObject()
  share_payload?: Record<string, unknown>

  @ApiPropertyOptional({ description: 'Maximum scan limit', nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  max_scans?: number | null
}
