import { BadRequestException, ServiceUnavailableException } from '@nestjs/common'
import { DashboardAccessService } from './dashboard-access.service'
import { DashboardAccessControl } from './entities/dashboard-access-control.entity'
import { DashboardAccessState } from './entities/dashboard-access-state.entity'

function makeHarness() {
  const control = {
    id: 1,
    version: 4,
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedBy: null,
    updatedByName: null,
    updatedByEmail: null,
  }
  const stateRows = [
    { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: false },
  ]
  const manager = {
    getRepository: (entity: any) => {
      if (entity === DashboardAccessControl) {
        return { findOne: jest.fn().mockResolvedValue(control), find: jest.fn().mockResolvedValue([control]) }
      }
      return { find: jest.fn().mockResolvedValue(stateRows) }
    },
  }
  let transactionImpl: any = async (_isolation: string, cb: any) => cb(manager)
  const dataSource: any = {
    options: { type: 'postgres' },
    transaction: jest.fn((...args: any[]) => transactionImpl(...args)),
  }
  const configValues: Record<string, unknown> = {
    DASHBOARD_ACCESS_CACHE_TTL_MS: 30_000,
    DASHBOARD_ACCESS_LISTEN_ENABLED: 'false',
  }
  const config: any = { get: jest.fn((key: string) => configValues[key]) }
  const stateRepo: any = { find: jest.fn().mockResolvedValue(stateRows) }
  const auditRepo: any = { findAndCount: jest.fn().mockResolvedValue([[], 0]) }
  const controlRepo: any = { findOne: jest.fn().mockResolvedValue(control) }
  const service = new DashboardAccessService(dataSource, config, controlRepo, stateRepo, auditRepo)
  return {
    service,
    dataSource,
    configValues,
    setTransaction: (fn: any) => {
      transactionImpl = fn
    },
    control,
    stateRows,
  }
}

describe('DashboardAccessService cache and validation', () => {
  it('coalesces concurrent cache misses and loads in REPEATABLE READ', async () => {
    const harness = makeHarness()
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    harness.setTransaction(async (_isolation, cb) => {
      await gate
      return cb({
        getRepository: (entity: any) => {
          if (entity === DashboardAccessControl) return { findOne: jest.fn().mockResolvedValue(harness.control) }
          return { find: jest.fn().mockResolvedValue(harness.stateRows) }
        },
      })
    })

    const first = harness.service.getSnapshotOrFail()
    const second = harness.service.getSnapshotOrFail()
    expect(harness.dataSource.transaction).toHaveBeenCalledTimes(1)
    expect(harness.dataSource.transaction.mock.calls[0][0]).toBe('REPEATABLE READ')
    release()
    const [a, b] = await Promise.all([first, second])
    expect(a.version).toBe(4)
    expect(a.states.business.pages['business.wallet']).toBe(false)
    expect(b).toBe(a)

    // Served from cache while within TTL.
    await harness.service.getSnapshotOrFail()
    expect(harness.dataSource.transaction).toHaveBeenCalledTimes(1)
  })

  it('invalidates the local cache immediately and respects TTL fallback', async () => {
    const harness = makeHarness()
    await harness.service.getSnapshotOrFail()
    expect(harness.dataSource.transaction).toHaveBeenCalledTimes(1)
    harness.service.invalidateLocalCache()
    await harness.service.getSnapshotOrFail()
    expect(harness.dataSource.transaction).toHaveBeenCalledTimes(2)

    // TTL=0 forces a reload on every call (bounded fallback in serverless mode).
    harness.configValues.DASHBOARD_ACCESS_CACHE_TTL_MS = 0
    await harness.service.getSnapshotOrFail()
    await harness.service.getSnapshotOrFail()
    expect(harness.dataSource.transaction).toHaveBeenCalledTimes(4)
  })

  it('fails closed with 503 and never caches errors', async () => {
    const harness = makeHarness()
    let shouldFail = true
    harness.setTransaction(async (_isolation, cb) => {
      if (shouldFail) throw new Error('database unavailable')
      return cb({
        getRepository: (entity: any) => {
          if (entity === DashboardAccessControl) return { findOne: jest.fn().mockResolvedValue(harness.control) }
          return { find: jest.fn().mockResolvedValue(harness.stateRows) }
        },
      })
    })
    await expect(harness.service.getSnapshotOrFail()).rejects.toBeInstanceOf(ServiceUnavailableException)
    shouldFail = false
    const snapshot = await harness.service.getSnapshotOrFail()
    expect(snapshot.version).toBe(4)
    expect(harness.dataSource.transaction).toHaveBeenCalledTimes(2)
  })

  it('rejects invalid preview changes with typed error codes before querying', async () => {
    const harness = makeHarness()
    await expect(
      harness.service.previewChanges([
        { surface: 'business', entityType: 'page', entityKey: 'business.dashboard', enabled: false },
      ]),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        error: 'CORE_LOCKED',
        details: expect.objectContaining({ pageKey: 'business.dashboard' }),
      }),
    })
    await expect(
      harness.service.previewChanges([
        { surface: 'customer', entityType: 'page', entityKey: 'business.membership', enabled: false },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException)
    expect(harness.dataSource.transaction).not.toHaveBeenCalled()
  })

  it('derives the member audience from server-side roles and rejects unsupported roles', async () => {
    const harness = makeHarness()
    const business = await harness.service.getMemberSnapshot({ id: 'u1', email: 'b@example.com', roles: ['BUSINESS_OWNER'] })
    expect(business.surface).toBe('business')
    expect(business.states.pages['business.wallet']).toBe(false)
    const customer = await harness.service.getMemberSnapshot({ id: 'u2', email: 'c@example.com', roles: ['CUSTOMER', 'USER'] })
    expect(customer.surface).toBe('customer')
    await expect(
      harness.service.getMemberSnapshot({ id: 'u3', email: 'a@example.com', roles: ['ADMIN'] }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ error: 'AUDIENCE_UNSUPPORTED' }),
    })
  })
})
