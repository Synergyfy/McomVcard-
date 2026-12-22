/* ------------------------------------------------------------------ */
/*  Personalisation placeholders                                       */
/*  Admin templates can contain tokens such as {fullname}, {logo} or   */
/*  {business_name}. When a card is claimed/rendered the API replaces  */
/*  them with the card owner's details. The helpers below keep token   */
/*  names forgiving (typed {firstName} / {businessName} are normalised */
/*  to the canonical snake_case keys) and provide sample values for    */
/*  admin previews.                                                    */
/* ------------------------------------------------------------------ */

const LOGO_SAMPLE = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#f97316"/><text x="32" y="43" font-family="Arial,Helvetica,sans-serif" font-size="32" font-weight="700" text-anchor="middle" fill="#ffffff">M</text></svg>`,
)}`

const PHOTO_SAMPLE = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#ffedd5"/><circle cx="32" cy="24" r="11" fill="#ea580c"/><path d="M12 60c2-12 10-18 20-18s18 6 20 18" fill="#ea580c"/></svg>`,
)}`

export interface PersonalizationTokenDef {
  token: string
  label: string
  sample: string
}

export const PERSONALIZATION_TOKEN_DEFS: PersonalizationTokenDef[] = [
  { token: '{fullname}', label: 'Full name', sample: 'John Smith' },
  { token: '{first_name}', label: 'First name', sample: 'John' },
  { token: '{last_name}', label: 'Last name', sample: 'Smith' },
  { token: '{name_prefix}', label: 'Name prefix', sample: 'Mr' },
  { token: '{designation}', label: 'Designation / job title', sample: 'Owner' },
  { token: '{department}', label: 'Department', sample: 'Sales' },
  { token: '{role}', label: 'Role', sample: 'Owner' },
  { token: '{email}', label: 'Email address', sample: 'john.smith@example.com' },
  { token: '{phone}', label: 'Phone number', sample: '+1 234 567 890' },
  { token: '{membership}', label: 'Membership level', sample: 'Gold' },
  { token: '{business_name}', label: 'Business name', sample: 'MCOM Studio' },
  { token: '{company_name}', label: 'Company name', sample: 'MCOM Studio' },
  { token: '{business_email}', label: 'Business email', sample: 'hello@mcom.example' },
  { token: '{business_phone}', label: 'Business phone', sample: '+1 234 567 890' },
  { token: '{business_website}', label: 'Business website', sample: 'mcom.example' },
  { token: '{business_address}', label: 'Business address', sample: '123 Main Street, New York' },
  { token: '{sector}', label: 'Sector', sample: 'Retail & Fashion' },
  { token: '{website}', label: 'Website', sample: 'mcom.example' },
  { token: '{location}', label: 'Location', sample: 'New York, USA' },
  { token: '{bio}', label: 'Bio / description', sample: 'Short bio about the cardholder' },
  { token: '{logo}', label: 'Business / company logo', sample: LOGO_SAMPLE },
  { token: '{photo}', label: 'Member photo / avatar', sample: PHOTO_SAMPLE },
  { token: '{card_name}', label: 'Card name', sample: 'Gold Member Card' },
  { token: '{card_url}', label: 'Card public URL', sample: 'vcard.mcom/c/this-card' },
  { token: '{card_slug}', label: 'Card slug', sample: 'this-card' },
  { token: '{season}', label: 'Active season', sample: 'Holiday Season 2026' },
]

export const ALL_PERSONALIZATION_TOKENS = PERSONALIZATION_TOKEN_DEFS.map(d => d.token)

export const PERSONALIZATION_SAMPLES: Record<string, string> = Object.fromEntries(
  PERSONALIZATION_TOKEN_DEFS.map(d => [d.token.slice(1, -1), d.sample]),
)

/* Curated sets used by the card template builder field editors. */
export const MEMBER_TOKENS = ['{fullname}', '{first_name}', '{last_name}', '{name_prefix}', '{designation}', '{email}', '{phone}', '{membership}']
export const BUSINESS_TOKENS = ['{business_name}', '{logo}', '{sector}', '{business_email}', '{business_phone}', '{business_website}', '{business_address}', '{website}']
export const MEDIA_TOKENS = ['{logo}', '{photo}']
export const CARD_TOKENS = ['{card_name}', '{card_url}', '{card_slug}', '{season}']
export const CORE_TOKENS = [
  '{fullname}', '{first_name}', '{last_name}', '{designation}', '{email}', '{phone}', '{membership}',
  '{business_name}', '{logo}', '{photo}', '{business_address}', '{website}', '{card_url}',
]

/* Typed tokens are forgiving: camelCase, kebab-case and snake_case all
   normalise to the canonical snake_case keys the API resolves. */
const TOKEN_ALIASES: Record<string, string> = (() => {
  const map: Record<string, string> = {}
  const flat = (value: string) => value.replace(/[_\-\s{}]/g, '').toLowerCase()
  for (const def of PERSONALIZATION_TOKEN_DEFS) {
    const canonical = def.token.slice(1, -1)
    map[flat(canonical)] = canonical
  }
  return {
    ...map,
    /* Friendly aliases */
    name: 'fullname',
    full_name: 'fullname',
    membername: 'fullname',
    member_name: 'fullname',
    firstname: 'first_name',
    lastname: 'last_name',
    nameprefix: 'name_prefix',
    jobtitle: 'designation',
    job_title: 'designation',
    businessname: 'business_name',
    brandname: 'business_name',
    brand_name: 'business_name',
    companyname: 'company_name',
    companylogo: 'logo',
    company_logo: 'logo',
    businesslogo: 'logo',
    business_logo: 'logo',
    brandlogo: 'logo',
    brand_logo: 'logo',
    logoimage: 'logo',
    logo_image: 'logo',
    avatar: 'photo',
    profilephoto: 'photo',
    profile_photo: 'photo',
    profileimage: 'photo',
    profile_image: 'photo',
    memberphoto: 'photo',
    member_photo: 'photo',
    headshot: 'photo',
    tier: 'membership',
    membershiplevel: 'membership',
    membership_level: 'membership',
    membershiptier: 'membership',
    membership_tier: 'membership',
    businessemail: 'business_email',
    businessphone: 'business_phone',
    businesswebsite: 'business_website',
    businessaddress: 'business_address',
    cardname: 'card_name',
    cardurl: 'card_url',
    cardslug: 'card_slug',
    about: 'bio',
    description: 'bio',
  }
})()

function canonicalTokenKey(rawKey: string): string | null {
  const flat = rawKey.replace(/[_\-\s{}]/g, '').toLowerCase()
  return TOKEN_ALIASES[flat] ?? null
}

export function normalizePersonalizationText(text: string): string {
  if (!text || !text.includes('{')) return text
  return text.replace(/\{([^{}\s]+)\}/g, (match, key: string) => {
    const canonical = canonicalTokenKey(key)
    return canonical ? `{${canonical}}` : match
  })
}

export function fillPersonalizationText(text: string, context: Record<string, string> = PERSONALIZATION_SAMPLES): string {
  if (!text || !text.includes('{')) return text
  const normalized = normalizePersonalizationText(text)
  return normalized.replace(/\{(\w+)\}/g, (match, key: string) => {
    if (Object.prototype.hasOwnProperty.call(context, key)) return context[key]
    const canonical = canonicalTokenKey(key)
    if (canonical && Object.prototype.hasOwnProperty.call(context, canonical)) return context[canonical]
    return match
  })
}

export function fillPersonalizationDeep<T>(value: T, context: Record<string, string> = PERSONALIZATION_SAMPLES): T {
  if (typeof value === 'string') return fillPersonalizationText(value, context) as unknown as T
  if (value instanceof Date) return value
  if (Array.isArray(value)) return value.map(item => fillPersonalizationDeep(item, context)) as unknown as T
  if (value && typeof value === 'object') {
    const next: Record<string, unknown> = {}
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      next[key] = fillPersonalizationDeep(nested, context)
    }
    return next as T
  }
  return value
}

export function isPersonalizationToken(value: string): boolean {
  return /^\{[^{}\s]+\}$/.test(value.trim())
}
