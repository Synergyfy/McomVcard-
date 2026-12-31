import { Injectable, NotFoundException, Optional } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { ActivityLog } from './entities/activity-log.entity'
import { Business } from '../businesses/entities/business.entity'
import { CacheService } from '../../lib/cache/cache.service'

@Injectable()
export class ActivityService {
  constructor(
    @InjectRepository(ActivityLog) private activityRepo: Repository<ActivityLog>,
    private readonly cache: CacheService,
    @Optional() @InjectRepository(Business) private readonly businessesRepo?: Repository<Business>,
  ) {}

  async log(businessId: string, type: string, title: string, description?: string, userId?: string, metadata?: Record<string, unknown>) {
    const entry = this.activityRepo.create({
      businessId,
      userId: userId ?? null,
      type,
      title,
      description: description ?? null,
      metadata: metadata ?? null,
    })
    return this.activityRepo.save(entry)
  }

  async logAdminAction(params: {
    businessId?: string | null
    userId?: string | null
    type: string
    title: string
    description?: string | null
    metadata?: Record<string, unknown> | null
  }): Promise<ActivityLog | null> {
    try {
      let businessId = params.businessId ?? null
      if (!businessId && this.businessesRepo) {
        const fallback = await this.businessesRepo.findOne({
          where: {},
          order: { createdAt: 'ASC' },
          select: ['id'],
        })
        businessId = fallback?.id ?? null
      }
      if (!businessId) return null

      const entry = this.activityRepo.create({
        businessId,
        userId: params.userId ?? null,
        type: params.type,
        title: params.title,
        description: params.description ?? null,
        metadata: params.metadata ?? null,
      })
      return await this.activityRepo.save(entry)
    } catch {
      return null
    }
  }

  async getFeed(businessId: string, limit = 20, offset = 0) {
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100)
    const safeOffset = Math.max(Number(offset) || 0, 0)
    return this.cache.getOrSet(`activity:feed:${businessId}:${safeLimit}:${safeOffset}`, 30, async () => {
      const [items, total] = await this.activityRepo.findAndCount({
        where: { businessId }, order: { createdAt: 'DESC' }, take: safeLimit, skip: safeOffset,
      })
      return { items, total, limit: safeLimit, offset: safeOffset }
    })
  }

  async findAll(options: {
    page: number
    limit: number
    search?: string
    userId?: string
    businessId?: string
    sort?: string
    order?: 'ASC' | 'DESC'
  }): Promise<{ data: ActivityLog[]; meta: { total: number; page: number; limit: number; totalPages: number } }> {
    const { page, limit, search, userId, businessId, sort = 'created_at', order = 'DESC' } = options
    const qb = this.activityRepo.createQueryBuilder('log')

    if (search) {
      qb.andWhere('(log.title ILIKE :search OR log.description ILIKE :search)', { search: `%${search}%` })
    }

    if (userId) {
      qb.andWhere('log.user_id = :userId', { userId })
    }

    if (businessId) {
      qb.andWhere('log.business_id = :businessId', { businessId })
    }

    const sortMap: Record<string, string> = {
      created_at: 'log.createdAt',
      createdAt: 'log.createdAt',
      type: 'log.type',
      title: 'log.title',
      id: 'log.id',
    }
    const sortField = typeof sort === 'string' && Object.prototype.hasOwnProperty.call(sortMap, sort) ? sortMap[sort] : 'log.createdAt'
    const sortOrder: 'ASC' | 'DESC' = String(order).toUpperCase() === 'ASC' ? 'ASC' : 'DESC'

    const total = await qb.getCount()
    const data = await qb
      .orderBy(sortField, sortOrder)
      .skip((page - 1) * limit)
      .take(limit)
      .getMany()

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    }
  }

  async findOne(id: string): Promise<ActivityLog> {
    const log = await this.activityRepo.findOne({ where: { id } })
    if (!log) {
      throw new NotFoundException('Activity log not found')
    }
    return log
  }

  async findByBusiness(businessId: string, page = 1, limit = 20): Promise<{ data: ActivityLog[]; meta: { total: number; page: number; limit: number; totalPages: number } }> {
    const [data, total] = await this.activityRepo.findAndCount({
      where: { businessId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: (page - 1) * limit,
    })
    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    }
  }

  async findByUser(userId: string, page = 1, limit = 20): Promise<{ data: ActivityLog[]; meta: { total: number; page: number; limit: number; totalPages: number } }> {
    const [data, total] = await this.activityRepo.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: (page - 1) * limit,
    })
    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    }
  }

  async remove(id: string): Promise<void> {
    const log = await this.findOne(id)
    await this.activityRepo.remove(log)
  }
}
