import { BadRequestException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { ConsumerService } from './consumer.service'
import { UsersService } from '../users/users.service'
import { SubscriptionsService } from '../subscriptions/subscriptions.service'
import { PlansService } from '../plans/plans.service'
import { McomWalletService } from '../mcom/mcom-wallet.service'
import { CacheService } from '../../lib/cache/cache.service'
import { MailService } from '../mail/mail.service'
import { Card } from '../cards/entities/card.entity'
import { CardSection } from '../cards/entities/card-section.entity'
import { CardCentreControl } from '../cards/entities/card-centre-control.entity'
import { Template } from '../cards/entities/template.entity'
import { ChildCard } from '../child-cards/entities/child-card.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { FamilyInvitation } from './entities/family-invitation.entity'
import { SubscribedPlan } from '../subscriptions/entities/subscribed-plan.entity'
import { Wallet } from '../finance/entities/wallet.entity'
import { WalletTransaction } from '../finance/entities/wallet-transaction.entity'
import { RewardBalance } from '../finance/entities/reward-balance.entity'
import { RewardTransaction } from '../finance/entities/reward-transaction.entity'
import { CashbackAccount } from '../finance/entities/cashback-account.entity'
import { Voucher } from '../vouchers/entities/voucher.entity'
import { Referral } from '../affiliates/entities/referral.entity'
import { Share } from '../shares/entities/share.entity'
import { Notification } from '../notifications/entities/notification.entity'
import { Appointment } from '../appointments/entities/appointment.entity'
import { Campaign } from '../campaigns/entities/campaign.entity'
import { Offer } from '../campaigns/entities/offer.entity'
import { ConsumerWishlistItem } from './entities/consumer-wishlist-item.entity'

const USER_ID = 'user-1'

const makeUser = (overrides: Record<string, unknown> = {}) =>
  ({
    id: USER_ID,
    email: 'owner@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    familyCardLimit: null,
    friendCardLimit: null,
    mcomMembershipLevel: null,
    mcomMembershipTier: null,
    ...overrides,
  }) as never

const makeTier = (overrides: Partial<MembershipTier> = {}): MembershipTier =>
  ({
    id: 'tier-1',
    name: 'Silver',
    familyCardLimit: 2,
    friendCardLimit: 1,
    ...overrides,
  }) as MembershipTier

const pendingInvitation = (kind: 'Family' | 'Friend', overrides: Partial<FamilyInvitation> = {}) =>
  ({
    id: `inv-${kind}`,
    inviterUserId: USER_ID,
    email: `${kind.toLowerCase()}@example.com`,
    kind,
    status: 'pending',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    ...overrides,
  }) as FamilyInvitation

const makeRepo = () => ({
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn().mockResolvedValue(null),
  create: jest.fn((value) => value),
  save: jest.fn((value) => Promise.resolve(value)),
  update: jest.fn().mockResolvedValue(undefined),
  delete: jest.fn().mockResolvedValue(undefined),
  count: jest.fn().mockResolvedValue(0),
  createQueryBuilder: jest.fn(),
})

describe('ConsumerService Friends & Family allowances', () => {
  let service: ConsumerService
  let usersService: { findById: jest.Mock }
  let cache: { del: jest.Mock }
  let mail: { sendMail: jest.Mock }
  let cardsRepo: ReturnType<typeof makeRepo>
  let childCardsRepo: ReturnType<typeof makeRepo>
  let membershipsRepo: ReturnType<typeof makeRepo>
  let familyInvitationsRepo: ReturnType<typeof makeRepo>

  const buildService = async () => {
    const module = await Test.createTestingModule({
      providers: [
        ConsumerService,
        { provide: UsersService, useValue: usersService },
        { provide: SubscriptionsService, useValue: {} },
        { provide: PlansService, useValue: {} },
        { provide: McomWalletService, useValue: {} },
        { provide: CacheService, useValue: cache },
        { provide: MailService, useValue: mail },
        { provide: getRepositoryToken(Card), useValue: cardsRepo },
        { provide: getRepositoryToken(CardSection), useValue: makeRepo() },
        { provide: getRepositoryToken(CardCentreControl), useValue: makeRepo() },
        { provide: getRepositoryToken(Template), useValue: makeRepo() },
        { provide: getRepositoryToken(ChildCard), useValue: childCardsRepo },
        { provide: getRepositoryToken(Membership), useValue: membershipsRepo },
        { provide: getRepositoryToken(MembershipTier), useValue: makeRepo() },
        { provide: getRepositoryToken(FamilyInvitation), useValue: familyInvitationsRepo },
        { provide: getRepositoryToken(SubscribedPlan), useValue: makeRepo() },
        { provide: getRepositoryToken(Wallet), useValue: makeRepo() },
        { provide: getRepositoryToken(WalletTransaction), useValue: makeRepo() },
        { provide: getRepositoryToken(RewardBalance), useValue: makeRepo() },
        { provide: getRepositoryToken(RewardTransaction), useValue: makeRepo() },
        { provide: getRepositoryToken(CashbackAccount), useValue: makeRepo() },
        { provide: getRepositoryToken(Voucher), useValue: makeRepo() },
        { provide: getRepositoryToken(Referral), useValue: makeRepo() },
        { provide: getRepositoryToken(Share), useValue: makeRepo() },
        { provide: getRepositoryToken(Notification), useValue: makeRepo() },
        { provide: getRepositoryToken(Appointment), useValue: makeRepo() },
        { provide: getRepositoryToken(Campaign), useValue: makeRepo() },
        { provide: getRepositoryToken(Offer), useValue: makeRepo() },
        { provide: getRepositoryToken(ConsumerWishlistItem), useValue: makeRepo() },
      ],
    }).compile()

    return module.get(ConsumerService)
  }

  beforeEach(async () => {
    usersService = { findById: jest.fn().mockResolvedValue(makeUser()) }
    cache = { del: jest.fn().mockResolvedValue(undefined) }
    mail = { sendMail: jest.fn().mockResolvedValue(undefined) }
    cardsRepo = makeRepo()
    cardsRepo.findOne.mockResolvedValue({ id: 'card-1', ownerId: USER_ID })
    childCardsRepo = makeRepo()
    membershipsRepo = makeRepo()
    membershipsRepo.find.mockResolvedValue([{ status: 'active', tier: makeTier() }])
    familyInvitationsRepo = makeRepo()
    familyInvitationsRepo.createQueryBuilder.mockReturnValue({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    })
    familyInvitationsRepo.save.mockImplementation((value) =>
      Promise.resolve({ id: 'inv-new', createdAt: new Date(), acceptedAt: null, ...value }),
    )

    service = await buildService()
  })

  const invite = (kind: 'Family' | 'Friend' = 'Family') =>
    service.createFamilyInvitation(USER_ID, {
      name: 'Jane Doe',
      email: 'jane@example.com',
      relationship: kind === 'Friend' ? 'Friend' : 'Sister',
      kind,
    })

  it('allows an invitation while the family allowance has room', async () => {
    const result = await invite('Family')

    expect(familyInvitationsRepo.save).toHaveBeenCalled()
    expect(result).toMatchObject({ email: 'jane@example.com', kind: 'Family', status: 'pending' })
  })

  it('blocks a family invitation exactly at the limit', async () => {
    familyInvitationsRepo.find.mockResolvedValue([pendingInvitation('Family'), pendingInvitation('Family')])

    await expect(invite('Family')).rejects.toThrow(
      'Your family-card allowance is used up (2 of 2). Contact MCOM Support to increase it.',
    )
    expect(familyInvitationsRepo.save).not.toHaveBeenCalled()
  })

  it('counts family members and pending invitations against the same allowance', async () => {
    childCardsRepo.find.mockResolvedValue([{ relationship: 'Sister' }])
    familyInvitationsRepo.find.mockResolvedValue([pendingInvitation('Family')])

    await expect(invite('Family')).rejects.toThrow('(2 of 2)')
  })

  it('keeps the friend allowance independent from the family allowance', async () => {
    familyInvitationsRepo.find.mockResolvedValue([pendingInvitation('Friend')])

    await expect(invite('Friend')).rejects.toThrow(
      'Your friend-card allowance is used up (1 of 1). Contact MCOM Support to increase it.',
    )
    await expect(invite('Family')).resolves.toMatchObject({ kind: 'Family' })
  })

  it('lets an Admin override of zero block an otherwise generous tier', async () => {
    usersService.findById.mockResolvedValue(makeUser({ familyCardLimit: 0 }))

    await expect(invite('Family')).rejects.toThrow('(0 of 0)')
  })

  it('uses the Admin override instead of the membership default', async () => {
    usersService.findById.mockResolvedValue(makeUser({ familyCardLimit: 3 }))
    familyInvitationsRepo.find.mockResolvedValue([pendingInvitation('Family')])

    await expect(invite('Family')).resolves.toBeDefined()

    familyInvitationsRepo.find.mockResolvedValue([
      pendingInvitation('Family'),
      pendingInvitation('Family'),
      pendingInvitation('Family', { id: 'inv-3' }),
    ])

    await expect(invite('Family')).rejects.toThrow('(3 of 3)')
  })

  it('ignores expired invitations when counting usage', async () => {
    familyInvitationsRepo.find.mockResolvedValue([
      pendingInvitation('Family', { expiresAt: new Date(Date.now() - 1000) }),
    ])

    await expect(invite('Family')).resolves.toBeDefined()
  })

  it('rejects self-invitations before checking the allowance', async () => {
    await expect(
      service.createFamilyInvitation(USER_ID, {
        name: 'Ada Lovelace',
        email: 'OWNER@example.com',
        relationship: 'Sister',
        kind: 'Family',
      }),
    ).rejects.toThrow('You cannot invite your own email address')
  })
})
