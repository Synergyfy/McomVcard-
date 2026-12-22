import { Injectable, BadRequestException, UnauthorizedException, ServiceUnavailableException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createHmac } from 'crypto'
import type { McomEntitlement } from './access-decision'
import { clearServiceTokenCache, getServiceToken } from './peer-client'

export type { McomEntitlement } from './access-decision'

/**
 * Normalized Central Hub Solution user profile (from the SSO token exchange,
 * /auth/sso/userinfo, /auth/sso/entitlement or the launch token).
 *
 * Central is the source of truth; every field is persisted (or refreshed) on
 * the local account. All roles share the top-level fields — only the role
 * profile object that is populated differs (see profileType).
 */
export interface McomUserInfo {
  id?: string
  sub: string
  email: string
  role?: string
  /** BUSINESS | CUSTOMER | AGENT | CONSULTANT | ACCOUNT_MANAGER | PARTNER | ADMIN */
  profileType?: string
  isAffiliate?: boolean

  firstName?: string | null
  lastName?: string | null
  fullName?: string | null
  name?: string | null
  jobTitle?: string | null
  avatarUrl?: string | null

  phone?: string | null
  address?: string | null
  postcode?: string | null
  country?: string | null

  businessId?: string | null
  businessName?: string | null
  membershipLevel?: string | null
  membershipTier?: string | null
  membershipStatus?: string | null
  membershipPlanName?: string | null
  membershipExpiresAt?: string | null
  hasPaidVerificationFee?: boolean | null
  trialAccessExpiresAt?: string | null

  businessProfile?: Record<string, unknown> | null
  customerProfile?: Record<string, unknown> | null
  agentProfile?: Record<string, unknown> | null
  consultantProfile?: Record<string, unknown> | null
  accountManagerProfile?: Record<string, unknown> | null

  packages?: { platform?: string; packageName?: string; status?: string; limits?: unknown }[]
  permissions?: Record<string, boolean>
}

/**
 * True when Central grants access to this platform. Supports the current
 * `canAccess_vcards` key (platform slug `vcards`) as well as the legacy
 * `canAccess_vcard` / snake_case variants used by older Central responses.
 */
export function hasVcardAccess(permissions?: Record<string, boolean> | null): boolean {
  if (!permissions) return false
  return (
    permissions.canAccess_vcards === true ||
    permissions.can_access_vcards === true ||
    permissions.canAccess_vcard === true ||
    permissions.can_access_vcard === true
  )
}

/** A purchased platform package as reported by Central's data-sharing API. */
export interface McomUserPackage {
  packageId: string
  platformName: string
  packageName: string | null
  status: string
  externalPlanId: string | null
  expiresAt?: string | null
  amount?: number | null
  currency?: string | null
  billingCycle?: string | null
}

interface McomTokenResponse {
  accessToken?: string
  access_token?: string
  refreshToken?: string
  refresh_token?: string
  expiresIn?: number
  expires_in?: number
  tokenType?: string
  token_type?: string
  // Central returns the canonical identity + unified entitlement alongside the
  // tokens; fall back to the userinfo/entitlement endpoints when absent.
  user?: McomUserInfo
  entitlement?: McomEntitlement
}

interface RequestOptions {
  method: 'GET' | 'POST'
  body?: Record<string, unknown>
  headers?: Record<string, string>
}

@Injectable()
export class McomService {
  private readonly baseUrl: string
  private readonly clientId: string
  private readonly clientSecret: string
  private readonly hmacSecret: string
  private readonly platformSlug: string
  private readonly redirectUri: string
  private readonly scopes: string

  constructor(private config: ConfigService) {
    this.baseUrl = (this.config.get<string>('MCOM_SOLUTIONS_URL') || 'http://localhost:3010').replace(/\/+$/, '')
    this.clientId = this.config.get<string>('MCOM_CLIENT_ID') || ''
    this.clientSecret = this.config.get<string>('MCOM_CLIENT_SECRET') || ''
    this.hmacSecret = this.config.get<string>('MCOM_HMAC_SECRET') || ''
    this.platformSlug = this.config.get<string>('MCOM_PLATFORM_SLUG') || 'vcards'
    this.redirectUri = this.config.get<string>('MCOM_REDIRECT_URI') || 'http://localhost:9024/auth/callback'
    this.scopes = this.config.get<string>('MCOM_SCOPES') || 'profile email business membership packages'
  }

  /** Build the OAuth 2.0 authorization URL the browser is redirected to. */
  getAuthorizeUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      scope: this.scopes,
      state,
    })

    return `${this.baseUrl}/api/v1/auth/sso/authorize?${params.toString()}`
  }

  /**
   * Exchange the temporary OAuth code for Central tokens, then fetch the full
   * profile (incl. dynamic permissions) with the freshly issued access token.
   */
  async exchangeCode(code: string): Promise<{
    accessToken: string
    refreshToken: string
    expiresIn?: number
    user: McomUserInfo
    entitlement: McomEntitlement | null
  }> {
    const basic = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64')

    const tokens = (await this.request('/api/v1/auth/sso/token', {
      method: 'POST',
      // Client credentials go in the Basic auth header — the Central DTO only
      // whitelists { code, client_id, redirect_uri } and forbids extra fields.
      body: { code, client_id: this.clientId, redirect_uri: this.redirectUri },
      headers: { Authorization: `Basic ${basic}` },
    })) as McomTokenResponse

    const accessToken = tokens?.accessToken || tokens?.access_token
    if (!accessToken) {
      throw new UnauthorizedException('MCOM Central did not issue an access token')
    }

    // Fetch the full profile for the dynamic permission map (older Central
    // versions only return the identity in the token response). The embedded
    // user, when present, is the more complete canonical snapshot.
    let profile: McomUserInfo | null = null
    try {
      profile = await this.getUserInfo(accessToken)
    } catch {
      profile = null
    }

    const user = {
      ...(profile ?? {}),
      ...(tokens.user ?? {}),
    } as McomUserInfo

    // Permissions are not part of the identity contract, so keep whichever
    // response carries them.
    user.permissions = tokens.user?.permissions ?? profile?.permissions

    if (!user.email) {
      throw new UnauthorizedException('Central Hub Solution did not return a user profile')
    }

    // Central returns the unified entitlement with the tokens. Fetch it from
    // the introspection endpoint when older versions omit it.
    let entitlement: McomEntitlement | null = tokens.entitlement ?? null
    if (!entitlement) {
      try {
        entitlement = await this.getEntitlement(accessToken)
      } catch {
        // Never block sign-in on a transient entitlement lookup failure; the
        // platform-level permission gate still applies.
        entitlement = null
      }
    }

    return {
      accessToken,
      refreshToken: tokens.refreshToken || tokens.refresh_token || '',
      expiresIn: tokens.expiresIn ?? tokens.expires_in,
      user,
      entitlement,
    }
  }

  /** Fetch the full Central profile + dynamic permissions with a Bearer token. */
  getUserInfo(accessToken: string): Promise<McomUserInfo> {
    return this.request('/api/v1/auth/sso/userinfo', {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    }) as Promise<McomUserInfo>
  }

  /** Real-time unified entitlement introspection for a logged-in user. */
  async getEntitlement(accessToken: string): Promise<McomEntitlement> {
    const res = await this.request('/api/v1/auth/sso/entitlement', {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    })

    return this.unwrapEntitlement(res)
  }

  /**
   * Pull the canonical profile directly from Central's B2B profile endpoint
   * using a short-lived RS256 service token (scope `central:read`). This works
   * even when the user's OAuth session/refresh token has expired, so profile
   * edits made on Central Hub can always be reconciled.
   */
  async fetchEcosystemProfile(
    userId: string,
  ): Promise<{ user: McomUserInfo; entitlement: McomEntitlement | null }> {
    const url = `${this.baseUrl}/api/v1/ecosystem/profiles/${encodeURIComponent(userId)}`
    const call = async () => {
      const token = await getServiceToken('mcom-central', 'central:read')
      return fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8_000),
      })
    }

    let res: Response
    try {
      res = await call()
      if (res.status === 401) {
        clearServiceTokenCache()
        res = await call()
      }
    } catch (err) {
      throw new ServiceUnavailableException(
        `MCOM Central profile lookup failed: ${err instanceof Error ? err.message : String(err)}`,
      )
    }

    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      throw new ServiceUnavailableException(
        `MCOM Central profile lookup failed (${res.status})${detail ? `: ${detail.slice(0, 200)}` : ''}`,
      )
    }

    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
    const data = (body?.data && typeof body.data === 'object'
      ? (body.data as Record<string, unknown>)
      : body) as Record<string, unknown> | null
    const rawUser = (data?.user ?? body?.user ?? data) as unknown
    if (!rawUser || typeof rawUser !== 'object' || typeof (rawUser as { email?: unknown }).email !== 'string') {
      throw new ServiceUnavailableException('MCOM Central profile response did not include a user')
    }

    return {
      user: rawUser as McomUserInfo,
      entitlement: body ? this.unwrapEntitlement(body) : null,
    }
  }

  /** Server-to-server entitlement lookup using the app's inbound API key. */
  async getEntitlementForUser(userId: string): Promise<McomEntitlement | null> {
    const apiKey = this.config.get<string>('MCOM_API_KEY') || this.config.get<string>('MCOM_SOLUTION_API_KEY') || ''
    if (!apiKey) return null

    try {
      const res = await this.request(
        `/api/v1/auth/sso/entitlement?client_id=${encodeURIComponent(this.clientId)}&user_id=${encodeURIComponent(userId)}`,
        { method: 'GET', headers: { 'X-API-Key': apiKey } },
      )

      return this.unwrapEntitlement(res)
    } catch {
      return null
    }
  }

  /**
   * Central wraps introspection responses as `{ success, entitlement, ... }`.
   * Older/alternate endpoints return the entitlement under `data`. Normalize
   * both so callers always receive the `PlatformEntitlement` itself.
   */
  private unwrapEntitlement(res: unknown): McomEntitlement {
    const body = (res ?? {}) as Record<string, unknown>

    if (body.entitlement && typeof body.entitlement === 'object') {
      return body.entitlement as McomEntitlement
    }

    const data = body.data as Record<string, unknown> | undefined
    if (data?.entitlement && typeof data.entitlement === 'object') {
      return data.entitlement as McomEntitlement
    }

    if (data && typeof data === 'object') {
      return data as McomEntitlement
    }

    return body as McomEntitlement
  }

  /** Refresh an expired Central access token. Central does not rotate refresh tokens. */
  async refreshTokens(refreshToken: string): Promise<{ accessToken: string; expiresIn: number }> {
    const res = (await this.request('/api/v1/auth/sso/token/refresh', {
      method: 'POST',
      body: { refresh_token: refreshToken },
    })) as McomTokenResponse

    const accessToken = res?.accessToken || res?.access_token
    if (!accessToken) {
      throw new UnauthorizedException('MCOM Central refresh failed')
    }

    return { accessToken, expiresIn: res.expiresIn ?? res.expires_in ?? 300 }
  }

  /** The dynamic permission key Central uses for this platform (e.g. canAccess_vcard). */
  get platformPermissionKey(): string {
    return `canAccess_${this.platformSlug.toLowerCase().replace(/[^a-z0-9]/g, '_')}`
  }

  /** Configured platform slug (e.g. `vcards`). */
  get platformSlugName(): string {
    return this.platformSlug
  }

  /**
   * Fetch freshly calculated permissions via the HMAC-signed data-sharing API
   * (server-to-server, Task 6 scheme). GET requests sign the empty body.
   */
  async fetchPermissions(mcomUserId: string): Promise<Record<string, boolean>> {
    const res = (await this.request(`/api/v1/data/user/${encodeURIComponent(mcomUserId)}/permissions`, {
      method: 'GET',
    })) as { data?: Record<string, boolean> }

    return (res?.data ?? res) as Record<string, boolean>
  }

  // ── entitlement (what plans the user owns) ─────────────────────────────────

  /**
   * The platform packages a user purchased on MCOM Central. `externalPlanId`
   * is the plan UUID that Central mirrors from Vcard's `/api/v1/system/plans`,
   * so it resolves back to a local Plan for quota/feature enforcement.
   */
  async getUserPackages(mcomUserId: string): Promise<McomUserPackage[]> {
    const res = (await this.request(`/api/v1/data/user/${encodeURIComponent(mcomUserId)}/packages`, {
      method: 'GET',
    })) as { data?: McomUserPackage[] }

    return Array.isArray(res?.data) ? res.data : []
  }

  /** The user's active Vcard package, if any. */
  async getActiveVcardPackage(mcomUserId: string): Promise<McomUserPackage | null> {
    const packages = await this.getUserPackages(mcomUserId)
    const slug = this.platformSlug.toLowerCase()
    const match = packages.find(
      (pkg) =>
        String(pkg.status || '').toLowerCase() === 'active' &&
        (String(pkg.platformName || '').toLowerCase() === slug ||
          String(pkg.platformName || '').toLowerCase().includes('vcard')),
    )
    return match ?? null
  }

  // ── signed transport ────────────────────────────────────────────────────────

  private async request(path: string, opts: RequestOptions): Promise<unknown> {
    const url = `${this.baseUrl}${path}`
    const rawBody = opts.body !== undefined ? JSON.stringify(opts.body) : ''
    // Console-registered apps authenticate with the body-signed HMAC scheme:
    // X-Mcom-Client-ID + X-Mcom-Signature: sha256=<HMAC(rawBody)>. This is what
    // MCOM Solutions' HmacAuthGuard (data-sharing) and WalletHmacGuard expect.
    // The legacy X-Service-Id/X-Timestamp/X-Signature scheme only whitelists a
    // fixed set of services (rewards/spin/mall/audit/expo) and does NOT include
    // mcom-vcard, so it must not be used here.
    const signature = createHmac('sha256', this.hmacSecret).update(rawBody).digest('hex')

    let res: Response
    try {
      res = await fetch(url, {
        method: opts.method,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Mcom-Client-ID': this.clientId,
          'X-Mcom-Signature': `sha256=${signature}`,
          ...(opts.headers || {}),
        },
        body: opts.method === 'POST' ? rawBody : undefined,
      })
    } catch (err) {
      throw new ServiceUnavailableException(
        `MCOM Central unreachable at ${this.baseUrl}: ${err instanceof Error ? err.message : String(err)}`,
      )
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '')

      if (res.status === 401 || res.status === 403) {
        // Surface Central's own message (e.g. "Invalid authorization code")
        // instead of a generic wrapper — otherwise single-use code exhaustion
        // or credential problems are indistinguishable.
        const detail = this.extractMessage(text)
        throw new UnauthorizedException(
          detail ? `MCOM Central rejected the request (${res.status}): ${detail}` : `MCOM Central rejected the request (${res.status})`,
        )
      }
      if (res.status === 400) {
        throw new BadRequestException(`MCOM Central bad request: ${text.slice(0, 300)}`)
      }

      throw new ServiceUnavailableException(`MCOM Central error (${res.status}): ${text.slice(0, 300)}`)
    }

    const text = await res.text()
    if (!text) return {}

    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }

  /** Best-effort pull of Central's human-readable error message from its response body. */
  private extractMessage(body: string): string | null {
    if (!body) return null
    try {
      const parsed = JSON.parse(body) as { message?: unknown }
      if (typeof parsed?.message === 'string') return parsed.message.slice(0, 300)
    } catch {
      // fall through to the raw snippet
    }
    return body.slice(0, 300) || null
  }
}