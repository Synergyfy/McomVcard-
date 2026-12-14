import { Card } from './entities/card.entity'
import { Season } from '../seasons/entities/season.entity'

/**
 * Placeholder personalisation for issued VCard content.
 *
 * Template authors can write tokens such as {fullname} or {business_name}.
 * When a card is rendered, the API resolves every token in the card content
 * against the card owner, business profile, card metadata and current season.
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
    mcomMembershipLevel?: string | null
    mcomMembershipTier?: string | null
    mcomRole?: string | null
  } | null
  business?: {
    name?: string | null
    slug?: string | null
    email?: string | null
    phone?: string | null
    website?: string | null
    category?: { name?: string | null } | null
    locations?: { address?: string | null; city?: string | null; state?: string | null; country?: string | null }[]
  } | null
  profile?: {
    displayName?: string | null
    bio?: string | null
    jobTitle?: string | null
    email?: string | null
    phone?: string | null
    location?: string | null
    website?: string | null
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

    business_name: firstNonEmpty(business?.name, user?.companyName),
    company_name: firstNonEmpty(business?.name, user?.companyName),
    business_email: firstNonEmpty(business?.email, user?.email),
    business_phone: firstNonEmpty(business?.phone, user?.phone),
    business_website: firstNonEmpty(business?.website, user?.companyWebsite, profile?.website),
    business_address: businessAddress,
    sector: firstNonEmpty(business?.category?.name, user?.companyIndustry),
    website: firstNonEmpty(profile?.website, business?.website, user?.companyWebsite),
    location: firstNonEmpty(profile?.location, businessAddress),
    bio: clean(profile?.bio),

    card_name: clean(card.name),
    card_url: cardUrl,
    card_slug: clean(card.urlSlug || card.slug),
    season: clean(season?.name),
    membership: firstNonEmpty(user?.mcomMembershipTier, user?.mcomMembershipLevel),
  }
}

const TOKEN_PATTERN = /\{(\w+)\}/g

export function resolvePersonalizationText(text: string, context: PersonalizationContext): string {
  return text.replace(TOKEN_PATTERN, (token, key: string) => (
    Object.prototype.hasOwnProperty.call(context, key) ? context[key] : token
  ))
}

export function resolvePersonalizationDeep<T>(value: T, context: PersonalizationContext): T {
  if (typeof value === 'string') return resolvePersonalizationText(value, context) as unknown as T
  if (value instanceof Date) return value
  if (Array.isArray(value)) return value.map(item => resolvePersonalizationDeep(item, context)) as unknown as T
  if (value && typeof value === 'object') {
    const next: Record<string, unknown> = {}
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      next[key] = resolvePersonalizationDeep(nested, context)
    }
    return next as T
  }
  return value
}
