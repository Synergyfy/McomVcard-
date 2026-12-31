import { BadRequestException, NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { PlansService } from './plans.service'
import { Plan } from './entities/plan.entity'

describe('PlansService audience filtering', () => {
  let service: PlansService
  let planRepository: { find: jest.Mock; findOne: jest.Mock; create: jest.Mock; save: jest.Mock }

  beforeEach(async () => {
    planRepository = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn((value) => Promise.resolve(value)),
    }

    const module = await Test.createTestingModule({
      providers: [
        PlansService,
        { provide: getRepositoryToken(Plan), useValue: planRepository },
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
})
