import { ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsArray,
  IsBoolean,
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

export class IssueGiftCardECardDto {
  @ApiPropertyOptional({ description: 'Recipient user ID' })
  @IsOptional()
  @IsUUID('4')
  assigned_to_user_id?: string

  @ApiPropertyOptional({ description: 'Subcard ID to attach to' })
  @IsOptional()
  @IsUUID('4')
  assigned_child_card_id?: string

  @ApiPropertyOptional({ description: 'Custom eCard code (auto-generated if omitted)' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  @Matches(/^[A-Z0-9-]+$/)
  code?: string

  @ApiPropertyOptional({ description: 'Override title' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string

  @ApiPropertyOptional({ description: 'Override value (defaults to template value)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  value?: number

  @ApiPropertyOptional({ description: 'Currency', default: 'GBP' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string

  @ApiPropertyOptional({ description: 'Minimum spend required to redeem', default: 0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minimum_spend?: number

  @ApiPropertyOptional({ description: 'Valid from ISO date' })
  @IsOptional()
  @IsISO8601()
  valid_from?: string

  @ApiPropertyOptional({ description: 'Expiry ISO date' })
  @IsOptional()
  @IsISO8601()
  expires_at?: string

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  allowed_business_ids?: string[]

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  allowed_product_ids?: string[]

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  allowed_location_ids?: string[]

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  allow_family_subcard?: boolean

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  allow_friend_subcard?: boolean
}
