import { affiliateReferralUrl, AffiliateResponseDto } from './affiliate-response.dto'
import type { Affiliate } from '../entities/affiliate.entity'

describe('affiliateReferralUrl', () => {
  const originalWeb = process.env.WEB_PUBLIC_URL
  const originalApi = process.env.API_PUBLIC_URL

  afterEach(() => {
    if (originalWeb === undefined) delete process.env.WEB_PUBLIC_URL
    else process.env.WEB_PUBLIC_URL = originalWeb
    if (originalApi === undefined) delete process.env.API_PUBLIC_URL
    else process.env.API_PUBLIC_URL = originalApi
  })

  it('uses the configured public web URL', () => {
    process.env.WEB_PUBLIC_URL = 'https://cards.example.com/'
    delete process.env.API_PUBLIC_URL

    expect(affiliateReferralUrl('AFF-1')).toBe('https://cards.example.com/ref/AFF-1')
  })

  it('strips a trailing /api and falls back to the API URL', () => {
    delete process.env.WEB_PUBLIC_URL
    process.env.API_PUBLIC_URL = 'https://api.example.com/api'

    expect(affiliateReferralUrl('AFF-1')).toBe('https://api.example.com/ref/AFF-1')
  })

  it('serialises the referral link on the affiliate response', () => {
    process.env.WEB_PUBLIC_URL = 'https://cards.example.com'
    delete process.env.API_PUBLIC_URL

    const affiliate = {
      id: 'aff-1',
      userId: 'user-1',
      affiliateCode: 'AFF-1',
      status: 'active',
      joinedAt: new Date('2026-01-01T00:00:00Z'),
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    } as Affiliate

    expect(AffiliateResponseDto.fromEntity(affiliate, 0, 0, 0).referral_link).toBe(
      'https://cards.example.com/ref/AFF-1',
    )
  })
})
