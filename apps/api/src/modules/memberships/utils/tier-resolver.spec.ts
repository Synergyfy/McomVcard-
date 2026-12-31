import { parseTierIdentity, normalizeVariant, findTierByIdentity, findDefaultTier, isMembershipActive } from './tier-resolver'

describe('tier-resolver', () => {
  it('normalizes variant labels and display names', () => {
    expect(normalizeVariant('Pro+')).toBe('pro_plus')
    expect(normalizeVariant('pro_plus')).toBe('pro_plus')
    expect(normalizeVariant('Pro')).toBe('pro')
    expect(normalizeVariant('Standard')).toBe('standard')
  })

  it('combines Central level and tier hints', () => {
    expect(parseTierIdentity('Gold', 'Pro')).toEqual({ groupKey: 'gold', variant: 'pro' })
    expect(parseTierIdentity('Bronze Pro+')).toEqual({ groupKey: 'bronze', variant: 'pro_plus' })
    expect(parseTierIdentity('Silver')).toEqual({ groupKey: 'silver', variant: 'standard' })
  })

  it('looks up the explicit group/variant before a name match', async () => {
    const tier = { id: 'tier-1', name: 'Gold Pro', groupKey: 'gold', variant: 'pro' }
    const repo = {
      findOne: jest.fn().mockResolvedValue(tier),
      createQueryBuilder: jest.fn(),
    } as any

    const found = await findTierByIdentity(repo, 'Gold', 'Pro')
    expect(found).toBe(tier)
    expect(repo.findOne).toHaveBeenCalledWith({ where: { groupKey: 'gold', variant: 'pro' } })
    expect(repo.createQueryBuilder).not.toHaveBeenCalled()
  })

  it('falls back to the group Standard tier when a variant is missing', async () => {
    const standard = { id: 'tier-standard', name: 'Gold', groupKey: 'gold', variant: 'standard' }
    const repo = {
      findOne: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(standard),
      createQueryBuilder: jest.fn(),
    } as any

    const found = await findTierByIdentity(repo, 'Gold', 'Pro')
    expect(found).toBe(standard)
    expect(repo.findOne).toHaveBeenNthCalledWith(2, {
      where: { groupKey: 'gold', variant: 'standard' },
    })
  })

  it('falls back to the persisted name when no variant match exists', async () => {
    const tier = { id: 'tier-1', name: 'Legacy Gold', groupKey: null, variant: 'standard' }
    const repo = {
      findOne: jest.fn().mockResolvedValue(null),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(tier),
      })),
    } as any

    const found = await findTierByIdentity(repo, 'Legacy Gold')
    expect(found).toBe(tier)
  })

  it('treats only active, unexpired memberships as entitlements', () => {
    expect(isMembershipActive({ status: 'active', expiresAt: null })).toBe(true)
    expect(isMembershipActive({ status: 'active', expiresAt: new Date(Date.now() + 60_000) })).toBe(true)
    expect(isMembershipActive({ status: 'active', expiresAt: new Date(Date.now() - 60_000) })).toBe(false)
    expect(isMembershipActive({ status: 'expired', expiresAt: null })).toBe(false)
    expect(isMembershipActive(null)).toBe(false)
  })

  it('resolves the Admin-defined entry tier for consumers without a membership', async () => {
    const bronze = { id: 'tier-bronze', name: 'Bronze', displayOrder: 0 }
    const repo = { findOne: jest.fn().mockResolvedValue(bronze) } as any

    const found = await findDefaultTier(repo)
    expect(found).toBe(bronze)
    expect(repo.findOne).toHaveBeenCalledWith({
      where: { isActive: true },
      order: { displayOrder: 'ASC', sortOrder: 'ASC', createdAt: 'ASC' },
    })
  })
})
