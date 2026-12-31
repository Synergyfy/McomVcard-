import { BadRequestException, ForbiddenException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { ChildCardsService } from './child-cards.service'
import { ChildCard } from './entities/child-card.entity'
import { Card } from '../cards/entities/card.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { Wallet } from '../finance/entities/wallet.entity'
import { WalletTransaction } from '../finance/entities/wallet-transaction.entity'
import { Voucher } from '../vouchers/entities/voucher.entity'
import { CardsService } from '../cards/cards.service'
import { UsersService } from '../users/users.service'

describe('ChildCardsService (SEC-06 & Subcard Locking)', () => {
  let service: ChildCardsService
  let childCardsRepo: any
  let membershipsRepo: any
  let tiersRepo: any
  let vouchersRepo: any
  let walletRow: any
  let cardsService: { findOwned: jest.Mock }
  let usersService: { findById: jest.Mock; update: jest.Mock }

  beforeEach(async () => {
    walletRow = null
    vouchersRepo = {
      find: jest.fn().mockResolvedValue([]),
    }
    childCardsRepo = {
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((v: any) => v),
      save: jest.fn(async (v: any) => ({ id: 'cc-1', createdAt: new Date(), updatedAt: new Date(), ...v })),
      update: jest.fn().mockResolvedValue(undefined),
      delete: jest.fn().mockResolvedValue(undefined),
      manager: {
        transaction: jest.fn(async (cb: any) =>
          cb({
            findOne: jest.fn(async (entity: any, opts: any) => {
              if (entity === Card) return { id: opts?.where?.id ?? 'card-1', ownerId: 'parent-1' }
              if (entity === Wallet) return walletRow
              if (entity === ChildCard) return childCardsRepo.findOne(opts)
              return null
            }),
            find: jest.fn(async (entity: any, opts: any) => {
              if (entity === ChildCard) return childCardsRepo.find(opts)
              return []
            }),
            create: jest.fn((_entity: any, v: any) => v),
            save: jest.fn(async (entity: any, v: any) => {
              const payload = v ?? entity
              if (entity === ChildCard) return childCardsRepo.save(payload)
              return payload
            }),
            update: jest.fn(async (entity: any, where: any, patch: any) => {
              if (entity === Wallet && walletRow) {
                Object.assign(walletRow, patch)
                return { affected: 1 }
              }
              return childCardsRepo.update(where, patch)
            }),
            delete: jest.fn(async (entity: any, where: any) => {
              if (entity === ChildCard) return childCardsRepo.delete(where)
              return { affected: 1 }
            }),
          }),
        ),
      },
    }
    membershipsRepo = {
      findOne: jest.fn().mockResolvedValue({
        status: 'active',
        tier: { id: 't-1', name: 'Silver', familyCardLimit: 2, friendCardLimit: 1, permissionsJson: {} },
      }),
    }
    tiersRepo = {
      createQueryBuilder: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      }),
    }
    cardsService = { findOwned: jest.fn().mockResolvedValue({ id: 'card-1', ownerId: 'parent-1' }) }
    usersService = {
      findById: jest.fn(async (id: string) => ({
        id,
        email: `${id}@example.com`,
        firstName: 'Test',
        lastName: 'User',
        familyCardLimit: null,
        friendCardLimit: null,
      })),
      update: jest.fn(),
    }

    const module = await Test.createTestingModule({
      providers: [
        ChildCardsService,
        { provide: getRepositoryToken(ChildCard), useValue: childCardsRepo },
        { provide: getRepositoryToken(Membership), useValue: membershipsRepo },
        { provide: getRepositoryToken(MembershipTier), useValue: tiersRepo },
        { provide: CardsService, useValue: cardsService },
        { provide: UsersService, useValue: usersService },
        { provide: getRepositoryToken(Voucher), useValue: vouchersRepo },
      ],
    }).compile()

    service = module.get(ChildCardsService)
  })

  it('enforces familyCardLimit and friendCardLimit on create', async () => {
    childCardsRepo.findOne.mockResolvedValueOnce(null)
    childCardsRepo.find.mockResolvedValueOnce([
      { relationship: 'Family', relationshipType: 'FAMILY' },
      { relationship: 'Spouse', relationshipType: 'FAMILY' },
    ])

    await expect(
      service.create('parent-1', {
        card_id: 'card-1',
        child_id: 'child-1',
        relationship: 'Family',
        relationship_type: 'FAMILY',
      }),
    ).rejects.toThrow(BadRequestException)
  })

  it('forbids shared wallet allocation on FRIEND subcards by default', async () => {
    childCardsRepo.findOne.mockResolvedValueOnce(null)
    childCardsRepo.find.mockResolvedValueOnce([])

    await expect(
      service.create('parent-1', {
        card_id: 'card-1',
        child_id: 'child-2',
        relationship: 'Friend',
        relationship_type: 'FRIEND',
        can_use_wallet: true,
        wallet_allocation: 20,
      }),
    ).rejects.toThrow(ForbiddenException)
  })

  it('does NOT mutate child User profile on update (SEC-06)', async () => {
    childCardsRepo.findOne.mockResolvedValue({
      id: 'cc-1',
      cardId: 'card-1',
      childId: 'child-1',
      relationship: 'Family',
      relationshipType: 'FAMILY',
      isLocked: false,
      canView: true,
      canUseWallet: false,
      canManage: false,
      walletAllocation: null,
      card: { id: 'card-1', ownerId: 'parent-1', slug: 'card-1', type: 'CONSUMER_VCARD' },
      child: { id: 'child-1', firstName: 'Child', lastName: 'One', email: 'c@example.com' },
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    await service.update('parent-1', 'cc-1', { name: 'Hacked Name', phone: '999', can_view: true })

    expect(usersService.update).not.toHaveBeenCalled()
  })

  it('blocks PATCH and DELETE when isLocked is true', async () => {
    childCardsRepo.findOne.mockResolvedValue({
      id: 'cc-1',
      cardId: 'card-1',
      childId: 'child-1',
      relationship: 'Family',
      relationshipType: 'FAMILY',
      isLocked: true,
      card: { id: 'card-1', ownerId: 'parent-1', slug: 'card-1', type: 'CONSUMER_VCARD' },
      child: { id: 'child-1', firstName: 'Child', lastName: 'One', email: 'c@example.com' },
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    await expect(service.update('parent-1', 'cc-1', { relationship: 'Friend' })).rejects.toThrow(ForbiddenException)
    await expect(service.remove('parent-1', 'cc-1')).rejects.toThrow(ForbiddenException)
  })

  it('locks inside a transaction with pessimistic_write and supports requestUnlock', async () => {
    const lockedEntity = {
      id: 'cc-1',
      cardId: 'card-1',
      childId: 'child-1',
      relationship: 'Family',
      relationshipType: 'FAMILY',
      isLocked: false,
      unlockStatus: 'none',
      card: { id: 'card-1', ownerId: 'parent-1', slug: 'card-1', type: 'CONSUMER_VCARD' },
      child: { id: 'child-1', firstName: 'Child', lastName: 'One', email: 'c@example.com' },
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    const txUpdate = jest.fn().mockResolvedValue(undefined)
    const txFindOne = jest.fn().mockResolvedValue(lockedEntity)
    childCardsRepo.manager.transaction.mockImplementation(async (cb: any) =>
      cb({ findOne: txFindOne, update: txUpdate }),
    )
    childCardsRepo.findOne.mockResolvedValue({ ...lockedEntity, isLocked: true })

    const lockRes = await service.lock('parent-1', 'cc-1')
    expect(txFindOne).toHaveBeenCalledWith(ChildCard, {
      where: { id: 'cc-1' },
      lock: { mode: 'pessimistic_write' },
    })
    expect(txUpdate).toHaveBeenCalledWith(
      ChildCard,
      { id: 'cc-1' },
      expect.objectContaining({ isLocked: true, lockedByUserId: 'parent-1', unlockStatus: 'none' }),
    )
    expect((lockRes.data as any).is_locked).toBe(true)

    txFindOne.mockResolvedValue({ ...lockedEntity, isLocked: true })
    const unlockRes = await service.requestUnlock('parent-1', 'cc-1', 'Need to reassign')
    expect(txUpdate).toHaveBeenCalledWith(
      ChildCard,
      { id: 'cc-1' },
      expect.objectContaining({ unlockStatus: 'requested', unlockReason: 'Need to reassign' }),
    )
    expect(unlockRes.success).toBe(true)
  })

  it('rejects direct wallet_allocation mutation on update and refunds wallet on remove', async () => {
    walletRow = { id: 'w-1', userId: 'parent-1', balance: 100, currency: 'GBP', status: 'active' }
    childCardsRepo.findOne.mockResolvedValue({
      id: 'cc-1',
      cardId: 'card-1',
      childId: 'child-1',
      relationship: 'Family',
      relationshipType: 'FAMILY',
      isLocked: false,
      canView: true,
      canUseWallet: true,
      canManage: false,
      walletAllocation: 35,
      card: { id: 'card-1', ownerId: 'parent-1', slug: 'card-1', type: 'CONSUMER_VCARD' },
      child: { id: 'child-1', firstName: 'Child', lastName: 'One', email: 'c@example.com' },
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    await expect(
      service.update('parent-1', 'cc-1', { wallet_allocation: 500 }),
    ).rejects.toThrow(BadRequestException)

    await service.remove('parent-1', 'cc-1')
    expect(walletRow.balance).toBe(135)
    expect(childCardsRepo.delete).toHaveBeenCalledWith({ id: 'cc-1' })
  })

  it('hydrates attached_ecards on findOne and listForUser', async () => {
    const subcard = {
      id: 'cc-1',
      cardId: 'card-1',
      childId: 'child-1',
      relationship: 'Family',
      relationshipType: 'FAMILY',
      isLocked: false,
      canView: true,
      canUseWallet: true,
      canManage: false,
      walletAllocation: 0,
      card: { id: 'card-1', ownerId: 'parent-1', slug: 'card-1', type: 'CONSUMER_VCARD' },
      child: { id: 'child-1', firstName: 'Child', lastName: 'One', email: 'c@example.com' },
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    childCardsRepo.find.mockResolvedValue([subcard])
    vouchersRepo.find.mockResolvedValue([
      {
        id: 'v-1',
        code: 'ECARD-1',
        title: 'Coffee Gift',
        description: '£25',
        value: 25,
        remainingBalance: 20,
        minimumSpend: 0,
        currency: 'GBP',
        status: 'PARTIALLY_REDEEMED',
        validFrom: null,
        expiresAt: new Date(Date.now() + 86_400_000),
        assignedAt: new Date(),
        businessId: 'biz-1',
        business: { name: 'Cafe' },
        allowedBusinessIds: [],
        allowedProductIds: [],
        allowedLocationIds: [],
        allowFamilySubcard: true,
        allowFriendSubcard: false,
        assignedChildCardId: 'cc-1',
      },
    ])

    const listRes = await service.listForUser('parent-1')
    expect((listRes.data as any)[0].attached_ecards).toHaveLength(1)
    expect((listRes.data as any)[0].attached_ecards[0].remainingBalance).toBe(20)
  })
})
