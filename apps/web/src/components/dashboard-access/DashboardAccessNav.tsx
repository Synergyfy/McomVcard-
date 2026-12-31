import {
  resolveRoute,
  type DashboardAudience,
  type ResolvedNavPage,
  type ResolvedNavSection,
} from '@mcom/dashboard-access-catalog'

export type DashboardNavVariant = 'sidebar' | 'mobile-drawer' | 'bottom' | 'more' | 'list'

const ICON_PATHS: Record<string, string> = {
  home: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  'id-card': 'M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2',
  card: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z',
  qr: 'M7 3a4 4 0 00-4 4v10a4 4 0 004 4h10a4 4 0 004-4V7a4 4 0 00-4-4H7zM5 8h14M5 12h14M5 16h14M8 5v14m4-14v14m4-14v14',
  ticket: 'M15 5v2m0 4v2m0 4v2M5 5h14a2 2 0 012 2v3a2 2 0 000 4v3a2 2 0 01-2 2H5a2 2 0 01-2-2v-3a2 2 0 000-4V7a2 2 0 012-2z',
  store: 'M3 9l1.5-5h15L21 9m-18 0v11h18V9M9 20v-6h6v6',
  share: 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4',
  users: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  calendar: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  family: 'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z',
  gift: 'M20 12v9H4v-9M2 7h20v5H2V7zm10 0v14M12 7c-1.5-2.5-5-3-6 0m6 0c1.5-2.5 5-3 6 0',
  rocket: 'M5 15l-2 5 5-2m-3-3c3-8 8-13 14-13 0 6-5 11-13 14m3-3l6-6',
  rewards: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  history: 'M12 8v4l3 3m6-3a9 9 0 11-9-9 9 9 0 019 9z',
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  wallet: 'M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z',
  sparkles: 'M5 3v4M3 5h4m10-2v4m-2-2h4M7 13l2 2m6-4l2 2m-9 5l1.5-3.5L13 12l-3.5-1.5L8 7l-1.5 3.5L3 12l3.5 1.5L8 17z',
  check: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  chart: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
  file: 'M7 21h10a2 2 0 002-2V9l-5-5H7a2 2 0 00-2 2v13a2 2 0 002 2zM14 4v5h5M9 13h6M9 17h6',
  plug: 'M9 3v6m6-6v6M7 9h10v3a5 5 0 01-10 0V9zm5 8v4',
  help: 'M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  bell: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
  settings: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z',
  edit: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  heart: 'M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z',
}

function Icon({ name, className = 'h-5 w-5' }: { name: string; className?: string }) {
  const path = ICON_PATHS[name] ?? 'M12 3a9 9 0 100 18 9 9 0 000-18z'
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={path} />
    </svg>
  )
}

export interface DashboardAccessNavProps {
  surface: DashboardAudience
  sections: ResolvedNavSection[]
  activePath: string
  onNavigate: (href: string) => void
  variant: DashboardNavVariant
  onMore?: () => void
  onLogout?: () => void
  ariaLabel?: string
  className?: string
  preview?: boolean
}

function handleNavClick(
  event: React.MouseEvent<HTMLAnchorElement>,
  href: string,
  onNavigate: (href: string) => void,
) {
  // Let modified clicks open a new tab/window; otherwise navigate in-app.
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
  event.preventDefault()
  onNavigate(href)
}

function flattenPages(pages: ResolvedNavPage[]): ResolvedNavPage[] {
  return pages.flatMap((page) => [page, ...flattenPages(page.children)])
}

export default function DashboardAccessNav({
  surface,
  sections,
  activePath,
  onNavigate,
  variant,
  onMore,
  onLogout,
  ariaLabel,
  className = '',
  preview = false,
}: DashboardAccessNavProps) {
  const resolved = resolveRoute(surface, activePath)
  const activeKey = resolved?.page.key ?? null
  const activeHref = resolved?.page.href ?? activePath

  const isActive = (page: ResolvedNavPage) => {
    if (activeKey && page.key === activeKey) return true
    if (!page.href) return false
    return page.href === activeHref || activePath === page.href
  }

  if (variant === 'bottom') {
    const bottomPages = sections
      .flatMap((section) => section.pages)
      .filter((page) => page.nav?.bottom === true)
    const columns = bottomPages.length + (onMore ? 1 : 0)
    return (
      <nav
        aria-label={ariaLabel ?? `${surface} bottom navigation`}
        data-testid="dashboard-bottom-nav"
        data-surface={surface}
        className={`dashboard-bottom-nav ${className}`}
        style={{ gridTemplateColumns: `repeat(${Math.max(columns, 1)}, minmax(0, 1fr))` }}
      >
        {bottomPages.map((page) => {
          const active = isActive(page)
          return (
            <a
              key={page.key}
              href={page.href}
              onClick={(event) => handleNavClick(event, page.href, onNavigate)}
              aria-current={active ? 'page' : undefined}
              data-allowed={String(page.allowed)}
              data-page-key={page.key}
              className={`dashboard-bottom-link ${active ? 'dashboard-bottom-link--active' : ''} ${
                page.allowed ? '' : 'dashboard-bottom-link--disabled'
              }`}
            >
              <Icon name={page.icon} className="h-6 w-6" />
              <span className="max-w-full truncate px-0.5 text-xs font-semibold leading-none">{page.label}</span>
            </a>
          )
        })}
        {onMore && (
          <button
            type="button"
            onClick={onMore}
            aria-label="More"
            data-testid="dashboard-bottom-more"
            className="flex min-h-[44px] flex-col items-center justify-center gap-1 text-gray-500 dark:text-gray-400"
          >
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h.01M15 12h.01M12 12h.01M12 5.5h.01M12 18.5h.01" />
            </svg>
            <span className="max-w-full truncate px-0.5 text-xs font-semibold leading-none">More</span>
          </button>
        )}
      </nav>
    )
  }

  if (variant === 'more') {
    const visibleSections = sections.filter((section) => section.pages.length > 0)
    return (
      <nav
        aria-label={ariaLabel ?? `${surface} more navigation`}
        data-testid="dashboard-more-nav"
        data-surface={surface}
        className={`space-y-3 ${className}`}
      >
        {visibleSections.map((section) => {
          const pages = flattenPages(section.pages).filter((page) => page.nav?.more !== false)
          if (pages.length === 0) return null
          return (
            <div key={section.key} className="space-y-1" data-section-key={section.key} data-allowed={String(section.allowed)}>
              <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {section.label}
              </p>
              {pages.map((page) => (
                <a
                  key={page.key}
                  href={page.href}
                  onClick={(event) => handleNavClick(event, page.href, onNavigate)}
                  aria-current={isActive(page) ? 'page' : undefined}
                  data-allowed={String(page.allowed)}
                  data-page-key={page.key}
                  className={`dashboard-nav-link flex min-h-[48px] items-center gap-4 rounded-xl px-3 py-3 text-left transition-colors ${
                    isActive(page) ? 'dashboard-nav-link--active' : ''
                  } ${page.allowed ? '' : 'dashboard-nav-link--disabled'}`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800">
                    <Icon name={page.icon} />
                  </span>
                  <span className="flex-1 text-xs font-medium">{page.label}</span>
                  {!page.allowed && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                      Unavailable
                    </span>
                  )}
                </a>
              ))}
            </div>
          )
        })}
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="flex min-h-[48px] w-full items-center gap-4 rounded-xl px-3 py-3 text-left text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </span>
            <span className="text-xs font-medium">Logout</span>
          </button>
        )}
      </nav>
    )
  }

  // sidebar / mobile-drawer / list
  const placementKey = variant === 'mobile-drawer' ? 'drawer' : variant === 'sidebar' ? 'sidebar' : undefined
  const visibleSections = sections.filter((section) => {
    return flattenPages(section.pages).some((page) => {
      if (placementKey && page.nav?.[placementKey] === false) return false
      return true
    })
  })

  return (
    <nav
      aria-label={ariaLabel ?? `${surface} navigation`}
      data-testid={`dashboard-nav-${variant}`}
      data-surface={surface}
      className={`dashboard-nav-${variant} space-y-5 ${className}`}
      data-preview={preview ? 'true' : undefined}
    >
      {visibleSections.map((section) => {
        const pages = flattenPages(section.pages).filter((page) => {
          if (placementKey && page.nav?.[placementKey] === false) return false
          return true
        })
        if (pages.length === 0) return null
        return (
          <div key={section.key} data-section-key={section.key} data-allowed={String(section.allowed)}>
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              {section.label}
            </p>
            <div className="space-y-0.5">
              {pages.map((page) => (
                <a
                  key={page.key}
                  href={page.href}
                  onClick={(event) => handleNavClick(event, page.href, onNavigate)}
                  aria-current={isActive(page) ? 'page' : undefined}
                  data-allowed={String(page.allowed)}
                  data-page-key={page.key}
                  title={page.allowed ? undefined : `${page.label} is currently unavailable`}
                  className={`dashboard-nav-link flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors ${
                    isActive(page) ? 'dashboard-nav-link--active' : ''
                  } ${page.allowed ? '' : 'dashboard-nav-link--disabled'}`}
                >
                  <Icon name={page.icon} className="h-5 w-5 shrink-0" />
                  <span className="flex-1 truncate">{page.label}</span>
                  {!page.allowed && (
                    <span
                      aria-label="Currently unavailable"
                      className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
                    />
                  )}
                </a>
              ))}
            </div>
          </div>
        )
      })}
    </nav>
  )
}
