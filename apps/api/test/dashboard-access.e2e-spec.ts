import request from 'supertest'
import { INestApplication, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import {
  DASHBOARD_AUDIENCES,
  DASHBOARD_CATALOG_VERSION,
  flattenCatalogPages,
  getDashboardCatalog,
  getEntityEnabled,
} from '@mcom/dashboard-access-catalog'
import { AppModule } from '../src/app.module'
import { AllExceptionsFilter } from '../src/lib/common/filters/http-exception.filter'
import { TransformInterceptor } from '../src/lib/common/interceptors/transform.interceptor'

describe('Dashboard navigation access control (e2e)', () => {
  let app: INestApplication
  let adminToken = ''
  let ownerToken = ''
  let customerToken = ''
  let currentVersion = 1
  let originalStates: any = null
  let originalVersion = 1
  let auditTotalBefore = 0

  const api = () => request(app.getHttpServer())

  function adminGet() {
    return api().get('/api/admin/dashboard-access').set('Authorization', `Bearer ${adminToken}`)
  }

  function adminSave(changes: any[], expectedVersion = currentVersion, catalogVersion = DASHBOARD_CATALOG_VERSION) {
    return api()
      .put('/api/admin/dashboard-access')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ expectedVersion, catalogVersion, changes })
  }

  function allChanges(states: any, enabledForMissing = false): Array<{
    surface: 'business' | 'customer'
    entityType: 'section' | 'page'
    entityKey: string
    enabled: boolean
  }> {
    const changes: any[] = []
    for (const surface of DASHBOARD_AUDIENCES) {
      const catalog = getDashboardCatalog(surface)
      for (const section of catalog.sections) {
        const value = getEntityEnabled(states?.[surface], 'section', section.key)
        changes.push({ surface, entityType: 'section', entityKey: section.key, enabled: value })
      }
      for (const entry of flattenCatalogPages(catalog)) {
        const value = getEntityEnabled(states?.[surface], 'page', entry.page.key)
        changes.push({ surface, entityType: 'page', entityKey: entry.page.key, enabled: value })
      }
    }
    return changes
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication({ rawBody: true })
    app.setGlobalPrefix('api')
    app.useGlobalFilters(new AllExceptionsFilter())
    app.useGlobalInterceptors(new TransformInterceptor())
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    )
    await app.init()

    const adminLogin = await api()
      .post('/api/admin/auth/login')
      .send({ email: 'admin@centralhubsolution.com', password: 'AdminPass2026!' })
    adminToken = adminLogin.body.data.token
    const ownerLogin = await api().post('/api/login').send({ email: 'owner@example.com', password: 'owner123' })
    ownerToken = ownerLogin.body.data.token
    const customerLogin = await api().post('/api/login').send({ email: 'user@example.com', password: 'user123' })
    customerToken = customerLogin.body.data.token

    const snapshot = await adminGet()
    originalStates = JSON.parse(JSON.stringify(snapshot.body.data.states))
    originalVersion = snapshot.body.data.version
    currentVersion = originalVersion
    // Start these tests from the all-enabled default so assertions are explicit.
    const reset = await adminSave(allChanges(originalStates, true).filter((change) => change.enabled === false).map((change) => ({ ...change, enabled: true })))
    if (reset.status === 200) currentVersion = reset.body.data.version

    const audit = await api()
      .get('/api/admin/dashboard-access/audit?page=1&limit=1')
      .set('Authorization', `Bearer ${adminToken}`)
    auditTotalBefore = audit.body.data.total
  })

  afterAll(async () => {
    if (app && adminToken && originalStates) {
      try {
        const latest = await api().get('/api/admin/dashboard-access').set('Authorization', `Bearer ${adminToken}`)
        if (latest.status === 200) {
          const desired = allChanges(originalStates)
          const changes = desired.filter((change) => {
            const current = latest.body.data.states[change.surface]
            const key = change.entityKey
            const currentValue =
              change.entityType === 'section'
                ? getEntityEnabled(current, 'section', key)
                : getEntityEnabled(current, 'page', key)
            return currentValue !== change.enabled
          })
          if (changes.length > 0) {
            await api()
              .put('/api/admin/dashboard-access')
              .set('Authorization', `Bearer ${adminToken}`)
              .send({
                expectedVersion: latest.body.data.version,
                catalogVersion: DASHBOARD_CATALOG_VERSION,
                changes,
              })
          }
        }
      } catch {
        // best-effort cleanup
      }
    }
    if (app) await app.close()
  })

  it('protects admin endpoints with ADMIN role checks', async () => {
    await api().get('/api/admin/dashboard-access').expect(401)
    await api().get('/api/admin/dashboard-access').set('Authorization', `Bearer ${ownerToken}`).expect(403)
    await api().get('/api/admin/dashboard-access').set('Authorization', `Bearer ${customerToken}`).expect(403)
    const res = await adminGet().expect(200)
    expect(res.body.data).toMatchObject({
      version: expect.any(Number),
      catalogVersion: DASHBOARD_CATALOG_VERSION,
      states: {
        business: { sections: expect.any(Object), pages: expect.any(Object) },
        customer: { sections: expect.any(Object), pages: expect.any(Object) },
      },
    })
  })

  it('returns audience snapshots derived from server-side roles and rejects unsupported roles', async () => {
    const business = await api().get('/api/dashboard-access/me').set('Authorization', `Bearer ${ownerToken}`).expect(200)
    expect(business.body.data).toMatchObject({
      surface: 'business',
      version: expect.any(Number),
      catalogVersion: DASHBOARD_CATALOG_VERSION,
      states: { sections: expect.any(Object), pages: expect.any(Object) },
    })

    const customer = await api().get('/api/dashboard-access/me').set('Authorization', `Bearer ${customerToken}`).expect(200)
    expect(customer.body.data.surface).toBe('customer')

    const admin = await api().get('/api/dashboard-access/me').set('Authorization', `Bearer ${adminToken}`).expect(403)
    expect(admin.body.error).toBe('AUDIENCE_UNSUPPORTED')

    // A plain USER role cannot obtain an audience snapshot.
    const email = `dashboard-access-user-${Date.now()}@e2e.example.com`
    const register = await api().post('/api/register').send({
      email,
      password: 'Test1234!',
      firstName: 'Plain',
      lastName: 'User',
    })
    const plainToken = register.body.data.token
    const plain = await api().get('/api/dashboard-access/me').set('Authorization', `Bearer ${plainToken}`).expect(403)
    expect(plain.body.error).toBe('AUDIENCE_UNSUPPORTED')
  })

  it('validates preview changes with typed errors and returns deduplicated effective impact', async () => {
    const core = await api()
      .post('/api/admin/dashboard-access/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ changes: [{ surface: 'business', entityType: 'page', entityKey: 'business.dashboard', enabled: false }] })
      .expect(400)
    expect(core.body.error).toBe('CORE_LOCKED')
    expect(core.body.code).toBe('CORE_LOCKED')
    expect(core.body.details.pageKey).toBe('business.dashboard')

    const surfaceMismatch = await api()
      .post('/api/admin/dashboard-access/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ changes: [{ surface: 'customer', entityType: 'page', entityKey: 'business.membership', enabled: false }] })
      .expect(400)
    expect(surfaceMismatch.body.error).toBe('SURFACE_MISMATCH')
    expect(surfaceMismatch.body.details.expectedSurface).toBe('business')

    const unknown = await api()
      .post('/api/admin/dashboard-access/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ changes: [{ surface: 'business', entityType: 'page', entityKey: 'business.nope', enabled: false }] })
      .expect(400)
    expect(unknown.body.error).toBe('UNKNOWN_ACCESS_KEY')

    const duplicate = await api()
      .post('/api/admin/dashboard-access/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        changes: [
          { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: false },
          { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: true },
        ],
      })
      .expect(400)
    expect(duplicate.body.error).toBe('DUPLICATE_CHANGE')

    const preview = await api()
      .post('/api/admin/dashboard-access/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        changes: [
          { surface: 'business', entityType: 'section', entityKey: 'business.cards', enabled: false },
          { surface: 'business', entityType: 'page', entityKey: 'business.vcards', enabled: false },
        ],
      })
      .expect(200)
    expect(preview.body.data.valid).toBe(true)
    expect(preview.body.data.impact.business.newlyHidden.length).toBeGreaterThan(0)
    const keys = preview.body.data.impact.business.newlyHidden.map((item: any) => item.pageKey)
    expect(new Set(keys).size).toBe(keys.length)
    expect(preview.body.data.impact.customer.hasVisibleChange).toBe(false)

    // Preview never mutates.
    const after = await adminGet().expect(200)
    expect(after.body.data.version).toBe(currentVersion)
  })

  it('rejects invalid changes atomically without partial writes', async () => {
    const res = await adminSave([
      { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: false },
      { surface: 'business', entityType: 'page', entityKey: 'business.does-not-exist', enabled: false },
    ]).expect(400)
    expect(res.body.error).toBe('UNKNOWN_ACCESS_KEY')
    const snapshot = await adminGet().expect(200)
    expect(snapshot.body.data.version).toBe(currentVersion)
    expect(getEntityEnabled(snapshot.body.data.states.business, 'page', 'business.wallet')).toBe(true)
  })

  it('saves both audiences atomically, audits the change, and is a no-op when nothing actually changes', async () => {
    const beforeAudit = await api()
      .get('/api/admin/dashboard-access/audit?page=1&limit=1')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
    const totalBefore = beforeAudit.body.data.total

    const changes = [
      { surface: 'business', entityType: 'page', entityKey: 'business.ecards', enabled: false },
      { surface: 'customer', entityType: 'page', entityKey: 'customer.rewards', enabled: false },
      { surface: 'customer', entityType: 'section', entityKey: 'customer.family', enabled: false },
    ]
    const saved = await adminSave(changes).expect(200)
    expect(saved.body.data.changed).toBe(true)
    expect(saved.body.data.version).toBe(currentVersion + 1)
    expect(saved.body.data.rawChanges).toHaveLength(3)
    expect(saved.body.data.auditId).toBeTruthy()
    expect(saved.body.data.impact.customer.newlyHidden.map((item: any) => item.pageKey)).toEqual(
      expect.arrayContaining(['customer.rewards', 'customer.family']),
    )
    currentVersion = saved.body.data.version

    const snapshot = await adminGet().expect(200)
    expect(snapshot.body.data.version).toBe(currentVersion)
    expect(getEntityEnabled(snapshot.body.data.states.business, 'page', 'business.ecards')).toBe(false)
    expect(getEntityEnabled(snapshot.body.data.states.customer, 'page', 'customer.rewards')).toBe(false)
    expect(getEntityEnabled(snapshot.body.data.states.customer, 'section', 'customer.family')).toBe(false)
    expect(snapshot.body.data.updatedBy.email).toBe('admin@centralhubsolution.com')
    expect(snapshot.body.data.updatedBy.name).toBeTruthy()

    const audit = await api()
      .get('/api/admin/dashboard-access/audit?page=1&limit=5')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
    expect(audit.body.data.total).toBe(totalBefore + 1)
    expect(audit.body.data.items[0]).toMatchObject({
      version: currentVersion,
      actorEmail: 'admin@centralhubsolution.com',
      catalogVersion: DASHBOARD_CATALOG_VERSION,
    })
    expect(audit.body.data.items[0].rawChanges).toHaveLength(3)
    expect(audit.body.data.items[0].effectiveSummary).toMatchObject({
      totals: { newlyHidden: expect.any(Number), newlyAvailable: 0 },
    })

    const noop = await adminSave(changes).expect(200)
    expect(noop.body.data.changed).toBe(false)
    expect(noop.body.data.version).toBe(currentVersion)
    expect(noop.body.data.auditId).toBeNull()
    const auditAfterNoop = await api()
      .get('/api/admin/dashboard-access/audit?page=1&limit=1')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
    expect(auditAfterNoop.body.data.total).toBe(audit.body.data.total)
  })

  it('rejects optimistic concurrency conflicts and catalog mismatches without partial writes', async () => {
    const conflict = await adminSave(
      [{ surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: false }],
      currentVersion - 1,
    ).expect(409)
    expect(conflict.body.error).toBe('VERSION_CONFLICT')
    expect(conflict.body.code).toBe('VERSION_CONFLICT')
    expect(conflict.body.details.currentVersion).toBe(currentVersion)
    const snapshot = await adminGet().expect(200)
    expect(snapshot.body.data.version).toBe(currentVersion)
    expect(getEntityEnabled(snapshot.body.data.states.business, 'page', 'business.wallet')).toBe(true)

    const catalog = await adminSave(
      [{ surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: false }],
      currentVersion,
      'dashboard-catalog-v1-stale',
    ).expect(409)
    expect(catalog.body.error).toBe('CATALOG_VERSION_MISMATCH')
    const snapshot2 = await adminGet().expect(200)
    expect(snapshot2.body.data.version).toBe(currentVersion)
  })

  it('enforces page-owned APIs with typed 403 + details.pageKey while leaving shared/cross-audience/admin APIs available', async () => {
    // Business-only key disabled for business; customer uses the same shared /ecards endpoint
    // but business.ecards is absent from the customer catalog so the page gate is skipped.
    const ownerBlocked = await api().get('/api/ecards').set('Authorization', `Bearer ${ownerToken}`).expect(403)
    expect(ownerBlocked.body).toMatchObject({
      success: false,
      error: 'DASHBOARD_PAGE_DISABLED',
      code: 'DASHBOARD_PAGE_DISABLED',
      details: { pageKey: 'business.ecards' },
    })
    expect(ownerBlocked.body.message).toContain('currently unavailable')

    await api().get('/api/ecards').set('Authorization', `Bearer ${customerToken}`).expect(200)

    const customerBlocked = await api()
      .get('/api/consumer/rewards')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403)
    expect(customerBlocked.body).toMatchObject({
      error: 'DASHBOARD_PAGE_DISABLED',
      details: { pageKey: 'customer.rewards' },
    })

    // Role guard runs BEFORE the navigation guard: a business owner on a customer-only
    // route gets the normal permission error, not DASHBOARD_PAGE_DISABLED.
    const wrongRole = await api().get('/api/consumer/rewards').set('Authorization', `Bearer ${ownerToken}`).expect(403)
    expect(wrongRole.body.error).not.toBe('DASHBOARD_PAGE_DISABLED')

    // Unauthenticated requests still fail with 401 before the navigation guard.
    await api().get('/api/consumer/rewards').expect(401)

    // Shared/public/account/admin endpoints remain functional.
    await api().get('/api/users/me').set('Authorization', `Bearer ${ownerToken}`).expect(200)
    await api().get('/api/consumer/profile').set('Authorization', `Bearer ${customerToken}`).expect(200)
    await api().get('/api/dashboard-access/me').set('Authorization', `Bearer ${ownerToken}`).expect(200)
    await api().get('/api/admin/dashboard-access').set('Authorization', `Bearer ${adminToken}`).expect(200)

    // Section inherited disable blocks a child page API too.
    const familyInvites = await api()
      .get('/api/consumer/family-invitations')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403)
    expect(familyInvites.body.details).toEqual({ pageKey: 'customer.family' })
  })

  it('primes/invalidates the local cache immediately on save (enable restores access without waiting for TTL)', async () => {
    const reenable = [
      { surface: 'business', entityType: 'page', entityKey: 'business.ecards', enabled: true },
      { surface: 'customer', entityType: 'page', entityKey: 'customer.rewards', enabled: true },
      { surface: 'customer', entityType: 'section', entityKey: 'customer.family', enabled: true },
    ]
    const saved = await adminSave(reenable).expect(200)
    expect(saved.body.data.changed).toBe(true)
    currentVersion = saved.body.data.version

    await api().get('/api/ecards').set('Authorization', `Bearer ${ownerToken}`).expect(200)
    await api().get('/api/consumer/rewards').set('Authorization', `Bearer ${customerToken}`).expect(200)
    await api().get('/api/consumer/family-invitations').set('Authorization', `Bearer ${customerToken}`).expect(200)
  })

  it('rejects core pages/sections and supports preview token isolation', async () => {
    const corePage = await adminSave([
      { surface: 'business', entityType: 'page', entityKey: 'business.dashboard', enabled: false },
    ]).expect(400)
    expect(corePage.body.error).toBe('CORE_LOCKED')
    expect(corePage.body.details.pageKey).toBe('business.dashboard')

    const coreSection = await adminSave([
      { surface: 'business', entityType: 'section', entityKey: 'business.overview', enabled: false },
    ]).expect(400)
    expect(coreSection.body.error).toBe('SECTION_NOT_GATEABLE')
    expect(coreSection.body.details.sectionKey).toBe('business.overview')

    const minted = await api()
      .post('/api/admin/dashboard-access/preview-token')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ surface: 'business' })
      .expect(200)
    const previewToken = minted.body.data.token
    expect(minted.body.data.expiresIn).toBeGreaterThanOrEqual(30)
    expect(minted.body.data.previewPath).toBe('/preview/dashboard-access')

    const verified = await api()
      .post('/api/dashboard-access/preview/verify')
      .send({ token: previewToken })
      .expect(200)
    expect(verified.body.data.valid).toBe(true)

    // Normal auth token is rejected by the preview verifier.
    const normalAsPreview = await api()
      .post('/api/dashboard-access/preview/verify')
      .send({ token: adminToken })
      .expect(401)
    expect(normalAsPreview.body.error).toBe('INVALID_PREVIEW_TOKEN')

    // Preview token cannot authenticate normal member or admin APIs.
    await api().get('/api/users/me').set('Authorization', `Bearer ${previewToken}`).expect(401)
    await api().get('/api/admin/dashboard-access').set('Authorization', `Bearer ${previewToken}`).expect(401)

    // Non-admin cannot mint preview tokens.
    await api()
      .post('/api/admin/dashboard-access/preview-token')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({})
      .expect(403)
  })

  it('paginates audit logs and validates query DTO bounds', async () => {
    const page = await api()
      .get('/api/admin/dashboard-access/audit?page=1&limit=2')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
    expect(page.body.data.items.length).toBeLessThanOrEqual(2)
    expect(page.body.data.page).toBe(1)
    expect(page.body.data.limit).toBe(2)
    expect(page.body.data.total).toBeGreaterThanOrEqual(auditTotalBefore + 1)
    await api()
      .get('/api/admin/dashboard-access/audit?page=0&limit=500')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400)
  })
})
