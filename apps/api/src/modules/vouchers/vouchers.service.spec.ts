import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { DataSource } from 'typeorm'
import { VouchersService } from './vouchers.service'
import { VoucherVendor } from './entities/voucher-vendor.entity'
import { Voucher } from './entities/voucher.entity'
import { VoucherTransaction } from './entities/voucher-transaction.entity'
import { Business } from '../businesses/entities/business.entity'
import { ChildCard } from '../child-cards/entities/child-card.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { User } from '../users/entities/user.entity'
import { CapabilitiesService } from '../capabilities/capabilities.service'
import { MailService } from '../mail/mail.service'

function makeVoucher(overrides: Partial<Voucher> = {}): Voucher {
  return {
    id: 'v-1',
    vendorId: 'vendor-1',
    businessId: 'biz-1',
    issuerUserId: 'owner-1',
    assignedChildCardId: null,
    code: 'ECARD-100',
    title: '£100 Gift eCard',
    description: null,
    value: 100,
    remainingBalance: 100,
    minimumSpend: 20,
    validFrom: new Date('2020-01-01T00:00:00Z'),
    expiresAt: new Date('2099-01-01T00:00:00Z'),
    allowedBusinessIds: ['biz-1'],
    allowedProductIds: [],
    allowedLocationIds: [],
    allowFamilySubcard: true,
    allowFriendSubcard: false,
    currency: 'GBP',
    status: 'ASSIGNED',
    assignedToUserId: 'cust-1',
    assignedAt: new Date('2026-01-01T00:00:00Z'),
    redeemedAt: null,
    vendor: { id: 'vendor-1', name: 'Bloom Studio' } as VoucherVendor,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  } as Voucher
}

describe('VouchersService (SEC-03 & eCard rules)', () => {
  let service: VouchersService
  let vendorsRepo: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock }
  let vouchersRepo: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock; createQueryBuilder: jest.Mock; count: jest.Mock }
  let txRepo: { create: jest.Mock; save: jest.Mock; find: jest.Mock }
  let businessesRepo: { findOne: jest.Mock; find: jest.Mock }
  let childCardsRepo: { findOne: jest.Mock }
  let userRepo: { findOne: jest.Mock }
  let membershipRepo: { findOne: jest.Mock }
  let tierRepo: { createQueryBuilder: jest.Mock; findOne: jest.Mock }
  let tierQuery: { where: jest.Mock; getOne: jest.Mock }
  let manager: {
    findOne: jest.Mock
    update: jest.Mock
    save: jest.Mock
    create: jest.Mock
  }
  let dataSource: { transaction: jest.Mock; getRepository: jest.Mock }
  let capabilities: { resolveForUser: jest.Mock }
  let mail: { sendMail: jest.Mock }

  beforeEach(async () => {
    vendorsRepo = {
      findOne: jest.fn().mockResolvedValue({ id: 'vendor-1', name: 'Bloom Studio' }),
      create: jest.fn((v) => v),
      save: jest.fn((v) => Promise.resolve({ id: 'vendor-1', ...v })),
    }
    vouchersRepo = {
      findOne: jest.fn(),
      create: jest.fn((v) => v),
      save: jest.fn((v) => Promise.resolve(v)),
      createQueryBuilder: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    }
    txRepo = {
      create: jest.fn((v) => v),
      save: jest.fn((v) => Promise.resolve(v)),
      find: jest.fn().mockResolvedValue([]),
    }
    businessesRepo = {
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
    }
    childCardsRepo = { findOne: jest.fn() }
    userRepo = { findOne: jest.fn().mockResolvedValue(null) }
    membershipRepo = { findOne: jest.fn().mockResolvedValue(null) }
    tierQuery = {
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    }
    tierRepo = {
      createQueryBuilder: jest.fn(() => tierQuery),
      findOne: jest.fn().mockResolvedValue(null),
    }
    manager = {
      findOne: jest.fn(),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      save: jest.fn((v) => Promise.resolve(v)),
      create: jest.fn((_entity, v) => v),
    }
    dataSource = {
      transaction: jest.fn((cb) => cb(manager)),
      getRepository: jest.fn((entity) => {
        if (entity === User) return userRepo
        if (entity === Membership) return membershipRepo
        if (entity === MembershipTier) return tierRepo
        return { findOne: jest.fn().mockResolvedValue(null) }
      }),
    }
    capabilities = {
      resolveForUser: jest.fn().mockResolvedValue({
        allowed: true,
        capabilities: {
          eCards: { key: 'eCards', mode: 'unlimited', enabled: true, limit: null },
          maxECardsIssued: { key: 'maxECardsIssued', mode: 'unlimited', enabled: true, limit: null },
          maxECardValue: { key: 'maxECardValue', mode: 'unlimited', enabled: true, limit: null },
        },
      }),
    }
    mail = { sendMail: jest.fn().mockResolvedValue(undefined) }

    const module = await Test.createTestingModule({
      providers: [
        VouchersService,
        { provide: getRepositoryToken(VoucherVendor), useValue: vendorsRepo },
        { provide: getRepositoryToken(Voucher), useValue: vouchersRepo },
        { provide: getRepositoryToken(VoucherTransaction), useValue: txRepo },
        { provide: getRepositoryToken(Business), useValue: businessesRepo },
        { provide: getRepositoryToken(ChildCard), useValue: childCardsRepo },
        { provide: DataSource, useValue: dataSource },
        { provide: CapabilitiesService, useValue: capabilities },
        { provide: MailService, useValue: mail },
      ],
    }).compile()

    service = module.get(VouchersService)
  })

  it('forbids a CUSTOMER without business ownership from creating an eCard', async () => {
    businessesRepo.find.mockResolvedValue([])

    await expect(
      service.createVoucher(
        { title: 'Test eCard', value: 50 },
        { id: 'cust-1', roles: ['CUSTOMER'] } as any,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException)
  })

  it('forbids a different customer from viewing or cancelling another user eCard', async () => {
    vouchersRepo.findOne.mockResolvedValue(makeVoucher())

    await expect(
      service.getVoucher('v-1', { id: 'cust-other', roles: ['CUSTOMER'] } as any),
    ).rejects.toBeInstanceOf(ForbiddenException)

    manager.findOne.mockResolvedValue(makeVoucher())
    await expect(
      service.cancelVoucher({ id: 'cust-other', roles: ['CUSTOMER'] } as any, 'v-1'),
    ).rejects.toBeInstanceOf(ForbiddenException)
  })

  it('enforces minimumSpend and allowedBusinessIds during redemption', async () => {
    const v = makeVoucher({ minimumSpend: 50, allowedBusinessIds: ['biz-1'] })
    manager.findOne.mockResolvedValueOnce(v).mockResolvedValueOnce(null)

    await expect(
      service.redeemVoucher(
        { id: 'cust-1', roles: ['CUSTOMER'] } as any,
        'v-1',
        { amount: 25, order_amount: 10, business_id: 'biz-1', idempotency_key: 'idem-1' },
      ),
    ).rejects.toBeInstanceOf(BadRequestException)

    manager.findOne.mockResolvedValueOnce(v).mockResolvedValueOnce(null)
    await expect(
      service.redeemVoucher(
        { id: 'cust-1', roles: ['CUSTOMER'] } as any,
        'v-1',
        { amount: 25, order_amount: 60, business_id: 'biz-other', idempotency_key: 'idem-2' },
      ),
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  it('supports partial redemption with pessimistic lock and idempotent replay', async () => {
    const v = makeVoucher({ value: 100, remainingBalance: 100, minimumSpend: 20 })
    const partiallyRedeemed = makeVoucher({ value: 100, remainingBalance: 70, status: 'partially_redeemed' })

    manager.findOne.mockResolvedValueOnce(v).mockResolvedValueOnce(null)
    vouchersRepo.findOne.mockResolvedValue(partiallyRedeemed)

    const res = await service.redeemVoucher(
      { id: 'cust-1', roles: ['CUSTOMER'] } as any,
      'v-1',
      { amount: 30, order_amount: 45, business_id: 'biz-1', idempotency_key: 'idem-partial-1' },
    )

    expect(manager.findOne).toHaveBeenCalledWith(Voucher, {
      where: { id: 'v-1' },
      lock: { mode: 'pessimistic_write' },
    })
    expect(manager.update).toHaveBeenCalledWith(
      Voucher,
      { id: 'v-1' },
      expect.objectContaining({
        remainingBalance: 70,
        status: 'partially_redeemed',
      }),
    )
    expect(res.data?.remaining_balance).toBe(70)

    // Replay with the same idempotency_key returns without updating again
    manager.update.mockClear()
    manager.findOne
      .mockResolvedValueOnce(partiallyRedeemed)
      .mockResolvedValueOnce({ id: 'tx-1', voucherId: 'v-1', userId: 'cust-1', idempotencyKey: 'idem-partial-1' })

    const replay = await service.redeemVoucher(
      { id: 'cust-1', roles: ['CUSTOMER'] } as any,
      'v-1',
      { amount: 30, order_amount: 45, business_id: 'biz-1', idempotency_key: 'idem-partial-1' },
    )
    expect(manager.update).not.toHaveBeenCalled()
    expect(replay.data?.remaining_balance).toBe(70)
  })

  it('allows a partner business in allowed_business_ids to redeem an assigned eCard', async () => {
    const v = makeVoucher({
      value: 100,
      remainingBalance: 100,
      minimumSpend: 20,
      businessId: 'biz-1',
      assignedToUserId: 'cust-1',
      allowedBusinessIds: ['biz-2'],
    })
    businessesRepo.find.mockResolvedValue([{ id: 'biz-2' }])
    manager.findOne.mockResolvedValueOnce(v).mockResolvedValueOnce(null)
    vouchersRepo.findOne.mockResolvedValue(
      makeVoucher({ remainingBalance: 90, status: 'partially_redeemed' }),
    )

    const res = await service.redeemVoucher(
      { id: 'owner-2', roles: ['BUSINESS_OWNER'] } as any,
      'v-1',
      { amount: 10, order_amount: 30, business_id: 'biz-2', idempotency_key: 'idem-partner' },
    )

    expect(res.data?.remaining_balance).toBe(90)
    expect(manager.update).toHaveBeenCalledWith(
      Voucher,
      { id: 'v-1' },
      expect.objectContaining({ remainingBalance: 90, status: 'partially_redeemed' }),
    )
  })

  it('requires assigned_to_user_id matching subcard owner when assigned_child_card_id is provided', async () => {
    businessesRepo.findOne.mockResolvedValue({ id: 'biz-1', ownerId: 'owner-1' })

    await expect(
      service.createVoucher(
        { title: 'Subcard eCard', value: 50, business_id: 'biz-1', assigned_child_card_id: 'cc-1' },
        { id: 'owner-1', roles: ['BUSINESS_OWNER'] } as any,
      ),
    ).rejects.toBeInstanceOf(BadRequestException)

    childCardsRepo.findOne.mockResolvedValueOnce(null)
    await expect(
      service.createVoucher(
        {
          title: 'Subcard eCard',
          value: 50,
          business_id: 'biz-1',
          assigned_child_card_id: 'cc-missing',
          assigned_to_user_id: 'parent-1',
        },
        { id: 'owner-1', roles: ['BUSINESS_OWNER'] } as any,
      ),
    ).rejects.toBeInstanceOf(NotFoundException)

    childCardsRepo.findOne.mockResolvedValueOnce({
      id: 'cc-1',
      relationshipType: 'FAMILY',
      card: { id: 'card-1', ownerId: 'other-parent' },
    })
    await expect(
      service.createVoucher(
        {
          title: 'Subcard eCard',
          value: 50,
          business_id: 'biz-1',
          assigned_child_card_id: 'cc-1',
          assigned_to_user_id: 'parent-1',
        },
        { id: 'owner-1', roles: ['BUSINESS_OWNER'] } as any,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException)
  })

  it('prevents cross-user idempotency replay in claimVoucher', async () => {
    const claimedVoucher = makeVoucher({ status: 'ASSIGNED', assignedToUserId: 'cust-1' })
    manager.findOne
      .mockResolvedValueOnce(claimedVoucher)
      .mockResolvedValueOnce({ id: 'tx-1', voucherId: 'v-1', userId: 'cust-1', idempotencyKey: 'claim-key-1' })

    await expect(service.claimVoucher('cust-2', 'v-1', 'claim-key-1')).rejects.toBeInstanceOf(ForbiddenException)
  })

  describe('business plan eCard entitlements', () => {
    const actor = { id: 'owner-1', roles: ['BUSINESS_OWNER'] } as any

    beforeEach(() => {
      businessesRepo.findOne.mockResolvedValue({ id: 'biz-1', ownerId: 'owner-1' })
    })

    it('rejects issuance when the business plan does not include eCards', async () => {
      capabilities.resolveForUser.mockResolvedValue({
        allowed: true,
        capabilities: {
          eCards: { key: 'eCards', mode: 'disabled', enabled: false, limit: null },
        },
      })

      await expect(
        service.createVoucher(
          { title: 'Plan eCard', value: 10, business_id: 'biz-1' },
          actor,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException)
    })

    it('rejects a face value above the plan maximum', async () => {
      capabilities.resolveForUser.mockResolvedValue({
        allowed: true,
        capabilities: {
          eCards: { key: 'eCards', mode: 'unlimited', enabled: true, limit: null },
          maxECardValue: { key: 'maxECardValue', mode: 'limited', enabled: true, limit: 25 },
        },
      })

      await expect(
        service.createVoucher(
          { title: 'Plan eCard', value: 50, business_id: 'biz-1' },
          actor,
        ),
      ).rejects.toBeInstanceOf(BadRequestException)
    })

    it('rejects when the plan quota is explicitly disabled with zero', async () => {
      capabilities.resolveForUser.mockResolvedValue({
        allowed: true,
        capabilities: {
          eCards: { key: 'eCards', mode: 'unlimited', enabled: true, limit: null },
          maxECardsIssued: { key: 'maxECardsIssued', mode: 'disabled', enabled: false, limit: null },
        },
      })

      await expect(
        service.createVoucher(
          { title: 'Plan eCard', value: 10, business_id: 'biz-1' },
          actor,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException)
    })

    it('rejects when the live eCard count has reached the plan limit', async () => {
      capabilities.resolveForUser.mockResolvedValue({
        allowed: true,
        capabilities: {
          eCards: { key: 'eCards', mode: 'unlimited', enabled: true, limit: null },
          maxECardsIssued: { key: 'maxECardsIssued', mode: 'limited', enabled: true, limit: 2 },
        },
      })
      vouchersRepo.count.mockResolvedValue(2)

      await expect(
        service.createVoucher(
          { title: 'Plan eCard', value: 10, business_id: 'biz-1' },
          actor,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException)
    })
  })

  describe('consumer level eCard allowance', () => {
    function givenTier(overrides: Partial<MembershipTier> = {}) {
      userRepo.findOne.mockResolvedValue({ id: 'cust-1', mcomMembershipLevel: 'Bronze' })
      tierQuery.getOne.mockResolvedValue({
        name: 'Bronze',
        eCardAllowed: true,
        maxECards: 3,
        eCardMaxValue: 50,
        ...overrides,
      })
    }

    it('rejects a face value above the level maximum', async () => {
      givenTier()
      await expect(service.assertConsumerECardAllowance('cust-1', 75)).rejects.toBeInstanceOf(
        BadRequestException,
      )
    })

    it('rejects once the level active-eCard count is reached', async () => {
      givenTier({ maxECards: 1 })
      vouchersRepo.count.mockResolvedValue(1)
      await expect(service.assertConsumerECardAllowance('cust-1', 10)).rejects.toBeInstanceOf(
        ForbiddenException,
      )
    })

    it('rejects when the level does not include eCards', async () => {
      givenTier({ eCardAllowed: false })
      await expect(service.assertConsumerECardAllowance('cust-1', 10)).rejects.toBeInstanceOf(
        ForbiddenException,
      )
    })

    it('allows an eCard within the level quota and value', async () => {
      givenTier()
      vouchersRepo.count.mockResolvedValue(1)
      await expect(service.assertConsumerECardAllowance('cust-1', 10)).resolves.toBeUndefined()
    })
  })
})
