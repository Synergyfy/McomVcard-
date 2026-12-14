import { ForbiddenException, BadRequestException } from '@nestjs/common'
import { CardsService } from './cards.service'
import { CardType, CardAudience, CardProduct } from './entities/card.entity'
import { CapabilitiesService } from '../capabilities/capabilities.service'
import { McomPackagesService } from '../mcom/packages/mcom-packages.service'

describe('Blueprint Parity Regression Probes (Gate 2 Shard 2)', () => {
  describe('1. Consumer Acquisition Bypass on POST /api/cards', () => {
    it('should reject CUSTOMER creating CONSUMER_VCARD with an unverified/fabricated campaign acquisition_reference_id', async () => {
      const createdCard = { id: 'card-forged', slug: 'forged', type: CardType.CONSUMER_VCARD, status: 'active' }
      const cardsRepo: any = {
        findOne: jest.fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(createdCard),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn((v) => v),
        save: jest.fn(async (v) => ({ id: 'card-forged', ...v })),
      }
      const noopRepo: any = {
        findOne: jest.fn().mockResolvedValue(null),
        find: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        createQueryBuilder: jest.fn(() => ({
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          orderBy: jest.fn().mockReturnThis(),
          getOne: jest.fn().mockResolvedValue(null),
        })),
      }
      const businessesService: any = {
        findOne: jest.fn().mockResolvedValue({ id: 'biz-public-1', status: 'active' }),
        findOwned: jest.fn(),
      }
      const capabilities: any = {
        assertQuota: jest.fn().mockResolvedValue(undefined),
      }

      const service = new CardsService(
        cardsRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        noopRepo,
        businessesService,
        capabilities,
      )

      await expect(
        service.create(
          'customer-1',
          {
            type: CardType.CONSUMER_VCARD,
            card_product: CardProduct.VCARD,
            audience: CardAudience.CONSUMER,
            acquisition_source: 'campaign',
            acquisition_reference_id: '11111111-1111-4111-8111-111111111111',
          },
          { roles: ['CUSTOMER'] },
        ),
      ).rejects.toThrow(ForbiddenException)
    })
  })

  describe('2. Configurable Memberships vs Hardcoded PLAN_LIMIT_MATRIX', () => {
    it('should resolve custom MembershipTier permissionsJson instead of falling back to hardcoded PLAN_LIMIT_MATRIX Bronze limits', async () => {
      const customTier = {
        id: 'tier-emerald',
        name: 'Emerald Custom',
        familyCardLimit: 7,
        friendCardLimit: 4,
        eCardAllowed: true,
        maxECards: 9,
        eCardMaxValue: 300,
        permissionsJson: {
          maxVCards: 75,
          maxBusinessCards: 150,
          maxFriendsFamily: 11,
        },
      }
      const membershipsRepo: any = {
        findOne: jest.fn().mockResolvedValue({
          id: 'mem-1',
          userId: 'user-1',
          status: 'active',
          startedAt: new Date('2026-01-01'),
          expiresAt: new Date('2099-01-01'),
          tier: customTier,
        }),
      }
      const emptyRepo: any = {
        find: jest.fn().mockResolvedValue([]),
        findOne: jest.fn().mockResolvedValue(null),
      }

      const capabilitiesService = new CapabilitiesService(
        emptyRepo,
        emptyRepo,
        emptyRepo,
        membershipsRepo,
        emptyRepo,
        emptyRepo,
      )

      const resolved = await capabilitiesService.resolveForUser('user-1')
      expect(resolved.allowed).toBe(true)
      expect(resolved.quotas.maxVCards).toBe(75)
    })
  })

  describe('3. Consumer Plan Purchase Guard in McomPackagesService', () => {
    it('should reject initiating a purchase against a consumer-audience plan', async () => {
      const plansService: any = {
        findOne: jest.fn().mockResolvedValue({
          id: 'plan-consumer-1',
          name: 'Consumer Tier',
          level: 'Gold',
          audience: 'consumer',
          status: 'active',
          isPurchasableByConsumer: false,
          features: [],
          variants: [
            { key: 'standard', name: 'Standard', durationDays: 90, price: 29, description: '', features: null, rules: null, configuration: null, isActive: true },
          ],
        }),
      }
      const usersService: any = {
        findById: jest.fn().mockResolvedValue({ id: 'u1', mcomUserId: 'mcom-1' }),
      }
      const noop: any = {}
      const config: any = { get: jest.fn().mockReturnValue('http://localhost:3010') }

      const packagesService = new McomPackagesService(
        config,
        plansService,
        noop,
        usersService,
        {
          enabled: true,
          idempotencyKey: jest.fn().mockReturnValue('idem-key-1'),
          createCharge: jest.fn().mockResolvedValue({
            charge: { id: 'chg-1', status: 'pending', reference: 'vcards:plan:plan-consumer-1:standard' },
          }),
        } as any,
        noop,
      )

      await expect(
        packagesService.initiate('u1', {
          externalPlanId: 'plan-consumer-1',
          variant: 'standard',
          provider: 'wallet',
          idempotencyKey: 'idem-1',
        }),
      ).rejects.toThrow(BadRequestException)
    })
  })
})
