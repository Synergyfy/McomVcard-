import { Controller, Get, Query, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { ApiResponse } from '../../lib/utils/api-response'
import { Share } from '../shares/entities/share.entity'
import { ContactExchange } from '../shares/entities/contact-exchange.entity'
import { ShareableContent } from '../shares/entities/shareable-content.entity'
import { VoucherTransaction } from '../vouchers/entities/voucher-transaction.entity'

function pageOf(page: string | number | undefined, limit: string | number | undefined) {
  const safePage = Math.max(1, Number(page) || 1)
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25))
  return { page: safePage, limit: safeLimit, skip: (safePage - 1) * safeLimit }
}

/**
 * Admin control plane for the three core consumer actions. The business and
 * consumer apps own the workflows; Admin monitors volume and can inspect the
 * persisted share / exchange / redemption records.
 */
@ApiTags('admin-engagement')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/engagement')
export class AdminEngagementController {
  constructor(
    @InjectRepository(Share) private readonly sharesRepo: Repository<Share>,
    @InjectRepository(ContactExchange) private readonly exchangesRepo: Repository<ContactExchange>,
    @InjectRepository(ShareableContent) private readonly contentRepo: Repository<ShareableContent>,
    @InjectRepository(VoucherTransaction) private readonly voucherTxRepo: Repository<VoucherTransaction>,
  ) {}

  @Get('overview')
  @ApiOperation({ summary: 'Share / Exchange / Redeem KPIs' })
  async overview() {
    const [shares, exchanges, pendingExchanges, completedExchanges, redemptions, activeContent] =
      await Promise.all([
        this.sharesRepo.count(),
        this.exchangesRepo.count(),
        this.exchangesRepo.count({ where: { status: 'pending' } }),
        this.exchangesRepo.count({ where: { status: 'completed' } }),
        this.voucherTxRepo.count({ where: { type: 'REDEEMED' } }),
        this.contentRepo.count({ where: { isActive: true } }),
      ])
    return ApiResponse.success(
      {
        shares,
        exchanges,
        pending_exchanges: pendingExchanges,
        completed_exchanges: completedExchanges,
        redemptions,
        active_shareable_content: activeContent,
      },
      'Engagement overview retrieved',
      200,
    )
  }

  @Get('shares')
  @ApiOperation({ summary: 'List persisted card shares' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async shares(@Query('page') page?: string, @Query('limit') limit?: string) {
    const { page: p, limit: l, skip } = pageOf(page, limit)
    const [items, total] = await this.sharesRepo.findAndCount({
      relations: { user: true, card: true },
      order: { createdAt: 'DESC' },
      skip,
      take: l,
    })
    return ApiResponse.success(
      {
        items: items.map((share) => ({
          id: share.id,
          platform: share.platform,
          created_at: share.createdAt,
          user: share.user
            ? {
                id: share.user.id,
                email: share.user.email,
                name: [share.user.firstName, share.user.lastName].filter(Boolean).join(' ') || share.user.email,
              }
            : null,
          card: share.card
            ? { id: share.card.id, name: share.card.name, slug: share.card.slug, type: share.card.type }
            : null,
          referral_code: share.referralCode,
        })),
        meta: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) },
      },
      'Shares retrieved',
      200,
    )
  }

  @Get('exchanges')
  @ApiOperation({ summary: 'List persisted contact exchanges' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async exchanges(@Query('page') page?: string, @Query('limit') limit?: string) {
    const { page: p, limit: l, skip } = pageOf(page, limit)
    const [items, total] = await this.exchangesRepo.findAndCount({
      order: { createdAt: 'DESC' },
      skip,
      take: l,
    })
    return ApiResponse.success(
      {
        items: items.map((exchange) => ({
          id: exchange.id,
          exchange_code: exchange.exchangeCode,
          channel: exchange.channel,
          status: exchange.status,
          created_at: exchange.createdAt,
          expires_at: exchange.expiresAt,
          completed_at: exchange.completedAt,
          initiator_user_id: exchange.initiatorUserId,
          recipient_user_id: exchange.recipientUserId,
          business_id: exchange.businessId,
        })),
        meta: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) },
      },
      'Exchanges retrieved',
      200,
    )
  }

  @Get('redemptions')
  @ApiOperation({ summary: 'List persisted eCard redemptions' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async redemptions(@Query('page') page?: string, @Query('limit') limit?: string) {
    const { page: p, limit: l, skip } = pageOf(page, limit)
    const [items, total] = await this.voucherTxRepo.findAndCount({
      where: { type: 'REDEEMED' },
      relations: { voucher: true },
      order: { createdAt: 'DESC' },
      skip,
      take: l,
    })
    return ApiResponse.success(
      {
        items: items.map((tx) => ({
          id: tx.id,
          created_at: tx.createdAt,
          user_id: tx.userId,
          business_id: tx.businessId,
          order_amount: tx.orderAmount,
          note: tx.note,
          voucher: tx.voucher
            ? {
                id: tx.voucher.id,
                code: tx.voucher.code,
                title: tx.voucher.title,
                currency: tx.voucher.currency,
                value: tx.voucher.value,
                remaining_balance: tx.voucher.remainingBalance,
              }
            : null,
        })),
        meta: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) },
      },
      'Redemptions retrieved',
      200,
    )
  }
}
