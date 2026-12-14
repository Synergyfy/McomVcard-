import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator'

export class CreateVoucherVendorDto {
  @ApiProperty({ description: 'Vendor name', example: 'Tesco' })
  @IsString()
  @MinLength(2, { message: 'name must be at least 2 characters' })
  @MaxLength(100, { message: 'name must be at most 100 characters' })
  name!: string

  @ApiPropertyOptional({ description: 'Vendor description', example: 'Retail voucher partner', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: 'description must be at most 1000 characters' })
  description?: string

  @ApiPropertyOptional({ description: 'Vendor website', example: 'https://www.tesco.com', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255, { message: 'website must be at most 255 characters' })
  website?: string
}

export class UpdateVoucherVendorDto {
  @ApiPropertyOptional({ description: 'Vendor name', example: 'Tesco' })
  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'name must be at least 2 characters' })
  @MaxLength(100, { message: 'name must be at most 100 characters' })
  name?: string

  @ApiPropertyOptional({ description: 'Vendor description', example: 'Retail voucher partner', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: 'description must be at most 1000 characters' })
  description?: string

  @ApiPropertyOptional({ description: 'Vendor website', example: 'https://www.tesco.com', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255, { message: 'website must be at most 255 characters' })
  website?: string

  @ApiPropertyOptional({ description: 'Vendor status', example: 'active', enum: ['active', 'inactive'] })
  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: string
}

export class CreateVoucherDto {
  @ApiPropertyOptional({ description: 'Vendor ID the voucher/eCard belongs to', example: 'b9e0e8d4-6f1a-4c4e-9b1d-2c3d4e5f6a7b' })
  @IsOptional()
  @IsUUID('4', { message: 'vendor_id must be a valid UUID' })
  vendor_id?: string

  @ApiPropertyOptional({ description: 'Issuing business ID', example: 'b9e0e8d4-6f1a-4c4e-9b1d-2c3d4e5f6a7b' })
  @IsOptional()
  @IsUUID('4', { message: 'business_id must be a valid UUID' })
  business_id?: string

  @ApiPropertyOptional({ description: 'Recipient user ID if directly assigned on issuance' })
  @IsOptional()
  @IsUUID('4', { message: 'assigned_to_user_id must be a valid UUID' })
  assigned_to_user_id?: string

  @ApiPropertyOptional({ description: 'Subcard ID if attached on issuance' })
  @IsOptional()
  @IsUUID('4', { message: 'assigned_child_card_id must be a valid UUID' })
  assigned_child_card_id?: string

  @ApiPropertyOptional({ description: 'Recipient email; the eCard becomes claimable by this email' })
  @IsOptional()
  @IsEmail({}, { message: 'recipient_email must be a valid email address' })
  @MaxLength(255)
  recipient_email?: string

  @ApiPropertyOptional({ description: 'Create an open-claim eCard that the first authenticated consumer can claim' })
  @IsOptional()
  @IsBoolean()
  open_claim?: boolean

  @ApiPropertyOptional({ description: 'Unique voucher/eCard code (auto-generated if omitted)', example: 'TESCO-GIFT-100' })
  @IsOptional()
  @IsString()
  @MinLength(3, { message: 'code must be at least 3 characters' })
  @MaxLength(50, { message: 'code must be at most 50 characters' })
  @Matches(/^[A-Z0-9-]+$/, { message: 'code may only contain uppercase letters, digits, and hyphens' })
  code?: string

  @ApiProperty({ description: 'Voucher / eCard title', example: '£100 Gift Card' })
  @IsString()
  @MinLength(2, { message: 'title must be at least 2 characters' })
  @MaxLength(160, { message: 'title must be at most 160 characters' })
  title!: string

  @ApiPropertyOptional({ description: 'Voucher description', example: '£100 off your first shop', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: 'description must be at most 1000 characters' })
  description?: string

  @ApiProperty({ description: 'Voucher monetary value', example: 100 })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'value must be a number with at most 2 decimal places' })
  @Min(0.01, { message: 'value must be greater than zero' })
  value!: number

  @ApiPropertyOptional({ description: 'Voucher currency', default: 'GBP', example: 'GBP' })
  @IsOptional()
  @IsString()
  @MaxLength(10, { message: 'currency must be at most 10 characters' })
  currency?: string

  @ApiPropertyOptional({ description: 'Minimum order spend required to redeem', default: 0, example: 25 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'minimum_spend must be a valid number' })
  @Min(0, { message: 'minimum_spend cannot be negative' })
  minimum_spend?: number

  @ApiPropertyOptional({ description: 'Start date from which the eCard is valid (ISO 8601)', nullable: true })
  @IsOptional()
  @IsISO8601({}, { message: 'valid_from must be a valid ISO 8601 date' })
  valid_from?: string

  @ApiPropertyOptional({ description: 'Voucher expiry date (ISO 8601)', example: '2027-08-19T00:00:00.000Z', nullable: true })
  @IsOptional()
  @IsISO8601({}, { message: 'expires_at must be a valid ISO 8601 date' })
  expires_at?: string

  @ApiPropertyOptional({ description: 'Restrict redemption to specific business IDs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  allowed_business_ids?: string[]

  @ApiPropertyOptional({ description: 'Restrict redemption to specific product IDs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  allowed_product_ids?: string[]

  @ApiPropertyOptional({ description: 'Restrict redemption to specific business location IDs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  allowed_location_ids?: string[]

  @ApiPropertyOptional({ description: 'Allow attaching to FAMILY subcards', default: true })
  @IsOptional()
  @IsBoolean()
  allow_family_subcard?: boolean

  @ApiPropertyOptional({ description: 'Allow attaching to FRIEND subcards', default: true })
  @IsOptional()
  @IsBoolean()
  allow_friend_subcard?: boolean
}

export class ClaimVoucherDto {
  @ApiPropertyOptional({ description: 'Idempotency key to prevent duplicate claims' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  idempotency_key?: string
}

export class ClaimECardDto {
  @ApiPropertyOptional({ description: 'eCard code printed/shared by the business' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  code?: string

  @ApiPropertyOptional({ description: 'High-entropy claim token from a claim link/email' })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(64)
  token?: string

  @ApiPropertyOptional({ description: 'Idempotency key to prevent duplicate claims' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  idempotency_key?: string
}

export class VerifyECardDto {
  @ApiProperty({ description: 'eCard code presented by the consumer' })
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  code!: string

  @ApiProperty({ description: 'Business performing the verification' })
  @IsUUID('4')
  business_id!: string

  @ApiPropertyOptional({ description: 'Order total for minimum-spend validation' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  order_amount?: number

  @ApiPropertyOptional({ description: 'Product being purchased' })
  @IsOptional()
  @IsUUID('4')
  product_id?: string

  @ApiPropertyOptional({ description: 'Business location where redemption occurs' })
  @IsOptional()
  @IsUUID('4')
  location_id?: string
}

export class RedeemECardByCodeDto extends VerifyECardDto {
  @ApiPropertyOptional({ description: 'Amount to redeem (defaults to full remaining balance)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount?: number

  @ApiPropertyOptional({ description: 'Idempotency key to prevent double-spend' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  idempotency_key?: string
}

export class RedeemVoucherDto {
  @ApiPropertyOptional({ description: 'Amount to redeem (defaults to full remaining balance)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount?: number

  @ApiPropertyOptional({ description: 'Total order amount for minimum spend validation' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  order_amount?: number

  @ApiPropertyOptional({ description: 'Business ID where redemption occurs' })
  @IsOptional()
  @IsUUID('4')
  business_id?: string

  @ApiPropertyOptional({ description: 'Product ID being purchased/redeemed' })
  @IsOptional()
  @IsUUID('4')
  product_id?: string

  @ApiPropertyOptional({ description: 'Location ID where redemption occurs' })
  @IsOptional()
  @IsUUID('4')
  location_id?: string

  @ApiPropertyOptional({ description: 'Idempotency key to prevent double-spend' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  idempotency_key?: string
}
