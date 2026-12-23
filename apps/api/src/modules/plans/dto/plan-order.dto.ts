import { ArrayMinSize, IsArray, IsIn, IsString } from 'class-validator'
import { ApiProperty } from '@nestjs/swagger'

export type PlanOrderMode = 'custom' | 'price_asc' | 'created_at' | 'updated_at'

export const PLAN_ORDER_MODES: PlanOrderMode[] = [
  'price_asc',
  'created_at',
  'updated_at',
  'custom',
]

export class UpdatePlanOrderDto {
  @ApiProperty({
    enum: PLAN_ORDER_MODES,
    description: 'How plans are ordered wherever they are fetched in MCOM VCard',
  })
  @IsIn(PLAN_ORDER_MODES)
  mode!: PlanOrderMode
}

export class ReorderPlansDto {
  @ApiProperty({
    type: [String],
    description: 'Plan IDs in the desired custom display order',
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  planIds!: string[]
}
