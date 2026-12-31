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
import { ApiBearerAuth, ApiExtraModels, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { IsBoolean, IsIn, IsOptional } from 'class-validator'
import { Repository } from 'typeorm'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { Business } from '../businesses/entities/business.entity'
import { User } from '../users/entities/user.entity'
import { ActivityService } from '../activity/activity.service'
import { AdminPaginatedQueryDto } from './dto/admin-paginated-query.dto'
import { resolveBusinessTaxonomy } from '../../lib/utils/business-taxonomy.util'

const VALID_BUSINESS_STATUSES = ['active', 'suspended', 'deactivated', 'pending'] as const

class UpdateBusinessStatusDto {
  @IsOptional()
  @IsIn(VALID_BUSINESS_STATUSES)
  status?: (typeof VALID_BUSINESS_STATUSES)[number]
}

class ToggleFeaturedDto {
  @IsBoolean()
  is_featured!: boolean
}

@ApiTags('admin-businesses')
@ApiExtraModels(ApiResponse)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
@Controller('admin/businesses')
export class AdminBusinessesController {
  constructor(
    @InjectRepository(Business) private businessRepo: Repository<Business>,
    @InjectRepository(User) private userRepo: Repository<User>,
    @Optional() private readonly activityService?: ActivityService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all businesses (admin)', description: 'Paginated list of all businesses with search, status filter, and owner info.' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'sort', required: false })
  @ApiQuery({ name: 'order', required: false })
  @ApiOkResponse({ description: 'Paginated businesses' })
  async list(@Query() query: AdminPaginatedQueryDto) {
    const { page = 1, limit = 20, search, status, sort = 'created_at', order = 'DESC' } = query
    const sortMap: Record<string, string> = {
      created_at: 'b.createdAt',
      updated_at: 'b.updatedAt',
      name: 'b.name',
      id: 'b.id',
      email: 'b.email',
      status: 'b.status',
      is_featured: 'b.isFeatured',
    }
    const sortField = sortMap[sort] || 'b.createdAt'
    const sortOrder: 'ASC' | 'DESC' = String(order).toUpperCase() === 'ASC' ? 'ASC' : 'DESC'

    const qb = this.businessRepo
      .createQueryBuilder('b')
      .leftJoinAndSelect('b.owner', 'owner')
      .leftJoinAndSelect('b.category', 'category')

    if (search) {
      qb.andWhere('(b.name ILIKE :s OR b.slug ILIKE :s OR b.email ILIKE :s)', { s: `%${search}%` })
    }
    if (status) {
      qb.andWhere('b.status = :status', { status })
    }

    qb.orderBy(sortField, sortOrder)
    const total = await qb.getCount()
    const data = await qb.skip((page - 1) * limit).take(limit).getMany()

    const mapped = data.map((b) => {
      const taxonomy = resolveBusinessTaxonomy(b.owner, b.category?.name ?? null)
      return {
        id: b.id,
        name: b.name,
        slug: b.slug,
        description: b.description,
        email: b.email,
        phone: b.phone,
        website: b.website,
        status: b.status,
        is_featured: Boolean(b.isFeatured),
        owner: b.owner ? { id: b.owner.id, first_name: b.owner.firstName, last_name: b.owner.lastName, email: b.owner.email } : null,
        category: b.category ? { id: b.category.id, name: b.category.name } : null,
        ...taxonomy,
        created_at: b.createdAt,
        updated_at: b.updatedAt,
      }
    })

    return ApiResponse.success({ data: mapped, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } }, 'Businesses retrieved', 200)
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a business (admin)' })
  @ApiOkResponse({ description: 'Business detail' })
  @ApiNotFoundResponse({ description: 'Business not found' })
  async get(@Param('id', new ParseUUIDPipe()) id: string) {
    const b = await this.businessRepo.findOne({ where: { id }, relations: ['owner', 'category', 'locations', 'hours', 'brands'] })
    if (!b) throw new NotFoundException('Business not found')

    const taxonomy = resolveBusinessTaxonomy(b.owner, b.category?.name ?? null)
    return ApiResponse.success(
      {
        id: b.id,
        name: b.name,
        slug: b.slug,
        description: b.description,
        email: b.email,
        phone: b.phone,
        website: b.website,
        status: b.status,
        is_featured: Boolean(b.isFeatured),
        owner: b.owner ? { id: b.owner.id, first_name: b.owner.firstName, last_name: b.owner.lastName, email: b.owner.email } : null,
        category: b.category ? { id: b.category.id, name: b.category.name } : null,
        ...taxonomy,
        locations: b.locations,
        hours: b.hours,
        brands: b.brands,
        created_at: b.createdAt,
        updated_at: b.updatedAt,
      },
      'Business retrieved',
      200,
    )
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update business status (admin)', description: 'Set a business to active, suspended, deactivated, or pending.' })
  @ApiOkResponse({ description: 'Business status updated' })
  @ApiNotFoundResponse({ description: 'Business not found' })
  async updateStatus(
    @CurrentUser() admin: UserResponseDto,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body?: UpdateBusinessStatusDto,
    @Query('status') queryStatus?: string,
  ) {
    const nextStatus = body?.status ?? queryStatus
    if (!nextStatus || !VALID_BUSINESS_STATUSES.includes(nextStatus as any)) {
      throw new BadRequestException(`status must be one of: ${VALID_BUSINESS_STATUSES.join(', ')}`)
    }

    const b = await this.businessRepo.findOne({ where: { id } })
    if (!b) throw new NotFoundException('Business not found')

    b.status = nextStatus
    const saved = await this.businessRepo.save(b)

    await this.recordAudit(admin?.id, saved.id, `Updated business "${saved.name}" status to ${saved.status}`, {
      status: saved.status,
    })

    return ApiResponse.success({ id: saved.id, status: saved.status }, 'Business status updated', 200)
  }

  @Patch(':id/featured')
  @ApiOperation({ summary: 'Toggle business featured flag (admin)' })
  @ApiOkResponse({ description: 'Business featured flag updated' })
  @ApiNotFoundResponse({ description: 'Business not found' })
  async toggleFeatured(
    @CurrentUser() admin: UserResponseDto,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ToggleFeaturedDto,
  ) {
    const b = await this.businessRepo.findOne({ where: { id } })
    if (!b) throw new NotFoundException('Business not found')

    b.isFeatured = body.is_featured
    const saved = await this.businessRepo.save(b)

    await this.recordAudit(admin?.id, saved.id, `Set business "${saved.name}" featured=${saved.isFeatured}`, {
      is_featured: saved.isFeatured,
    })

    return ApiResponse.success({ id: saved.id, is_featured: saved.isFeatured }, 'Business featured status updated', 200)
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a business (admin)', description: 'Permanently removes a business and its cascade children.' })
  @ApiOkResponse({ description: 'Business deleted' })
  @ApiNotFoundResponse({ description: 'Business not found' })
  async remove(@CurrentUser() admin: UserResponseDto, @Param('id', new ParseUUIDPipe()) id: string) {
    const b = await this.businessRepo.findOne({ where: { id } })
    if (!b) throw new NotFoundException('Business not found')

    await this.businessRepo.remove(b)
    await this.recordAudit(admin?.id, undefined, `Deleted business "${b.name}"`, { businessId: id })

    return ApiResponse.success(null, 'Business deleted', 200)
  }

  private async recordAudit(userId: string | undefined, businessId: string | undefined, title: string, metadata?: Record<string, unknown>) {
    await this.activityService?.logAdminAction({
      userId: userId ?? null,
      businessId: businessId ?? null,
      type: 'business',
      title,
      metadata: metadata ?? null,
    })
  }
}
