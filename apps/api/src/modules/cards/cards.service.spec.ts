import { Test, TestingModule } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common'
import * as bcrypt from 'bcryptjs'
import { CardsService } from './cards.service'
import { Card, CardType } from './entities/card.entity'
import { CardProfile } from './entities/card-profile.entity'
import { CardCustomization } from './entities/card-customization.entity'
import { SocialLink } from './entities/social-link.entity'
import { CardAccess } from './entities/card-access.entity'
import { CardSection } from './entities/card-section.entity'
import { CardCentreControl } from './entities/card-centre-control.entity'
import { Template } from './entities/template.entity'
import { AnalyticsEvent } from '../analytics/entities/analytics-event.entity'
import { ActivityLog } from '../activity/entities/activity-log.entity'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { SubscribedPlan } from '../subscriptions/entities/subscribed-plan.entity'
import { User } from '../users/entities/user.entity'
import { MembershipBenefit } from '../memberships/entities/membership-benefit.entity'
import { Benefit } from '../memberships/entities/benefit.entity'
import { Season } from '../seasons/entities/season.entity'
import { Wallet } from '../finance/entities/wallet.entity'
import { RewardBalance } from '../finance/entities/reward-balance.entity'
import { Voucher } from '../vouchers/entities/voucher.entity'
import { BusinessesService } from '../businesses/businesses.service'
import { CapabilitiesService } from '../capabilities/capabilities.service'
import { CreateCardDto } from './dto/create-card.dto'
import { CreateCardProfileDto } from './dto/create-card-profile.dto'
import { CreateCardCustomizationDto } from './dto/create-card-customization.dto'
import { CreateSocialLinkDto } from './dto/create-social-link.dto'
import { CreateCardAccessDto } from './dto/create-card-access.dto'

type MockRepo = Partial<Record<keyof Repository<any>, jest.Mock>>

function createMockRepo(): MockRepo {
  return {
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    find: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
    increment: jest.fn(),
  }
}

function makeCard(overrides: Partial<Card> = {}): Card {
  return {
    id: 'card-1',
    ownerId: 'u1',
    slug: 'my-card',
    type: 'PERSONAL',
    status: 'active',
    templateId: null,
    businessId: null,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    profile: null,
    customization: null,
    socialLinks: [],
    access: null,
    template: null,
    ...overrides,
  } as Card
}

function makeProfile(overrides: Partial<CardProfile> = {}): CardProfile {
  return {
    id: 'prof-1',
    cardId: 'card-1',
    displayName: 'Jane Doe',
    bio: null,
    jobTitle: null,
    email: null,
    phone: null,
    avatar: null,
    coverImage: null,
    location: null,
    website: null,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    ...overrides,
  } as CardProfile
}

function makeCustomization(overrides: Partial<CardCustomization> = {}): CardCustomization {
  return {
    id: 'cust-1',
    cardId: 'card-1',
    logo: null,
    heroImage: null,
    primaryColor: null,
    secondaryColor: null,
    font: null,
    layout: null,
    configuration: null,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    ...overrides,
  } as CardCustomization
}

function makeSocialLink(overrides: Partial<SocialLink> = {}): SocialLink {
  return {
    id: 'link-1',
    cardId: 'card-1',
    platform: 'instagram',
    url: 'https://instagram.com/test',
    displayOrder: 0,
    isActive: true,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    ...overrides,
  } as SocialLink
}

function makeAccess(overrides: Partial<CardAccess> = {}): CardAccess {
  return {
    id: 'acc-1',
    cardId: 'card-1',
    isEnabled: false,
    passwordHash: null,
    protectedSections: null,
    accessExpiry: 'never',
    expiresAt: null,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    ...overrides,
  } as CardAccess
}

describe('CardsService', () => {
  let service: CardsService
  let cardsRepo: MockRepo
  let profilesRepo: MockRepo
  let customizationsRepo: MockRepo
  let socialLinksRepo: MockRepo
  let accessRepo: MockRepo
  let sectionsRepo: MockRepo
  let centreControlsRepo: MockRepo
  let templatesRepo: MockRepo
  let analyticsRepo: MockRepo
  let membershipsRepo: MockRepo
  let tiersRepo: MockRepo
  let businessesService: { findOwned: jest.Mock; findOne: jest.Mock }
  let seasonsRepo: MockRepo

  beforeEach(async () => {
    cardsRepo = createMockRepo()
    profilesRepo = createMockRepo()
    customizationsRepo = createMockRepo()
    socialLinksRepo = createMockRepo()
    accessRepo = createMockRepo()
    sectionsRepo = createMockRepo()
    centreControlsRepo = createMockRepo()
    templatesRepo = createMockRepo()
    analyticsRepo = createMockRepo()
    membershipsRepo = createMockRepo()
    tiersRepo = createMockRepo()
    /* resolveEffectiveLevel reaches SubscribedPlan / Membership / User through
       repo.manager — route those lookups back to the same mocks so the
       membership-tier path stays exercised. */
    const subscribedPlansRepo = createMockRepo()
    subscribedPlansRepo.find!.mockResolvedValue([])
    const usersLookupRepo = createMockRepo()
    usersLookupRepo.findOne!.mockResolvedValue(null)
    ;(membershipsRepo as any).manager = {
      getRepository: (entity: unknown) =>
        entity === Membership
          ? membershipsRepo
          : entity === SubscribedPlan
            ? subscribedPlansRepo
            : usersLookupRepo,
    }
    businessesService = { findOwned: jest.fn(), findOne: jest.fn() }
    seasonsRepo = createMockRepo()
    ;(seasonsRepo as any).createQueryBuilder = jest.fn().mockReturnValue({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    })
    const capabilitiesService = { assertQuota: jest.fn(), assertFeature: jest.fn() }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CardsService,
        { provide: getRepositoryToken(Card), useValue: cardsRepo },
        { provide: getRepositoryToken(CardProfile), useValue: profilesRepo },
        { provide: getRepositoryToken(CardCustomization), useValue: customizationsRepo },
        { provide: getRepositoryToken(SocialLink), useValue: socialLinksRepo },
        { provide: getRepositoryToken(CardAccess), useValue: accessRepo },
        { provide: getRepositoryToken(CardSection), useValue: sectionsRepo },
        { provide: getRepositoryToken(CardCentreControl), useValue: centreControlsRepo },
        { provide: getRepositoryToken(Template), useValue: templatesRepo },
        { provide: getRepositoryToken(AnalyticsEvent), useValue: analyticsRepo },
        { provide: getRepositoryToken(ActivityLog), useValue: createMockRepo() },
        { provide: getRepositoryToken(Membership), useValue: membershipsRepo },
        { provide: getRepositoryToken(MembershipTier), useValue: tiersRepo },
        { provide: getRepositoryToken(MembershipBenefit), useValue: createMockRepo() },
        { provide: getRepositoryToken(Benefit), useValue: createMockRepo() },
        { provide: getRepositoryToken(Season), useValue: seasonsRepo },
        { provide: getRepositoryToken(Wallet), useValue: createMockRepo() },
        { provide: getRepositoryToken(RewardBalance), useValue: createMockRepo() },
        { provide: BusinessesService, useValue: businessesService },
        { provide: CapabilitiesService, useValue: capabilitiesService },
      ],
    }).compile()

    service = module.get(CardsService)
  })

  afterEach(() => jest.clearAllMocks())

  describe('create', () => {
    it('creates a card successfully', async () => {
      const card = makeCard()
      cardsRepo.findOne!.mockResolvedValueOnce(null) // slug check
      cardsRepo.create!.mockReturnValue(card)
      cardsRepo.save!.mockResolvedValue(card)
      cardsRepo.findOne!.mockResolvedValueOnce(card) // findOne after save

      const result = await service.create('u1', { slug: 'my-card' } as CreateCardDto)

      expect(result.success).toBe(true)
      expect(result.statusCode).toBe(201)
      expect(cardsRepo.save).toHaveBeenCalled()
    })

    it('generates random slug when not provided', async () => {
      cardsRepo.findOne!.mockResolvedValueOnce(null) // slug check
      const card = makeCard()
      cardsRepo.create!.mockReturnValue(card)
      cardsRepo.save!.mockResolvedValue(card)
      cardsRepo.findOne!.mockResolvedValueOnce(card) // findOne after save

      const result = await service.create('u1', {} as CreateCardDto)

      expect(result.success).toBe(true)
    })

    it('validates template exists when template_id provided', async () => {
      templatesRepo.findOneBy!.mockResolvedValue(null)

      await expect(
        service.create('u1', { template_id: 'tpl-1' } as CreateCardDto),
      ).rejects.toThrow(BadRequestException)
    })

    it('validates business ownership when business_id provided', async () => {
      businessesService.findOwned.mockRejectedValue(new ForbiddenException())

      await expect(
        service.create('u1', { business_id: 'biz-1' } as CreateCardDto),
      ).rejects.toThrow(ForbiddenException)
    })

    it('appends numeric suffix when slug is taken', async () => {
      cardsRepo.findOne!.mockResolvedValueOnce(makeCard()) // slug taken
      cardsRepo.findOne!.mockResolvedValueOnce(null) // slug-2 available
      cardsRepo.create!.mockReturnValue(makeCard({ slug: 'my-card-2' }))
      cardsRepo.save!.mockResolvedValue(makeCard({ slug: 'my-card-2' }))
      cardsRepo.findOne!.mockResolvedValueOnce(makeCard({ slug: 'my-card-2' }))

      const result = await service.create('u1', { slug: 'my-card' } as CreateCardDto)

      expect(result.success).toBe(true)
    })
  })

  describe('findOne', () => {
    it('returns a card when found', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard())

      const result = await service.findOne('card-1')

      expect(result.id).toBe('card-1')
    })

    it('throws NotFoundException when not found', async () => {
      cardsRepo.findOne!.mockResolvedValue(null)

      await expect(service.findOne('nonexistent')).rejects.toThrow(NotFoundException)
    })
  })

  describe('findOwned', () => {
    it('returns the card when owner matches', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))

      const result = await service.findOwned('card-1', 'u1')

      expect(result.ownerId).toBe('u1')
    })

    it('throws ForbiddenException when owner does not match', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'other' }))

      await expect(service.findOwned('card-1', 'u1')).rejects.toThrow(ForbiddenException)
    })
  })

  describe('findBySlug', () => {
    it('returns a card by slug', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ slug: 'my-card' }))

      const result = await service.findBySlug('my-card')

      expect(result.slug).toBe('my-card')
    })

    it('throws NotFoundException when slug not found', async () => {
      cardsRepo.findOne!.mockResolvedValue(null)

      await expect(service.findBySlug('missing')).rejects.toThrow(NotFoundException)
    })
  })

  describe('listForOwner', () => {
    it('returns cards for the owner', async () => {
      cardsRepo.find!.mockResolvedValue([makeCard()])

      const result = await service.listForOwner('u1')

      expect(result.success).toBe(true)
      expect(cardsRepo.find).toHaveBeenCalledWith({
        where: { ownerId: 'u1' },
        order: { createdAt: 'DESC' },
      })
    })

    it('returns empty array when no cards', async () => {
      cardsRepo.find!.mockResolvedValue([])

      const result = await service.listForOwner('u1')

      expect(result.data).toEqual([])
    })
  })

  describe('update', () => {
    it('updates a card successfully', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      cardsRepo.update!.mockResolvedValue(undefined as any)
      cardsRepo.findOne!.mockResolvedValueOnce(makeCard())
      cardsRepo.findOne!.mockResolvedValueOnce(makeCard())

      const result = await service.update('card-1', 'u1', { slug: 'new-slug' } as any)

      expect(result.success).toBe(true)
      expect(cardsRepo.update).toHaveBeenCalled()
    })

    it('throws ForbiddenException when not owner', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'other' }))

      await expect(service.update('card-1', 'u1', {} as any)).rejects.toThrow(ForbiddenException)
    })

    it('validates template on update', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      templatesRepo.findOneBy!.mockResolvedValue(null)

      await expect(
        service.update('card-1', 'u1', { template_id: 'bad-tpl' } as any),
      ).rejects.toThrow(BadRequestException)
    })
  })

  describe('remove', () => {
    it('deletes a card successfully', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      cardsRepo.delete!.mockResolvedValue(undefined as any)

      const result = await service.remove('card-1', 'u1')

      expect(result.success).toBe(true)
      expect(cardsRepo.delete).toHaveBeenCalledWith({ id: 'card-1' })
    })

    it('throws ForbiddenException when not owner', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'other' }))

      await expect(service.remove('card-1', 'u1')).rejects.toThrow(ForbiddenException)
    })
  })

  describe('createProfile', () => {
    it('creates a profile successfully', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      profilesRepo.findOneBy!.mockResolvedValue(null)
      profilesRepo.create!.mockReturnValue(makeProfile())
      profilesRepo.save!.mockResolvedValue(makeProfile())

      const result = await service.createProfile('card-1', 'u1', {
        display_name: 'Jane Doe',
      } as CreateCardProfileDto)

      expect(result.success).toBe(true)
      expect(result.statusCode).toBe(201)
    })

    it('throws BadRequestException when profile already exists', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      profilesRepo.findOneBy!.mockResolvedValue(makeProfile())

      await expect(
        service.createProfile('card-1', 'u1', { display_name: 'Jane' } as CreateCardProfileDto),
      ).rejects.toThrow(BadRequestException)
    })

    it('throws ForbiddenException when not card owner', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'other' }))

      await expect(
        service.createProfile('card-1', 'u1', { display_name: 'Jane' } as CreateCardProfileDto),
      ).rejects.toThrow(ForbiddenException)
    })
  })

  describe('getProfile', () => {
    it('returns profile when found', async () => {
      profilesRepo.findOne!.mockResolvedValue(makeProfile())

      const result = await service.getProfile('card-1')

      expect(result.success).toBe(true)
    })

    it('throws NotFoundException when not found', async () => {
      profilesRepo.findOne!.mockResolvedValue(null)

      await expect(service.getProfile('card-1')).rejects.toThrow(NotFoundException)
    })
  })

  describe('updateProfileByProfile', () => {
    it('updates profile successfully', async () => {
      profilesRepo.findOne!.mockResolvedValue(makeProfile())
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      profilesRepo.update!.mockResolvedValue(undefined as any)
      profilesRepo.findOneBy!.mockResolvedValue(makeProfile({ displayName: 'Updated' }))

      const result = await service.updateProfileByProfile('prof-1', 'u1', {
        display_name: 'Updated',
      } as any)

      expect(result.success).toBe(true)
    })

    it('throws NotFoundException when profile not found', async () => {
      profilesRepo.findOne!.mockResolvedValue(null)

      await expect(
        service.updateProfileByProfile('prof-1', 'u1', {} as any),
      ).rejects.toThrow(NotFoundException)
    })
  })

  describe('removeProfileByProfile', () => {
    it('deletes profile successfully', async () => {
      profilesRepo.findOne!.mockResolvedValue(makeProfile())
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      profilesRepo.delete!.mockResolvedValue(undefined as any)

      const result = await service.removeProfileByProfile('prof-1', 'u1')

      expect(result.success).toBe(true)
      expect(profilesRepo.delete).toHaveBeenCalledWith({ id: 'prof-1' })
    })
  })

  describe('createCustomization', () => {
    it('creates customization successfully', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      customizationsRepo.findOneBy!.mockResolvedValue(null)
      customizationsRepo.create!.mockReturnValue(makeCustomization())
      customizationsRepo.save!.mockResolvedValue(makeCustomization())

      const result = await service.createCustomization('card-1', 'u1', {
        primary_color: '#0f172a',
      } as CreateCardCustomizationDto)

      expect(result.success).toBe(true)
      expect(result.statusCode).toBe(201)
    })

    it('throws BadRequestException when customization already exists', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      customizationsRepo.findOneBy!.mockResolvedValue(makeCustomization())

      await expect(
        service.createCustomization('card-1', 'u1', {} as CreateCardCustomizationDto),
      ).rejects.toThrow(BadRequestException)
    })
  })

  describe('getCustomization', () => {
    it('returns customization when found', async () => {
      customizationsRepo.findOne!.mockResolvedValue(makeCustomization())

      const result = await service.getCustomization('card-1')

      expect(result.success).toBe(true)
    })

    it('throws NotFoundException when not found', async () => {
      customizationsRepo.findOne!.mockResolvedValue(null)

      await expect(service.getCustomization('card-1')).rejects.toThrow(NotFoundException)
    })
  })

  describe('updateCustomizationByCustomization', () => {
    it('updates customization successfully', async () => {
      customizationsRepo.findOne!.mockResolvedValue(makeCustomization())
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      customizationsRepo.update!.mockResolvedValue(undefined as any)
      customizationsRepo.findOneBy!.mockResolvedValue(makeCustomization({ primaryColor: '#fff' }))

      const result = await service.updateCustomizationByCustomization('cust-1', 'u1', {
        primary_color: '#fff',
      } as any)

      expect(result.success).toBe(true)
    })

    it('throws NotFoundException when customization not found', async () => {
      customizationsRepo.findOne!.mockResolvedValue(null)

      await expect(
        service.updateCustomizationByCustomization('cust-1', 'u1', {} as any),
      ).rejects.toThrow(NotFoundException)
    })
  })

  describe('removeCustomizationByCustomization', () => {
    it('deletes customization successfully', async () => {
      customizationsRepo.findOne!.mockResolvedValue(makeCustomization())
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      customizationsRepo.delete!.mockResolvedValue(undefined as any)

      const result = await service.removeCustomizationByCustomization('cust-1', 'u1')

      expect(result.success).toBe(true)
      expect(customizationsRepo.delete).toHaveBeenCalledWith({ id: 'cust-1' })
    })
  })

  describe('createSocialLink', () => {
    it('creates a social link successfully', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      socialLinksRepo.create!.mockReturnValue(makeSocialLink())
      socialLinksRepo.save!.mockResolvedValue(makeSocialLink())

      const result = await service.createSocialLink('card-1', 'u1', {
        platform: 'instagram',
        url: 'https://instagram.com/test',
      } as CreateSocialLinkDto)

      expect(result.success).toBe(true)
      expect(result.statusCode).toBe(201)
    })

    it('throws ForbiddenException when not card owner', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'other' }))

      await expect(
        service.createSocialLink('card-1', 'u1', {
          platform: 'instagram',
          url: 'https://instagram.com/test',
        } as CreateSocialLinkDto),
      ).rejects.toThrow(ForbiddenException)
    })
  })

  describe('listSocialLinks', () => {
    it('returns social links for a card', async () => {
      socialLinksRepo.find!.mockResolvedValue([makeSocialLink()])

      const result = await service.listSocialLinks('card-1')

      expect(result.success).toBe(true)
    })

    it('returns empty array when no links', async () => {
      socialLinksRepo.find!.mockResolvedValue([])

      const result = await service.listSocialLinks('card-1')

      expect(result.data).toEqual([])
    })
  })

  describe('updateSocialLinkByLink', () => {
    it('updates a social link successfully', async () => {
      socialLinksRepo.findOne!.mockResolvedValue(makeSocialLink())
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      socialLinksRepo.update!.mockResolvedValue(undefined as any)
      socialLinksRepo.findOneBy!.mockResolvedValue(makeSocialLink({ platform: 'facebook' }))

      const result = await service.updateSocialLinkByLink('link-1', 'u1', {
        platform: 'facebook',
      } as any)

      expect(result.success).toBe(true)
    })

    it('throws NotFoundException when link not found', async () => {
      socialLinksRepo.findOne!.mockResolvedValue(null)

      await expect(
        service.updateSocialLinkByLink('link-1', 'u1', {} as any),
      ).rejects.toThrow(NotFoundException)
    })
  })

  describe('removeSocialLinkByLink', () => {
    it('deletes a social link successfully', async () => {
      socialLinksRepo.findOne!.mockResolvedValue(makeSocialLink())
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      socialLinksRepo.delete!.mockResolvedValue(undefined as any)

      const result = await service.removeSocialLinkByLink('link-1', 'u1')

      expect(result.success).toBe(true)
      expect(socialLinksRepo.delete).toHaveBeenCalledWith({ id: 'link-1' })
    })
  })

  describe('createAccess', () => {
    it('creates access successfully', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      accessRepo.findOneBy!.mockResolvedValue(null)
      accessRepo.create!.mockReturnValue(makeAccess())
      accessRepo.save!.mockResolvedValue(makeAccess())

      const result = await service.createAccess('card-1', 'u1', {
        is_enabled: false,
      } as CreateCardAccessDto)

      expect(result.success).toBe(true)
      expect(result.statusCode).toBe(201)
    })

    it('throws BadRequestException when access already exists', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      accessRepo.findOneBy!.mockResolvedValue(makeAccess())

      await expect(
        service.createAccess('card-1', 'u1', {} as CreateCardAccessDto),
      ).rejects.toThrow(BadRequestException)
    })

    it('throws BadRequestException for "until" without expires_at', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      accessRepo.findOneBy!.mockResolvedValue(null)

      await expect(
        service.createAccess('card-1', 'u1', {
          access_expiry: 'until',
        } as CreateCardAccessDto),
      ).rejects.toThrow(BadRequestException)
    })
  })

  describe('getAccess', () => {
    it('returns access when found', async () => {
      accessRepo.findOne!.mockResolvedValue(makeAccess())

      const result = await service.getAccess('card-1')

      expect(result.success).toBe(true)
    })

    it('throws NotFoundException when not found', async () => {
      accessRepo.findOne!.mockResolvedValue(null)

      await expect(service.getAccess('card-1')).rejects.toThrow(NotFoundException)
    })
  })

  describe('updateAccessByAccess', () => {
    it('updates access successfully', async () => {
      accessRepo.findOne!.mockResolvedValue(makeAccess())
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      accessRepo.update!.mockResolvedValue(undefined as any)
      accessRepo.findOneBy!.mockResolvedValue(makeAccess({ isEnabled: true }))

      const result = await service.updateAccessByAccess('acc-1', 'u1', {
        is_enabled: true,
      } as any)

      expect(result.success).toBe(true)
    })

    it('throws NotFoundException when access not found', async () => {
      accessRepo.findOne!.mockResolvedValue(null)

      await expect(
        service.updateAccessByAccess('acc-1', 'u1', {} as any),
      ).rejects.toThrow(NotFoundException)
    })
  })

  describe('removeAccessByAccess', () => {
    it('deletes access successfully', async () => {
      accessRepo.findOne!.mockResolvedValue(makeAccess())
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'u1' }))
      accessRepo.delete!.mockResolvedValue(undefined as any)

      const result = await service.removeAccessByAccess('acc-1', 'u1')

      expect(result.success).toBe(true)
      expect(accessRepo.delete).toHaveBeenCalledWith({ id: 'acc-1' })
    })
  })

  describe('listTemplates', () => {
    it('returns published templates', async () => {
      templatesRepo.find!.mockResolvedValue([])

      const result = await service.listTemplates()

      expect(result.success).toBe(true)
      expect(templatesRepo.find).toHaveBeenCalledWith({
        where: { status: 'published' },
        order: { name: 'ASC' },
        relations: { fields: true },
      })
    })
  })

  describe('findTemplate', () => {
    it('returns a template when found', async () => {
      const template = {
        id: 'tpl-1', name: 'Minimal', slug: 'minimal', status: 'published',
        path: null, previewUrl: null, category: null, isBusiness: false,
        isConsumer: true, fontFamily: null, primaryColor: null,
        secondaryColor: null, buttonStyle: null, logoPosition: null,
        bgStyle: null, sections: null, usage: 0, fields: [],
        createdAt: new Date(), updatedAt: new Date(),
      }
      templatesRepo.findOne!.mockResolvedValue(template)

      const result = await service.findTemplate('tpl-1')

      expect(result.success).toBe(true)
    })

    it('throws NotFoundException when not found', async () => {
      templatesRepo.findOne!.mockResolvedValue(null)

      await expect(service.findTemplate('bad')).rejects.toThrow(NotFoundException)
    })
  })

  describe('refreshCardsForTemplate', () => {
    it('pushes an Admin template update to linked cards without wiping saved business values', async () => {
      templatesRepo.findOne!.mockResolvedValue({
        id: 'tpl-1',
        name: 'Updated Design',
        slug: 'updated-design',
        status: 'published',
        content: {
          sections: [
            {
              schemaId: 'profile',
              name: 'Profile',
              enabled: true,
              values: { name: 'Template Name', designation: 'New designation' },
            },
          ],
        },
        sections: { profile: true },
      })
      cardsRepo.find!.mockResolvedValue([{ id: 'card-1' }])
      sectionsRepo.find!.mockResolvedValue([
        { id: 'section-1', schemaId: 'profile', enabled: true, content: { values: { name: 'Saved Business Name' } } },
      ])

      const result = await service.refreshCardsForTemplate('tpl-1')

      expect(result).toEqual({ updated: 1 })
      expect(sectionsRepo.update).toHaveBeenCalledWith(
        { id: 'section-1' },
        expect.objectContaining({
          content: expect.objectContaining({
            values: { name: 'Saved Business Name', designation: 'New designation' },
          }),
        }),
      )
      expect(cardsRepo.update).toHaveBeenCalledWith(
        { id: 'card-1' },
        expect.objectContaining({ lastAdminUpdate: expect.any(Date) }),
      )
    })

    it('does nothing for a draft template', async () => {
      templatesRepo.findOne!.mockResolvedValue({ id: 'tpl-1', status: 'draft' })

      await expect(service.refreshCardsForTemplate('tpl-1')).resolves.toEqual({ updated: 0 })
      expect(cardsRepo.find).not.toHaveBeenCalled()
    })
  })

  describe('claimTemplate eligibility', () => {
    const makeTemplate = (overrides: Partial<Template> = {}): Template =>
      ({
        id: 'tpl-1',
        name: 'Template',
        slug: 'template',
        kind: 'vcard',
        status: 'published',
        isBusiness: true,
        isConsumer: false,
        requiredMembershipLevel: null,
        content: { sections: [], centres: [] },
        ...overrides,
      }) as Template

    const makeClaimedCard = () =>
      makeCard({
        id: 'card-1',
        ownerId: 'u1',
        type: CardType.BUSINESS_VCARD,
        slug: 'claimed-card',
        status: 'active',
        sections: [],
        centreControls: [],
      })

    const prepareClaim = (template: Template) => {
      businessesService.findOwned.mockResolvedValue({ id: 'biz-1' })
      templatesRepo.findOneBy!.mockResolvedValue(template)
      templatesRepo.findOne!.mockResolvedValue(template)
      cardsRepo.count!.mockResolvedValue(0)
      cardsRepo.create!.mockImplementation((value: unknown) => value)
      cardsRepo.save!.mockResolvedValue({ id: 'card-1' })
      cardsRepo.findOne!
        .mockResolvedValueOnce(null) // slug is free
        .mockResolvedValue(makeClaimedCard())
      centreControlsRepo.create!.mockImplementation((value: unknown) => value)
      centreControlsRepo.save!.mockResolvedValue([])
    }

    it('rejects a VCard template claimed as a short business card', async () => {
      const template = makeTemplate({ kind: 'vcard' })
      templatesRepo.findOneBy!.mockResolvedValue(template)
      templatesRepo.findOne!.mockResolvedValue(template)

      await expect(
        service.claimTemplate('u1', 'biz-1', 'tpl-1', undefined, CardType.BUSINESS_CARD),
      ).rejects.toThrow(/VCard template/)
    })

    it('rejects a short card template claimed as a business VCard', async () => {
      const template = makeTemplate({ kind: 'card' })
      templatesRepo.findOneBy!.mockResolvedValue(template)
      templatesRepo.findOne!.mockResolvedValue(template)

      await expect(
        service.claimTemplate('u1', 'biz-1', 'tpl-1', undefined, CardType.BUSINESS_VCARD),
      ).rejects.toThrow(/card template/)
    })

    it('rejects a consumer-only template claimed by a business', async () => {
      const template = makeTemplate({ isBusiness: false, isConsumer: true })
      templatesRepo.findOneBy!.mockResolvedValue(template)
      templatesRepo.findOne!.mockResolvedValue(template)

      await expect(
        service.claimTemplate('u1', 'biz-1', 'tpl-1', undefined, CardType.BUSINESS_VCARD),
      ).rejects.toThrow(/assigned to consumers/)
    })

    it('rejects a template above the business membership tier', async () => {
      const template = makeTemplate({ requiredMembershipLevel: 'Gold' })
      templatesRepo.findOneBy!.mockResolvedValue(template)
      templatesRepo.findOne!.mockResolvedValue(template)
      membershipsRepo.findOne!.mockResolvedValue({
        status: 'active',
        tier: { name: 'Bronze', sortOrder: 1 },
      })
      tiersRepo.findOne!.mockResolvedValue({ name: 'Gold', sortOrder: 3 })

      await expect(
        service.claimTemplate('u1', 'biz-1', 'tpl-1', undefined, CardType.BUSINESS_VCARD),
      ).rejects.toThrow(/requires Gold membership or higher/)
    })

    it('denies an unknown required membership tier instead of silently allowing it', async () => {
      const template = makeTemplate({ requiredMembershipLevel: 'Unobtainium' })
      templatesRepo.findOneBy!.mockResolvedValue(template)
      templatesRepo.findOne!.mockResolvedValue(template)
      membershipsRepo.findOne!.mockResolvedValue({
        status: 'active',
        tier: { name: 'Gold', sortOrder: 3 },
      })
      tiersRepo.findOne!.mockResolvedValue(null)

      await expect(
        service.claimTemplate('u1', 'biz-1', 'tpl-1', undefined, CardType.BUSINESS_VCARD),
      ).rejects.toThrow(/restricted to the Unobtainium membership tier/)
    })

    it('claims a template when the business tier matches or exceeds the requirement', async () => {
      const template = makeTemplate({
        requiredMembershipLevel: 'Silver',
        content: {
          sections: [],
          centres: [{ id: 'share', enabled: true, editAllowed: false }],
        },
      })
      prepareClaim(template)
      membershipsRepo.findOne!.mockResolvedValue({
        status: 'active',
        tier: { name: 'Gold', sortOrder: 3 },
      })
      tiersRepo.findOne!.mockResolvedValue({ name: 'Silver', sortOrder: 2 })

      const result = await service.claimTemplate('u1', 'biz-1', 'tpl-1', undefined, CardType.BUSINESS_VCARD)

      expect(result.success).toBe(true)
      expect(templatesRepo.increment).toHaveBeenCalledWith({ id: 'tpl-1' }, 'usage', 1)
      expect(centreControlsRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ centreId: 'share', editAllowed: false }),
      )
    })
  })

  describe('locked section and centre enforcement', () => {
    it('keeps an Admin-locked section unchanged when the business saves', async () => {
      const locked = {
        id: 'sec-1',
        cardId: 'card-1',
        schemaId: 'profile',
        locked: true,
        enabled: true,
        sortOrder: 0,
        content: { values: { name: 'Admin name' } },
      } as unknown as CardSection
      sectionsRepo.findOne!.mockResolvedValue(locked)
      cardsRepo.findOne!.mockResolvedValue(
        makeCard({ id: 'card-1', ownerId: 'u1', type: CardType.BUSINESS_VCARD }),
      )

      const result = await service.upsertSections('card-1', 'u1', [
        {
          schema_id: 'profile',
          locked: false,
          enabled: false,
          content: { values: { name: 'Business override' } },
        } as never,
      ])

      expect(sectionsRepo.update).not.toHaveBeenCalled()
      expect(result.success).toBe(true)
    })

    it('refuses to delete a locked section', async () => {
      sectionsRepo.findOne!.mockResolvedValue({ id: 'sec-1', cardId: 'card-1', locked: true })
      cardsRepo.findOne!.mockResolvedValue(
        makeCard({ id: 'card-1', ownerId: 'u1', type: CardType.BUSINESS_VCARD }),
      )

      await expect(service.removeSection('sec-1', 'u1')).rejects.toThrow(/Locked sections cannot be removed/)
      expect(sectionsRepo.delete).not.toHaveBeenCalled()
    })

    it('keeps a non-editable centre untouched when the business saves', async () => {
      const control = {
        id: 'cc-1',
        cardId: 'card-1',
        centreId: 'share',
        editAllowed: false,
        enabled: true,
        settings: { locked: true },
      } as unknown as CardCentreControl
      centreControlsRepo.findOne!.mockResolvedValue(control)
      cardsRepo.findOne!.mockResolvedValue(
        makeCard({ id: 'card-1', ownerId: 'u1', type: CardType.BUSINESS_VCARD }),
      )

      const result = await service.upsertCentreControls('card-1', 'u1', [
        { centre_id: 'share', enabled: false, settings: { hacked: true } } as never,
      ])

      expect(centreControlsRepo.update).not.toHaveBeenCalled()
      expect(result.success).toBe(true)
    })
  })

  describe('security & acquisition hardening (SEC-01, SEC-02, SEC-07)', () => {
    it('enforces ownership or ADMIN on findOwnedOrAdmin', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ ownerId: 'owner-1' }))

      await expect(service.findOwnedOrAdmin('card-1', { id: 'other', roles: ['CUSTOMER'] })).rejects.toThrow(
        ForbiddenException,
      )
      await expect(service.findOwnedOrAdmin('card-1', { id: 'admin-1', roles: ['ADMIN'] })).resolves.toBeDefined()
    })

    it('rejects self-created CONSUMER_VCARD from CUSTOMER callers without verified acquisition', async () => {
      await expect(
        service.create(
          'u1',
          { type: CardType.CONSUMER_VCARD, audience: 'CONSUMER' as any } as CreateCardDto,
          { roles: ['CUSTOMER'] },
        ),
      ).rejects.toThrow(ForbiddenException)
    })

    it('allows CUSTOMER consumer card creation when backed by verified business_issuance', async () => {
      businessesService.findOne.mockResolvedValue({ id: 'biz-1', status: 'active' })
      const issuedVoucher = { id: 'voucher-1', businessId: 'biz-1', assignedToUserId: 'u1' }
      const vouchersRepo = { findOne: jest.fn().mockResolvedValue(issuedVoucher) }
      const emptyRepo = { findOne: jest.fn().mockResolvedValue(null), find: jest.fn().mockResolvedValue([]) }
      ;(cardsRepo as any).manager = {
        getRepository: jest.fn((entity: unknown) => (entity === Voucher ? vouchersRepo : emptyRepo)),
      }
      cardsRepo.findOne!.mockResolvedValueOnce(null)
      cardsRepo.create!.mockImplementation((v: unknown) => v)
      cardsRepo.save!.mockResolvedValue({ id: 'card-new' })
      cardsRepo.findOne!.mockResolvedValueOnce(makeCard({ id: 'card-new', ownerId: 'u1', businessId: 'biz-1' }))

      const res = await service.create(
        'u1',
        {
          type: CardType.CONSUMER_VCARD,
          audience: 'CONSUMER' as any,
          business_id: 'biz-1',
          acquisition_source: 'business_issuance',
        } as CreateCardDto,
        { roles: ['CUSTOMER'] },
      )

      expect(res.success).toBe(true)
      expect(vouchersRepo.findOne).toHaveBeenCalledWith({
        where: { assignedToUserId: 'u1', businessId: 'biz-1' },
      })
    })

    it('rejects business_issuance with a business_id but no issued entitlement, offer, or campaign', async () => {
      businessesService.findOne.mockResolvedValue({ id: 'biz-1', status: 'active' })
      const emptyRepo = { findOne: jest.fn().mockResolvedValue(null), find: jest.fn().mockResolvedValue([]) }
      ;(cardsRepo as any).manager = { getRepository: jest.fn(() => emptyRepo) }

      await expect(
        service.create(
          'u1',
          {
            type: CardType.CONSUMER_VCARD,
            audience: 'CONSUMER' as any,
            business_id: 'biz-1',
            acquisition_source: 'business_issuance',
          } as CreateCardDto,
          { roles: ['CUSTOMER'] },
        ),
      ).rejects.toThrow(ForbiddenException)

      expect(cardsRepo.save).not.toHaveBeenCalled()
    })

    it('matches card sections by cardId + schemaId + face', async () => {
      cardsRepo.findOne!.mockResolvedValue(makeCard({ id: 'card-1', ownerId: 'u1', type: CardType.BUSINESS_CARD }))
      sectionsRepo.findOne!.mockResolvedValue(null)
      sectionsRepo.create!.mockImplementation((v: unknown) => v)
      sectionsRepo.save!.mockImplementation((v: any) => Promise.resolve({ id: 'sec-new', ...v }))

      await service.upsertSections('card-1', 'u1', [
        { schema_id: 'profile', face: 'back', name: 'Back Profile', content: { values: {} } } as never,
      ])

      expect(sectionsRepo.findOne).toHaveBeenCalledWith({
        where: { cardId: 'card-1', schemaId: 'profile', face: 'back' },
      })
    })

    it('omits owner.email and strips protected section content on public resolved card when passcode enabled', async () => {
      cardsRepo.findOne!.mockResolvedValue(
        makeCard({
          status: 'active',
          owner: { id: 'u1', firstName: 'Jane', lastName: 'Doe', email: 'secret@example.com' } as any,
          access: makeAccess({ isEnabled: true, protectedSectionIds: ['wallet'] }),
          sections: [
            { id: 's1', cardId: 'card-1', schemaId: 'info', face: 'front', name: 'Info', locked: false, enabled: true, sortOrder: 0, content: { values: { bio: 'Public' } } } as any,
            { id: 's2', cardId: 'card-1', schemaId: 'wallet', face: 'front', name: 'Wallet', locked: false, enabled: true, sortOrder: 1, content: { values: { secret: 'PIN-ONLY' } } } as any,
          ],
        }),
      )

      const res = await service.findResolvedBySlug('my-card')
      const data = res.data as any

      expect(data.owner.email).toBeUndefined()
      expect(data.is_passcode_protected).toBe(true)
      const infoSec = data.sections.find((s: any) => s.schema_id === 'info')
      const walletSec = data.sections.find((s: any) => s.schema_id === 'wallet')
      expect(infoSec.content).toEqual({ values: { bio: 'Public' } })
      expect(walletSec.content).toEqual({})
      expect(walletSec.protected).toBe(true)
    })

    it('exposes the owner membership level on the public resolved card', async () => {
      cardsRepo.findOne!.mockResolvedValue(
        makeCard({
          status: 'active',
          ownerId: 'u1',
          owner: { id: 'u1', firstName: 'Jane', lastName: 'Doe', email: 'secret@example.com', mcomMembershipLevel: null } as any,
        }),
      )
      membershipsRepo.findOne!.mockResolvedValue({ status: 'active', tier: { name: 'Bronze' } } as any)

      const res = await service.findResolvedBySlug('my-card')
      expect((res.data as any).membership_level).toBe('Bronze')
    })

    it('resolves personalisation tokens in a business card returned to its owner', async () => {
      cardsRepo.findOne!.mockResolvedValue(
        makeCard({
          id: 'card-1',
          ownerId: 'u1',
          status: 'active',
          type: CardType.BUSINESS_CARD,
          name: 'Gold Business Card',
          owner: {
            id: 'u1',
            firstName: 'Grace',
            lastName: 'Hopper',
            email: 'grace@example.com',
            jobTitle: 'Founder',
            companyName: 'Compiler Co',
            mcomMembershipTier: 'Gold',
          } as any,
          business: {
            id: 'biz-1',
            name: 'Compiler Co',
            slug: 'compiler-co',
            email: 'hello@compiler.example',
            phone: '+15550100',
            website: 'https://compiler.example',
            category: { name: 'Technology' },
            locations: [{ address: '1 Debug Lane', city: 'London', country: 'UK' }],
          } as any,
          customization: makeCustomization({ logo: 'https://cdn.example.com/logo.png' }),
          sections: [
            {
              id: 's1', cardId: 'card-1', schemaId: 'branding', face: 'front', name: 'Branding', locked: false, enabled: true, sortOrder: 0,
              content: { values: { logo: '{logo}', brandName: '{businessName}', tagline: '{designation}' }, items: {}, blocks: [] },
            } as any,
            {
              id: 's2', cardId: 'card-1', schemaId: 'memberPhoto', face: 'front', name: 'Member Identity', locked: false, enabled: true, sortOrder: 1,
              content: { values: { photo: '{profilePhoto}', memberName: '{firstName} {lastName}', membershipLabel: '{membership}' }, items: {}, blocks: [] },
            } as any,
          ],
        }),
      )

      const res = await service.findResolvedOne('card-1', { id: 'u1' })
      const data = res.data as any

      expect(data.sections[0].content.values).toEqual({
        logo: 'https://cdn.example.com/logo.png',
        brandName: 'Compiler Co',
        tagline: 'Founder',
      })
      expect(data.sections[1].content.values).toEqual({
        photo: 'https://cdn.example.com/logo.png',
        memberName: 'Grace Hopper',
        membershipLabel: 'Gold',
      })
    })

    it('resolves personalisation tokens in a consumer card on the public link', async () => {
      cardsRepo.findOne!.mockResolvedValue(
        makeCard({
          id: 'card-1',
          ownerId: 'u1',
          status: 'active',
          type: CardType.CONSUMER_STORE_CARD,
          slug: 'ada-card',
          name: 'Gold Member Card',
          owner: {
            id: 'u1',
            firstName: 'Ada',
            lastName: 'Lovelace',
            email: 'ada@example.com',
            phone: '+15550111',
            mcomMembershipTier: 'Gold',
          } as any,
          business: {
            id: 'biz-1',
            name: 'Analytical Engines',
            slug: 'analytical-engines',
            email: 'hello@engines.example',
            phone: '+15550222',
            website: 'engines.example',
            category: { name: 'Technology' },
            locations: [{ address: '12 St James Square', city: 'London', country: 'UK' }],
          } as any,
          profile: makeProfile({
            displayName: 'Ada Lovelace',
            avatar: 'https://cdn.example.com/ada.png',
          }) as any,
          customization: makeCustomization({ logo: 'https://cdn.example.com/engines-logo.png' }),
          sections: [
            {
              id: 's1', cardId: 'card-1', schemaId: 'branding', face: 'front', name: 'Branding', locked: false, enabled: true, sortOrder: 0,
              content: { values: { logo: '{businessLogo}', brandName: '{business_name}', tagline: '{sector}' }, items: {}, blocks: [] },
            } as any,
            {
              id: 's2', cardId: 'card-1', schemaId: 'memberPhoto', face: 'front', name: 'Member Identity', locked: false, enabled: true, sortOrder: 1,
              content: { values: { photo: '{photo}', memberName: '{fullName}', membershipLabel: '{membershipLevel}' }, items: {}, blocks: [] },
            } as any,
            {
              id: 's3', cardId: 'card-1', schemaId: 'contactInfo', face: 'back', name: 'Contact Info', locked: false, enabled: true, sortOrder: 2,
              content: { values: {}, items: { rows: [{ type: 'Email', label: 'Email', value: '{email}' }, { type: 'Phone', label: 'Phone', value: '{phone}' }] }, blocks: [] },
            } as any,
          ],
        }),
      )

      const res = await service.findResolvedBySlug('ada-card')
      const data = res.data as any
      const bySchema = Object.fromEntries(data.sections.map((section: any) => [section.schema_id, section.content]))

      expect(bySchema.branding.values).toEqual({
        logo: 'https://cdn.example.com/engines-logo.png',
        brandName: 'Analytical Engines',
        tagline: 'Technology',
      })
      expect(bySchema.memberPhoto.values).toEqual({
        photo: 'https://cdn.example.com/ada.png',
        memberName: 'Ada Lovelace',
        membershipLabel: 'Gold',
      })
      expect(bySchema.contactInfo.items.rows).toEqual([
        { type: 'Email', label: 'Email', value: 'ada@example.com' },
        { type: 'Phone', label: 'Phone', value: '+15550111' },
      ])
    })

    it('verifies passcode on unlockPublicCard and rejects wrong passcode', async () => {
      const hash = await bcrypt.hash('123456', 4)
      cardsRepo.findOne!.mockResolvedValue(
        makeCard({
          status: 'active',
          access: makeAccess({ isEnabled: true, passwordHash: hash }),
          sections: [
            { id: 's2', cardId: 'card-1', schemaId: 'wallet', face: 'front', name: 'Wallet', locked: false, enabled: true, sortOrder: 0, content: { values: { secret: 'UNLOCKED' } } } as any,
          ],
        }),
      )

      await expect(service.unlockPublicCard('my-card', '000000')).rejects.toThrow(UnauthorizedException)

      const ok = await service.unlockPublicCard('my-card', '123456')
      expect((ok.data as any).unlocked).toBe(true)
      expect((ok.data as any).unlock_token).toBeTruthy()
      expect((ok.data as any).sections[0].content).toEqual({ values: { secret: 'UNLOCKED' } })
    })
  })
})
