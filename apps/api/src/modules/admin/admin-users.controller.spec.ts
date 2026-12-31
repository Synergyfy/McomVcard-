import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { AdminUsersController } from './admin-users.controller'
import { User } from '../users/entities/user.entity'
import { Card, CardProduct, CardType } from '../cards/entities/card.entity'
import { RolesService } from '../roles/roles.service'
import { JwtService } from '@nestjs/jwt'
import { CacheService } from '../../lib/cache/cache.service'

const USER_ID = '11111111-1111-4111-8111-111111111111'

const makeUser = () =>
  ({
    id: USER_ID,
    email: 'consumer@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    phone: null,
    jobTitle: null,
    address: null,
    companyWebsite: null,
    status: 'active',
    isVerified: true,
    createdAt: new Date('2026-01-01'),
    familyCardLimit: 2,
    friendCardLimit: 1,
    mcomMembershipLevel: 'Silver',
    mcomMembershipStatus: 'active',
    userRoles: [{ role: { name: 'CUSTOMER' } }],
  }) as unknown as User

const makeCard = (overrides: Record<string, unknown> = {}): Card =>
  ({
    id: 'card-1',
    ownerId: USER_ID,
    type: CardType.CONSUMER_VCARD,
    cardProduct: CardProduct.VCARD,
    status: 'active',
    name: 'Ada’s Card',
    slug: 'ada-card',
    template: { name: 'Consumer Standard' },
    createdAt: new Date('2026-01-01'),
    ...overrides,
  }) as unknown as Card

describe('AdminUsersController consumer card status', () => {
  let controller: AdminUsersController
  let userRepo: { findOne: jest.Mock }
  let cardRepo: { find: jest.Mock }

  beforeEach(async () => {
    userRepo = { findOne: jest.fn().mockResolvedValue(makeUser()) }
    cardRepo = { find: jest.fn().mockResolvedValue([]) }

    const module = await Test.createTestingModule({
      controllers: [AdminUsersController],
      providers: [
        { provide: getRepositoryToken(User), useValue: userRepo },
        { provide: getRepositoryToken(Card), useValue: cardRepo },
        { provide: RolesService, useValue: {} },
        { provide: JwtService, useValue: {} },
        { provide: CacheService, useValue: {} },
      ],
    }).compile()

    controller = module.get(AdminUsersController)
  })

  it('maps real consumer VCard and Card rows into the profile statuses', async () => {
    cardRepo.find.mockResolvedValue([
      makeCard({ id: 'vcard-1', type: CardType.CONSUMER_VCARD, name: 'Ada VCard', slug: 'ada-vcard' }),
      makeCard({
        id: 'card-1',
        type: CardType.CONSUMER_STORE_CARD,
        cardProduct: CardProduct.CARD,
        name: 'Ada Store Card',
        slug: 'ada-store-card',
        template: { name: 'Consumer Card — Standard' },
      }),
    ])

    const result = await controller.getUser(USER_ID)

    expect(cardRepo.find).toHaveBeenCalledWith({
      where: { ownerId: USER_ID },
      relations: { template: true },
      order: { createdAt: 'DESC' },
    })
    expect(result.data).toMatchObject({
      vcard_status: 'Active',
      vcard_id: 'vcard-1',
      vcard_name: 'Ada VCard',
      card_status: 'Active',
      card_id: 'card-1',
      card_name: 'Ada Store Card',
      card_template: 'Consumer Card — Standard',
    })
  })

  it('reports Not Assigned when the consumer has no consumer cards', async () => {
    const result = await controller.getUser(USER_ID)

    expect(result.data).toMatchObject({
      vcard_status: 'Not Assigned',
      vcard_id: null,
      card_status: 'Not Assigned',
      card_id: null,
      card_template: null,
    })
  })

  it('reports Issued rather than Active for a card that is not active yet', async () => {
    cardRepo.find.mockResolvedValue([
      makeCard({ id: 'vcard-1', type: CardType.CONSUMER_VCARD, status: 'draft' }),
    ])

    const result = await controller.getUser(USER_ID)

    expect(result.data).toMatchObject({ vcard_status: 'Issued' })
  })

  it('returns a 404 marker when the user does not exist', async () => {
    userRepo.findOne.mockResolvedValue(null)

    const result = await controller.getUser(USER_ID)

    expect(result.statusCode).toBe(404)
    expect(cardRepo.find).not.toHaveBeenCalled()
  })

  it('ignores prototype keys like sort=constructor in listUsers', async () => {
    const qb: any = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getCount: jest.fn().mockResolvedValue(0),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    }
    ;(userRepo as any).createQueryBuilder = jest.fn(() => qb)

    await controller.listUsers({ page: 1, limit: 20, sort: 'constructor', order: 'DESC' } as any)

    expect(qb.orderBy).toHaveBeenCalledWith('u.createdAt', 'DESC')
  })
})
