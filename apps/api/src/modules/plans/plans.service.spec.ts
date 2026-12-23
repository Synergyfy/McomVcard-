import { BadRequestException, NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { PlansService } from './plans.service'
import { Plan } from './entities/plan.entity'
import { SettingsService } from '../settings/settings.service'
import { PLAN_ORDER_SETTING_KEY } from './plans.service'

function makePlan(overrides: Partial<Plan> & { standardPrice?: number } = {}): Plan {
  const { standardPrice = 0, ...rest } = overrides
  return {
    id: 'plan-id',
    level: null,
    audience: 'business',
    name: 'Plan',
    tagline: '',
    popular: false,
    sortOrder: 0,
    displayOrder: 0,
    features: [],
    rules: [],
    tiers: null,
    variants: {
      standard: { key: 'standard', name: 'Standard', durationDays: 90, price: standardPrice, description: '', features: null, rules: null, configuration: null, stripePriceId: null, paypalPlanId: null, isActive: true },
      pro: { key: 'pro', name: 'Pro', durationDays: 180, price: standardPrice * 2, description: '', features: null, rules: null, configuration: null, stripePriceId: null, paypalPlanId: null, isActive: true },
      pro_plus: { key: 'pro_plus', name: 'Pro+', durationDays: 365, price: standardPrice * 4, description: '', features: null, rules: null, configuration: null, stripePriceId: null, paypalPlanId: null, isActive: true },
    },
    sections: null,
    annualDiscount: null,
    currency: 'GBP',
    status: 'active',
    type: 'STANDARD',
    seasonId: null,
    configuration: null,
    isDefault: false,
    isPurchasableByConsumer: false,
    audienceRules: {},
    stripeMonthlyPriceId: null,
    stripeQuarterlyPriceId: null,
    stripeAnnualPriceId: null,
    paypalMonthlyPlanId: null,
    paypalQuarterlyPlanId: null,
    paypalAnnualPlanId: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...rest,
  } as Plan
}

describe('PlansService audience filtering', () => {
  let service: PlansService
  let planRepository: { find: jest.Mock; findOne: jest.Mock; create: jest.Mock; save: jest.Mock }
  let settingsService: { get: jest.Mock; set: jest.Mock }

  beforeEach(async () => {
    planRepository = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn((value) => Promise.resolve(value)),
    }
    settingsService = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
    }

    const module = await Test.createTestingModule({
      providers: [
        PlansService,
        { provide: getRepositoryToken(Plan), useValue: planRepository },
        { provide: SettingsService, useValue: settingsService },
      ],
    }).compile()

    service = module.get(PlansService)
  })

  it('returns every audience when no filter is supplied', async () => {
    await service.findAll()

    expect(planRepository.find).toHaveBeenCalledWith({
      where: {},
      order: { audience: 'ASC', sortOrder: 'ASC', createdAt: 'ASC' },
    })
  })

  it('narrows the query to the requested audience', async () => {
    await service.findAll('consumer')

    expect(planRepository.find).toHaveBeenCalledWith({
      where: { audience: 'consumer' },
      order: { audience: 'ASC', sortOrder: 'ASC', createdAt: 'ASC' },
    })
  })

  it('rejects an unknown audience when creating a plan', async () => {
    await expect(
      service.create({ name: 'Rogue plan', audience: 'admin' } as never),
    ).rejects.toBeInstanceOf(BadRequestException)

    expect(planRepository.findOne).not.toHaveBeenCalled()
    expect(planRepository.save).not.toHaveBeenCalled()
  })

  it('rejects a duplicate plan name before persisting', async () => {
    planRepository.findOne.mockResolvedValue({ id: 'plan-1', name: 'Business Growth' })

    await expect(
      service.create({ name: 'Business Growth', audience: 'business' } as never),
    ).rejects.toThrow('Plan with name "Business Growth" already exists')
  })

  it('looks up a plan by level and audience together', async () => {
    await expect(service.findByLevelAndAudience('gold', 'consumer')).rejects.toBeInstanceOf(
      NotFoundException,
    )

    expect(planRepository.findOne).toHaveBeenCalledWith({
      where: { level: 'gold', audience: 'consumer' },
      order: { sortOrder: 'ASC' },
    })
  })

  it('orders plans by Standard variant price ascending', async () => {
    settingsService.get.mockResolvedValue('price_asc')
    planRepository.find.mockResolvedValue([
      makePlan({ id: 'p-high', name: 'High', standardPrice: 950 }),
      makePlan({ id: 'p-free', name: 'Free', standardPrice: 0 }),
      makePlan({ id: 'p-mid', name: 'Mid', standardPrice: 500 }),
    ])

    const result = await service.findAll('business')
    expect(result.map((plan) => plan.name)).toEqual(['Free', 'Mid', 'High'])
  })

  it('orders plans by created date newest first', async () => {
    settingsService.get.mockResolvedValue('created_at')
    planRepository.find.mockResolvedValue([
      makePlan({ id: 'p-old', name: 'Old', createdAt: new Date('2026-01-01T00:00:00.000Z') }),
      makePlan({ id: 'p-new', name: 'New', createdAt: new Date('2026-12-01T00:00:00.000Z') }),
      makePlan({ id: 'p-mid', name: 'Mid', createdAt: new Date('2026-06-01T00:00:00.000Z') }),
    ])

    const result = await service.findAll('business')
    expect(result.map((plan) => plan.name)).toEqual(['New', 'Mid', 'Old'])
  })

  it('orders plans by updated date most recently updated first', async () => {
    settingsService.get.mockResolvedValue('updated_at')
    planRepository.find.mockResolvedValue([
      makePlan({ id: 'p-old', name: 'Old', updatedAt: new Date('2026-01-01T00:00:00.000Z') }),
      makePlan({ id: 'p-new', name: 'New', updatedAt: new Date('2026-12-01T00:00:00.000Z') }),
      makePlan({ id: 'p-mid', name: 'Mid', updatedAt: new Date('2026-06-01T00:00:00.000Z') }),
    ])

    const result = await service.findAll('business')
    expect(result.map((plan) => plan.name)).toEqual(['New', 'Mid', 'Old'])
  })

  it('orders plans by custom sortOrder', async () => {
    settingsService.get.mockResolvedValue('custom')
    planRepository.find.mockResolvedValue([
      makePlan({ id: 'p-b', name: 'Second', sortOrder: 1 }),
      makePlan({ id: 'p-c', name: 'Third', sortOrder: 2 }),
      makePlan({ id: 'p-a', name: 'First', sortOrder: 0 }),
    ])

    const result = await service.findAll('business')
    expect(result.map((plan) => plan.name)).toEqual(['First', 'Second', 'Third'])
  })

  it('persists custom plan order and switches mode to custom', async () => {
    const p1 = makePlan({ id: 'p1', name: 'One' })
    const p2 = makePlan({ id: 'p2', name: 'Two' })
    const p3 = makePlan({ id: 'p3', name: 'Three' })
    planRepository.find.mockResolvedValue([p1, p2, p3])

    await service.reorder(['p3', 'p1', 'p2'])

    expect(planRepository.save).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'p3', sortOrder: 0, displayOrder: 0 }),
      expect.objectContaining({ id: 'p1', sortOrder: 1, displayOrder: 1 }),
      expect.objectContaining({ id: 'p2', sortOrder: 2, displayOrder: 2 }),
    ])
    expect(settingsService.set).toHaveBeenCalledWith(PLAN_ORDER_SETTING_KEY, 'custom', 'plans')
  })
})
