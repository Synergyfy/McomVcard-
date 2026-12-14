import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator'

export class CreateShareDto {
  @ApiPropertyOptional({ description: 'Card ID being shared', example: 'b9e0e8d4-6f1a-4c4e-9b1d-2c3d4e5f6a7b' })
  @IsOptional()
  @IsUUID('4', { message: 'card_id must be a valid UUID' })
  card_id?: string

  @ApiPropertyOptional({ description: 'Shareable content ID being shared' })
  @IsOptional()
  @IsUUID('4', { message: 'shareable_content_id must be a valid UUID' })
  shareable_content_id?: string

  @ApiProperty({ description: 'Platform / channel the content was shared on', example: 'whatsapp' })
  @IsString()
  @MinLength(2, { message: 'platform must be at least 2 characters' })
  @MaxLength(50, { message: 'platform must be at most 50 characters' })
  platform!: string

  @ApiPropertyOptional({ description: 'Optional metadata' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>
}

export class CreateShareableContentDto {
  @ApiPropertyOptional({ description: 'Business ID owning this shareable content' })
  @IsOptional()
  @IsUUID('4')
  business_id?: string

  @ApiProperty({
    description: 'Content category',
    enum: ['business', 'event', 'product', 'offer', 'local_story'],
    example: 'offer',
  })
  @IsIn(['business', 'event', 'product', 'offer', 'local_story'])
  content_type!: 'business' | 'event' | 'product' | 'offer' | 'local_story'

  @ApiProperty({ description: 'Title', example: '20% Off Spring Collection' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string

  @ApiPropertyOptional({ description: 'Summary text' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string

  @ApiPropertyOptional({ description: 'Media URL' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  media_url?: string

  @ApiPropertyOptional({ description: 'Target URL' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  target_url?: string

  @ApiPropertyOptional({ description: 'Active from ISO date', nullable: true })
  @IsOptional()
  @IsISO8601()
  active_from?: string | null

  @ApiPropertyOptional({ description: 'Active until ISO date', nullable: true })
  @IsOptional()
  @IsISO8601()
  active_until?: string | null

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean
}

export class UpdateShareableContentDto {
  @ApiPropertyOptional({ enum: ['business', 'event', 'product', 'offer', 'local_story'] })
  @IsOptional()
  @IsIn(['business', 'event', 'product', 'offer', 'local_story'])
  content_type?: 'business' | 'event' | 'product' | 'offer' | 'local_story'

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string | null

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  media_url?: string | null

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  target_url?: string | null

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsISO8601()
  active_from?: string | null

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsISO8601()
  active_until?: string | null

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean
}

export class InitiateExchangeDto {
  @ApiPropertyOptional({ description: 'Initiator card ID (defaults to caller primary card)' })
  @IsOptional()
  @IsUUID('4')
  initiator_card_id?: string

  @ApiPropertyOptional({ description: 'Optional business context ID' })
  @IsOptional()
  @IsUUID('4')
  business_id?: string

  @ApiPropertyOptional({ description: 'Exchange channel', enum: ['qr', 'link', 'nfc', 'code'], default: 'qr' })
  @IsOptional()
  @IsIn(['qr', 'link', 'nfc', 'code'])
  channel?: string

  @ApiPropertyOptional({ description: 'Time-to-live in minutes', default: 15, minimum: 1, maximum: 1440 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  ttl_minutes?: number
}

export class AcceptExchangeDto {
  @ApiProperty({ description: 'Cryptographic exchange code', example: 'EXCH-A1B2C3D4E5F6' })
  @IsString()
  @MinLength(4)
  @MaxLength(64)
  exchange_code!: string

  @ApiPropertyOptional({ description: 'Recipient card ID to share back' })
  @IsOptional()
  @IsUUID('4')
  recipient_card_id?: string
}

export class RedeemVerifyDto {
  @ApiProperty({ description: 'eCard / Voucher / Coupon code', example: 'TESCO-GIFT-100' })
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  code!: string

  @ApiPropertyOptional({ description: 'Business ID where redemption is attempted' })
  @IsOptional()
  @IsUUID('4')
  business_id?: string

  @ApiPropertyOptional({ description: 'Product ID being redeemed against' })
  @IsOptional()
  @IsUUID('4')
  product_id?: string

  @ApiPropertyOptional({ description: 'Location ID where redemption is attempted' })
  @IsOptional()
  @IsUUID('4')
  location_id?: string

  @ApiPropertyOptional({ description: 'Order subtotal for minimum spend check' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  order_amount?: number
}

export class RedeemConfirmDto extends RedeemVerifyDto {
  @ApiPropertyOptional({ description: 'Amount to draw from eCard balance' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount?: number

  @ApiPropertyOptional({ description: 'Idempotency key to prevent duplicate redemptions' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  idempotency_key?: string
}
