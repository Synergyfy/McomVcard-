import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common'
import { ApiBearerAuth, ApiExtraModels, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { IsIn, IsOptional } from 'class-validator'
import { Repository } from 'typeorm'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { Card } from '../cards/entities/card.entity'
import { User } from '../users/entities/user.entity'
import { ActivityService } from '../activity/activity.service'
import { AdminPaginatedQueryDto } from './dto/admin-paginated-query.dto'

const VALID_CARD_STATUSES = ['active', 'inactive', 'suspended', 'deactivated', 'draft', 'pending'] as const

class UpdateCardStatusDto {
  @IsOptional()
  @IsIn(VALID_CARD_STATUSES)
  status?: (typeof VALID_CARD_STATUSES)[number]
}

@ApiTags('admin-cards')
@ApiExtraModels(ApiResponse)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
@Controller('admin/cards')
export class AdminCardsController {
  constructor(
    @InjectRepository(Card) private cardRepo: Repository<Card>,
    @InjectRepository(User) private userRepo: Repository<User>,
    @Optional() private readonly activityService?: ActivityService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all cards (admin)', description: 'Paginated list of all cards with search, status filter, and owner info.' })
  @ApiOkResponse({ description: 'Paginated cards' })
  async list(@Query() query: AdminPaginatedQueryDto) {
    const { page = 1, limit = 20, search, status, sort = 'created_at', order = 'DESC' } = query
    const sortMap: Record<string, string> = {
      created_at: 'c.createdAt',
      updated_at: 'c.updatedAt',
      slug: 'c.slug',
      type: 'c.type',
      id: 'c.id',
      status: 'c.status',
    }
    const sortField = sortMap[sort] || 'c.createdAt'
    const sortOrder: 'ASC' | 'DESC' = String(order).toUpperCase() === 'ASC' ? 'ASC' : 'DESC'

    const qb = this.cardRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.owner', 'owner')
      .leftJoinAndSelect('c.template', 'template')

    if (search) {
      qb.andWhere('(c.slug ILIKE :s OR c.type ILIKE :s OR c.name ILIKE :s)', { s: `%${search}%` })
    }
    if (status) {
      qb.andWhere('c.status = :status', { status })
    }

    qb.orderBy(sortField, sortOrder)
    const total = await qb.getCount()
    const data = await qb.skip((page - 1) * limit).take(limit).getMany()

    const mapped = data.map((c) => ({
      id: c.id,
      name: c.name ?? c.slug,
      slug: c.slug,
      url_slug: c.urlSlug ?? c.slug,
      type: c.type,
      card_product: c.cardProduct,
      audience: c.audience,
      status: c.status,
      views: c.views,
      scans: c.scans,
      shares: c.shares,
      acquisition_source: c.acquisitionSource ?? null,
      owner: c.owner
        ? {
            id: c.owner.id,
            name: [c.owner.firstName, c.owner.lastName].filter(Boolean).join(' ') || c.owner.email,
            first_name: c.owner.firstName,
            last_name: c.owner.lastName,
            email: c.owner.email,
          }
        : null,
      template: c.template ? { id: c.template.id, name: c.template.name } : null,
      created_at: c.createdAt,
      updated_at: c.updatedAt,
    }))

    return ApiResponse.success({ data: mapped, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } }, 'Cards retrieved', 200)
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a card (admin)' })
  @ApiOkResponse({ description: 'Card detail' })
  @ApiNotFoundResponse({ description: 'Card not found' })
  async get(@Param('id', new ParseUUIDPipe()) id: string) {
    const c = await this.cardRepo.findOne({ where: { id }, relations: ['owner', 'template', 'profile', 'customization', 'socialLinks'] })
    if (!c) throw new NotFoundException('Card not found')

    return ApiResponse.success(
      {
        id: c.id,
        slug: c.slug,
        type: c.type,
        status: c.status,
        business_id: c.businessId,
        acquisition_source: c.acquisitionSource ?? null,
        owner: c.owner ? { id: c.owner.id, first_name: c.owner.firstName, last_name: c.owner.lastName, email: c.owner.email } : null,
        template: c.template ? { id: c.template.id, name: c.template.name } : null,
        profile: c.profile,
        customization: c.customization,
        social_links: c.socialLinks,
        created_at: c.createdAt,
        updated_at: c.updatedAt,
      },
      'Card retrieved',
      200,
    )
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update card status (admin)', description: 'Set a card to active, inactive, suspended, deactivated, draft, or pending.' })
  @ApiOkResponse({ description: 'Card status updated' })
  @ApiNotFoundResponse({ description: 'Card not found' })
  async updateStatus(
    @CurrentUser() admin: UserResponseDto,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body?: UpdateCardStatusDto,
    @Query('status') queryStatus?: string,
  ) {
    const nextStatus = body?.status ?? queryStatus
    if (!nextStatus || !VALID_CARD_STATUSES.includes(nextStatus as any)) {
      throw new BadRequestException(`status must be one of: ${VALID_CARD_STATUSES.join(', ')}`)
    }

    const c = await this.cardRepo.findOne({ where: { id } })
    if (!c) throw new NotFoundException('Card not found')

    c.status = nextStatus
    c.lastAdminUpdate = new Date()
    const saved = await this.cardRepo.save(c)

    await this.activityService?.logAdminAction({
      userId: admin?.id ?? null,
      businessId: saved.businessId,
      type: 'card',
      title: `Updated card "${saved.slug}" status to ${saved.status}`,
      metadata: { cardId: saved.id, status: saved.status },
    })

    return ApiResponse.success({ id: saved.id, status: saved.status }, 'Card status updated', 200)
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a card (admin)' })
  @ApiOkResponse({ description: 'Card deleted' })
  @ApiNotFoundResponse({ description: 'Card not found' })
  async remove(@CurrentUser() admin: UserResponseDto, @Param('id', new ParseUUIDPipe()) id: string) {
    const c = await this.cardRepo.findOne({ where: { id } })
    if (!c) throw new NotFoundException('Card not found')

    await this.cardRepo.remove(c)

    await this.activityService?.logAdminAction({
      userId: admin?.id ?? null,
      businessId: c.businessId,
      type: 'card',
      title: `Deleted card "${c.slug}"`,
      metadata: { cardId: id },
    })

    return ApiResponse.success(null, 'Card deleted', 200)
  }
}
