import { SetMetadata } from '@nestjs/common'

export const DASHBOARD_PAGE_KEY = 'dashboard_access_page_key'

/**
 * Marks an API handler/controller as owned by a dashboard page.
 *
 * Use together with `DashboardAccessGuard` placed AFTER authentication,
 * entitlement and role guards so decisions are always made for an
 * authenticated principal. If the key does not exist in the caller's audience
 * catalog the guard skips the page gate (shared endpoints stay available).
 */
export const RequireDashboardPage = (pageKey: string) => SetMetadata(DASHBOARD_PAGE_KEY, pageKey)
