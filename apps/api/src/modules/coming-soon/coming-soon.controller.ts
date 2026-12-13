import { Controller, Get, Query } from '@nestjs/common'
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { ComingSoonModuleEntity } from '../admin/entities/coming-soon-module.entity'
import { ApiResponse } from '../../lib/utils/api-response'

@ApiTags('coming-soon')
@Controller('coming-soon')
export class ComingSoonController {
  constructor(
    @InjectRepository(ComingSoonModuleEntity)
    private readonly comingSoonRepo: Repository<ComingSoonModuleEntity>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List visible Coming Soon ecosystem placeholders' })
  @ApiQuery({ name: 'audience', required: false, enum: ['business', 'consumer'] })
  async list(@Query('audience') audience?: string) {
    const modules = await this.comingSoonRepo.find({
      where: { isVisible: true },
      order: { sortOrder: 'ASC', title: 'ASC' },
    })

    const normalizedAudience = audience?.trim().toLowerCase()
    const filtered = normalizedAudience
      ? modules.filter(
          (mod) =>
            Array.isArray(mod.targetAudiences) &&
            mod.targetAudiences.some((a) => String(a).toLowerCase() === normalizedAudience),
        )
      : modules

    const data = filtered.map((mod) => ({
      id: mod.id,
      key: mod.key,
      title: mod.title,
      badge_text: mod.badgeText,
      custom_message: mod.customMessage,
      cta_label: mod.ctaLabel,
      is_visible: mod.isVisible,
      target_audiences: mod.targetAudiences,
      sort_order: mod.sortOrder,
      updated_at: mod.updatedAt,
    }))

    return ApiResponse.success(data, 'Coming soon modules retrieved', 200)
  }
}
