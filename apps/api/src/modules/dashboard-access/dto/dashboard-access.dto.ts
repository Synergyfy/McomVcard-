import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator'
import { ACCESS_ENTITY_TYPES, DASHBOARD_AUDIENCES } from '@mcom/dashboard-access-catalog'

export class AccessChangeDto {
  @IsIn(DASHBOARD_AUDIENCES as unknown as string[])
  surface!: 'business' | 'customer'

  @IsIn(ACCESS_ENTITY_TYPES as unknown as string[])
  entityType!: 'section' | 'page'

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  entityKey!: string

  @IsBoolean()
  enabled!: boolean
}

export class PreviewDashboardAccessDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => AccessChangeDto)
  changes!: AccessChangeDto[]
}

export class SaveDashboardAccessDto {
  @IsInt()
  @Min(1)
  expectedVersion!: number

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  catalogVersion!: string

  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => AccessChangeDto)
  changes!: AccessChangeDto[]
}

export class PreviewTokenDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  surface?: string
}

export class VerifyPreviewTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  token!: string
}

export class AuditQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page?: number

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number
}
