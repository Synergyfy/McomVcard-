import { buildPersonalizationContext, resolvePersonalizationDeep } from './personalization.util'

describe('personalization.util', () => {
  const card = {
    name: 'Business VCard',
    slug: 'vanna-card',
    urlSlug: null,
    owner: {
      firstName: 'Vanna',
      lastName: 'Sparks',
      email: 'vanna@example.com',
      phone: '+15550001111',
      jobTitle: 'Founder',
      companyName: 'Fallback Co',
      mcomMembershipTier: 'Pro+',
    },
    business: {
      name: 'Vanna Sparks Studio',
      email: 'hello@vanna.example',
      phone: '+15550002222',
      website: 'https://vanna.example',
      category: { name: 'Design' },
      locations: [{ address: '1 High Street', city: 'London', country: 'UK' }],
    },
    profile: {
      displayName: 'Vanna',
      bio: 'Designer',
      jobTitle: 'Creative Director',
      email: null,
      phone: null,
      location: null,
      website: null,
    },
  } as any

  it('builds a context from owner, profile and business data', () => {
    const context = buildPersonalizationContext(card)
    expect(context.fullname).toBe('Vanna Sparks')
    expect(context.first_name).toBe('Vanna')
    expect(context.last_name).toBe('Sparks')
    expect(context.designation).toBe('Creative Director')
    expect(context.business_name).toBe('Vanna Sparks Studio')
    expect(context.business_address).toBe('1 High Street, London, UK')
    expect(context.sector).toBe('Design')
    expect(context.membership).toBe('Pro+')
  })

  it('resolves nested section content without touching dates or unknown tokens', () => {
    const context = buildPersonalizationContext(card)
    const created = new Date('2026-01-01T00:00:00.000Z')
    const content = {
      createdAt: created,
      values: {
        name: '{fullname}',
        description: 'Welcome to {business_name} at {business_address}',
        unknown: '{not_a_token}',
      },
      blocks: ['Call {phone}', 'Visit {website}'],
    }

    const resolved = resolvePersonalizationDeep(content, context)
    expect(resolved.values.name).toBe('Vanna Sparks')
    expect(resolved.values.description).toBe('Welcome to Vanna Sparks Studio at 1 High Street, London, UK')
    expect(resolved.values.unknown).toBe('{not_a_token}')
    expect(resolved.blocks).toEqual(['Call +15550001111', 'Visit https://vanna.example'])
    expect(resolved.createdAt).toBe(created)
  })
})
