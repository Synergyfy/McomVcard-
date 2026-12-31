import { consumerService } from './consumer'

/* ------------------------------------------------------------------ */
/*  Consumer setup store — tracks first-time consumer setup progress.  */
/*  In-memory working state hydrated from `/consumer/profile` (zero    */
/*  localStorage).                                                     */
/* ------------------------------------------------------------------ */

export interface ConsumerSetupProfile {
  name: string
  phone: string
  location: string
  business: string
  cardId: string
}

export interface ConsumerSetupState {
  status: 'idle' | 'in-progress' | 'completed'
  profile: ConsumerSetupProfile | null
  steps: {
    profile: boolean
    business: boolean
    card: boolean
    membership: boolean
    entitlements: boolean
  }
  completedAt: string | null
}

const initialSteps = {
  profile: false,
  business: false,
  card: false,
  membership: false,
  entitlements: false,
}

export function emptySetupState(): ConsumerSetupState {
  return { status: 'idle', profile: null, steps: { ...initialSteps }, completedAt: null }
}

let setupStateMemory: ConsumerSetupState = emptySetupState()

export async function hydrateConsumerSetup(): Promise<ConsumerSetupState> {
  try {
    const profile = await consumerService.getProfile()
    const hasProfile = Boolean(profile.name && profile.email)
    const hasBusiness = Boolean(profile.primaryIssuingBusinessId || profile.businessCount > 0)
    const hasCard = Boolean(profile.cardId || profile.savedCards.length > 0)
    const hasMembership = Boolean(profile.membership)
    const completed = hasProfile && hasCard
    setupStateMemory = {
      status: completed ? 'completed' : hasProfile ? 'in-progress' : 'idle',
      profile: hasProfile
        ? {
            name: profile.name,
            phone: profile.phone,
            location: profile.location,
            business: profile.primaryIssuingBusiness,
            cardId: profile.cardId,
          }
        : null,
      steps: {
        profile: hasProfile,
        business: hasBusiness,
        card: hasCard,
        membership: hasMembership,
        entitlements: profile.additionalEntitlements > 0,
      },
      completedAt: completed ? profile.joined : null,
    }
  } catch {
    // ignore if unauthenticated
  }
  return setupStateMemory
}

export function saveConsumerSetup(state: ConsumerSetupState): ConsumerSetupState {
  setupStateMemory = state
  return state
}

export function loadConsumerSetup(): ConsumerSetupState {
  return setupStateMemory
}

export function clearConsumerSetup() {
  setupStateMemory = emptySetupState()
}
