import { UseGuards, Controller, Get, Post, Patch, Delete, Param, Body, Query, ParseUUIDPipe, NotFoundException, BadRequestException } from '@nestjs/common'
import { ApiTags, ApiBearerAuth, ApiOperation, ApiOkResponse, ApiCreatedResponse, ApiNotFoundResponse, ApiBody, ApiQuery, getSchemaPath, ApiExtraModels } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { IsIn, IsObject, IsOptional, IsString, MaxLength } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { ApiResponse } from '../../lib/utils/api-response'
import { Template } from '../cards/entities/template.entity'
import { CardsService } from '../cards/cards.service'
import { TemplateResponseDto } from '../cards/dto/card-response.dto'
import { AdminPaginatedQueryDto } from './dto/admin-paginated-query.dto'

class CreateTemplateDto {
  @ApiProperty({ example: 'Minimal Pro' })
  @IsString()
  @MaxLength(100)
  name!: string

  @ApiPropertyOptional({ example: 'Clean minimal layout' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string

  @ApiPropertyOptional({ example: 'business' })
  @IsOptional()
  @IsString()
  category?: string

  @ApiPropertyOptional({ enum: ['published', 'draft'], default: 'draft' })
  @IsOptional()
  @IsIn(['published', 'draft'])
  status?: string
}

class UpdateTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string

  @ApiPropertyOptional({ enum: ['published', 'draft'] })
  @IsOptional()
  @IsIn(['published', 'draft'])
  status?: string
}

class SyncVCardTemplateDto {
  @ApiProperty({ example: 'BVT-000001' })
  @IsString()
  @MaxLength(80)
  code!: string

  @ApiProperty({ example: 'Business VCard Template' })
  @IsString()
  @MaxLength(100)
  name!: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string

  @ApiPropertyOptional({ enum: ['published', 'draft'] })
  @IsOptional()
  @IsIn(['published', 'draft'])
  status?: string

  @ApiPropertyOptional({ enum: ['business', 'consumer'] })
  @IsOptional()
  @IsIn(['business', 'consumer'])
  target_type?: 'business' | 'consumer'

  @ApiPropertyOptional({ enum: ['vcard', 'card'], description: 'Long VCard or short 85 × 55 mm card template' })
  @IsOptional()
  @IsIn(['vcard', 'card'])
  kind?: 'vcard' | 'card'

  @ApiPropertyOptional({ description: 'Full VCard builder payload (sections, centres, etc.)' })
  @IsOptional()
  @IsObject()
  content?: Record<string, unknown>
}

@ApiTags('admin-templates')
@ApiExtraModels(ApiResponse)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
@Controller('admin/templates')
export class AdminTemplatesController {
  constructor(
    @InjectRepository(Template) private templateRepo: Repository<Template>,
    private readonly cardsService: CardsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all templates (admin)' })
  @ApiOkResponse({ description: 'Paginated templates' })
  async list(@Query() query: AdminPaginatedQueryDto) {
    const { page = 1, limit = 20, search, status, sort = 'created_at', order = 'DESC' } = query
    const sortMap: Record<string, string> = { created_at: 't.createdAt', updated_at: 't.updatedAt', name: 't.name', slug: 't.slug', id: 't.id', status: 't.status' }
    const sortField = sortMap[sort] || 't.createdAt'
    const qb = this.templateRepo.createQueryBuilder('t')

    if (search) {
      qb.andWhere('(t.name ILIKE :s OR t.slug ILIKE :s)', { s: `%${search}%` })
    }
    if (status) {
      qb.andWhere('t.status = :status', { status })
    }

    qb.orderBy(sortField, order)
    const total = await qb.getCount()
    const data = await qb.skip((page - 1) * limit).take(limit).getMany()

    return ApiResponse.success({ data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } }, 'Templates retrieved', 200)
  }

  @Get('by-code/:code')
  @ApiOperation({ summary: 'Get a template by its builder code (admin)' })
  @ApiOkResponse({ description: 'Template detail' })
  @ApiNotFoundResponse({ description: 'Template not found' })
  async getByCode(@Param('code') code: string) {
    const t = await this.templateRepo.findOne({ where: { code }, relations: ['fields'] })
    if (!t) throw new NotFoundException('Template not found')
    return ApiResponse.success(TemplateResponseDto.fromEntity(t), 'Template retrieved', 200)
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a template (admin)' })
  @ApiOkResponse({ description: 'Template detail' })
  @ApiNotFoundResponse({ description: 'Template not found' })
  async get(@Param('id', new ParseUUIDPipe()) id: string) {
    const t = await this.templateRepo.findOne({ where: { id }, relations: ['fields'] })
    if (!t) throw new NotFoundException('Template not found')
    return ApiResponse.success(t, 'Template retrieved', 200)
  }

  @Post('sync')
  @ApiOperation({ summary: 'Create or update a VCard builder template from the admin builder' })
  @ApiBody({ type: SyncVCardTemplateDto })
  @ApiOkResponse({ description: 'Template synced' })
  async sync(@Body() body: SyncVCardTemplateDto) {
    const code = body.code.trim()
    if (!code) throw new BadRequestException('Template code is required')

    const existing = await this.templateRepo.findOne({ where: { code }, relations: ['fields'] })
    const contentSections = Array.isArray((body.content as { sections?: unknown[] } | undefined)?.sections)
      ? (body.content as { sections: Record<string, unknown>[] }).sections
      : []
    const enabledSections = Object.fromEntries(
      contentSections
        .filter(section => section && typeof section === 'object' && section.enabled !== false)
        .map(section => [String(section.schemaId ?? section.id ?? ''), true])
        .filter(([id]) => !!id),
    )

    const targetType = body.target_type ?? (existing?.isBusiness ? 'business' : 'consumer')
    const patch = {
      code,
      name: body.name.trim(),
      description: body.description ?? null,
      category: body.category ?? existing?.category ?? 'General',
      status: body.status ?? existing?.status ?? 'draft',
      isBusiness: targetType === 'business',
      isConsumer: targetType === 'consumer',
      kind: body.kind ?? existing?.kind ?? 'vcard',
      sections: enabledSections,
      content: body.content ?? existing?.content ?? null,
    }

    if (existing) {
      Object.assign(existing, patch)
      const saved = await this.templateRepo.save(existing)
      await this.cardsService.refreshCardsForTemplate(saved.id)
      return ApiResponse.success(TemplateResponseDto.fromEntity(saved), 'Template synced', 200)
    }

    const slugBase = (body.name || code).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
    const codeSuffix = code.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
    let slug = `${slugBase || 'vcard-template'}-${codeSuffix || 'template'}`.slice(0, 200)
    let suffix = 1
    while (await this.templateRepo.findOne({ where: { slug } })) {
      slug = `${slugBase || 'vcard-template'}-${codeSuffix || 'template'}-${suffix++}`.slice(0, 200)
    }

    const saved = await this.templateRepo.save(this.templateRepo.create({
      ...patch,
      slug,
      path: null,
      previewUrl: null,
    }))
    await this.cardsService.refreshCardsForTemplate(saved.id)
    return ApiResponse.success(TemplateResponseDto.fromEntity(saved), 'Template synced', 201)
  }

  @Post()
  @ApiOperation({ summary: 'Create a template (admin)' })
  @ApiBody({ type: CreateTemplateDto })
  @ApiCreatedResponse({ description: 'Template created' })
  async create(@Body() body: CreateTemplateDto) {
    const slug = body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
    const existing = await this.templateRepo.findOne({ where: { slug } })
    if (existing) throw new BadRequestException('Template slug already exists')

    const saved = await this.templateRepo.save(this.templateRepo.create({ ...body, slug }))
    return ApiResponse.success(saved, 'Template created', 201)
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a template (admin)' })
  @ApiBody({ type: UpdateTemplateDto })
  @ApiOkResponse({ description: 'Template updated' })
  @ApiNotFoundResponse({ description: 'Template not found' })
  async update(@Param('id', new ParseUUIDPipe()) id: string, @Body() body: UpdateTemplateDto) {
    const t = await this.templateRepo.findOne({ where: { id } })
    if (!t) throw new NotFoundException('Template not found')

    Object.assign(t, body)
    const saved = await this.templateRepo.save(t)
    return ApiResponse.success(saved, 'Template updated', 200)
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a template (admin)' })
  @ApiOkResponse({ description: 'Template deleted' })
  @ApiNotFoundResponse({ description: 'Template not found' })
  async remove(@Param('id', new ParseUUIDPipe()) id: string) {
    const t = await this.templateRepo.findOne({ where: { id } })
    if (!t) throw new NotFoundException('Template not found')
    await this.templateRepo.remove(t)
    return ApiResponse.success(null, 'Template deleted', 200)
  }
}
