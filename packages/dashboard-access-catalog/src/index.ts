/**
 * Shared dashboard navigation access catalog (single source of truth).
 *
 * Used by:
 *  - the NestJS API (snapshots, validation, guard, preview token)
 *  - the React user runtime (navigation, route gate, denied UX)
 *  - the React admin editor and isolated preview
 *
 * This package is deliberately dependency-light and side-effect free so it can
 * run in Node, browsers and tests alike.
 */

export const DASHBOARD_AUDIENCES = ['business', 'customer'] as const
export type DashboardAudience = (typeof DASHBOARD_AUDIENCES)[number]

export const ACCESS_ENTITY_TYPES = ['section', 'page'] as const
export type AccessEntityType = (typeof ACCESS_ENTITY_TYPES)[number]

export type AccessErrorCode =
  | 'UNKNOWN_ACCESS_KEY'
  | 'SURFACE_MISMATCH'
  | 'CORE_LOCKED'
  | 'SECTION_NOT_GATEABLE'
  | 'DUPLICATE_CHANGE'
  | 'INVALID_ENTITY_TYPE'
  | 'INVALID_SURFACE'

export interface DashboardPageNav {
  sidebar?: boolean
  bottom?: boolean
  more?: boolean
  drawer?: boolean
}

export interface DashboardPageView {
  key: string
  label: string
  /** Query-string values that select this view of the same page pathname. */
  query?: Record<string, string>
}

export interface DashboardPageDefinition {
  key: string
  label: string
  description?: string
  icon: string
  /** Primary navigation href. Omitted for internal/parameter-only pages. */
  href?: string
  /** Every pathname pattern owned by this page (includes aliases/redirects). */
  routePatterns: string[]
  core?: boolean
  hiddenInNav?: boolean
  nav?: DashboardPageNav
  views?: DashboardPageView[]
  children?: DashboardPageDefinition[]
}

export interface DashboardSectionDefinition {
  key: string
  label: string
  description?: string
  icon?: string
  pages: DashboardPageDefinition[]
}

export interface DashboardCatalog {
  audience: DashboardAudience
  surface: DashboardAudience
  label: string
  sections: DashboardSectionDefinition[]
}

export interface DashboardAccessStateMap {
  sections: Record<string, boolean>
  pages: Record<string, boolean>
}

export type DashboardStatesBySurface = Record<DashboardAudience, DashboardAccessStateMap>

export interface AccessChange {
  surface: DashboardAudience
  entityType: AccessEntityType
  entityKey: string
  enabled: boolean
}

export interface NormalizedAccessChange extends AccessChange {
  previousEnabled: boolean
}

export interface ValidationError {
  code: AccessErrorCode
  message: string
  details: Record<string, unknown>
}

export interface ValidationResult {
  valid: boolean
  errors: ValidationError[]
}

export interface EffectiveDecision {
  allowed: boolean
  pageKey: string
  sectionKey: string
  core: boolean
  /** The page's own switch (missing row => true). Core pages are always true. */
  directEnabled: boolean
  /** The owning section's switch (sections containing core pages are always true). */
  sectionEnabled: boolean
  /** True only when every gated ancestor page switch is enabled. */
  ancestorEnabled: boolean
  /** Every gate that currently blocks this page. */
  blockedBy: Array<{
    entityType: AccessEntityType
    entityKey: string
    reason: 'page-disabled' | 'section-disabled' | 'ancestor-disabled'
  }>
  /** True when the page is blocked by a section/ancestor rather than its own switch. */
  inherited: boolean
  ancestors: string[]
}

export interface ResolvedNavPage {
  key: string
  label: string
  icon: string
  href: string
  allowed: boolean
  core: boolean
  hiddenInNav: boolean
  nav: DashboardPageNav
  decision: EffectiveDecision
  views?: DashboardPageView[]
  children: ResolvedNavPage[]
}

export interface ResolvedNavSection {
  key: string
  label: string
  icon?: string
  allowed: boolean
  core: boolean
  pages: ResolvedNavPage[]
}

export interface ImpactItem {
  pageKey: string
  pageLabel: string
  sectionKey: string
  /** True when the page's own switch changed in this change set. */
  direct: boolean
  /** True when the change comes from a section or ancestor page switch. */
  inherited: boolean
  blockedBy: EffectiveDecision['blockedBy']
}

export interface EffectiveImpact {
  newlyHidden: ImpactItem[]
  newlyAvailable: ImpactItem[]
  hasVisibleChange: boolean
}

export interface CatalogEntryRef {
  audience: DashboardAudience
  section: DashboardSectionDefinition
  page?: DashboardPageDefinition
  ancestors: DashboardPageDefinition[]
  isChild: boolean
}

/* ------------------------------------------------------------------ */
/*  Canonical catalog                                                  */
/* ------------------------------------------------------------------ */

function page(
  key: string,
  label: string,
  icon: string,
  href: string | undefined,
  routePatterns: string[],
  options: Omit<DashboardPageDefinition, 'key' | 'label' | 'icon' | 'href' | 'routePatterns'> = {},
): DashboardPageDefinition {
  return { key, label, icon, ...(href ? { href } : {}), routePatterns, ...options }
}

const primaryNav: DashboardPageNav = { sidebar: true, drawer: true, more: true }

const BUSINESS_CATALOG: DashboardCatalog = {
  audience: 'business',
  surface: 'business',
  label: 'Business',
  sections: [
    {
      key: 'business.overview',
      label: 'Overview',
      description: 'Core business dashboard and account profile. Always available.',
      pages: [
        page('business.dashboard', 'Dashboard', 'home', '/b/dashboard', ['/b/dashboard', '/dashboard'], {
          core: true,
          nav: { ...primaryNav, bottom: true },
          description: 'Business dashboard home. Always available.',
        }),
        page('business.profile', 'Profile', 'user', '/profile', ['/profile'], {
          core: true,
          hiddenInNav: true,
          description: 'Account profile and recovery. Always available.',
        }),
      ],
    },
    {
      key: 'business.cards',
      label: 'Cards & VCards',
      description: 'Business VCards, short cards, QR codes, eCards, catalog and consumer distribution.',
      pages: [
        page('business.vcards', 'My VCard', 'id-card', '/b/vcards', ['/b/vcards', '/user/vcards', '/user/vcards/create', '/user/templates/:id/customize'], {
          nav: { ...primaryNav, bottom: true },
          children: [
            page('business.vcards.detail', 'VCard Details', 'id-card', undefined, ['/b/vcards/:id'], { hiddenInNav: true }),
            page('business.vcards.edit', 'Edit VCard', 'edit', undefined, ['/b/vcards/:id/edit', '/user/vcards/:id/edit'], {
              hiddenInNav: true,
              views: [
                { key: 'share', label: 'Share', query: { centre: 'share' } },
                { key: 'exchange', label: 'Exchange', query: { centre: 'exchange' } },
                { key: 'redeem', label: 'Redeem', query: { centre: 'redeem' } },
              ],
            }),
          ],
        }),
        page('business.cards', 'My Card', 'card', '/b/cards', ['/b/cards', '/user/cards', '/user/cards/:id/edit'], {
          nav: { ...primaryNav, bottom: true },
          children: [
            page('business.cards.detail', 'Card Details', 'card', undefined, ['/b/cards/:id'], { hiddenInNav: true }),
            page('business.cards.edit', 'Edit Card', 'edit', undefined, ['/b/cards/:id/edit'], { hiddenInNav: true }),
          ],
        }),
        page('business.qr', 'Dynamic QR', 'qr', '/b/qr', ['/b/qr'], { hiddenInNav: true }),
        page('business.ecards', 'eCards', 'ticket', '/b/ecards', ['/b/ecards'], { hiddenInNav: true }),
        page('business.catalog', 'Catalog', 'store', '/b/catalog', ['/b/catalog'], { hiddenInNav: true }),
        page('business.distribution', 'Consumer Distribution', 'share', '/b/distribution', ['/b/distribution'], { hiddenInNav: true }),
      ],
    },
    {
      key: 'business.customers',
      label: 'Customers & Appointments',
      description: 'Customer CRM, appointments and Friends & Family.',
      pages: [
        page('business.customers', 'Customers', 'users', '/b/customers', ['/b/customers'], {
          hiddenInNav: true,
          children: [
            page('business.customers.detail', 'Customer Details', 'user', undefined, ['/b/customers/:id'], { hiddenInNav: true }),
          ],
        }),
        page('business.appointments', 'Appointments', 'calendar', '/b/appointments', ['/b/appointments', '/user/appointments'], {
          nav: { ...primaryNav, bottom: true },
        }),
        page('business.family', 'Friends & Family', 'family', '/b/family', ['/b/family'], { hiddenInNav: true }),
      ],
    },
    {
      key: 'business.rewards',
      label: 'Rewards',
      description: 'Rewards balance, issuance, campaigns, coupons, cashback and gift cards.',
      pages: [
        page('business.rewards', 'Rewards', 'gift', '/b/rewards', ['/b/rewards'], {
          hiddenInNav: true,
          children: [
            page('business.rewards.issue', 'Issue Reward', 'gift', undefined, ['/b/rewards/issue'], { hiddenInNav: true }),
            page('business.rewards.campaigns', 'Campaigns', 'rocket', undefined, ['/b/rewards/campaigns'], { hiddenInNav: true }),
            page('business.rewards.coupons', 'Coupons', 'ticket', undefined, ['/b/rewards/coupons'], { hiddenInNav: true }),
            page('business.rewards.cashback', 'Cashback', 'rewards', undefined, ['/b/rewards/cashback'], { hiddenInNav: true }),
            page('business.rewards.gift-cards', 'Gift Cards', 'gift', undefined, ['/b/rewards/gift-cards'], { hiddenInNav: true }),
            page('business.rewards.history', 'Redemption History', 'history', undefined, ['/b/rewards/history'], { hiddenInNav: true }),
            page('business.rewards.issued', 'Issued Rewards', 'history', undefined, ['/b/rewards/issued'], { hiddenInNav: true }),
            page('business.rewards.pending', 'Pending Rewards', 'clock', undefined, ['/b/rewards/pending'], { hiddenInNav: true }),
          ],
        }),
      ],
    },
    {
      key: 'business.billing',
      label: 'Wallet & Membership',
      description: 'Business wallet and plan/subscription management (business-only).',
      pages: [
        page('business.wallet', 'My Wallet', 'wallet', '/b/wallet', ['/b/wallet'], {
          nav: primaryNav,
        }),
        page('business.membership', 'Membership', 'sparkles', '/b/membership', ['/b/membership', '/b/membership/payment', '/user/subscription'], {
          hiddenInNav: true,
          children: [
            page('business.membership.plans', 'Plans & Pricing', 'sparkles', undefined, ['/b/membership/plans'], { hiddenInNav: true }),
            page('business.membership.confirmation', 'Membership Confirmation', 'check', undefined, ['/b/membership/confirmation'], { hiddenInNav: true }),
          ],
        }),
      ],
    },
    {
      key: 'business.insights',
      label: 'Insights & Tools',
      description: 'Analytics, reports, integrations and support.',
      pages: [
        page('business.analytics', 'Analytics', 'chart', '/b/analytics', ['/b/analytics', '/user/analytics'], { hiddenInNav: true }),
        page('business.reports', 'Reports', 'file', '/b/reports', ['/b/reports'], { hiddenInNav: true }),
        page('business.integrations', 'Integrations', 'plug', '/b/integrations', ['/b/integrations'], { hiddenInNav: true }),
        page('business.help', 'Help & Support', 'help', '/b/help', ['/b/help'], { hiddenInNav: true }),
      ],
    },
    {
      key: 'business.account',
      label: 'Account',
      description: 'Business notices and settings.',
      pages: [
        page('business.notifications', 'Notices & Updates', 'bell', '/b/notifications', ['/b/notifications'], {
          nav: primaryNav,
        }),
        page('business.settings', 'Settings', 'settings', '/b/settings', ['/b/settings', '/user/settings'], {
          nav: primaryNav,
        }),
      ],
    },
  ],
}

const CUSTOMER_CATALOG: DashboardCatalog = {
  audience: 'customer',
  surface: 'customer',
  label: 'Customer',
  sections: [
    {
      key: 'customer.home',
      label: 'Home',
      description: 'Core customer dashboard, profile and onboarding. Always available.',
      pages: [
        page('customer.dashboard', 'Dashboard', 'home', '/c/dashboard', ['/c/dashboard'], {
          core: true,
          nav: { ...primaryNav, bottom: true },
          description: 'Customer dashboard home. Always available.',
        }),
        page('customer.profile', 'Profile', 'user', '/profile', ['/profile'], {
          core: true,
          hiddenInNav: true,
          description: 'Account profile and recovery. Always available.',
        }),
        page('customer.setup', 'Consumer Setup', 'sparkles', '/c/setup', ['/c/setup'], {
          core: true,
          hiddenInNav: true,
          description: 'First-time consumer setup. Always available.',
        }),
      ],
    },
    {
      key: 'customer.cards',
      label: 'Cards',
      description: 'Customer VCard and eCards.',
      pages: [
        page('customer.vcard', 'My VCard', 'id-card', '/c/vcard', [
          '/c/vcard',
          '/c/cards',
          '/c/card-designs',
          '/c/vcard-templates',
        ], {
          nav: { ...primaryNav, bottom: true },
          children: [
            page('customer.vcard.card-editor', 'Card Designer', 'edit', undefined, ['/c/cards/:designId/edit'], { hiddenInNav: true }),
            page('customer.vcard.template-editor', 'VCard Editor', 'edit', undefined, ['/c/vcard-templates/:id/edit'], { hiddenInNav: true }),
          ],
        }),
        page('customer.ecards', 'My eCards', 'ticket', '/c/ecards', ['/c/ecards'], { hiddenInNav: true }),
      ],
    },
    {
      key: 'customer.family',
      label: 'Family & Friends',
      description: 'Family and friend subcards.',
      pages: [
        page('customer.family', 'Family & Friends', 'family', '/c/family', ['/c/family'], {
          nav: primaryNav,
          children: [
            page('customer.family.member', 'Family Member', 'user', undefined, ['/c/family/:id'], { hiddenInNav: true }),
          ],
        }),
      ],
    },
    {
      key: 'customer.wallet',
      label: 'Wallet & Rewards',
      description: 'Wallet, reward history and referrals.',
      pages: [
        page('customer.wallet', 'My Wallet', 'wallet', '/c/wallet', ['/c/wallet'], {
          nav: { ...primaryNav, bottom: true },
        }),
        page('customer.rewards', 'Rewards', 'rewards', '/c/rewards', ['/c/rewards'], { hiddenInNav: true }),
        page('customer.referrals', 'Referrals', 'share', '/c/referrals', ['/c/referrals'], { hiddenInNav: true }),
      ],
    },
    {
      key: 'customer.activity',
      label: 'Activity',
      description: 'Appointments, notices, activity timeline and wishlist.',
      pages: [
        page('customer.bookings', 'My Appointments', 'calendar', '/c/bookings', ['/c/bookings'], {
          nav: { ...primaryNav, bottom: true },
        }),
        page('customer.notifications', 'Notices & Updates', 'bell', '/c/notifications', ['/c/notifications'], {
          nav: primaryNav,
        }),
        page('customer.activity', 'Activity', 'activity', '/c/activity', ['/c/activity'], { hiddenInNav: true }),
        page('customer.wishlist', 'Wishlist', 'heart', '/c/wishlist', ['/c/wishlist'], { hiddenInNav: true }),
      ],
    },
    {
      key: 'customer.account',
      label: 'Account',
      description: 'Membership, settings, progress and actions.',
      pages: [
        page('customer.settings', 'Settings', 'settings', '/c/settings', ['/c/settings'], {
          nav: primaryNav,
        }),
        page('customer.membership', 'Membership', 'sparkles', '/c/membership', ['/c/membership'], { hiddenInNav: true }),
        page('customer.progress', 'Progress', 'chart', '/c/progress', ['/c/progress'], { hiddenInNav: true }),
        page('customer.actions', 'Share, Exchange & Redeem', 'share', '/c/actions', ['/c/actions'], { hiddenInNav: true }),
      ],
    },
  ],
}

export const DASHBOARD_CATALOGS: Record<DashboardAudience, DashboardCatalog> = {
  business: BUSINESS_CATALOG,
  customer: CUSTOMER_CATALOG,
}

export function isDashboardAudience(value: unknown): value is DashboardAudience {
  return typeof value === 'string' && (DASHBOARD_AUDIENCES as readonly string[]).includes(value)
}

export function getDashboardCatalog(audience: DashboardAudience): DashboardCatalog {
  return DASHBOARD_CATALOGS[audience]
}

/* ------------------------------------------------------------------ */
/*  Stable catalog version/hash                                        */
/* ------------------------------------------------------------------ */

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const record = value as Record<string, unknown>
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort()
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`
}

function fnv1a64(input: string): string {
  // Two independent 32-bit FNV-1a lanes joined into a 16-char hex digest.
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i)
    h1 ^= code
    h1 = Math.imul(h1, 0x01000193) >>> 0
    h2 ^= code + i
    h2 = Math.imul(h2, 0x811c9dc5) >>> 0
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`
}

export function computeCatalogVersion(catalogs: Record<DashboardAudience, DashboardCatalog> = DASHBOARD_CATALOGS): string {
  return `dashboard-catalog-v1-${fnv1a64(stableStringify(catalogs))}`
}

export const DASHBOARD_CATALOG_VERSION = computeCatalogVersion()

export function computeAudienceCatalogVersion(audience: DashboardAudience): string {
  return `dashboard-catalog-v1-${fnv1a64(stableStringify(DASHBOARD_CATALOGS[audience]))}`
}

/* ------------------------------------------------------------------ */
/*  Catalog traversal helpers                                          */
/* ------------------------------------------------------------------ */

export interface FlatPageEntry {
  page: DashboardPageDefinition
  section: DashboardSectionDefinition
  ancestors: DashboardPageDefinition[]
}

export function flattenCatalogPages(catalog: DashboardCatalog): FlatPageEntry[] {
  const result: FlatPageEntry[] = []
  const visit = (
    section: DashboardSectionDefinition,
    nodes: DashboardPageDefinition[],
    ancestors: DashboardPageDefinition[],
  ) => {
    for (const node of nodes) {
      result.push({ page: node, section, ancestors })
      if (node.children?.length) visit(section, node.children, [...ancestors, node])
    }
  }
  for (const section of catalog.sections) visit(section, section.pages, [])
  return result
}

export function getAllPageKeys(audience: DashboardAudience): string[] {
  return flattenCatalogPages(getDashboardCatalog(audience)).map((entry) => entry.page.key)
}

export function getAllSectionKeys(audience: DashboardAudience): string[] {
  return getDashboardCatalog(audience).sections.map((section) => section.key)
}

function collectPages(nodes: DashboardPageDefinition[]): DashboardPageDefinition[] {
  const result: DashboardPageDefinition[] = []
  for (const node of nodes) {
    result.push(node)
    if (node.children?.length) result.push(...collectPages(node.children))
  }
  return result
}

export function sectionContainsCore(section: DashboardSectionDefinition): boolean {
  return collectPages(section.pages).some((node) => node.core === true)
}

export function isSectionGateable(audience: DashboardAudience, sectionKey: string): boolean {
  const section = getDashboardCatalog(audience).sections.find((item) => item.key === sectionKey)
  return Boolean(section) && !sectionContainsCore(section!)
}

export function findPageDefinition(audience: DashboardAudience, pageKey: string): FlatPageEntry | null {
  return flattenCatalogPages(getDashboardCatalog(audience)).find((entry) => entry.page.key === pageKey) ?? null
}

export function findSectionDefinition(audience: DashboardAudience, sectionKey: string): DashboardSectionDefinition | null {
  return getDashboardCatalog(audience).sections.find((section) => section.key === sectionKey) ?? null
}

export function findEntityEverywhere(
  entityType: AccessEntityType,
  entityKey: string,
): { audience: DashboardAudience; kind: 'page' | 'section' }[] {
  const matches: { audience: DashboardAudience; kind: 'page' | 'section' }[] = []
  for (const audience of DASHBOARD_AUDIENCES) {
    const catalog = getDashboardCatalog(audience)
    if (entityType === 'page') {
      if (findPageDefinition(audience, entityKey)) matches.push({ audience, kind: 'page' })
    } else if (catalog.sections.some((section) => section.key === entityKey)) {
      matches.push({ audience, kind: 'section' })
    }
  }
  return matches
}

/* ------------------------------------------------------------------ */
/*  Route resolution                                                   */
/* ------------------------------------------------------------------ */

export interface RouteMatch {
  page: DashboardPageDefinition
  section: DashboardSectionDefinition
  ancestors: DashboardPageDefinition[]
  params: Record<string, string>
  pattern: string
}

interface CompiledRoute {
  pattern: string
  segments: string[]
  page: DashboardPageDefinition
  section: DashboardSectionDefinition
  ancestors: DashboardPageDefinition[]
  staticCount: number
  dynamicCount: number
  wildcard: boolean
}

function normalizePathname(pathname: string): string {
  let value = String(pathname || '').split('#')[0].split('?')[0].trim()
  if (!value) return '/'
  if (!value.startsWith('/')) value = `/${value}`
  value = value.replace(/\/{2,}/g, '/')
  if (value.length > 1) value = value.replace(/\/+$/, '')
  return value || '/'
}

function splitSegments(pathname: string): string[] {
  const normalized = normalizePathname(pathname)
  return normalized === '/' ? [] : normalized.slice(1).split('/')
}

function compilePattern(pattern: string): { segments: string[]; staticCount: number; dynamicCount: number; wildcard: boolean } {
  const segments = splitSegments(pattern)
  let staticCount = 0
  let dynamicCount = 0
  let wildcard = false
  for (const segment of segments) {
    if (segment === '*') wildcard = true
    else if (segment.startsWith(':')) dynamicCount += 1
    else staticCount += 1
  }
  return { segments, staticCount, dynamicCount, wildcard }
}

function compileCatalogRoutes(audience: DashboardAudience): CompiledRoute[] {
  const catalog = getDashboardCatalog(audience)
  const routes: CompiledRoute[] = []
  for (const entry of flattenCatalogPages(catalog)) {
    for (const pattern of entry.page.routePatterns) {
      const compiled = compilePattern(pattern)
      routes.push({
        pattern,
        ...compiled,
        page: entry.page,
        section: entry.section,
        ancestors: entry.ancestors,
      })
    }
  }
  // Static segments first, then fewer dynamic segments, wildcard last, longer
  // patterns before shorter ones, deterministic lexical tie-break.
  routes.sort((a, b) => {
    if (a.wildcard !== b.wildcard) return a.wildcard ? 1 : -1
    if (a.staticCount !== b.staticCount) return b.staticCount - a.staticCount
    if (a.dynamicCount !== b.dynamicCount) return a.dynamicCount - b.dynamicCount
    if (a.segments.length !== b.segments.length) return b.segments.length - a.segments.length
    return a.pattern.localeCompare(b.pattern)
  })
  return routes
}

const compiledRoutesCache = new Map<DashboardAudience, CompiledRoute[]>()

function getCompiledRoutes(audience: DashboardAudience): CompiledRoute[] {
  let routes = compiledRoutesCache.get(audience)
  if (!routes) {
    routes = compileCatalogRoutes(audience)
    compiledRoutesCache.set(audience, routes)
  }
  return routes
}

function matchPattern(route: CompiledRoute, pathSegments: string[]): Record<string, string> | null {
  const { segments } = route
  const params: Record<string, string> = {}
  let pathIndex = 0
  for (let i = 0; i < segments.length; i += 1) {
    const patternSegment = segments[i]
    if (patternSegment === '*') return params
    if (pathIndex >= pathSegments.length) return null
    const pathSegment = pathSegments[pathIndex]
    if (patternSegment.startsWith(':')) {
      if (!pathSegment) return null
      params[patternSegment.slice(1)] = decodeURIComponent(pathSegment)
      pathIndex += 1
    } else {
      if (patternSegment !== pathSegment) return null
      pathIndex += 1
    }
  }
  if (pathIndex !== pathSegments.length) return null
  return params
}

export function resolveRoute(audience: DashboardAudience, pathname: string): RouteMatch | null {
  const normalized = normalizePathname(pathname)
  const pathSegments = splitSegments(normalized)
  for (const route of getCompiledRoutes(audience)) {
    const params = matchPattern(route, pathSegments)
    if (params) {
      return {
        page: route.page,
        section: route.section,
        ancestors: route.ancestors,
        params,
        pattern: route.pattern,
      }
    }
  }
  return null
}

export function resolvePathToPageKey(audience: DashboardAudience, pathname: string): string | null {
  return resolveRoute(audience, pathname)?.page.key ?? null
}

/* ------------------------------------------------------------------ */
/*  Effective access decisions                                         */
/* ------------------------------------------------------------------ */

export function emptyStateMap(): DashboardAccessStateMap {
  return { sections: {}, pages: {} }
}

export function missingStatesBySurface(): DashboardStatesBySurface {
  return { business: emptyStateMap(), customer: emptyStateMap() }
}

export function getEntityEnabled(
  states: DashboardAccessStateMap | null | undefined,
  entityType: AccessEntityType,
  entityKey: string,
): boolean {
  if (!states) return true
  const map = entityType === 'section' ? states.sections : states.pages
  const value = map?.[entityKey]
  return value === undefined ? true : value !== false
}

export function resolveEffectiveDecision(
  audience: DashboardAudience,
  states: DashboardAccessStateMap | null | undefined,
  pageKey: string,
): EffectiveDecision | null {
  const entry = findPageDefinition(audience, pageKey)
  if (!entry) return null

  const sectionCore = sectionContainsCore(entry.section)
  const sectionEnabled = entry.page.core || sectionCore ? true : getEntityEnabled(states, 'section', entry.section.key)
  const directEnabled = entry.page.core ? true : getEntityEnabled(states, 'page', entry.page.key)
  const ancestorResults = entry.ancestors.map((ancestor) => ({
    key: ancestor.key,
    enabled: ancestor.core ? true : getEntityEnabled(states, 'page', ancestor.key),
  }))
  const ancestorEnabled = ancestorResults.every((item) => item.enabled)

  if (entry.page.core) {
    return {
      allowed: true,
      pageKey: entry.page.key,
      sectionKey: entry.section.key,
      core: true,
      directEnabled: true,
      sectionEnabled: true,
      ancestorEnabled: true,
      blockedBy: [],
      inherited: false,
      ancestors: entry.ancestors.map((ancestor) => ancestor.key),
    }
  }

  const blockedBy: EffectiveDecision['blockedBy'] = []
  if (!sectionEnabled) {
    blockedBy.push({ entityType: 'section', entityKey: entry.section.key, reason: 'section-disabled' })
  }
  for (const ancestor of ancestorResults) {
    if (!ancestor.enabled) {
      blockedBy.push({ entityType: 'page', entityKey: ancestor.key, reason: 'ancestor-disabled' })
    }
  }
  if (!directEnabled) {
    blockedBy.push({ entityType: 'page', entityKey: entry.page.key, reason: 'page-disabled' })
  }

  const allowed = blockedBy.length === 0
  return {
    allowed,
    pageKey: entry.page.key,
    sectionKey: entry.section.key,
    core: false,
    directEnabled,
    sectionEnabled,
    ancestorEnabled,
    blockedBy,
    inherited: !allowed && blockedBy.some((item) => item.reason !== 'page-disabled'),
    ancestors: entry.ancestors.map((ancestor) => ancestor.key),
  }
}

/* ------------------------------------------------------------------ */
/*  Navigation builder (never filters disabled entries)                */
/* ------------------------------------------------------------------ */

function buildResolvedPage(
  audience: DashboardAudience,
  states: DashboardAccessStateMap | null | undefined,
  node: DashboardPageDefinition,
): ResolvedNavPage {
  const decision = resolveEffectiveDecision(audience, states, node.key) as EffectiveDecision
  const children = (node.children ?? [])
    .filter((child) => !child.hiddenInNav)
    .map((child) => buildResolvedPage(audience, states, child))

  return {
    key: node.key,
    label: node.label,
    icon: node.icon,
    href: node.href ?? node.routePatterns[0] ?? '#',
    allowed: decision.allowed,
    core: Boolean(node.core),
    hiddenInNav: Boolean(node.hiddenInNav),
    nav: node.nav ?? {},
    decision,
    ...(node.views ? { views: node.views } : {}),
    children,
  }
}

/**
 * Build the complete navigation tree for a snapshot.
 *
 * Disabled sections and pages stay in the tree with `allowed: false`; only
 * pages explicitly marked `hiddenInNav` are omitted. Core items are always
 * included. The returned structure is safe to hand to the presentational nav
 * and admin preview components.
 */
export function buildNavigationTree(
  audience: DashboardAudience,
  states: DashboardAccessStateMap | null | undefined,
): ResolvedNavSection[] {
  const catalog = getDashboardCatalog(audience)
  return catalog.sections.map((section) => {
    const sectionCore = sectionContainsCore(section)
    const sectionEnabled = sectionCore ? true : getEntityEnabled(states, 'section', section.key)
    const pages = section.pages
      .filter((node) => !node.hiddenInNav)
      .map((node) => buildResolvedPage(audience, states, node))
    return {
      key: section.key,
      label: section.label,
      icon: section.icon,
      allowed: sectionEnabled,
      core: sectionCore,
      pages,
    }
  })
}

/* ------------------------------------------------------------------ */
/*  Validation, apply, diff and effective impact                       */
/* ------------------------------------------------------------------ */

export function validateAccessChanges(changes: AccessChange[]): ValidationResult {
  const errors: ValidationError[] = []
  const seen = new Set<string>()

  for (const change of changes) {
    const surface = change?.surface
    const entityType = change?.entityType
    const entityKey = change?.entityKey

    if (!isDashboardAudience(surface)) {
      errors.push({
        code: 'INVALID_SURFACE',
        message: `Unknown dashboard surface "${String(surface)}"`,
        details: { surface, entityKey, entityType },
      })
      continue
    }
    if (!(ACCESS_ENTITY_TYPES as readonly string[]).includes(String(entityType))) {
      errors.push({
        code: 'INVALID_ENTITY_TYPE',
        message: `Unknown access entity type "${String(entityType)}"`,
        details: { surface, entityKey, entityType },
      })
      continue
    }
    if (typeof entityKey !== 'string' || !entityKey.trim()) {
      errors.push({
        code: 'UNKNOWN_ACCESS_KEY',
        message: 'Access entity key is required',
        details: { surface, entityKey, entityType },
      })
      continue
    }

    const duplicateKey = `${surface}:${entityType}:${entityKey}`
    if (seen.has(duplicateKey)) {
      errors.push({
        code: 'DUPLICATE_CHANGE',
        message: `Duplicate change for ${entityType} "${entityKey}" in ${surface}`,
        details: { surface, entityKey, entityType },
      })
      continue
    }
    seen.add(duplicateKey)

    const catalog = getDashboardCatalog(surface)
    if (entityType === 'page') {
      const entry = findPageDefinition(surface, entityKey)
      if (!entry) {
        const other = DASHBOARD_AUDIENCES.filter((aud) => aud !== surface).find((aud) => findPageDefinition(aud, entityKey))
        if (other) {
          errors.push({
            code: 'SURFACE_MISMATCH',
            message: `Page "${entityKey}" belongs to the ${other} audience, not ${surface}`,
            details: { surface, expectedSurface: other, entityKey, entityType, pageKey: entityKey },
          })
        } else {
          errors.push({
            code: 'UNKNOWN_ACCESS_KEY',
            message: `Unknown page key "${entityKey}" for ${surface}`,
            details: { surface, entityKey, entityType, pageKey: entityKey },
          })
        }
        continue
      }
      if (entry.page.core) {
        errors.push({
          code: 'CORE_LOCKED',
          message: `${entry.page.label} is always available and cannot be disabled`,
          details: { surface, entityKey, entityType, pageKey: entityKey, reason: 'core-page' },
        })
      }
      continue
    }

    const section = catalog.sections.find((item) => item.key === entityKey)
    if (!section) {
      const other = DASHBOARD_AUDIENCES.filter((aud) => aud !== surface).find((aud) =>
        getDashboardCatalog(aud).sections.some((item) => item.key === entityKey),
      )
      if (other) {
        errors.push({
          code: 'SURFACE_MISMATCH',
          message: `Section "${entityKey}" belongs to the ${other} audience, not ${surface}`,
          details: { surface, expectedSurface: other, entityKey, entityType, sectionKey: entityKey },
        })
      } else {
        errors.push({
          code: 'UNKNOWN_ACCESS_KEY',
          message: `Unknown section key "${entityKey}" for ${surface}`,
          details: { surface, entityKey, entityType, sectionKey: entityKey },
        })
      }
      continue
    }
    if (sectionContainsCore(section)) {
      errors.push({
        code: 'SECTION_NOT_GATEABLE',
        message: `Section "${section.label}" contains always-on core pages and cannot be disabled as a whole`,
        details: { surface, entityKey, entityType, sectionKey: entityKey, reason: 'contains-core-pages' },
      })
    }
  }

  return { valid: errors.length === 0, errors }
}

export function cloneStates(states: DashboardAccessStateMap | null | undefined): DashboardAccessStateMap {
  return {
    sections: { ...(states?.sections ?? {}) },
    pages: { ...(states?.pages ?? {}) },
  }
}

export function cloneStatesBySurface(states: DashboardStatesBySurface): DashboardStatesBySurface {
  return {
    business: cloneStates(states.business),
    customer: cloneStates(states.customer),
  }
}

export function applyAccessChanges(
  states: DashboardAccessStateMap | null | undefined,
  changes: AccessChange[],
): DashboardAccessStateMap {
  const next = cloneStates(states)
  for (const change of changes) {
    if (change.entityType === 'section') next.sections[change.entityKey] = change.enabled
    else next.pages[change.entityKey] = change.enabled
  }
  return next
}

export function applyAccessChangesBySurface(
  states: DashboardStatesBySurface,
  changes: AccessChange[],
): DashboardStatesBySurface {
  const next = cloneStatesBySurface(states)
  for (const change of changes) {
    if (!isDashboardAudience(change.surface)) continue
    const target = next[change.surface]
    if (change.entityType === 'section') target.sections[change.entityKey] = change.enabled
    else target.pages[change.entityKey] = change.enabled
  }
  return next
}

/**
 * Compare the actual catalog state before and after. Stale state rows for
 * removed catalog keys are ignored; setting an already-enabled key to true is
 * a no-op and produces no diff.
 */
export function computeRawDiff(
  audience: DashboardAudience,
  beforeStates: DashboardAccessStateMap | null | undefined,
  afterStates: DashboardAccessStateMap | null | undefined,
): NormalizedAccessChange[] {
  const catalog = getDashboardCatalog(audience)
  const changes: NormalizedAccessChange[] = []

  for (const section of catalog.sections) {
    const previousEnabled = getEntityEnabled(beforeStates, 'section', section.key)
    const nextEnabled = getEntityEnabled(afterStates, 'section', section.key)
    if (previousEnabled !== nextEnabled) {
      changes.push({
        surface: audience,
        entityType: 'section',
        entityKey: section.key,
        enabled: nextEnabled,
        previousEnabled,
      })
    }
    for (const entry of flattenCatalogPages({ ...catalog, sections: [section] })) {
      const prev = getEntityEnabled(beforeStates, 'page', entry.page.key)
      const next = getEntityEnabled(afterStates, 'page', entry.page.key)
      if (prev !== next) {
        changes.push({
          surface: audience,
          entityType: 'page',
          entityKey: entry.page.key,
          enabled: next,
          previousEnabled: prev,
        })
      }
    }
  }
  return changes
}

export function computeRawDiffBySurface(
  before: DashboardStatesBySurface,
  after: DashboardStatesBySurface,
): NormalizedAccessChange[] {
  return DASHBOARD_AUDIENCES.flatMap((audience) =>
    computeRawDiff(audience, before[audience], after[audience]),
  )
}

function changedKeySet(changes: AccessChange[] | undefined, surface: DashboardAudience): Set<string> {
  const set = new Set<string>()
  for (const change of changes ?? []) {
    if (change.surface !== surface) continue
    set.add(`${change.entityType}:${change.entityKey}`)
  }
  return set
}

export function computeEffectiveImpact(
  audience: DashboardAudience,
  beforeStates: DashboardAccessStateMap | null | undefined,
  afterStates: DashboardAccessStateMap | null | undefined,
  appliedChanges?: AccessChange[],
): EffectiveImpact {
  const catalog = getDashboardCatalog(audience)
  const changed = changedKeySet(appliedChanges, audience)
  const newlyHidden: ImpactItem[] = []
  const newlyAvailable: ImpactItem[] = []
  const seenHidden = new Set<string>()
  const seenAvailable = new Set<string>()

  for (const entry of flattenCatalogPages(catalog)) {
    if (entry.page.core) continue
    const before = resolveEffectiveDecision(audience, beforeStates, entry.page.key)
    const after = resolveEffectiveDecision(audience, afterStates, entry.page.key)
    if (!before || !after) continue

    const ownStateChanged = changed.has(`page:${entry.page.key}`)
    if (before.allowed && !after.allowed) {
      if (seenHidden.has(entry.page.key)) continue
      seenHidden.add(entry.page.key)
      newlyHidden.push({
        pageKey: entry.page.key,
        pageLabel: entry.page.label,
        sectionKey: entry.section.key,
        direct:
          ownStateChanged ||
          after.blockedBy.some((item) => item.entityType === 'page' && item.entityKey === entry.page.key),
        inherited: after.blockedBy.some(
          (item) => !(item.entityType === 'page' && item.entityKey === entry.page.key),
        ),
        blockedBy: after.blockedBy,
      })
    } else if (!before.allowed && after.allowed) {
      if (seenAvailable.has(entry.page.key)) continue
      seenAvailable.add(entry.page.key)
      const direct = changed.has(`page:${entry.page.key}`)
      newlyAvailable.push({
        pageKey: entry.page.key,
        pageLabel: entry.page.label,
        sectionKey: entry.section.key,
        direct,
        inherited: !direct,
        blockedBy: [],
      })
    }
  }

  return {
    newlyHidden,
    newlyAvailable,
    hasVisibleChange: newlyHidden.length > 0 || newlyAvailable.length > 0,
  }
}

export function computeEffectiveImpactBySurface(
  before: DashboardStatesBySurface,
  after: DashboardStatesBySurface,
  appliedChanges?: AccessChange[],
): Record<DashboardAudience, EffectiveImpact> {
  return {
    business: computeEffectiveImpact('business', before.business, after.business, appliedChanges),
    customer: computeEffectiveImpact('customer', before.customer, after.customer, appliedChanges),
  }
}

/* ------------------------------------------------------------------ */
/*  Role -> audience mapping                                           */
/* ------------------------------------------------------------------ */

export interface AudienceResolution {
  audience: DashboardAudience | null
  reason?: 'UNSUPPORTED_ROLE' | 'AMBIGUOUS_ROLE'
  roles: string[]
}

export const BUSINESS_ROLE_NAMES = ['BUSINESS', 'BUSINESS_OWNER', 'STAFF'] as const
export const CUSTOMER_ROLE_NAMES = ['CUSTOMER'] as const
export const ADMIN_ROLE_NAMES = ['ADMIN'] as const

export function normalizeRoles(input: string | string[] | null | undefined): string[] {
  const list = Array.isArray(input) ? input : input ? [input] : []
  return list.map((role) => String(role || '').trim().toUpperCase()).filter(Boolean)
}

/**
 * Derive the dashboard audience exclusively from server-side roles.
 *
 * A base USER role is ignored. Admin accounts have no end-user audience. If a
 * principal carries both business and customer dashboard roles we refuse to
 * guess (fail closed with AMBIGUOUS_ROLE).
 */
export function resolveAudienceFromRoles(input: string | string[] | null | undefined): AudienceResolution {
  const roles = normalizeRoles(input)
  const isBusiness = roles.some((role) => (BUSINESS_ROLE_NAMES as readonly string[]).includes(role))
  const isCustomer = roles.some((role) => (CUSTOMER_ROLE_NAMES as readonly string[]).includes(role))
  if (isBusiness && isCustomer) {
    return { audience: null, reason: 'AMBIGUOUS_ROLE', roles }
  }
  if (isBusiness) return { audience: 'business', roles }
  if (isCustomer) return { audience: 'customer', roles }
  return { audience: null, reason: 'UNSUPPORTED_ROLE', roles }
}

export function roleToAudience(input: string | string[] | null | undefined): DashboardAudience | null {
  return resolveAudienceFromRoles(input).audience
}

export function isAdminRoles(input: string | string[] | null | undefined): boolean {
  const roles = normalizeRoles(input)
  return roles.some((role) => (ADMIN_ROLE_NAMES as readonly string[]).includes(role))
}

/* ------------------------------------------------------------------ */
/*  Presentation helpers                                               */
/* ------------------------------------------------------------------ */

export function getDashboardLandingPath(audience: DashboardAudience): string {
  return audience === 'business' ? '/b/dashboard' : '/c/dashboard'
}

export function getPageLabel(audience: DashboardAudience, pageKey: string): string {
  return findPageDefinition(audience, pageKey)?.page.label ?? pageKey
}

export function getSectionLabel(audience: DashboardAudience, sectionKey: string): string {
  return findSectionDefinition(audience, sectionKey)?.label ?? sectionKey
}

export function getDeniedCopy(pageLabel: string): { heading: string; message: string } {
  return {
    heading: "You can't access this page for now",
    message: `${pageLabel} is currently unavailable for your account. Please contact your account manager for assistance.`,
  }
}

export function getAllRoutePatterns(audience: DashboardAudience): string[] {
  return flattenCatalogPages(getDashboardCatalog(audience)).flatMap((entry) =>
    entry.page.routePatterns.map((pattern) => `${entry.page.key}::${pattern}`),
  )
}
