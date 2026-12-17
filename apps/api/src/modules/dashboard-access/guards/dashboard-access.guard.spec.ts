import { ExecutionContext, ForbiddenException, ServiceUnavailableException } from '@nestjs/common'
import { DashboardAccessGuard } from './dashboard-access.guard'
import { DASHBOARD_PAGE_KEY } from '../decorators/require-dashboard-page.decorator'
import { IS_PUBLIC_KEY } from '../../auth/public.decorator'

function contextFor(user: any): ExecutionContext {
  return {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext
}

function reflectorFor(metadata: Record<string, unknown>) {
  return {
    getAllAndOverride: jest.fn((key: string) => metadata[key]),
  }
}

describe('DashboardAccessGuard', () => {
  const baseSnapshot = {
    version: 3,
    updatedAt: new Date().toISOString(),
    updatedBy: null,
    catalogVersion: 'catalog',
    states: {
      business: { sections: {}, pages: { 'business.wallet': false } },
      customer: { sections: { 'customer.family': false }, pages: {} },
    },
  }

  function setup(metadata: Record<string, unknown>, user: any, service: any = {}) {
    const access = {
      getSnapshotOrFail: jest.fn().mockResolvedValue(baseSnapshot),
      ...service,
    }
    const guard = new DashboardAccessGuard(reflectorFor(metadata) as any, access as any)
    return { guard, access, context: contextFor(user) }
  }

  it('skips routes without page metadata and public routes', async () => {
    const { guard, access, context } = setup({}, { roles: ['BUSINESS_OWNER'] })
    await expect(guard.canActivate(context)).resolves.toBe(true)
    expect(access.getSnapshotOrFail).not.toHaveBeenCalled()

    const publicCase = setup({ [IS_PUBLIC_KEY]: true, [DASHBOARD_PAGE_KEY]: 'business.wallet' }, { roles: ['BUSINESS_OWNER'] })
    await expect(publicCase.guard.canActivate(publicCase.context)).resolves.toBe(true)
    expect(publicCase.access.getSnapshotOrFail).not.toHaveBeenCalled()
  })

  it('allows admin accounts without consulting the snapshot', async () => {
    const { guard, access, context } = setup(
      { [DASHBOARD_PAGE_KEY]: 'business.wallet' },
      { roles: ['ADMIN'] },
    )
    await expect(guard.canActivate(context)).resolves.toBe(true)
    expect(access.getSnapshotOrFail).not.toHaveBeenCalled()
  })

  it('skips page gates for keys that do not exist in the caller audience catalog', async () => {
    // business.ecards is a business-only key; a customer caller must not be blocked by it.
    const { guard, access, context } = setup(
      { [DASHBOARD_PAGE_KEY]: 'business.ecards' },
      { roles: ['CUSTOMER'] },
    )
    await expect(guard.canActivate(context)).resolves.toBe(true)
    expect(access.getSnapshotOrFail).not.toHaveBeenCalled()
  })

  it('allows an enabled page for the caller audience', async () => {
    const { guard, context } = setup(
      { [DASHBOARD_PAGE_KEY]: 'business.cards' },
      { roles: ['BUSINESS_OWNER'] },
    )
    await expect(guard.canActivate(context)).resolves.toBe(true)
  })

  it('denies disabled pages with typed 403 DASHBOARD_PAGE_DISABLED and details.pageKey', async () => {
    const { guard, context } = setup(
      { [DASHBOARD_PAGE_KEY]: 'business.wallet' },
      { roles: ['BUSINESS_OWNER'] },
    )
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      response: expect.objectContaining({
        error: 'DASHBOARD_PAGE_DISABLED',
        code: 'DASHBOARD_PAGE_DISABLED',
        details: { pageKey: 'business.wallet' },
      }),
    })
    try {
      await guard.canActivate(context)
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException)
    }
  })

  it('denies children of disabled sections (inherited access)', async () => {
    const { guard, context } = setup(
      { [DASHBOARD_PAGE_KEY]: 'customer.family' },
      { roles: ['CUSTOMER'] },
    )
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      response: expect.objectContaining({
        error: 'DASHBOARD_PAGE_DISABLED',
        details: { pageKey: 'customer.family' },
      }),
    })
  })

  it('allows core pages even if a malformed state says false', async () => {
    const { guard, context } = setup(
      { [DASHBOARD_PAGE_KEY]: 'business.dashboard' },
      { roles: ['BUSINESS_OWNER'] },
      {
        getSnapshotOrFail: jest.fn().mockResolvedValue({
          ...baseSnapshot,
          states: {
            ...baseSnapshot.states,
            business: { sections: {}, pages: { 'business.dashboard': false } },
          },
        }),
      },
    )
    await expect(guard.canActivate(context)).resolves.toBe(true)
  })

  it('fails closed with 503 when the access snapshot cannot be loaded', async () => {
    const { guard, context } = setup(
      { [DASHBOARD_PAGE_KEY]: 'business.cards' },
      { roles: ['BUSINESS_OWNER'] },
      { getSnapshotOrFail: jest.fn().mockRejectedValue(new Error('db down')) },
    )
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ServiceUnavailableException)
  })
})
