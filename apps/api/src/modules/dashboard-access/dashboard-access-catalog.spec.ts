import {
  DASHBOARD_AUDIENCES,
  DASHBOARD_CATALOG_VERSION,
  applyAccessChanges,
  applyAccessChangesBySurface,
  buildNavigationTree,
  computeCatalogVersion,
  computeEffectiveImpact,
  computeRawDiff,
  computeRawDiffBySurface,
  findPageDefinition,
  flattenCatalogPages,
  getDashboardCatalog,
  isSectionGateable,
  missingStatesBySurface,
  resolveAudienceFromRoles,
  resolveEffectiveDecision,
  resolveRoute,
  sectionContainsCore,
  validateAccessChanges,
  type DashboardAccessStateMap,
  type DashboardStatesBySurface,
} from '@mcom/dashboard-access-catalog'

function visibleLabels(audience: 'business' | 'customer', states?: DashboardAccessStateMap): string[] {
  return buildNavigationTree(audience, states ?? { sections: {}, pages: {} }).flatMap((section) =>
    section.pages.map((page) => page.label),
  )
}

describe('dashboard-access catalog', () => {
  it('defines the exact canonical primary labels per audience', () => {
    expect(visibleLabels('business')).toEqual([
      'Dashboard',
      'My VCard',
      'My Card',
      'Appointments',
      'My Wallet',
      'Plans',
      'Notices & Updates',
      'Settings',
    ])
    expect(visibleLabels('customer')).toEqual([
      'Dashboard',
      'My VCard',
      'Family & Friends',
      'My Wallet',
      'My Appointments',
      'Notices & Updates',
      'Settings',
    ])
  })

  it('keeps business-only plan/subscription pages out of the customer catalog', () => {
    expect(getDashboardCatalog('customer').sections.some((section) => section.key === 'business.billing')).toBe(false)
    expect(findPageDefinition('customer', 'business.membership')).toBeNull()
    expect(findPageDefinition('customer', 'business.membership.confirmation')).toBeNull()
    expect(resolveRoute('customer', '/b/membership')).toBeNull()
    expect(resolveRoute('customer', '/b/plans')).toBeNull()
    expect(resolveRoute('customer', '/user/vcards')).toBeNull()
    // Business plan/subscription pages exist for business.
    expect(findPageDefinition('business', 'business.membership')?.page.label).toBe('Plans')
    expect(resolveRoute('business', '/b/plans')?.page.key).toBe('business.membership')
    expect(resolveRoute('business', '/b/membership/plans')?.page.key).toBe('business.membership')
  })

  it('keeps shared routes such as /profile present for both audiences as core pages', () => {
    for (const audience of DASHBOARD_AUDIENCES) {
      const match = resolveRoute(audience, '/profile')
      expect(match?.page.core).toBe(true)
      expect(match?.page.hiddenInNav).toBe(true)
    }
  })

  it('keeps disabled pages and sections in navigation with allowed:false and omits hiddenInNav pages', () => {
    const tree = buildNavigationTree('business', {
      sections: { 'business.billing': false },
      pages: { 'business.notifications': false, 'business.wallet': false },
    })
    const sections = Object.fromEntries(tree.map((section) => [section.key, section]))
    expect(sections['business.billing'].allowed).toBe(false)
    const wallet = sections['business.billing'].pages.find((page) => page.key === 'business.wallet')
    expect(wallet).toBeDefined()
    expect(wallet?.allowed).toBe(false)
    expect(wallet?.decision.blockedBy).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ entityType: 'section', entityKey: 'business.billing', reason: 'section-disabled' }),
        expect.objectContaining({ entityType: 'page', entityKey: 'business.wallet', reason: 'page-disabled' }),
      ]),
    )
    const notifications = sections['business.account'].pages.find((page) => page.key === 'business.notifications')
    expect(notifications?.allowed).toBe(false)
    // hiddenInNav internal pages are the only omitted entries
    const allNavKeys = tree.flatMap((section) => section.pages.map((page) => page.key))
    expect(allNavKeys).not.toContain('business.reports')
    expect(allNavKeys).not.toContain('business.profile')
    expect(resolveRoute('business', '/b/reports')?.page.hiddenInNav).toBe(true)
    // Sections whose pages are all hidden render empty in nav but remain in catalog/admin.
    expect(sections['business.rewards'].pages).toHaveLength(0)
  })

  it('keeps core pages always allowed even if a state row says false', () => {
    const decision = resolveEffectiveDecision('business', { sections: {}, pages: { 'business.dashboard': false } }, 'business.dashboard')
    expect(decision?.allowed).toBe(true)
    expect(decision?.core).toBe(true)
    expect(sectionContainsCore(getDashboardCatalog('business').sections.find((s) => s.key === 'business.overview')!)).toBe(true)
    expect(isSectionGateable('business', 'business.overview')).toBe(false)
    expect(isSectionGateable('business', 'business.cards')).toBe(true)
  })

  it('requires section + ancestor + own gates and preserves child settings when a section restores', () => {
    const before = missingStatesBySurface().business
    const sectionOff = applyAccessChanges(before, [
      { surface: 'business', entityType: 'section', entityKey: 'business.customers', enabled: false },
    ])
    const appointments = resolveEffectiveDecision('business', sectionOff, 'business.appointments')
    expect(appointments?.allowed).toBe(false)
    expect(appointments?.blockedBy).toEqual([
      expect.objectContaining({ entityType: 'section', entityKey: 'business.customers', reason: 'section-disabled' }),
    ])
    expect(appointments?.inherited).toBe(true)

    const parentOff = applyAccessChanges(before, [
      { surface: 'business', entityType: 'page', entityKey: 'business.vcards', enabled: false },
    ])
    const child = resolveEffectiveDecision('business', parentOff, 'business.vcards.edit')
    expect(child?.allowed).toBe(false)
    expect(child?.blockedBy).toEqual([
      expect.objectContaining({ entityType: 'page', entityKey: 'business.vcards', reason: 'ancestor-disabled' }),
    ])
    expect(child?.directEnabled).toBe(true)

    // Section off does not erase individual child states.
    const withChildOff = applyAccessChanges(before, [
      { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: false },
      { surface: 'business', entityType: 'section', entityKey: 'business.billing', enabled: false },
    ])
    expect(withChildOff.pages['business.wallet']).toBe(false)
    const restoredSection = applyAccessChanges(withChildOff, [
      { surface: 'business', entityType: 'section', entityKey: 'business.billing', enabled: true },
    ])
    expect(restoredSection.pages['business.wallet']).toBe(false)
    expect(resolveEffectiveDecision('business', restoredSection, 'business.wallet')?.allowed).toBe(false)
    // Sibling page did not have an individual off switch and restores.
    expect(resolveEffectiveDecision('business', restoredSection, 'business.membership')?.allowed).toBe(true)
  })

  it('resolves trailing slashes, query/hash, aliases, static-before-dynamic and dynamic params', () => {
    expect(resolveRoute('business', '/b/vcards/')?.page.key).toBe('business.vcards')
    expect(resolveRoute('business', '/b/vcards/123/edit/?centre=share#section')?.page.key).toBe('business.vcards.edit')
    expect(resolveRoute('business', '/b/vcards/123/edit/?centre=share#section')?.params).toEqual({ id: '123' })
    expect(resolveRoute('business', '/b/cards/abc')?.page.key).toBe('business.cards.detail')
    expect(resolveRoute('business', '/b/membership/payment')?.page.key).toBe('business.membership')
    expect(resolveRoute('business', '/b/plans')?.page.key).toBe('business.membership')
    expect(resolveRoute('business', '/b/plans/confirmation')?.page.key).toBe('business.membership.confirmation')
    expect(resolveRoute('business', '/user/vcards')?.page.key).toBe('business.vcards')
    expect(resolveRoute('business', '/user/cards/9/edit')?.page.key).toBe('business.cards')
    expect(resolveRoute('business', '/dashboard')?.page.key).toBe('business.dashboard')
    expect(resolveRoute('customer', '/c/cards/')?.page.key).toBe('customer.vcard')
    expect(resolveRoute('customer', '/c/card-designs')?.page.key).toBe('customer.vcard')
    expect(resolveRoute('customer', '/c/vcard-templates/55/edit?tab=design')?.page.key).toBe('customer.vcard.template-editor')
    expect(resolveRoute('customer', '/c/cards/55/edit')?.page.key).toBe('customer.vcard.card-editor')
    expect(resolveRoute('customer', '/c/family/abc')?.page.key).toBe('customer.family.member')
    expect(resolveRoute('customer', '/c/family')).toMatchObject({ page: { key: 'customer.family' } })
    expect(resolveRoute('customer', '/c/not-a-dashboard-route')).toBeNull()
    expect(resolveRoute('business', '/b/not-a-route')).toBeNull()
  })

  it('validates changes and returns typed errors with key details', () => {
    const corePage = validateAccessChanges([
      { surface: 'business', entityType: 'page', entityKey: 'business.dashboard', enabled: false },
    ])
    expect(corePage.valid).toBe(false)
    expect(corePage.errors[0]).toMatchObject({
      code: 'CORE_LOCKED',
      details: expect.objectContaining({ pageKey: 'business.dashboard' }),
    })

    const coreSection = validateAccessChanges([
      { surface: 'business', entityType: 'section', entityKey: 'business.overview', enabled: false },
    ])
    expect(coreSection.errors[0].code).toBe('SECTION_NOT_GATEABLE')

    const mismatch = validateAccessChanges([
      { surface: 'customer', entityType: 'page', entityKey: 'business.membership', enabled: false },
    ])
    expect(mismatch.errors[0]).toMatchObject({
      code: 'SURFACE_MISMATCH',
      details: expect.objectContaining({ expectedSurface: 'business', entityKey: 'business.membership' }),
    })

    const unknown = validateAccessChanges([
      { surface: 'customer', entityType: 'page', entityKey: 'customer.nope', enabled: false },
    ])
    expect(unknown.errors[0].code).toBe('UNKNOWN_ACCESS_KEY')

    const duplicate = validateAccessChanges([
      { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: false },
      { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: true },
    ])
    expect(duplicate.errors.some((error) => error.code === 'DUPLICATE_CHANGE')).toBe(true)

    const valid = validateAccessChanges([
      { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: false },
      { surface: 'customer', entityType: 'section', entityKey: 'customer.family', enabled: false },
    ])
    expect(valid.valid).toBe(true)
  })

  it('computes raw diffs ignoring stale/removed keys and treats default-enabled no-ops as empty', () => {
    const before = {
      sections: { 'removed.section': false },
      pages: { 'removed.page': false },
    }
    const after = applyAccessChanges(before, [
      { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: false },
      { surface: 'business', entityType: 'page', entityKey: 'business.vcards', enabled: true }, // already missing => true
    ])
    const diff = computeRawDiff('business', before, after)
    expect(diff).toEqual([
      {
        surface: 'business',
        entityType: 'page',
        entityKey: 'business.wallet',
        enabled: false,
        previousEnabled: true,
      },
    ])
  })

  it('deduplicates effective impact and distinguishes inherited from direct changes', () => {
    const before = missingStatesBySurface().business
    const sectionOff = applyAccessChanges(before, [
      { surface: 'business', entityType: 'section', entityKey: 'business.cards', enabled: false },
      { surface: 'business', entityType: 'page', entityKey: 'business.vcards', enabled: false },
    ])
    const diff = computeRawDiff('business', before, sectionOff)
    const impact = computeEffectiveImpact('business', before, sectionOff, diff)
    const hiddenKeys = impact.newlyHidden.map((item) => item.pageKey)
    expect(new Set(hiddenKeys).size).toBe(hiddenKeys.length)
    expect(hiddenKeys).toEqual(
      expect.arrayContaining([
        'business.vcards',
        'business.vcards.detail',
        'business.cards',
        'business.qr',
        'business.ecards',
      ]),
    )
    const vcards = impact.newlyHidden.find((item) => item.pageKey === 'business.vcards')
    expect(vcards?.direct).toBe(true)
    const cards = impact.newlyHidden.find((item) => item.pageKey === 'business.cards')
    expect(cards?.inherited).toBe(true)
    expect(cards?.direct).toBe(false)

    // Turning a child off while its parent is already off is a raw diff but no visible change.
    const parentOff = applyAccessChanges(before, [
      { surface: 'business', entityType: 'page', entityKey: 'business.vcards', enabled: false },
    ])
    const childOff = applyAccessChanges(parentOff, [
      { surface: 'business', entityType: 'page', entityKey: 'business.vcards.edit', enabled: false },
    ])
    const childDiff = computeRawDiff('business', parentOff, childOff)
    expect(childDiff).toHaveLength(1)
    const noVisible = computeEffectiveImpact('business', parentOff, childOff, childDiff)
    expect(noVisible.hasVisibleChange).toBe(false)
    expect(noVisible.newlyHidden).toHaveLength(0)

    // Re-enabling a section restores inherited pages with inherited flag.
    const sectionBackOn = applyAccessChanges(sectionOff, [
      { surface: 'business', entityType: 'section', entityKey: 'business.cards', enabled: true },
    ])
    const restoreDiff = computeRawDiff('business', sectionOff, sectionBackOn)
    const restored = computeEffectiveImpact('business', sectionOff, sectionBackOn, restoreDiff)
    const restoredCard = restored.newlyAvailable.find((item) => item.pageKey === 'business.cards')
    expect(restoredCard).toMatchObject({ direct: false, inherited: true })
    // vcards still has its own off switch, so it remains blocked.
    expect(restored.newlyAvailable.some((item) => item.pageKey === 'business.vcards')).toBe(false)
  })

  it('applies changes atomically across both audiences and diffs both surfaces', () => {
    const before = missingStatesBySurface()
    const after = applyAccessChangesBySurface(before, [
      { surface: 'business', entityType: 'page', entityKey: 'business.wallet', enabled: false },
      { surface: 'customer', entityType: 'section', entityKey: 'customer.family', enabled: false },
    ])
    expect(after.business.pages['business.wallet']).toBe(false)
    expect(after.customer.sections['customer.family']).toBe(false)
    expect(before.business.pages['business.wallet']).toBeUndefined()
    const diff = computeRawDiffBySurface(before, after)
    expect(diff).toHaveLength(2)
    expect(diff.map((change) => change.surface).sort()).toEqual(['business', 'customer'])
  })

  it('maps roles to audiences exclusively from server-side roles', () => {
    expect(resolveAudienceFromRoles(['BUSINESS_OWNER'])).toMatchObject({ audience: 'business' })
    expect(resolveAudienceFromRoles(['STAFF', 'USER'])).toMatchObject({ audience: 'business' })
    expect(resolveAudienceFromRoles(['CUSTOMER', 'USER'])).toMatchObject({ audience: 'customer' })
    expect(resolveAudienceFromRoles(['USER'])).toMatchObject({ audience: null, reason: 'UNSUPPORTED_ROLE' })
    expect(resolveAudienceFromRoles(['ADMIN'])).toMatchObject({ audience: null, reason: 'UNSUPPORTED_ROLE' })
    expect(resolveAudienceFromRoles(['BUSINESS_OWNER', 'CUSTOMER'])).toMatchObject({
      audience: null,
      reason: 'AMBIGUOUS_ROLE',
    })
  })

  it('derives a stable catalog version hash', () => {
    expect(DASHBOARD_CATALOG_VERSION).toMatch(/^dashboard-catalog-v1-[0-9a-f]{16}$/)
    expect(computeCatalogVersion()).toBe(DASHBOARD_CATALOG_VERSION)
    const changed: Record<'business' | 'customer', any> = {
      business: getDashboardCatalog('business'),
      customer: getDashboardCatalog('customer'),
    }
    expect(computeCatalogVersion(changed)).toBe(DASHBOARD_CATALOG_VERSION)
    changed.business = {
      ...changed.business,
      sections: changed.business.sections.map((section: any) =>
        section.key === 'business.insights'
          ? { ...section, pages: section.pages.filter((page: any) => page.key !== 'business.reports') }
          : section,
      ),
    }
    // custom object is invalid but deterministic stringify changes the hash
    const modified = computeCatalogVersion({ business: changed.business, customer: changed.customer } as DashboardStatesBySurface as any)
    expect(modified).not.toBe(DASHBOARD_CATALOG_VERSION)
  })

  it('has unique keys and patterns within each catalog', () => {
    for (const audience of DASHBOARD_AUDIENCES) {
      const catalog = getDashboardCatalog(audience)
      const sectionKeys = catalog.sections.map((section) => section.key)
      expect(new Set(sectionKeys).size).toBe(sectionKeys.length)
      const pages = flattenCatalogPages(catalog)
      const pageKeys = pages.map((entry) => entry.page.key)
      expect(new Set(pageKeys).size).toBe(pageKeys.length)
      const patterns = pages.flatMap((entry) => entry.page.routePatterns)
      expect(new Set(patterns).size).toBe(patterns.length)
      for (const entry of pages) {
        expect(entry.page.routePatterns.length).toBeGreaterThan(0)
        expect(entry.page.key.startsWith(`${audience}.`)).toBe(true)
      }
      for (const section of catalog.sections) {
        expect(section.key.startsWith(`${audience}.`)).toBe(true)
      }
    }
  })
})
