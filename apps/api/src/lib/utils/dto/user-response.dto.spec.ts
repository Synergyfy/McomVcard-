import { UserResponseDto } from './user-response.dto'

function user(overrides: Record<string, unknown> = {}): any {
  return {
    id: 'user-1',
    email: 'user@example.com',
    firstName: 'Regular',
    lastName: 'User',
    phone: null,
    status: 'active',
    isVerified: true,
    emailVerifiedAt: null,
    language: 'en',
    themeMode: 'light',
    notificationPrefs: {},
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    mcomRole: null,
    mcomProfileType: null,
    ...overrides,
  }
}

describe('UserResponseDto', () => {
  it('maps local roles to the dashboard identity for email/password accounts', () => {
    const dto = UserResponseDto.fromEntity(user(), ['USER', 'CUSTOMER'])
    expect(dto.role).toBe('CUSTOMER')
    expect(dto.profile_type).toBe('CUSTOMER')
    expect(dto.roles).toEqual(['USER', 'CUSTOMER'])
  })

  it('prefers business ownership over a generic user role', () => {
    const dto = UserResponseDto.fromEntity(user(), ['USER', 'BUSINESS_OWNER'])
    expect(dto.role).toBe('BUSINESS_OWNER')
  })

  it('keeps the Central role as the source of truth when present', () => {
    const dto = UserResponseDto.fromEntity(
      user({ mcomRole: 'ADMIN', mcomProfileType: 'ADMIN' }),
      ['BUSINESS_OWNER'],
    )
    expect(dto.role).toBe('ADMIN')
    expect(dto.profile_type).toBe('ADMIN')
  })
})
