import { ConflictException, ForbiddenException } from '@nestjs/common'
import { BusinessConsumerDistributionService } from './business-consumer-distribution.service'

function repo<T = any>() {
  return {
    findOne: jest.fn(),
    find: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn((value) => value),
    save: jest.fn((value) => Promise.resolve({ id: 'issuance-1', ...value })),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  }
}

describe('BusinessConsumerDistributionService', () => {
  const business = { id: 'biz-1', ownerId: 'owner-1', name: 'Bloom Studio', status: 'active' }
  const template = { id: 'tpl-1', name: 'Consumer Card', status: 'published', isConsumer: true }
  let businessesRepo: ReturnType<typeof repo>
  let issuancesRepo: ReturnType<typeof repo>
  let cardsRepo: ReturnType<typeof repo>
  let templatesRepo: ReturnType<typeof repo>
  let usersRepo: ReturnType<typeof repo>
  let membershipsRepo: ReturnType<typeof repo>
  let activityRepo: ReturnType<typeof repo>
  let mail: { sendMail: jest.Mock }
  let capabilities: { resolveForUser: jest.Mock }
  let service: BusinessConsumerDistributionService

  beforeEach(() => {
    businessesRepo = repo()
    issuancesRepo = repo()
    cardsRepo = repo()
    templatesRepo = repo()
    usersRepo = repo()
    membershipsRepo = repo()
    activityRepo = repo()
    mail = { sendMail: jest.fn().mockResolvedValue(undefined) }
    capabilities = { resolveForUser: jest.fn().mockResolvedValue({ quotas: { maxConsumerCardsIssued: 5 } }) }

    businessesRepo.findOne.mockResolvedValue(business)
    templatesRepo.findOne.mockResolvedValue(template)
    activityRepo.save.mockImplementation((value) => Promise.resolve(value))

    service = new BusinessConsumerDistributionService(
      businessesRepo as any,
      issuancesRepo as any,
      cardsRepo as any,
      templatesRepo as any,
      usersRepo as any,
      membershipsRepo as any,
      activityRepo as any,
      capabilities as any,
      mail as any,
    )
  })

  it('creates a pending invitation and emails the claim link', async () => {
    issuancesRepo.findOne.mockResolvedValue(null)

    const result = await service.issue('owner-1', 'biz-1', {
      email: 'Customer@Example.com',
      template_id: 'tpl-1',
    })

    expect(result.email).toBe('customer@example.com')
    expect(result.status).toBe('pending')
    expect(result.claim_url).toContain('/claim-card/')
    expect(mail.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'customer@example.com' }),
    )
    expect(activityRepo.save).toHaveBeenCalled()
  })

  it('rejects a duplicate pending invitation for the same email', async () => {
    issuancesRepo.findOne.mockResolvedValue({ id: 'existing' })

    await expect(
      service.issue('owner-1', 'biz-1', { email: 'customer@example.com', template_id: 'tpl-1' }),
    ).rejects.toBeInstanceOf(ConflictException)
  })

  it('enforces the plan consumer-card quota including pending invitations', async () => {
    issuancesRepo.findOne.mockResolvedValue(null)
    capabilities.resolveForUser.mockResolvedValue({ quotas: { maxConsumerCardsIssued: 1 } })
    cardsRepo.count.mockResolvedValue(1)

    await expect(
      service.issue('owner-1', 'biz-1', { email: 'customer@example.com', template_id: 'tpl-1' }),
    ).rejects.toBeInstanceOf(ForbiddenException)
  })

  it('revokes a pending invitation', async () => {
    const pending = {
      id: 'issuance-1',
      businessId: 'biz-1',
      email: 'customer@example.com',
      status: 'pending',
      token: 'token-1',
      expiresAt: new Date(Date.now() + 60_000),
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    issuancesRepo.findOne.mockResolvedValue(pending)

    const result = await service.revoke('owner-1', 'biz-1', 'issuance-1')
    expect(result.status).toBe('revoked')
  })
})
