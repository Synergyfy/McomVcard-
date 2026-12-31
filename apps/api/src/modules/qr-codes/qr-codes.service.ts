import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { QrCode } from './entities/qr-code.entity'
import { CardsService } from '../cards/cards.service'
import { CreateQrCodeDto, UpdateQrCodeDto } from './dto/qr-code.dto'
import { QrCodeResponseDto, QrResolveResponseDto } from './dto/qr-code-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { Card } from '../cards/entities/card.entity'
import { Business } from '../businesses/entities/business.entity'

const DAY_NAME_TO_INDEX: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
}

@Injectable()
export class QrCodesService {
  constructor(
    @InjectRepository(QrCode) private qrCodesRepo: Repository<QrCode>,
    private readonly cardsService: CardsService,
    @Optional() @InjectRepository(Card) private readonly cardsRepo?: Repository<Card>,
    @Optional() @InjectRepository(Business) private readonly businessesRepo?: Repository<Business>,
  ) {}

  async create(user: UserResponseDto, dto: CreateQrCodeDto) {
    const card = await this.cardsService.findOwned(dto.card_id, user.id)

    let businessId = dto.business_id ?? (card as any)?.businessId ?? null
    if (dto.business_id && this.businessesRepo) {
      const biz = await this.businessesRepo.findOne({ where: { id: dto.business_id } })
      if (!biz) throw new NotFoundException('Business not found')
      if (biz.ownerId !== user.id) throw new ForbiddenException('You do not own this business')
      businessId = biz.id
    }

    const activeFrom = dto.active_from ? new Date(dto.active_from) : null
    const activeUntil = dto.active_until ? new Date(dto.active_until) : null
    if (activeFrom && activeUntil && activeUntil <= activeFrom) {
      throw new BadRequestException('active_until must be after active_from')
    }

    const saved = await this.qrCodesRepo.save(
      this.qrCodesRepo.create({
        cardId: dto.card_id,
        businessId,
        title: dto.title ?? null,
        destinationType: dto.destination_type,
        destination: dto.destination,
        isActive: true,
        contentPayload: dto.content_payload ?? {},
        activeFrom,
        activeUntil,
        scheduleRules: dto.schedule_rules ?? {},
        enableSocialShareOnScan: dto.enable_social_share_on_scan ?? false,
        sharePayload: dto.share_payload ?? {},
        maxScans: dto.max_scans ?? null,
      }),
    )

    return ApiResponse.success(QrCodeResponseDto.fromEntity(saved), 'QR code created', 201)
  }

  // All QR codes across the authenticated user's cards.
  async listForUser(user: UserResponseDto) {
    const qrs = await this.qrCodesRepo.find({
      where: { card: { ownerId: user.id } },
      relations: { card: true },
      order: { createdAt: 'DESC' },
    })

    return ApiResponse.success(qrs.map((qr) => QrCodeResponseDto.fromEntity(qr)), 'QR codes retrieved', 200)
  }

  // All QR codes for one of the authenticated user's cards.
  async listForCard(user: UserResponseDto, cardId: string) {
    await this.cardsService.findOwned(cardId, user.id)

    const qrs = await this.qrCodesRepo.find({
      where: { cardId },
      order: { createdAt: 'DESC' },
    })

    return ApiResponse.success(qrs.map((qr) => QrCodeResponseDto.fromEntity(qr)), 'QR codes retrieved', 200)
  }

  async update(user: UserResponseDto, id: string, dto: UpdateQrCodeDto) {
    const qr = await this.findOwned(user.id, id)

    if (dto.business_id !== undefined) {
      if (dto.business_id && this.businessesRepo) {
        const biz = await this.businessesRepo.findOne({ where: { id: dto.business_id } })
        if (!biz) throw new NotFoundException('Business not found')
        if (biz.ownerId !== user.id) throw new ForbiddenException('You do not own this business')
      }
      qr.businessId = dto.business_id
    }

    if (dto.title !== undefined) qr.title = dto.title
    if (dto.destination_type !== undefined) qr.destinationType = dto.destination_type
    if (dto.destination !== undefined) qr.destination = dto.destination
    if (dto.is_active !== undefined) qr.isActive = dto.is_active
    if (dto.content_payload !== undefined) qr.contentPayload = dto.content_payload
    if (dto.active_from !== undefined) qr.activeFrom = dto.active_from ? new Date(dto.active_from) : null
    if (dto.active_until !== undefined) qr.activeUntil = dto.active_until ? new Date(dto.active_until) : null
    if (dto.schedule_rules !== undefined) qr.scheduleRules = dto.schedule_rules
    if (dto.enable_social_share_on_scan !== undefined) {
      qr.enableSocialShareOnScan = dto.enable_social_share_on_scan
    }
    if (dto.share_payload !== undefined) qr.sharePayload = dto.share_payload
    if (dto.max_scans !== undefined) qr.maxScans = dto.max_scans

    if (qr.activeFrom && qr.activeUntil && qr.activeUntil <= qr.activeFrom) {
      throw new BadRequestException('active_until must be after active_from')
    }

    const saved = await this.qrCodesRepo.save(qr)

    return ApiResponse.success(QrCodeResponseDto.fromEntity(saved), 'QR code updated', 200)
  }

  async remove(user: UserResponseDto, id: string) {
    await this.findOwned(user.id, id)

    await this.qrCodesRepo.delete(id)

    return ApiResponse.success(null, 'QR code deleted', 200)
  }

  // Public resolution: enforces isActive, activeFrom/activeUntil, scheduleRules, and maxScans.
  // Preserves top-level destination_type and destination for smoke-card-flow.mjs.
  async resolve(id: string) {
    const qr = await this.qrCodesRepo.findOne({ where: { id }, relations: { card: true } })

    if (!qr || !qr.isActive) {
      throw new NotFoundException('QR code not found or inactive')
    }

    const now = new Date()

    if (qr.activeFrom && now < new Date(qr.activeFrom)) {
      return ApiResponse.success(
        QrResolveResponseDto.fromEntity(qr, {
          active: false,
          status: 'scheduled',
          reason: 'QR code is not yet within its active schedule window',
        }),
        'QR code is scheduled',
        200,
      )
    }

    if (qr.activeUntil && now > new Date(qr.activeUntil)) {
      return ApiResponse.success(
        QrResolveResponseDto.fromEntity(qr, {
          active: false,
          status: 'expired',
          reason: 'QR code active period has expired',
        }),
        'QR code has expired',
        200,
      )
    }

    if (!this.isWithinSchedule(qr.scheduleRules, now)) {
      return ApiResponse.success(
        QrResolveResponseDto.fromEntity(qr, {
          active: false,
          status: 'outside_schedule',
          reason: 'QR code is outside its configured schedule hours',
        }),
        'QR code is outside scheduled hours',
        200,
      )
    }

    if (qr.maxScans !== null && qr.maxScans !== undefined) {
      const currentScans = qr.card?.scans ?? 0
      if (currentScans >= qr.maxScans) {
        return ApiResponse.success(
          QrResolveResponseDto.fromEntity(qr, {
            active: false,
            status: 'max_scans_reached',
            reason: 'QR code scan limit has been reached',
          }),
          'QR code scan limit reached',
          200,
        )
      }
    }

    if (this.cardsRepo && qr.cardId) {
      await this.cardsRepo.increment({ id: qr.cardId }, 'scans', 1)
    }

    return ApiResponse.success(
      QrResolveResponseDto.fromEntity(qr, { active: true, status: 'active' }),
      'QR code resolved',
      200,
    )
  }

  private isWithinSchedule(rules: Record<string, unknown> | undefined | null, now: Date): boolean {
    if (!rules || typeof rules !== 'object' || Object.keys(rules).length === 0) {
      return true
    }

    const tz = typeof rules.timezone === 'string' && rules.timezone.trim() ? rules.timezone.trim() : 'UTC'
    let weekdayShort = 'sun'
    let currentMinutes = now.getUTCHours() * 60 + now.getUTCMinutes()

    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(now)

      const weekdayPart = parts.find((p) => p.type === 'weekday')?.value?.toLowerCase() ?? ''
      const hourPart = Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
      const minPart = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
      if (weekdayPart) weekdayShort = weekdayPart
      if (Number.isFinite(hourPart) && Number.isFinite(minPart)) {
        currentMinutes = (hourPart === 24 ? 0 : hourPart) * 60 + minPart
      }
    } catch {
      const dayNames = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
      weekdayShort = dayNames[now.getUTCDay()]
    }

    const rawDays = (rules.days_of_week ?? rules.daysOfWeek) as Array<number | string> | undefined
    if (Array.isArray(rawDays) && rawDays.length > 0) {
      const currentDayIdx = DAY_NAME_TO_INDEX[weekdayShort] ?? now.getUTCDay()
      const allowedIndices = rawDays
        .map((d) => (typeof d === 'number' ? d : DAY_NAME_TO_INDEX[String(d).toLowerCase()]))
        .filter((d): d is number => typeof d === 'number' && !Number.isNaN(d))
      if (allowedIndices.length > 0 && !allowedIndices.includes(currentDayIdx)) {
        return false
      }
    }

    const startStr = (rules.start_time ?? rules.startTime) as string | undefined
    const endStr = (rules.end_time ?? rules.endTime) as string | undefined
    const parseTime = (val?: string): number | null => {
      if (!val || typeof val !== 'string') return null
      const match = /^(\d{1,2}):(\d{2})$/.exec(val.trim())
      if (!match) return null
      return Number(match[1]) * 60 + Number(match[2])
    }

    const startMin = parseTime(startStr)
    const endMin = parseTime(endStr)
    if (startMin !== null && endMin !== null) {
      if (startMin <= endMin) {
        if (currentMinutes < startMin || currentMinutes > endMin) return false
      } else {
        // Overnight window (e.g., 22:00 - 06:00)
        if (currentMinutes < startMin && currentMinutes > endMin) return false
      }
    } else if (startMin !== null && currentMinutes < startMin) {
      return false
    } else if (endMin !== null && currentMinutes > endMin) {
      return false
    }

    return true
  }

  private async findOwned(ownerId: string, id: string): Promise<QrCode> {
    const qr = await this.qrCodesRepo.findOne({
      where: { id },
      relations: { card: true },
    })

    if (!qr) throw new NotFoundException('QR code not found')
    if (qr.card.ownerId !== ownerId) {
      throw new NotFoundException('QR code not found')
    }

    return qr
  }
}
