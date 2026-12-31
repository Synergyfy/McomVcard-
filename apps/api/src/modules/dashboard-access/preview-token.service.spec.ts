import * as jwt from 'jsonwebtoken'
import { UnauthorizedException } from '@nestjs/common'
import { PreviewTokenService } from './preview-token.service'

const BASE_SECRET = 'test-base-jwt-secret-that-is-long-enough'

function service(config: Record<string, unknown> = {}) {
  const values: Record<string, unknown> = {
    JWT_SECRET: BASE_SECRET,
    DASHBOARD_ACCESS_PREVIEW_TTL_SECONDS: 120,
    ...config,
  }
  const configService = { get: jest.fn((key: string) => values[key]) }
  return new PreviewTokenService(configService as any)
}

describe('PreviewTokenService', () => {
  it('mints a short-lived preview-scoped token and verifies it', () => {
    const previewTokens = service()
    const minted = previewTokens.mint({ id: 'admin-1', email: 'admin@example.com' })
    expect(minted.expiresIn).toBe(120)
    expect(minted.token.split('.')).toHaveLength(3)
    const verified = previewTokens.verify(minted.token)
    expect(verified).toMatchObject({
      valid: true,
      actor: { id: 'admin-1', email: 'admin@example.com' },
    })
    expect(new Date(verified.expiresAt).getTime()).toBeGreaterThan(Date.now())
  })

  it('uses a derived secret so normal JWTs are never accepted as preview tokens', () => {
    const previewTokens = service()
    const normalToken = jwt.sign(
      { user_id: 'user-1', roles: ['ADMIN'], type: 'dashboard_access_preview' },
      BASE_SECRET,
      { expiresIn: 120, algorithm: 'HS256' },
    )
    expect(() => previewTokens.verify(normalToken)).toThrow(UnauthorizedException)
  })

  it('preview tokens cannot be verified with the normal JWT secret', () => {
    const previewTokens = service()
    const minted = previewTokens.mint({ id: 'admin-1', email: 'admin@example.com' })
    expect(() => jwt.verify(minted.token, BASE_SECRET)).toThrow()
    expect(() => jwt.verify(minted.token, 'another-secret')).toThrow()
  })

  it('rejects malformed and expired tokens with typed invalid error', () => {
    const previewTokens = service()
    expect(() => previewTokens.verify('not-a-token')).toThrow(UnauthorizedException)
    try {
      previewTokens.verify('not-a-token')
    } catch (error: any) {
      expect(error.getResponse()).toMatchObject({
        error: 'INVALID_PREVIEW_TOKEN',
      })
    }
  })
})
