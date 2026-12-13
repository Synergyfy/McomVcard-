import { IsIn, IsObject, IsOptional } from 'class-validator'
import { ApiPropertyOptional } from '@nestjs/swagger'

const SUPPORTED_LANGUAGES = ['ar', 'de', 'en', 'es', 'fr', 'pt', 'ru', 'tr', 'zh']

export class UpdateSettingsDto {
  @ApiPropertyOptional({ example: 'en', description: 'Preferred UI language', enum: SUPPORTED_LANGUAGES })
  @IsOptional()
  @IsIn(SUPPORTED_LANGUAGES)
  language?: string

  @ApiPropertyOptional({ example: 'light', description: 'UI theme mode', enum: ['light', 'dark'] })
  @IsOptional()
  @IsIn(['light', 'dark'])
  theme_mode?: 'light' | 'dark'

  @ApiPropertyOptional({
    description: 'Notification preferences keyed by channel/event',
    example: { reward_reminders: true, promotional_offers: false },
    type: 'object',
    additionalProperties: { type: 'boolean' },
  })
  @IsOptional()
  @IsObject()
  notification_prefs?: Record<string, boolean>
}