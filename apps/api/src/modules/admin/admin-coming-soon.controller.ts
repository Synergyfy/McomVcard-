import { Body, Controller, Get, NotFoundException, Optional, Param, Patch, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator'
import { Repository } from 'typeorm'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { ComingSoonModuleEntity } from './entities/coming-soon-module.entity'
import { ActivityService } from '../activity/activity.service'
import { ApiResponse } from '../../lib/utils/api-response'

class UpdateComingSoonDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string

  @IsOptional()
  @IsString()
  @MaxLength(40)
  badge_text?: string

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  custom_message?: string

  @IsOptional()
  @IsString()
  @MaxLength(80)
  cta_label?: string | null

  @IsOptional()
  @IsBoolean()
  is_visible?: boolean

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  target_audiences?: string[]

  @IsOptional()
  @IsInt()
  @Min(0)
  sort_order?: number
}

@ApiTags('admin-coming-soon')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/coming-soon')
export class AdminComingSoonController {
  constructor(
    @InjectRepository(ComingSoonModuleEntity)
    private readonly comingSoonRepo: Repository<ComingSoonModuleEntity>,
    @Optional()
    private readonly activityService?: ActivityService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all Coming Soon modules (Admin)' })
  async list() {
    const modules = await this.comingSoonRepo.find({
      order: { sortOrder: 'ASC', title: 'ASC' },
    })
    return ApiResponse.success(modules.map((m) => this.serialize(m)), 'Coming soon modules retrieved', 200)
  }

  @Patch(':key')
  @ApiOperation({ summary: 'Configure a Coming Soon module by key (Admin)' })
  async update(
    @CurrentUser() admin: UserResponseDto,
    @Param('key') key: string,
    @Body() body: UpdateComingSoonDto,
  ) {
    const mod = await this.comingSoonRepo.findOne({ where: { key } })
    if (!mod) throw new NotFoundException(`Coming soon module "${key}" not found`)

    if (body.title !== undefined) mod.title = body.title
    if (body.badge_text !== undefined) mod.badgeText = body.badge_text
    if (body.custom_message !== undefined) mod.customMessage = body.custom_message
    if (body.cta_label !== undefined) mod.ctaLabel = body.cta_label
    if (body.is_visible !== undefined) mod.isVisible = body.is_visible
    if (body.target_audiences !== undefined) mod.targetAudiences = body.target_audiences
    if (body.sort_order !== undefined) mod.sortOrder = body.sort_order
    mod.updatedByAdminId = admin.id

    const saved = await this.comingSoonRepo.save(mod)

    await this.activityService?.logAdminAction({
      userId: admin.id,
      type: 'coming_soon',
      title: `Updated Coming Soon module "${saved.key}"`,
      description: `Visible=${saved.isVisible}, Badge="${saved.badgeText}"`,
      metadata: { key: saved.key, isVisible: saved.isVisible, targetAudiences: saved.targetAudiences },
    })

    return ApiResponse.success(this.serialize(saved), 'Coming soon module updated', 200)
  }

  private serialize(mod: ComingSoonModuleEntity) {
    return {
      id: mod.id,
      key: mod.key,
      title: mod.title,
      badge_text: mod.badgeText,
      custom_message: mod.customMessage,
      cta_label: mod.ctaLabel,
      is_visible: mod.isVisible,
      target_audiences: mod.targetAudiences,
      sort_order: mod.sortOrder,
      updated_by_admin_id: mod.updatedByAdminId,
      updated_at: mod.updatedAt,
    }
  }
}
