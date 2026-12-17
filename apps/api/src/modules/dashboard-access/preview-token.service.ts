import { Injectable, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import * as crypto from 'crypto'
import * as jwt from 'jsonwebtoken'

const PREVIEW_AUDIENCE = 'dashboard-access-preview'
const PREVIEW_TYPE = 'dashboard_access_preview'
const PREVIEW_ISSUER = 'mcom-vcard'

export interface PreviewTokenActor {
  id?: string
  email?: string
}

@Injectable()
export class PreviewTokenService {
  private readonly secret: string
  private readonly ttlSeconds: number

  constructor(private readonly config: ConfigService) {
    const baseSecret = config.get<string>('JWT_SECRET') || process.env.JWT_SECRET || ''
    if (!baseSecret) {
      throw new Error('JWT_SECRET is required to derive the preview signing secret')
    }
    // Preview tokens are signed with a derived secret, never the normal JWT
    // secret, so they can never authenticate against regular/member/admin APIs.
    this.secret = crypto
      .createHmac('sha256', baseSecret)
      .update('dashboard-access-preview-token-v1')
      .digest('hex')
    const configuredTtl = Number(
      config.get<string | number>('DASHBOARD_ACCESS_PREVIEW_TTL_SECONDS') ||
        process.env.DASHBOARD_ACCESS_PREVIEW_TTL_SECONDS ||
        120,
    )
    this.ttlSeconds = Number.isFinite(configuredTtl) ? Math.min(Math.max(configuredTtl, 30), 3600) : 120
  }

  mint(actor: PreviewTokenActor = {}): { token: string; expiresIn: number; expiresAt: string; previewPath: string } {
    const now = Math.floor(Date.now() / 1000)
    const exp = now + this.ttlSeconds
    const token = jwt.sign(
      {
        type: PREVIEW_TYPE,
        sub: actor.id,
        email: actor.email,
        scope: 'dashboard-access-preview',
        jti: crypto.randomUUID(),
        iat: now,
      },
      this.secret,
      {
        algorithm: 'HS256',
        audience: PREVIEW_AUDIENCE,
        issuer: PREVIEW_ISSUER,
        expiresIn: this.ttlSeconds,
      },
    )
    return {
      token,
      expiresIn: this.ttlSeconds,
      expiresAt: new Date(exp * 1000).toISOString(),
      previewPath: '/preview/dashboard-access',
    }
  }

  verify(token: string): { valid: true; expiresAt: string; actor: { id: string; email: string | null } } {
    try {
      if (!token || typeof token !== 'string') throw new Error('Missing preview token')
      const payload = jwt.verify(token, this.secret, {
        algorithms: ['HS256'],
        audience: PREVIEW_AUDIENCE,
        issuer: PREVIEW_ISSUER,
      }) as jwt.JwtPayload & { type?: string; sub?: string; email?: string; scope?: string }

      if (
        !payload ||
        payload.type !== PREVIEW_TYPE ||
        payload.scope !== 'dashboard-access-preview' ||
        typeof payload.sub !== 'string' ||
        !payload.jti ||
        typeof payload.exp !== 'number'
      ) {
        throw new Error('Invalid preview token claims')
      }

      return {
        valid: true,
        expiresAt: new Date(payload.exp * 1000).toISOString(),
        actor: { id: payload.sub, email: payload.email ?? null },
      }
    } catch {
      throw new UnauthorizedException({
        error: 'INVALID_PREVIEW_TOKEN',
        code: 'INVALID_PREVIEW_TOKEN',
        message: 'Preview token is invalid or has expired',
      })
    }
  }
}
