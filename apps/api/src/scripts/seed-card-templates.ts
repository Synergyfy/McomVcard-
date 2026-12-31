import 'reflect-metadata'
import { appDataSource } from '../data-source'
import { Template } from '../modules/cards/entities/template.entity'

/* ------------------------------------------------------------------ */
/*  Demo short-card templates (85 × 55 mm)                             */
/*                                                                     */
/*  Seeds personalisable Business Card and Consumer Card templates so   */
/*  the admin template pages have data to explore. Every cardholder /   */
/*  business field is a {token} resolved when a card is claimed/rendered. */
/*  Idempotent by template code. Run with:                              */
/*  pnpm --filter api seed:card-templates                               */
/* ------------------------------------------------------------------ */

type Face = 'front' | 'back'
type Target = 'business' | 'consumer'

interface SectionSeed {
  face: Face
  schemaId: string
  name: string
  values?: Record<string, string>
  items?: Record<string, Record<string, string>[]>
}

interface TemplateSeed {
  code: string
  slug: string
  name: string
  category: string
  target: Target
  sections: SectionSeed[]
  friendsFamily?: Record<string, unknown>
  requiredTierNames?: string[]
}

const CARD_SIZE = { widthMm: 85, heightMm: 55, bleedMm: 3 }

function section(
  face: Face,
  schemaId: string,
  name: string,
  values: Record<string, string> = {},
  items: Record<string, Record<string, string>[]> = {},
) {
  return {
    uid: `${schemaId}-${face}`,
    face,
    schemaId,
    name,
    enabled: true,
    values,
    items,
    blocks: [] as unknown[],
  }
}

function friendsFamily(tiers: string[] | null, enabled: boolean) {
  return {
    enabled,
    tiers: tiers ?? [],
    showBadge: enabled,
    badgeLabel: 'F&F',
    walletEnabled: true,
    giftCardsEnabled: true,
    cashbackEnabled: false,
  }
}

const TEMPLATE_SEEDS: TemplateSeed[] = [
  {
    code: 'BCT-900001',
    slug: 'aurora-business-card',
    name: 'Aurora Business Card',
    category: 'Premium',
    target: 'business',
    sections: [
      section('front', 'background', 'Background', {
        image: '',
        bgColor: '',
        gradientFrom: '#0b1220',
        gradientTo: '#1d4ed8',
      }),
      section('front', 'branding', 'Branding & Logo', {
        logo: '{logo}',
        brandName: '{business_name}',
        tagline: '{designation}',
      }),
      section('front', 'memberPhoto', 'Member Identity', {
        photo: '{photo}',
        memberName: '{fullname}',
        membershipLabel: '{designation}',
      }),
      section('front', 'tierBadge', 'Membership Badge', {
        tier: 'Premium',
        level: '{membership}',
        showIcon: 'true',
      }),
      section('front', 'qr', 'QR Code', {
        position: 'Bottom Right',
        size: 'Medium',
        url: '{card_url}',
        qrMode: 'Generate by System',
        heading: 'Scan to connect',
        qrType: 'Open this VCard',
        qrDynamic: 'false',
        qrColor: '#0f172a',
        qrBgColor: '#ffffff',
        qrStyle: 'rounded',
      }),
      section(
        'back',
        'contactInfo',
        'Contact Info',
        {},
        {
          rows: [
            { type: 'Phone', label: 'Call', value: '{business_phone}' },
            { type: 'Email', label: 'Email', value: '{business_email}' },
            { type: 'Address', label: 'Address', value: '{business_address}' },
          ],
        },
      ),
      section('back', 'terms', 'Terms & Instructions', {
        termsText: 'Property of {business_name}. If found, please return to {business_address} or call {business_phone}.',
      }),
      section('back', 'footerBranding', 'Footer Logo', {
        logo: '{logo}',
        tagline: '{business_name} · Powered by MCOM',
      }),
      section('back', 'share', 'Share Card', {
        label: 'Share Card',
        destination: 'Open this VCard',
      }),
      section('back', 'exchange', 'Exchange Contact', {
        label: 'Exchange Contact',
        description: 'Tap to swap details with {fullname}',
      }),
    ],
    friendsFamily: friendsFamily(null, false),
  },
  {
    code: 'BCT-900002',
    slug: 'heritage-cafe-card',
    name: 'Heritage Café Card',
    category: 'Standard',
    target: 'business',
    sections: [
      section('front', 'background', 'Background', {
        image: '',
        bgColor: '',
        gradientFrom: '#2a1207',
        gradientTo: '#c2410c',
      }),
      section('front', 'branding', 'Branding & Logo', {
        logo: '{logo}',
        brandName: '{business_name}',
        tagline: '{designation}',
      }),
      section('front', 'tierBadge', 'Membership Badge', {
        tier: 'Premium',
        level: '{membership}',
        showIcon: 'true',
      }),
      section(
        'front',
        'cardDetails',
        'Card Details',
        {},
        {
          rows: [
            { label: 'Member ID', value: '{card_slug}' },
            { label: 'Expiry', value: '{season}' },
          ],
        },
      ),
      section('front', 'memberPhoto', 'Member Identity', {
        photo: '{photo}',
        memberName: '{fullname}',
        membershipLabel: '{designation}',
      }),
      section('front', 'qr', 'QR Code', {
        position: 'Bottom Right',
        size: 'Medium',
        url: '{card_url}',
        qrMode: 'Generate by System',
        heading: 'Scan to join',
        qrType: 'Membership Page',
        qrDynamic: 'false',
        qrColor: '#7c2d12',
        qrBgColor: '#ffffff',
        qrStyle: 'dots',
      }),
      section(
        'back',
        'contactInfo',
        'Contact Info',
        {},
        {
          rows: [
            { type: 'Address', label: 'Visit', value: '{business_address}' },
            { type: 'Phone', label: 'Call', value: '{business_phone}' },
            { type: 'Email', label: 'Email', value: '{business_email}' },
          ],
        },
      ),
      section('back', 'terms', 'Terms & Instructions', {
        termsText: '{business_name} loyalty card for {fullname} · 10% off your birthday month · One card per customer.',
      }),
      section('back', 'footerBranding', 'Footer Logo', {
        logo: '{logo}',
        tagline: '{business_name} · Powered by MCOM',
      }),
      section('back', 'share', 'Share Card', {
        label: 'Share Card',
        destination: 'Business Profile',
      }),
      section('back', 'redeem', 'Redeem Rewards', {
        label: 'Redeem Rewards',
        value: '{membership} member rewards',
        button: 'Redeem',
      }),
    ],
    friendsFamily: friendsFamily(null, false),
  },
  {
    code: 'CCT-900001',
    slug: 'gold-member-card',
    name: 'Gold Member Card',
    category: 'Gold',
    target: 'consumer',
    requiredTierNames: ['Gold', 'Gold Pro', 'Gold Pro+'],
    sections: [
      section('front', 'background', 'Background', {
        image: '',
        bgColor: '',
        gradientFrom: '#5b2c06',
        gradientTo: '#f59e0b',
      }),
      section('front', 'branding', 'Branding & Logo', {
        logo: '{logo}',
        brandName: '{business_name}',
        tagline: '{designation}',
      }),
      section('front', 'tierBadge', 'Membership Badge', {
        tier: 'Gold',
        level: '{membership}',
        showIcon: 'true',
      }),
      section('front', 'memberPhoto', 'Member Identity', {
        photo: '{photo}',
        memberName: '{fullname}',
        membershipLabel: '{membership}',
      }),
      section('front', 'qr', 'QR Code', {
        position: 'Bottom Right',
        size: 'Medium',
        url: '{card_url}',
        qrMode: 'Generate by System',
        heading: 'Scan at the till',
        qrType: 'Membership Page',
        qrDynamic: 'false',
        qrColor: '#78350f',
        qrBgColor: '#ffffff',
        qrStyle: 'rounded',
      }),
      section('front', 'rewardsProgress', 'Rewards Progress', {
        display: 'Progress Bar',
        current: '750',
        target: '1000',
      }),
      section(
        'back',
        'contactInfo',
        'Contact Info',
        {},
        {
          rows: [
            { type: 'Email', label: 'Support', value: '{business_email}' },
            { type: 'Phone', label: 'Call', value: '{business_phone}' },
            { type: 'Address', label: 'Address', value: '{business_address}' },
          ],
        },
      ),
      section('back', 'terms', 'Terms & Instructions', {
        termsText: '{business_name} membership card for {fullname} · Rewards valid at participating businesses · Membership: {membership}.',
      }),
      section('back', 'footerBranding', 'Footer Logo', {
        logo: '{logo}',
        tagline: '{business_name} · Powered by MCOM',
      }),
      section('back', 'redeem', 'Redeem Rewards', {
        label: 'Redeem Rewards',
        value: '250 points · {membership} member',
        button: 'Redeem',
      }),
      section('back', 'buildGroup', 'Build Group', {
        label: 'Build Group',
        description: 'Invite friends and grow your rewards',
        button: 'Join Group',
      }),
    ],
    friendsFamily: friendsFamily(['Gold', 'Gold Pro', 'Gold Pro+'], true),
  },
  {
    code: 'CCT-900002',
    slug: 'platinum-rewards-card',
    name: 'Platinum Rewards Card',
    category: 'Platinum',
    target: 'consumer',
    requiredTierNames: ['Platinum', 'Platinum Pro', 'Platinum Pro+'],
    sections: [
      section('front', 'background', 'Background', {
        image: '',
        bgColor: '',
        gradientFrom: '#0f172a',
        gradientTo: '#6d28d9',
      }),
      section('front', 'branding', 'Branding & Logo', {
        logo: '{logo}',
        brandName: '{business_name}',
        tagline: '{designation}',
      }),
      section('front', 'tierBadge', 'Membership Badge', {
        tier: 'Platinum',
        level: '{membership}',
        showIcon: 'true',
      }),
      section('front', 'memberPhoto', 'Member Identity', {
        photo: '{photo}',
        memberName: '{fullname}',
        membershipLabel: '{membership}',
      }),
      section('front', 'qr', 'QR Code', {
        position: 'Bottom Right',
        size: 'Medium',
        url: '{card_url}',
        qrMode: 'Generate by System',
        heading: 'Scan at the till',
        qrType: 'Membership Page',
        qrDynamic: 'false',
        qrColor: '#312e81',
        qrBgColor: '#ffffff',
        qrStyle: 'diamond',
      }),
      section('front', 'rewardsProgress', 'Rewards Progress', {
        display: 'Circular Progress',
        current: '2400',
        target: '3000',
      }),
      section(
        'back',
        'contactInfo',
        'Contact Info',
        {},
        {
          rows: [
            { type: 'Email', label: 'Concierge', value: '{business_email}' },
            { type: 'Phone', label: 'Call', value: '{business_phone}' },
            { type: 'Website', label: 'Web', value: '{website}' },
          ],
        },
      ),
      section('back', 'terms', 'Terms & Instructions', {
        termsText: '{business_name} membership card for {fullname} · Priority booking, concierge support and exclusive partner offers.',
      }),
      section('back', 'footerBranding', 'Footer Logo', {
        logo: '{logo}',
        tagline: '{business_name} · Powered by MCOM',
      }),
      section('back', 'redeem', 'Redeem Rewards', {
        label: 'Redeem Rewards',
        value: '2,400 points · {membership} member',
        button: 'Redeem',
      }),
      section('back', 'exchange', 'Exchange Contact', {
        label: 'Exchange Contact',
        description: 'Swap details with {fullname}',
      }),
      section('back', 'buildGroup', 'Build Group', {
        label: 'Build Group',
        description: 'Host your circle with {membership} benefits',
        button: 'Join Group',
      }),
    ],
    friendsFamily: friendsFamily(['Platinum', 'Platinum Pro', 'Platinum Pro+'], true),
  },
  {
    code: 'CCT-900003',
    slug: 'personal-member-card',
    name: 'Personal Member Card',
    category: 'Standard',
    target: 'consumer',
    sections: [
      section('front', 'background', 'Background', {
        image: '',
        bgColor: '',
        gradientFrom: '#0f172a',
        gradientTo: '#0d9488',
      }),
      section('front', 'branding', 'Branding & Logo', {
        logo: '{logo}',
        brandName: '{business_name}',
        tagline: '{designation}',
      }),
      section('front', 'tierBadge', 'Membership Badge', {
        tier: 'Member',
        level: '{membership}',
        showIcon: 'true',
      }),
      section('front', 'memberPhoto', 'Member Identity', {
        photo: '{photo}',
        memberName: '{fullname}',
        membershipLabel: '{membership}',
      }),
      section('front', 'qr', 'QR Code', {
        position: 'Bottom Right',
        size: 'Medium',
        url: '{card_url}',
        qrMode: 'Generate by System',
        heading: 'Scan to connect',
        qrType: 'Open this VCard',
        qrDynamic: 'false',
        qrColor: '#0f172a',
        qrBgColor: '#ffffff',
        qrStyle: 'rounded',
      }),
      section(
        'back',
        'contactInfo',
        'Contact Info',
        {},
        {
          rows: [
            { type: 'Email', label: 'Support', value: '{business_email}' },
            { type: 'Phone', label: 'Call', value: '{business_phone}' },
            { type: 'Address', label: 'Address', value: '{business_address}' },
          ],
        },
      ),
      section('back', 'terms', 'Terms & Instructions', {
        termsText: '{business_name} member card for {fullname} · Membership: {membership} · Valid at participating businesses.',
      }),
      section('back', 'footerBranding', 'Footer Logo', {
        logo: '{logo}',
        tagline: '{business_name} · Powered by MCOM',
      }),
      section('back', 'share', 'Share Card', {
        label: 'Share Card',
        destination: 'Open this VCard',
      }),
      section('back', 'exchange', 'Exchange Contact', {
        label: 'Exchange Contact',
        description: 'Tap to swap details with {fullname}',
      }),
      section('back', 'redeem', 'Redeem Rewards', {
        label: 'Redeem Rewards',
        value: '{membership} member rewards',
        button: 'Redeem',
      }),
      section('back', 'buildGroup', 'Build Group', {
        label: 'Build Group',
        description: 'Invite friends and grow your rewards',
        button: 'Join Group',
      }),
    ],
    friendsFamily: friendsFamily(null, false),
  },
]

async function seed() {
  await appDataSource.initialize()
  const repo = appDataSource.getRepository(Template)

  try {
    for (const spec of TEMPLATE_SEEDS) {
      const content = {
        sections: spec.sections,
        centres: [],
        cardSize: CARD_SIZE,
        friendsFamily: spec.friendsFamily ?? friendsFamily(null, false),
        sectors: [],
        seasons: [],
        ...(spec.requiredTierNames
          ? { assignment: { requiredTierNames: spec.requiredTierNames } }
          : {}),
      }
      const enabledSections = Object.fromEntries(spec.sections.map((s) => [s.schemaId, true]))
      const patch = {
        name: spec.name,
        slug: spec.slug,
        code: spec.code,
        kind: 'card',
        status: 'published',
        isBusiness: spec.target === 'business',
        isConsumer: spec.target === 'consumer',
        category: spec.category,
        content,
        sections: enabledSections,
      }

      const existing = await repo.findOne({ where: [{ code: spec.code }, { slug: spec.slug }] })
      if (existing) {
        repo.merge(existing, patch)
        await repo.save(existing)
        console.log(`  updated  ${spec.code}  ${spec.name}  (${spec.target})`)
      } else {
        await repo.save(repo.create(patch))
        console.log(`  created  ${spec.code}  ${spec.name}  (${spec.target})`)
      }
    }
  } finally {
    await appDataSource.destroy()
  }

  console.log(`\nSeeded ${TEMPLATE_SEEDS.length} personalisable card templates.`)
}

seed().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Card template seed failed', err)
  process.exit(1)
})
