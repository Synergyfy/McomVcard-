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
  Post,
  Query,
  UseGuards,
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { QrCode, qrPublicUrl } from '../qr-codes/entities/qr-code.entity'
import { Card } from '../cards/entities/card.entity'
import { ActivityService } from '../activity/activity.service'
import { CreateQrCodeDto, UpdateQrCodeDto } from '../qr-codes/dto/qr-code.dto'
import { ApiResponse } from '../../lib/utils/api-response'

@ApiTags('admin-qr')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller(['admin/qr-codes', 'admin/qr'])
export class AdminQrController {
  constructor(
    @InjectRepository(QrCode)
    private readonly qrCodesRepo: Repository<QrCode>,
    @Optional()
    @InjectRepository(Card)
    private readonly cardsRepo?: Repository<Card>,
    @Optional()
    private readonly activityService?: ActivityService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all dynamic QR codes (Admin)' })
  async list(
    @Query('search') search?: string,
    @Query('business_id') businessId?: string,
    @Query('is_active') isActive?: string,
  ) {
    const qb = this.qrCodesRepo
      .createQueryBuilder('qr')
      .leftJoinAndSelect('qr.card', 'card')
      .orderBy('qr.createdAt', 'DESC')

    if (search) {
      qb.andWhere('(qr.title ILIKE :s OR qr.destination ILIKE :s OR card.slug ILIKE :s)', {
        s: `%${search}%`,
      })
    }
    if (businessId) {
      qb.andWhere('qr.businessId = :businessId', { businessId })
    }
    if (isActive === 'true' || isActive === 'false') {
      qb.andWhere('qr.isActive = :isActive', { isActive: isActive === 'true' })
    }

    const codes = await qb.take(200).getMany()
    return ApiResponse.success(codes.map((qr) => this.serialize(qr)), 'QR codes retrieved', 200)
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Get real QR scan analytics summary (Admin)' })
  async analytics() {
    const codes = await this.qrCodesRepo.find({
      relations: { card: true },
      order: { createdAt: 'DESC' },
    })

    const totalQrCodes = codes.length
    const activeQrCodes = codes.filter((c) => c.isActive).length
    const inactiveQrCodes = totalQrCodes - activeQrCodes

    const byDestinationType: Record<string, { count: number; scans: number }> = {}
    const seenCardScans = new Map<string, number>()

    for (const qr of codes) {
      const scans = qr.card?.scans ?? 0
      if (qr.cardId && !seenCardScans.has(qr.cardId)) {
        seenCardScans.set(qr.cardId, scans)
      }
      const key = qr.destinationType || 'VCARD'
      if (!byDestinationType[key]) {
        byDestinationType[key] = { count: 0, scans: 0 }
      }
      byDestinationType[key].count += 1
      byDestinationType[key].scans += scans
    }

    const totalScans = Array.from(seenCardScans.values()).reduce((sum, val) => sum + val, 0)
    const topQrCodes = [...codes]
      .sort((a, b) => (b.card?.scans ?? 0) - (a.card?.scans ?? 0))
      .slice(0, 10)
      .map((qr) => this.serialize(qr))

    return ApiResponse.success(
      {
        total_qr_codes: totalQrCodes,
        active_qr_codes: activeQrCodes,
        inactive_qr_codes: inactiveQrCodes,
        total_scans: totalScans,
        by_destination_type: byDestinationType,
        top_qr_codes: topQrCodes,
      },
      'QR analytics retrieved',
      200,
    )
  }

  @Post()
  @ApiOperation({ summary: 'Create a dynamic QR code (Admin)' })
  async create(@CurrentUser() admin: UserResponseDto, @Body() body: CreateQrCodeDto) {
    if (this.cardsRepo) {
      const card = await this.cardsRepo.findOne({ where: { id: body.card_id } })
      if (!card) throw new NotFoundException('Card not found')
    }

    const activeFrom = body.active_from ? new Date(body.active_from) : null
    const activeUntil = body.active_until ? new Date(body.active_until) : null
    if (activeFrom && activeUntil && activeUntil <= activeFrom) {
      throw new BadRequestException('active_until must be after active_from')
    }

    const saved = await this.qrCodesRepo.save(
      this.qrCodesRepo.create({
        cardId: body.card_id,
        businessId: body.business_id ?? null,
        title: body.title ?? null,
        destinationType: body.destination_type,
        destination: body.destination,
        isActive: true,
        contentPayload: body.content_payload ?? {},
        activeFrom,
        activeUntil,
        scheduleRules: body.schedule_rules ?? {},
        enableSocialShareOnScan: body.enable_social_share_on_scan ?? false,
        sharePayload: body.share_payload ?? {},
        maxScans: body.max_scans ?? null,
      }),
    )

    await this.activityService?.logAdminAction({
      userId: admin.id,
      businessId: saved.businessId,
      type: 'qr',
      title: `Created dynamic QR "${saved.title ?? saved.destination}"`,
      metadata: { qrId: saved.id, cardId: saved.cardId },
    })

    return ApiResponse.success(this.serialize(saved), 'QR code created', 201)
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a dynamic QR code (Admin)' })
  async update(
    @CurrentUser() admin: UserResponseDto,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateQrCodeDto,
  ) {
    const qr = await this.qrCodesRepo.findOne({ where: { id }, relations: { card: true } })
    if (!qr) throw new NotFoundException('QR code not found')

    if (body.business_id !== undefined) qr.businessId = body.business_id
    if (body.title !== undefined) qr.title = body.title
    if (body.destination_type !== undefined) qr.destinationType = body.destination_type
    if (body.destination !== undefined) qr.destination = body.destination
    if (body.is_active !== undefined) qr.isActive = body.is_active
    if (body.content_payload !== undefined) qr.contentPayload = body.content_payload
    if (body.active_from !== undefined) qr.activeFrom = body.active_from ? new Date(body.active_from) : null
    if (body.active_until !== undefined) qr.activeUntil = body.active_until ? new Date(body.active_until) : null
    if (body.schedule_rules !== undefined) qr.scheduleRules = body.schedule_rules
    if (body.enable_social_share_on_scan !== undefined) {
      qr.enableSocialShareOnScan = body.enable_social_share_on_scan
    }
    if (body.share_payload !== undefined) qr.sharePayload = body.share_payload
    if (body.max_scans !== undefined) qr.maxScans = body.max_scans

    if (qr.activeFrom && qr.activeUntil && qr.activeUntil <= qr.activeFrom) {
      throw new BadRequestException('active_until must be after active_from')
    }

    const saved = await this.qrCodesRepo.save(qr)

    await this.activityService?.logAdminAction({
      userId: admin.id,
      businessId: saved.businessId,
      type: 'qr',
      title: `Updated dynamic QR "${saved.title ?? saved.destination}"`,
      metadata: { qrId: saved.id, isActive: saved.isActive },
    })

    return ApiResponse.success(this.serialize(saved), 'QR code updated', 200)
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a dynamic QR code (Admin)' })
  async remove(@CurrentUser() admin: UserResponseDto, @Param('id', new ParseUUIDPipe()) id: string) {
    const qr = await this.qrCodesRepo.findOne({ where: { id } })
    if (!qr) throw new NotFoundException('QR code not found')

    await this.qrCodesRepo.delete({ id })

    await this.activityService?.logAdminAction({
      userId: admin.id,
      businessId: qr.businessId,
      type: 'qr',
      title: `Deleted dynamic QR "${qr.title ?? qr.destination}"`,
      metadata: { qrId: id },
    })

    return ApiResponse.message('QR code deleted', 200)
  }

  private serialize(qr: QrCode) {
    return {
      id: qr.id,
      card_id: qr.cardId,
      business_id: qr.businessId,
      title: qr.title,
      destination_type: qr.destinationType,
      destination: qr.destination,
      is_active: qr.isActive,
      content_payload: qr.contentPayload ?? {},
      active_from: qr.activeFrom,
      active_until: qr.activeUntil,
      schedule_rules: qr.scheduleRules ?? {},
      enable_social_share_on_scan: Boolean(qr.enableSocialShareOnScan),
      share_payload: qr.sharePayload ?? {},
      max_scans: qr.maxScans,
      scans: qr.card?.scans ?? 0,
      card: qr.card ? { id: qr.card.id, name: qr.card.name, slug: qr.card.slug, scans: qr.card.scans } : null,
      url: qrPublicUrl(qr.id),
      created_at: qr.createdAt,
      updated_at: qr.updatedAt,
    }
  }
}
