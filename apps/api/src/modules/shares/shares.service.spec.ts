import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { DataSource, In } from 'typeorm'
import { SharesService } from './shares.service'
import { Share } from './entities/share.entity'
import { ShareableContent } from './entities/shareable-content.entity'
import { ContactExchange } from './entities/contact-exchange.entity'
import { Affiliate } from '../affiliates/entities/affiliate.entity'
import { CardsService } from '../cards/cards.service'
import { Voucher } from '../vouchers/entities/voucher.entity'
import { VoucherTransaction } from '../vouchers/entities/voucher-transaction.entity'
import { Coupon, CouponStatus } from '../campaigns/entities/coupon.entity'
import { Card } from '../cards/entities/card.entity'
import { Business } from '../businesses/entities/business.entity'
import { ProgressionRule } from '../consumer/entities/progression-rule.entity'
import { ConsumerProgressionEvent } from '../consumer/entities/consumer-progression-event.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'

describe('SharesService (ShareableContent, Exchanges & Redeem)', () => {
  let service: SharesService
  let sharesRepo: { create: jest.Mock; save: jest.Mock; count: jest.Mock }
  let contentRepo: { create: jest.Mock; save: jest.Mock; findOne: jest.Mock; remove: jest.Mock; createQueryBuilder: jest.Mock }
  let exchangesRepo: { create: jest.Mock; save: jest.Mock; findOne: jest.Mock; find: jest.Mock }
  let vouchersRepo: { findOne: jest.Mock }
  let couponsRepo: { findOne: jest.Mock }
  let cardsRepo: { findOne: jest.Mock; increment: jest.Mock }
  let businessesRepo: { findOne: jest.Mock }
  let cardsService: { findOwned: jest.Mock }
  let voucherTxRepo: { count: jest.Mock; findOne: jest.Mock }
  let rulesRepo: { find: jest.Mock }
  let membershipsRepo: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock }
  let eventsRepo: { create: jest.Mock; save: jest.Mock }
  let manager: {
    findOne: jest.Mock
    findOneOrFail: jest.Mock
    save: jest.Mock
    create: jest.Mock
    createQueryBuilder: jest.Mock
  }
  let dataSource: { transaction: jest.Mock }

  beforeEach(async () => {
    sharesRepo = { create: jest.fn((v) => v), save: jest.fn((v) => Promise.resolve({ id: 'sh-1', createdAt: new Date(), ...v })), count: jest.fn().mockResolvedValue(1) }
    contentRepo = { create: jest.fn((v) => v), save: jest.fn((v) => Promise.resolve({ id: 'sc-1', createdAt: new Date(), updatedAt: new Date(), ...v })), findOne: jest.fn(), remove: jest.fn(), createQueryBuilder: jest.fn() }
    exchangesRepo = {
      create: jest.fn((v) => v),
      save: jest.fn((v) => Promise.resolve({ id: 'ex-1', createdAt: new Date(), ...v })),
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
    }
    vouchersRepo = { findOne: jest.fn() }
    voucherTxRepo = { count: jest.fn().mockResolvedValue(0), findOne: jest.fn() }
    couponsRepo = { findOne: jest.fn() }
    cardsRepo = { findOne: jest.fn().mockResolvedValue({ id: 'card-1', slug: 'my-card' }), increment: jest.fn() }
    businessesRepo = { findOne: jest.fn() }
    cardsService = { findOwned: jest.fn().mockResolvedValue({ id: 'card-1' }) }
    rulesRepo = { find: jest.fn().mockResolvedValue([]) }
    membershipsRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((v) => v),
      save: jest.fn(async (v) => ({ id: v.id ?? 'm-1', ...v })),
    }
    eventsRepo = { create: jest.fn((v) => v), save: jest.fn(async (v) => v) }

    const qbUpdate = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    }

    manager = {
      findOne: jest.fn(),
      findOneOrFail: jest.fn(),
      save: jest.fn((v) => Promise.resolve(v)),
      create: jest.fn((_e, v) => v),
      createQueryBuilder: jest.fn(() => qbUpdate),
    }
    dataSource = { transaction: jest.fn((cb) => cb(manager)) }

    const module = await Test.createTestingModule({
      providers: [
        SharesService,
        { provide: getRepositoryToken(Share), useValue: sharesRepo },
        { provide: getRepositoryToken(Affiliate), useValue: { findOne: jest.fn().mockResolvedValue(null) } },
        { provide: CardsService, useValue: cardsService },
        { provide: DataSource, useValue: dataSource },
        { provide: getRepositoryToken(ShareableContent), useValue: contentRepo },
        { provide: getRepositoryToken(ContactExchange), useValue: exchangesRepo },
        { provide: getRepositoryToken(Voucher), useValue: vouchersRepo },
        { provide: getRepositoryToken(VoucherTransaction), useValue: voucherTxRepo },
        { provide: getRepositoryToken(Coupon), useValue: couponsRepo },
        { provide: getRepositoryToken(Card), useValue: cardsRepo },
        { provide: getRepositoryToken(Business), useValue: businessesRepo },
        { provide: getRepositoryToken(ProgressionRule), useValue: rulesRepo },
        { provide: getRepositoryToken(ConsumerProgressionEvent), useValue: eventsRepo },
        { provide: getRepositoryToken(Membership), useValue: membershipsRepo },
        { provide: getRepositoryToken(MembershipTier), useValue: { findOne: jest.fn() } },
      ],
    }).compile()

    service = module.get(SharesService)
  })

  it('initiates and accepts a cryptographic contact exchange', async () => {
    const initRes = await service.initiateExchange({ id: 'user-1' } as any, { channel: 'qr', ttl_minutes: 10 })
    const initData = initRes.data!
    expect(initData.exchange_code).toMatch(/^EXCH-/)
    expect(initData.qr_payload).toContain('mcom://exchange/EXCH-')

    const pending = {
      id: 'ex-1',
      initiatorUserId: 'user-1',
      initiatorCardId: 'card-1',
      recipientUserId: null,
      recipientCardId: null,
      exchangeCode: initData.exchange_code,
      channel: 'qr',
      status: 'pending',
      expiresAt: new Date(Date.now() + 60_000),
      completedAt: null,
      createdAt: new Date(),
    }
    manager.findOne.mockResolvedValue(pending)

    const acceptRes = await service.acceptExchange(
      { id: 'user-2' } as any,
      { exchange_code: initData.exchange_code },
    )
    expect(acceptRes.data!.status).toBe('completed')
    expect(acceptRes.data!.recipient_user_id).toBe('user-2')
  })

  it('rejects expired contact exchange codes', async () => {
    manager.findOne.mockResolvedValue({
      id: 'ex-2',
      initiatorUserId: 'user-1',
      exchangeCode: 'EXCH-OLD',
      status: 'pending',
      expiresAt: new Date('2020-01-01T00:00:00Z'),
    })

    await expect(
      service.acceptExchange({ id: 'user-2' } as any, { exchange_code: 'EXCH-OLD' }),
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  it('verifies and atomically confirms coupon redemption', async () => {
    const coupon = {
      id: 'cp-1',
      code: 'SPRING20',
      discountType: 'PERCENT',
      discountValue: 20,
      maxUses: 10,
      usedCount: 2,
      status: CouponStatus.ACTIVE,
      expiresAt: new Date('2099-01-01T00:00:00Z'),
      businessId: 'biz-1',
    }
    couponsRepo.findOne.mockResolvedValue(coupon)

    const verifyRes = await service.verifyRedeem({ id: 'user-1' } as any, { code: 'spring20' })
    expect(verifyRes.data!.valid).toBe(true)
    expect(verifyRes.data!.type).toBe('coupon')

    manager.findOne.mockResolvedValue(coupon)
    manager.findOneOrFail.mockResolvedValue({ ...coupon, usedCount: 3 })
    const confirmRes = await service.confirmRedeem({ id: 'user-1' } as any, { code: 'SPRING20' })
    expect((confirmRes.data as any).used_count).toBe(3)

    // Usage limit reached fails with ConflictException
    manager.createQueryBuilder.mockReturnValueOnce({
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 0 }),
    })
    await expect(
      service.confirmRedeem({ id: 'user-1' } as any, { code: 'SPRING20' }),
    ).rejects.toBeInstanceOf(ConflictException)
  })

  it('ignores includeInactive for unauthenticated or non-owner callers in listShareableContent', async () => {
    const qb = {
      orderBy: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    }
    contentRepo.createQueryBuilder.mockReturnValue(qb)

    await service.listShareableContent({ includeInactive: true })
    expect(qb.andWhere).toHaveBeenCalledWith('sc.isActive = :active', { active: true })

    qb.andWhere.mockClear()
    await service.listShareableContent({
      includeInactive: true,
      actor: { id: 'admin-1', roles: ['ADMIN'] } as any,
    })
    expect(qb.andWhere).not.toHaveBeenCalledWith('sc.isActive = :active', { active: true })
  })

  it('rejects cross-user idempotency replay in confirmRedeem for eCards', async () => {
    const voucher = {
      id: 'v-1',
      code: 'ECARD-1',
      assignedToUserId: 'victim-1',
      status: 'ASSIGNED',
      value: 50,
      remainingBalance: 50,
    }
    vouchersRepo.findOne.mockResolvedValue(voucher)
    manager.findOne
      .mockResolvedValueOnce(voucher)
      .mockResolvedValueOnce({ id: 'tx-1', voucherId: 'v-1', userId: 'victim-1', idempotencyKey: 'idem-1' })

    await expect(
      service.confirmRedeem({ id: 'attacker-2', roles: ['CUSTOMER'] } as any, {
        code: 'ECARD-1',
        idempotency_key: 'idem-1',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException)
  })

  it('filters redeems count by redemption transaction types and reuses newly created activeMembership', async () => {
    const voucher = {
      id: 'v-1',
      code: 'ECARD-1',
      assignedToUserId: 'user-1',
      status: 'ASSIGNED',
      value: 50,
      remainingBalance: 50,
      minimumSpend: 0,
      allowedBusinessIds: [],
      allowedProductIds: [],
      allowedLocationIds: [],
    }
    vouchersRepo.findOne.mockResolvedValue(voucher)
    manager.findOne.mockResolvedValueOnce(voucher).mockResolvedValueOnce(null)

    rulesRepo.find.mockResolvedValue([
      { id: 'r-1', metric: 'redeems', threshold: 1, sourceTierId: null, targetTierId: 'tier-silver', autoUpgrade: true, isActive: true },
      { id: 'r-2', metric: 'redeems', threshold: 2, sourceTierId: 'tier-silver', targetTierId: 'tier-gold', autoUpgrade: true, isActive: true },
    ])
    voucherTxRepo.count.mockResolvedValue(2)
    membershipsRepo.findOne.mockResolvedValue(null)

    await service.confirmRedeem({ id: 'user-1', roles: ['CUSTOMER'] } as any, { code: 'ECARD-1' })

    expect(voucherTxRepo.count).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        type: In(['REDEEM', 'REDEEMED', 'PARTIALLY_REDEEMED'] as any),
      },
    })
    expect(membershipsRepo.create).toHaveBeenCalledTimes(1)
    expect(membershipsRepo.save).toHaveBeenCalledTimes(2)
    expect(membershipsRepo.save.mock.calls[1][0]).toMatchObject({
      id: 'm-1',
      membershipTierId: 'tier-gold',
    })
  })
})
