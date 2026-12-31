import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { DataSource, QueryFailedError } from 'typeorm'
import { CacheService } from '../lib/cache/cache.service'
import { ActivityService } from './activity/activity.service'
import { ActivityLog } from './activity/entities/activity-log.entity'
import { AdminSubcardsController } from './admin/admin-subcards.controller'
import { Business } from './businesses/entities/business.entity'
import { BusinessesService } from './businesses/businesses.service'
import { CardsService } from './cards/cards.service'
import { Card } from './cards/entities/card.entity'
import { ChildCardsService } from './child-cards/child-cards.service'
import { ChildCard } from './child-cards/entities/child-card.entity'
import { CountriesService } from './countries/countries.service'
import { Country } from './countries/entities/country.entity'
import { EventRegistration, RegistrationStatus } from './events/entities/event-registration.entity'
import { EventTicket } from './events/entities/event-ticket.entity'
import { Event } from './events/entities/event.entity'
import { EventsService } from './events/events.service'
import { WalletTransaction } from './finance/entities/wallet-transaction.entity'
import { Wallet } from './finance/entities/wallet.entity'
import { WalletService } from './finance/wallet.service'
import { McomWalletService } from './mcom/mcom-wallet.service'
import { MembershipTier } from './memberships/entities/membership-tier.entity'
import { Membership } from './memberships/entities/membership.entity'
import { UsersService } from './users/users.service'
import { VoucherTransaction } from './vouchers/entities/voucher-transaction.entity'
import { VoucherVendor } from './vouchers/entities/voucher-vendor.entity'
import { Voucher } from './vouchers/entities/voucher.entity'
import { VouchersService } from './vouchers/vouchers.service'

function pgUniqueViolation(constraint: string): QueryFailedError {
  const driverError = Object.assign(new Error(`duplicate key value violates unique constraint "${constraint}"`), {
    code: '23505',
    constraint,
  })
  return new QueryFailedError('INSERT', [], driverError)
}

describe('Gate 2 Regression Probes — Backend Concurrency, Transactions & Security', () => {
  describe('1. VouchersService (SEC-03) idempotency isolation & concurrency', () => {
    it('rejects cross-user idempotency_key replay on another user eCard instead of returning victim voucher', async () => {
      const victimVoucher = {
        id: 'v-1',
        vendorId: 'vendor-1',
        businessId: 'biz-1',
        issuerUserId: 'owner-1',
        code: 'SECRET-ECARD-1',
        title: 'Victim eCard',
        value: 100,
        remainingBalance: 70,
        minimumSpend: 0,
        status: 'partially_redeemed',
        assignedToUserId: 'cust-1',
        vendor: { id: 'vendor-1', name: 'Bloom' },
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Voucher

      const txFromVictim = {
        id: 'tx-1',
        voucherId: 'v-1',
        userId: 'cust-1',
        type: 'PARTIALLY_REDEEMED',
        idempotencyKey: 'checkout-1',
      } as VoucherTransaction

      const manager = {
        findOne: jest.fn(async (entity: any) => {
          if (entity === VoucherTransaction) return txFromVictim
          if (entity === Voucher) return victimVoucher
          return null
        }),
        update: jest.fn(),
        save: jest.fn(),
      }

      const module = await Test.createTestingModule({
        providers: [
          VouchersService,
          { provide: getRepositoryToken(VoucherVendor), useValue: { findOne: jest.fn() } },
          { provide: getRepositoryToken(Voucher), useValue: { findOne: jest.fn().mockResolvedValue(victimVoucher), create: jest.fn((x) => x) } },
          { provide: getRepositoryToken(VoucherTransaction), useValue: { create: jest.fn((x) => x) } },
          { provide: getRepositoryToken(Business), useValue: { find: jest.fn().mockResolvedValue([]), findOne: jest.fn() } },
          { provide: getRepositoryToken(ChildCard), useValue: { findOne: jest.fn() } },
          { provide: DataSource, useValue: { transaction: jest.fn((cb) => cb(manager)) } },
        ],
      }).compile()

      const service = module.get(VouchersService)

      // Attacker (cust-2) guesses/replays cust-1's idempotency_key against victimVoucher.id
      await expect(
        service.redeemVoucher(
          { id: 'cust-2', roles: ['CUSTOMER'] } as any,
          'v-1',
          { amount: 10, idempotency_key: 'checkout-1' },
        ),
      ).rejects.toThrow(ForbiddenException)
    })

    it('handles concurrent duplicate idempotency_key partial redemptions idempotently without 500 unique-violation', async () => {
      // Simulate real PostgreSQL READ COMMITTED + row lock on Voucher + unique index on voucher_transactions.idempotency_key
      const voucherRow: any = {
        id: 'v-1',
        vendorId: 'vendor-1',
        businessId: 'biz-1',
        issuerUserId: 'owner-1',
        code: 'ECARD-RACE',
        title: 'Race eCard',
        value: 100,
        remainingBalance: 100,
        minimumSpend: 0,
        allowedBusinessIds: [],
        allowedProductIds: [],
        allowedLocationIds: [],
        status: 'ASSIGNED',
        assignedToUserId: 'cust-1',
        vendor: { id: 'vendor-1', name: 'Bloom' },
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      const committedTx: VoucherTransaction[] = []
      let lockQueue = Promise.resolve()

      const runTx = async (cb: (m: any) => Promise<any>) => {
        let release!: () => void
        const waitForLock = lockQueue
        lockQueue = new Promise<void>((r) => {
          release = r
        })

        let lockedVoucher = false
        try {
          const manager = {
            findOne: jest.fn(async (entity: any, opts: any) => {
              if (entity === VoucherTransaction) {
                return committedTx.find((t) => t.idempotencyKey === opts?.where?.idempotencyKey) ?? null
              }
              if (entity === Voucher) {
                if (opts?.lock?.mode === 'pessimistic_write' && !lockedVoucher) {
                  await waitForLock
                  lockedVoucher = true
                }
                return { ...voucherRow }
              }
              return null
            }),
            update: jest.fn(async (_entity: any, _where: any, patch: any) => {
              Object.assign(voucherRow, patch)
              return { affected: 1 }
            }),
            save: jest.fn(async (entity: any) => {
              if (entity.idempotencyKey && committedTx.some((t) => t.idempotencyKey === entity.idempotencyKey)) {
                throw pgUniqueViolation('uq_voucher_transactions_idempotency_key')
              }
              committedTx.push(entity)
              return entity
            }),
          }
          return await cb(manager)
        } finally {
          release()
        }
      }

      const module = await Test.createTestingModule({
        providers: [
          VouchersService,
          { provide: getRepositoryToken(VoucherVendor), useValue: { findOne: jest.fn() } },
          { provide: getRepositoryToken(Voucher), useValue: { findOne: jest.fn(async () => ({ ...voucherRow })), create: jest.fn((x) => x) } },
          { provide: getRepositoryToken(VoucherTransaction), useValue: { create: jest.fn((x) => x) } },
          { provide: getRepositoryToken(Business), useValue: { find: jest.fn().mockResolvedValue([]), findOne: jest.fn() } },
          { provide: getRepositoryToken(ChildCard), useValue: { findOne: jest.fn() } },
          { provide: DataSource, useValue: { transaction: jest.fn(runTx) } },
        ],
      }).compile()

      const service = module.get(VouchersService)

      // Fire two concurrent requests with the SAME idempotency_key BEFORE either commits
      const [r1, r2] = await Promise.all([
        service.redeemVoucher({ id: 'cust-1', roles: ['CUSTOMER'] } as any, 'v-1', {
          amount: 30,
          idempotency_key: 'race-idem-1',
        }),
        service.redeemVoucher({ id: 'cust-1', roles: ['CUSTOMER'] } as any, 'v-1', {
          amount: 30,
          idempotency_key: 'race-idem-1',
        }),
      ])

      expect(r1.data?.remaining_balance).toBe(70)
      expect(r2.data?.remaining_balance).toBe(70)
      expect(voucherRow.remainingBalance).toBe(70)
    })
  })

  describe('2. ChildCardsService & AdminSubcardsController (SEC-06) locking & wallet accounting', () => {
    it('prevents update() from mutating a subcard that was locked concurrently after initial read', async () => {
      const subcardRow: any = {
        id: 'cc-1',
        cardId: 'card-1',
        childId: 'child-1',
        relationship: 'Family',
        relationshipType: 'FAMILY',
        isLocked: false,
        unlockStatus: 'none',
        canView: true,
        canUseWallet: true,
        canManage: false,
        walletAllocation: 20,
        card: { id: 'card-1', ownerId: 'parent-1', slug: 'card-1', type: 'CONSUMER_VCARD' },
        child: { id: 'child-1', firstName: 'Child', lastName: 'One', email: 'c@example.com' },
        createdAt: new Date(),
        updatedAt: new Date(),
      }

      const childCardsRepo: any = {
        findOne: jest.fn(async () => ({ ...subcardRow })),
        find: jest.fn().mockResolvedValue([]),
        update: jest.fn(async (_where: any, patch: any) => {
          // Simulate lock() having committed just before update() executes
          Object.assign(subcardRow, patch)
          return { affected: 1 }
        }),
        manager: {
          transaction: jest.fn(async (cb: any) =>
            cb({
              findOne: jest.fn(async () => ({ ...subcardRow })),
              update: jest.fn(async (_e: any, _w: any, patch: any) => Object.assign(subcardRow, patch)),
            }),
          ),
        },
      }

      const module = await Test.createTestingModule({
        providers: [
          ChildCardsService,
          { provide: getRepositoryToken(ChildCard), useValue: childCardsRepo },
          {
            provide: getRepositoryToken(Membership),
            useValue: {
              findOne: jest.fn().mockResolvedValue({
                status: 'active',
                tier: { id: 't-1', name: 'Silver', familyCardLimit: 2, friendCardLimit: 1, permissionsJson: {} },
              }),
            },
          },
          { provide: getRepositoryToken(MembershipTier), useValue: { createQueryBuilder: jest.fn() } },
          { provide: CardsService, useValue: { findOwned: jest.fn() } },
          { provide: UsersService, useValue: { findById: jest.fn().mockResolvedValue({ id: 'parent-1', familyCardLimit: null, friendCardLimit: null }) } },
        ],
      }).compile()

      const service = module.get(ChildCardsService)

      // Simulate concurrent lock() winning between update()'s initial read and write
      childCardsRepo.findOne.mockImplementationOnce(async () => {
        const snapshot = { ...subcardRow, isLocked: false }
        subcardRow.isLocked = true // concurrent lock() commits right after read
        return snapshot
      })

      // Update must fail with ForbiddenException (must run inside transaction with FOR UPDATE / atomic guard)
      await expect(
        service.update('parent-1', 'cc-1', { relationship_type: 'FRIEND', can_view: false }),
      ).rejects.toThrow(ForbiddenException)
    })

    it('enforces familyCardLimit atomically when two create() calls race at limit - 1', async () => {
      const existingRows: any[] = [
        { id: 'cc-existing', cardId: 'card-1', childId: 'child-0', relationship: 'Family', relationshipType: 'FAMILY' },
      ]

      // Model PostgreSQL row locking: create() takes a pessimistic_write lock on
      // the parent card, so concurrent transactions are serialized. The second
      // transaction must observe the first transaction's committed subcard.
      let txQueue: Promise<void> = Promise.resolve()
      const runTx = async (cb: (manager: any) => Promise<any>) => {
        const previous = txQueue
        let release!: () => void
        txQueue = new Promise<void>((r) => {
          release = r
        })
        await previous
        try {
          const manager = {
            findOne: jest.fn(async (entity: any, opts: any) => {
              if (entity === Card) {
                expect(opts?.lock?.mode).toBe('pessimistic_write')
                return { id: 'card-1', ownerId: 'parent-1' }
              }
              if (entity === ChildCard) {
                if (opts?.where?.id) return existingRows.find((r) => r.id === opts.where.id) ?? null
                return (
                  existingRows.find(
                    (r) => r.cardId === opts?.where?.cardId && r.childId === opts?.where?.childId,
                  ) ?? null
                )
              }
              return null
            }),
            find: jest.fn(async (entity: any) => (entity === ChildCard ? [...existingRows] : [])),
            create: jest.fn((_entity: any, v: any) => v),
            save: jest.fn(async (entity: any, v: any) => {
              if (entity !== ChildCard) return v
              const row = {
                id: `cc-${existingRows.length + 1}`,
                createdAt: new Date(),
                updatedAt: new Date(),
                ...v,
                card: { id: 'card-1', ownerId: 'parent-1' },
                child: { id: v.childId },
              }
              existingRows.push(row)
              return row
            }),
          }
          return await cb(manager)
        } finally {
          release()
        }
      }

      const childCardsRepo: any = {
        findOne: jest.fn(async ({ where }: any) => {
          if (where?.id) return existingRows.find((r) => r.id === where.id) ?? null
          return existingRows.find((r) => r.cardId === where.cardId && r.childId === where.childId) ?? null
        }),
        find: jest.fn(async () => [...existingRows]),
        create: jest.fn((v: any) => v),
        save: jest.fn(async (v: any) => v),
        manager: { transaction: jest.fn(runTx) },
      }

      const module = await Test.createTestingModule({
        providers: [
          ChildCardsService,
          { provide: getRepositoryToken(ChildCard), useValue: childCardsRepo },
          {
            provide: getRepositoryToken(Membership),
            useValue: {
              findOne: jest.fn().mockResolvedValue({
                status: 'active',
                tier: { id: 't-1', name: 'Bronze', familyCardLimit: 2, friendCardLimit: 1, permissionsJson: {} },
              }),
            },
          },
          { provide: getRepositoryToken(MembershipTier), useValue: { createQueryBuilder: jest.fn() } },
          { provide: CardsService, useValue: { findOwned: jest.fn().mockResolvedValue({ id: 'card-1', ownerId: 'parent-1' }) } },
          {
            provide: UsersService,
            useValue: {
              findById: jest.fn(async (id: string) => ({
                id,
                email: `${id}@example.com`,
                familyCardLimit: null,
                friendCardLimit: null,
              })),
            },
          },
        ],
      }).compile()

      const service = module.get(ChildCardsService)

      const results = await Promise.allSettled([
        service.create('parent-1', { card_id: 'card-1', child_id: 'child-1', relationship_type: 'FAMILY' }),
        service.create('parent-1', { card_id: 'card-1', child_id: 'child-2', relationship_type: 'FAMILY' }),
      ])

      const succeeded = results.filter((r) => r.status === 'fulfilled')
      expect(succeeded).toHaveLength(1)
    })

    it('prevents creating unbacked wallet_allocation that can be minted into real Wallet balance on FRIEND reassignment', async () => {
      const parentWallet = { id: 'w-1', userId: 'parent-1', balance: 0, currency: 'GBP', status: 'active' }
      const subcards: any[] = []

      const childCardsRepo: any = {
        findOne: jest.fn(async ({ where }: any) => subcards.find((s) => s.id === where?.id) ?? null),
        find: jest.fn(async () => [...subcards]),
        create: jest.fn((v: any) => v),
        save: jest.fn(async (v: any) => {
          const row = {
            id: 'cc-mint',
            isLocked: true,
            unlockStatus: 'requested',
            createdAt: new Date(),
            updatedAt: new Date(),
            ...v,
            card: { id: 'card-1', ownerId: 'parent-1', businessId: 'biz-1' },
            child: { id: v.childId, email: 'c@example.com' },
          }
          subcards.push(row)
          return row
        }),
        manager: { transaction: jest.fn() },
      }

      const childModule = await Test.createTestingModule({
        providers: [
          ChildCardsService,
          { provide: getRepositoryToken(ChildCard), useValue: childCardsRepo },
          {
            provide: getRepositoryToken(Membership),
            useValue: {
              findOne: jest.fn().mockResolvedValue({
                status: 'active',
                tier: { id: 't-1', name: 'Gold', familyCardLimit: 5, friendCardLimit: 5, permissionsJson: {} },
              }),
            },
          },
          { provide: getRepositoryToken(MembershipTier), useValue: { createQueryBuilder: jest.fn() } },
          { provide: CardsService, useValue: { findOwned: jest.fn().mockResolvedValue({ id: 'card-1', ownerId: 'parent-1' }) } },
          { provide: UsersService, useValue: { findById: jest.fn(async (id: string) => ({ id, email: `${id}@example.com`, familyCardLimit: null, friendCardLimit: null })) } },
        ],
      }).compile()

      const childService = childModule.get(ChildCardsService)

      // Parent has £0 in Wallet; attempting to set wallet_allocation=500 via ChildCardsService.create
      // must NOT allow minting £500 when Admin later reassigns to FRIEND.
      await childService.create('parent-1', {
        card_id: 'card-1',
        child_id: 'child-1',
        relationship_type: 'FAMILY',
        can_use_wallet: true,
        wallet_allocation: 500,
      }).catch(() => undefined)

      if (subcards.length > 0) {
        const txManager = {
          findOne: jest.fn(async (entity: any) => {
            if (entity === ChildCard) return subcards[0]
            if (entity === Card) return { id: 'card-1', ownerId: 'parent-1', businessId: 'biz-1' }
            if (entity === Wallet) return parentWallet
            return null
          }),
          create: jest.fn((_e: any, v: any) => v),
          save: jest.fn(async (v: any) => v),
          getRepository: jest.fn(() => ({ findOne: jest.fn().mockResolvedValue({ id: 'biz-1' }) })),
        }
        const adminController = new AdminSubcardsController(
          childCardsRepo,
          {} as any,
          { transaction: jest.fn((cb) => cb(txManager)) } as any,
        )
        await adminController.resolveUnlock({ id: 'admin-1' } as any, 'cc-mint', {
          decision: 'approve',
          relationship_type: 'FRIEND',
        })
      }

      // Parent started with £0 and never funded the subcard — wallet balance MUST remain £0!
      expect(parentWallet.balance).toBe(0)
    })
  })

  describe('3. WalletService (SEC-12) locking & concurrent idempotency', () => {
    it('acquires pessimistic_write lock in creditCardBalance so concurrent credits do not lose updates', async () => {
      const walletRow: any = { id: 'w-1', userId: 'user-1', balance: 100, currency: 'GBP', status: 'active' }
      const txRows: any[] = []
      let lockQueue = Promise.resolve()

      const runTx = async (cb: (m: any) => Promise<any>) => {
        let release!: () => void
        const waitForLock = lockQueue
        lockQueue = new Promise<void>((r) => {
          release = r
        })

        let locked = false
        try {
          const manager = {
            findOne: jest.fn(async (entity: any, opts: any) => {
              if (entity === Wallet) {
                if (opts?.lock?.mode === 'pessimistic_write' && !locked) {
                  await waitForLock
                  locked = true
                }
                return { ...walletRow }
              }
              return null
            }),
            create: jest.fn((_e: any, v: any) => v),
            save: jest.fn(async (v: any) => {
              txRows.push(v)
              return v
            }),
            update: jest.fn(async (_e: any, _w: any, patch: any) => {
              Object.assign(walletRow, patch)
              return { affected: 1 }
            }),
          }
          // Yield to allow both concurrent transactions to reach findOne before updating
          const res = await cb(manager)
          return res
        } finally {
          release()
        }
      }

      const module = await Test.createTestingModule({
        providers: [
          WalletService,
          { provide: getRepositoryToken(Wallet), useValue: { findOne: jest.fn(async () => ({ ...walletRow })) } },
          {
            provide: getRepositoryToken(WalletTransaction),
            useValue: {
              findOne: jest.fn().mockResolvedValue(null),
              create: jest.fn((v) => v),
            },
          },
          { provide: getRepositoryToken(ChildCard), useValue: {} },
          { provide: DataSource, useValue: { transaction: jest.fn(runTx) } },
          { provide: McomWalletService, useValue: { enabled: false } },
          { provide: UsersService, useValue: {} },
          { provide: ConfigService, useValue: { get: jest.fn() } },
        ],
      }).compile()

      const service = module.get(WalletService)

      await Promise.all([
        service.creditCardBalance('user-1', 50, { idempotencyKey: 'topup-1' }),
        service.creditCardBalance('user-1', 25, { idempotencyKey: 'topup-2' }),
      ])

      expect(walletRow.balance).toBe(175)
    })

    it('handles concurrent createTransaction retries with same idempotencyKey without 500 unique-violation', async () => {
      const walletRow: any = { id: 'w-1', userId: 'user-1', balance: 100, currency: 'GBP', status: 'active' }
      const committedTx: any[] = []
      let lockQueue = Promise.resolve()

      const runTx = async (cb: (m: any) => Promise<any>) => {
        let release!: () => void
        const waitForLock = lockQueue
        lockQueue = new Promise<void>((r) => {
          release = r
        })

        let locked = false
        try {
          const manager = {
            findOne: jest.fn(async (entity: any, opts: any) => {
              if (entity === Wallet) {
                if (opts?.lock?.mode === 'pessimistic_write' && !locked) {
                  await waitForLock
                  locked = true
                }
                return { ...walletRow }
              }
              if (entity === WalletTransaction) {
                return committedTx.find((t) => t.idempotencyKey === opts?.where?.idempotencyKey) ?? null
              }
              return null
            }),
            save: jest.fn(async (v: any) => {
              if (v.idempotencyKey && committedTx.some((t) => t.idempotencyKey === v.idempotencyKey)) {
                throw pgUniqueViolation('IDX_wallet_transactions_idempotency_key')
              }
              committedTx.push(v)
              return v
            }),
            update: jest.fn(async (_e: any, _w: any, patch: any) => {
              Object.assign(walletRow, patch)
              return { affected: 1 }
            }),
          }
          return await cb(manager)
        } finally {
          release()
        }
      }

      const module = await Test.createTestingModule({
        providers: [
          WalletService,
          { provide: getRepositoryToken(Wallet), useValue: { findOne: jest.fn(async () => ({ ...walletRow })) } },
          {
            provide: getRepositoryToken(WalletTransaction),
            useValue: {
              findOne: jest.fn(async ({ where }: any) => committedTx.find((t) => t.idempotencyKey === where?.idempotencyKey) ?? null),
              create: jest.fn((v) => v),
            },
          },
          { provide: getRepositoryToken(ChildCard), useValue: {} },
          { provide: DataSource, useValue: { transaction: jest.fn(runTx) } },
          { provide: McomWalletService, useValue: { enabled: false } },
          { provide: UsersService, useValue: {} },
          { provide: ConfigService, useValue: { get: jest.fn() } },
        ],
      }).compile()

      const service = module.get(WalletService)

      const [r1, r2] = await Promise.all([
        service.createTransaction('user-1', { type: 'DEBIT', amount: 20, idempotencyKey: 'tx-idem-1' }),
        service.createTransaction('user-1', { type: 'DEBIT', amount: 20, idempotencyKey: 'tx-idem-1' }),
      ])

      expect(r1.data?.balance_after).toBe(80)
      expect(r2.data?.balance_after).toBe(80)
      expect(walletRow.balance).toBe(80)
    })
  })

  describe('4. EventsService.cancelRegistration concurrency', () => {
    it('prevents concurrent cancelRegistration calls from double-decrementing ticket sold count', async () => {
      const regRow: any = {
        id: 'reg-1',
        eventId: 'ev-1',
        ticketId: 't-1',
        userId: 'user-1',
        customerName: 'User One',
        customerEmail: 'user1@example.com',
        customerPhone: null,
        quantity: 2,
        totalPaid: 20,
        currency: 'GBP',
        status: RegistrationStatus.CONFIRMED,
        checkedInAt: null,
        notes: null,
        metadata: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      const ticketRow = { id: 't-1', sold: 2 }

      let regBarrierCount = 0
      let releaseRegBarrier!: () => void
      const regBarrier = new Promise<void>((r) => {
        releaseRegBarrier = r
      })

      const registrationsRepo = {
        findOne: jest.fn(async () => {
          // Barrier ensures both concurrent calls observe status=CONFIRMED before either updates
          const snapshot = { ...regRow }
          regBarrierCount += 1
          if (regBarrierCount === 2) releaseRegBarrier()
          await regBarrier
          return snapshot
        }),
      }

      const manager = {
        findOne: jest.fn(async (entity: any) => {
          if (entity === EventRegistration) return regRow
          return null
        }),
        save: jest.fn(async (v: any) => {
          Object.assign(regRow, v)
          return regRow
        }),
        decrement: jest.fn(async (_entity: any, _where: any, _field: string, qty: number) => {
          ticketRow.sold -= qty
        }),
      }

      const module = await Test.createTestingModule({
        providers: [
          EventsService,
          { provide: getRepositoryToken(Event), useValue: {} },
          { provide: getRepositoryToken(EventTicket), useValue: {} },
          { provide: getRepositoryToken(EventRegistration), useValue: registrationsRepo },
          { provide: getRepositoryToken(Card), useValue: {} },
          { provide: BusinessesService, useValue: {} },
          { provide: DataSource, useValue: { transaction: jest.fn((cb) => cb(manager)) } },
        ],
      }).compile()

      const service = module.get(EventsService)

      const results = await Promise.allSettled([
        service.cancelRegistration('reg-1', 'user-1'),
        service.cancelRegistration('reg-1', 'user-1'),
      ])

      const succeeded = results.filter((r) => r.status === 'fulfilled')
      expect(succeeded).toHaveLength(1)
      expect(ticketRow.sold).toBe(0)
    })
  })

  describe('5. SQLi / QueryBuilder Sort Allowlists (SEC-17)', () => {
    it('CountriesService.findAll sanitizes sort and order instead of interpolating c.${sort}', async () => {
      const qb: any = {
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(0),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      }

      const module = await Test.createTestingModule({
        providers: [
          CountriesService,
          {
            provide: getRepositoryToken(Country),
            useValue: { createQueryBuilder: jest.fn(() => qb) },
          },
        ],
      }).compile()

      const service = module.get(CountriesService)

      await service.findAll({
        page: 1,
        limit: 20,
        sort: 'name; DROP TABLE users;--',
        order: 'ASC; --' as any,
      })

      const [orderByCol, orderDir] = qb.orderBy.mock.calls[0]
      expect(orderByCol).toBe('c.createdAt')
      expect(['ASC', 'DESC']).toContain(orderDir)
    })

    it('ActivityService.findAll ignores prototype property names like sort=constructor', async () => {
      const qb: any = {
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(0),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      }

      const module = await Test.createTestingModule({
        providers: [
          ActivityService,
          { provide: getRepositoryToken(ActivityLog), useValue: { createQueryBuilder: jest.fn(() => qb) } },
          { provide: CacheService, useValue: { getOrSet: jest.fn() } },
          { provide: getRepositoryToken(Business), useValue: { findOne: jest.fn() } },
        ],
      }).compile()

      const service = module.get(ActivityService)

      await service.findAll({
        page: 1,
        limit: 20,
        sort: 'constructor',
        order: 'DESC',
      })

      const [orderByCol] = qb.orderBy.mock.calls[0]
      expect(typeof orderByCol).toBe('string')
      expect(orderByCol).toBe('log.createdAt')
    })
  })
})
