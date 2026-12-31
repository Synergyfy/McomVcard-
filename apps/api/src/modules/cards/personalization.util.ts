import { Card } from './entities/card.entity'
import { Season } from '../seasons/entities/season.entity'

/**
 * Placeholder personalisation for issued VCard content.
 *
 * Template authors can write tokens such as {fullname}, {business_name},
 * {logo} or camelCase variants like {firstName}/{businessName}. When a card
 * is rendered, the API resolves every token in the card content against the
 * card owner, business profile, card metadata and current season.
 */
export type PersonalizationContext = Record<string, string>

type PersonalizationCard = Card & {
  owner?: {
    firstName?: string | null
    lastName?: string | null
    email?: string | null
    phone?: string | null
    jobTitle?: string | null
    address?: string | null
    postcode?: string | null
    country?: string | null
    companyName?: string | null
    companyIndustry?: string | null
    companyWebsite?: string | null
    companyLogo?: string | null
    mcomMembershipLevel?: string | null
    mcomMembershipTier?: string | null
    mcomRole?: string | null
  } | null
  business?: {
    name?: string | null
    slug?: string | null
    description?: string | null
    email?: string | null
    phone?: string | null
    website?: string | null
    category?: { name?: string | null } | null
    locations?: { address?: string | null; city?: string | null; state?: string | null; country?: string | null }[]
    brands?: { logoUrl?: string | null }[]
    owner?: {
      email?: string | null
      phone?: string | null
      companyName?: string | null
      companyLogo?: string | null
      companyWebsite?: string | null
    } | null
  } | null
  profile?: {
    displayName?: string | null
    bio?: string | null
    jobTitle?: string | null
    email?: string | null
    phone?: string | null
    avatar?: string | null
    location?: string | null
    website?: string | null
  } | null
  customization?: {
    logo?: string | null
  } | null
}

function clean(value?: string | null): string {
  return (value ?? '').trim()
}

function firstNonEmpty(...values: (string | null | undefined)[]): string {
  for (const value of values) {
    const text = clean(value)
    if (text) return text
  }
  return ''
}

export function buildPersonalizationContext(card: PersonalizationCard, season?: Season | null): PersonalizationContext {
  const user = card.owner
  const business = card.business
  const profile = card.profile
  const location = business?.locations?.[0]

  const fullName = firstNonEmpty(
    [clean(user?.firstName), clean(user?.lastName)].filter(Boolean).join(' '),
    profile?.displayName,
    business?.name,
  )

  const businessAddress = firstNonEmpty(
    [location?.address, location?.city, location?.state, location?.country].map(clean).filter(Boolean).join(', '),
    [user?.address, user?.postcode, user?.country].map(clean).filter(Boolean).join(', '),
    profile?.location,
  )

  const webBase = clean(process.env.WEB_PUBLIC_URL).replace(/\/$/, '')
  const cardUrl = webBase ? `${webBase}/c/${card.urlSlug || card.slug}` : `/c/${card.urlSlug || card.slug}`

  const brandLogo = business?.brands?.find(brand => clean(brand.logoUrl))?.logoUrl
  const logo = firstNonEmpty(
    card.customization?.logo,
    brandLogo,
    business?.owner?.companyLogo,
    user?.companyLogo,
    profile?.avatar,
  )
  const photo = firstNonEmpty(
    profile?.avatar,
    card.customization?.logo,
    brandLogo,
    business?.owner?.companyLogo,
    user?.companyLogo,
  )
  const membership = firstNonEmpty(user?.mcomMembershipTier, user?.mcomMembershipLevel)

  return {
    fullname: fullName,
    full_name: fullName,
    name: firstNonEmpty(profile?.displayName, fullName),
    first_name: clean(user?.firstName),
    last_name: clean(user?.lastName),
    name_prefix: '',
    designation: firstNonEmpty(profile?.jobTitle, user?.jobTitle),
    department: firstNonEmpty(user?.companyIndustry),
    role: clean(user?.mcomRole),

    email: firstNonEmpty(profile?.email, user?.email),
    phone: firstNonEmpty(profile?.phone, user?.phone),

    business_name: firstNonEmpty(business?.name, business?.owner?.companyName, user?.companyName),
    company_name: firstNonEmpty(business?.name, business?.owner?.companyName, user?.companyName),
    business_description: clean(business?.description),
    business_email: firstNonEmpty(business?.email, business?.owner?.email, user?.email),
    business_phone: firstNonEmpty(business?.phone, business?.owner?.phone, user?.phone),
    business_website: firstNonEmpty(business?.website, business?.owner?.companyWebsite, user?.companyWebsite, profile?.website),
    business_address: businessAddress,
    sector: firstNonEmpty(business?.category?.name, user?.companyIndustry),
    website: firstNonEmpty(profile?.website, business?.website, business?.owner?.companyWebsite, user?.companyWebsite),
    location: firstNonEmpty(profile?.location, businessAddress),
    bio: clean(profile?.bio),

    logo,
    business_logo: logo,
    company_logo: logo,
    photo,
    avatar: photo,
    profile_photo: photo,
    member_photo: photo,

    card_name: clean(card.name),
    card_url: cardUrl,
    card_slug: clean(card.urlSlug || card.slug),
    season: clean(season?.name),
    membership,
    membership_level: membership,
    membership_tier: membership,
    tier: membership,
  }
}

const TOKEN_PATTERN = /\{(\w+)\}/g

function normalizeTokenKey(key: string): string {
  return key.replace(/[_\-\s{}]/g, '').toLowerCase()
}

function buildLookup(context: PersonalizationContext): Map<string, string> {
  const lookup = new Map<string, string>()
  for (const [key, value] of Object.entries(context)) {
    lookup.set(normalizeTokenKey(key), value)
  }
  return lookup
}

function resolveToken(key: string, context: PersonalizationContext, lookup: Map<string, string>): string | undefined {
  if (Object.prototype.hasOwnProperty.call(context, key)) return context[key]
  return lookup.get(normalizeTokenKey(key))
}

export function resolvePersonalizationText(text: string, context: PersonalizationContext): string {
  return resolvePersonalizationTextWithLookup(text, context, buildLookup(context))
}

function resolvePersonalizationTextWithLookup(text: string, context: PersonalizationContext, lookup: Map<string, string>): string {
  return text.replace(TOKEN_PATTERN, (token, key: string) => {
    const resolved = resolveToken(key, context, lookup)
    return resolved !== undefined ? resolved : token
  })
}

export function resolvePersonalizationDeep<T>(value: T, context: PersonalizationContext): T {
  const lookup = buildLookup(context)
  const resolveValue = (input: unknown): unknown => {
    if (typeof input === 'string') return resolvePersonalizationTextWithLookup(input, context, lookup)
    if (input instanceof Date) return input
    if (Array.isArray(input)) return input.map(resolveValue)
    if (input && typeof input === 'object') {
      const next: Record<string, unknown> = {}
      for (const [key, nested] of Object.entries(input as Record<string, unknown>)) {
        next[key] = resolveValue(nested)
      }
      return next
    }
    return input
  }
  return resolveValue(value) as T
}
