import * as fs from 'fs'
import * as path from 'path'
import {
  DASHBOARD_AUDIENCES,
  findPageDefinition,
  flattenCatalogPages,
  getDashboardCatalog,
  resolveRoute,
} from '@mcom/dashboard-access-catalog'

const REPO_ROOT = path.resolve(__dirname, '../../../../..')
const WEB_SRC = path.join(REPO_ROOT, 'apps/web/src')
const API_MODULES = path.join(REPO_ROOT, 'apps/api/src/modules')

function read(relative: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, relative), 'utf8')
}

function extractAppRoutePaths(): string[] {
  const source = read('apps/web/src/App.tsx')
  const paths: string[] = []
  const regex = /<Route\b[^>]*\bpath="([^"]+)"/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(source))) paths.push(match[1])
  return paths
}

function isDashboardRouteForAudience(routePath: string, audience: 'business' | 'customer'): boolean {
  if (routePath.startsWith('/admin')) return false
  if (routePath.startsWith('/plans') || routePath.startsWith('/onboarding')) return false
  if (routePath === '/profile') return true
  if (audience === 'business') {
    return routePath.startsWith('/b/') || routePath.startsWith('/user/') || routePath === '/dashboard'
  }
  // `/c/:cardId` is the public shared card route, not a dashboard page.
  if (routePath === '/c/:cardId') return false
  return routePath.startsWith('/c/')
}

function extractDashboardHrefs(): Array<{ file: string; href: string }> {
  const files = [
    ...fs
      .readdirSync(path.join(WEB_SRC, 'components/business/layout'))
      .filter((name) => name.endsWith('.tsx'))
      .map((name) => path.join('apps/web/src/components/business/layout', name)),
    ...fs
      .readdirSync(path.join(WEB_SRC, 'components/consumer/layout'))
      .filter((name) => name.endsWith('.tsx'))
      .map((name) => path.join('apps/web/src/components/consumer/layout', name)),
    ...fs
      .readdirSync(path.join(WEB_SRC, 'components/user'))
      .filter((name) => name.endsWith('.tsx'))
      .map((name) => path.join('apps/web/src/components/user', name)),
    ...fs
      .readdirSync(path.join(WEB_SRC, 'components/dashboard-access'))
      .filter((name) => name.endsWith('.tsx'))
      .map((name) => path.join('apps/web/src/components/dashboard-access', name)),
  ]

  const results: Array<{ file: string; href: string }> = []
  const hrefRegex = /(?:to=|href=|navigate\()\s*["'`](\/(?:b|c|user)(?:\/[^"'`\s]*)?|\/profile)["'`]/g
  for (const file of files) {
    const source = read(file)
    let match: RegExpExecArray | null
    while ((match = hrefRegex.exec(source))) {
      results.push({ file, href: match[1] })
    }
  }
  return results
}

describe('dashboard access route and API coverage', () => {
  it('discovers every real dashboard route under /b, /c and /user and owns it for the correct audience', () => {
    const routes = extractAppRoutePaths()
    expect(routes.length).toBeGreaterThan(50)
    const dashboardRoutes = routes.filter(
      (routePath) =>
        routePath.startsWith('/b/') ||
        routePath.startsWith('/c/') ||
        routePath.startsWith('/user/') ||
        routePath === '/profile' ||
        routePath === '/dashboard',
    )
    expect(dashboardRoutes.length).toBeGreaterThan(40)

    const unmapped: string[] = []
    const wrongAudience: string[] = []
    for (const routePath of dashboardRoutes) {
      for (const audience of DASHBOARD_AUDIENCES) {
        const shouldOwn = isDashboardRouteForAudience(routePath, audience)
        const match = resolveRoute(audience, routePath)
        if (shouldOwn && !match) unmapped.push(`${audience}:${routePath}`)
        if (!shouldOwn && match && routePath !== '/profile') wrongAudience.push(`${audience}:${routePath}`)
      }
    }
    expect(unmapped).toEqual([])
    expect(wrongAudience).toEqual([])
  })

  it('has no duplicate route pattern owners and no admin route in any end-user catalog', () => {
    for (const audience of DASHBOARD_AUDIENCES) {
      const ownerByPattern = new Map<string, string[]>()
      for (const entry of flattenCatalogPages(getDashboardCatalog(audience))) {
        for (const pattern of entry.page.routePatterns) {
          const owners = ownerByPattern.get(pattern) ?? []
          owners.push(entry.page.key)
          ownerByPattern.set(pattern, owners)
        }
      }
      for (const [pattern, owners] of ownerByPattern) {
        expect(owners).toHaveLength(1)
      }
    }
    for (const routePath of extractAppRoutePaths().filter((routePath) => routePath.startsWith('/admin'))) {
      expect(resolveRoute('business', routePath)).toBeNull()
      expect(resolveRoute('customer', routePath)).toBeNull()
    }
  })

  it('discovers navigation hrefs and asserts every literal dashboard href maps to a catalog page', () => {
    const hrefs = extractDashboardHrefs()
    expect(hrefs.length).toBeGreaterThan(0)
    const broken = hrefs.filter(
      ({ href }) => !resolveRoute('business', href) && !resolveRoute('customer', href),
    )
    expect(broken).toEqual([])
  })

  it('asserts every @RequireDashboardPage key is a valid catalog key and has the guard in the same controller', () => {
    const controllerFiles: string[] = []
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (entry.name.endsWith('.controller.ts')) controllerFiles.push(full)
      }
    }
    walk(API_MODULES)

    const discovered = new Map<string, string[]>()
    for (const file of controllerFiles) {
      const source = fs.readFileSync(file, 'utf8')
      const regex = /@RequireDashboardPage\(\s*['"]([^'"]+)['"]\s*\)/g
      let match: RegExpExecArray | null
      while ((match = regex.exec(source))) {
        const key = match[1]
        expect(findPageDefinition('business', key) || findPageDefinition('customer', key)).not.toBeNull()
        expect(source).toContain('DashboardAccessGuard')
        const owners = discovered.get(key) ?? []
        owners.push(path.relative(REPO_ROOT, file))
        discovered.set(key, owners)
      }
    }
    // Every decorated key resolves in exactly one audience (keys are audience-scoped).
    for (const key of discovered.keys()) {
      const inBusiness = Boolean(findPageDefinition('business', key))
      const inCustomer = Boolean(findPageDefinition('customer', key))
      expect(inBusiness || inCustomer).toBe(true)
      expect(inBusiness && inCustomer).toBe(false)
    }
    expect(discovered.has('business.customers')).toBe(true)
    expect(discovered.has('business.appointments')).toBe(true)
    expect(discovered.has('business.wallet')).toBe(true)
    expect(discovered.has('customer.wallet')).toBe(true)
    expect(discovered.has('customer.bookings')).toBe(true)
    expect(discovered.size).toBeGreaterThanOrEqual(15)
  })
})
