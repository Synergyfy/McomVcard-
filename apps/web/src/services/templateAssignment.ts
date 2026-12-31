import type { Template } from './businessApi'

/** Reads the membership levels selected in the Admin template builder. */
export function templateAssignmentTiers(content: unknown): string[] {
  const raw = (content as { assignment?: { requiredTierNames?: unknown } } | null | undefined)?.assignment?.requiredTierNames
  if (!Array.isArray(raw)) return []
  return [...new Set(
    raw
      .filter((name): name is string => typeof name === 'string' && name.trim().length > 0)
      .map(name => name.trim()),
  )]
}

/** Base membership level: "Gold Pro+" → "gold". */
export function baseMembershipLevel(level: string): string {
  return level.trim().toLowerCase().replace(/\s+(pro\+?|standard)$/i, '')
}

/** True when the user's membership level is allowed by the template assignment. */
export function templateAllowsMembership(content: unknown, membershipLevel?: string | null): boolean {
  const allowed = templateAssignmentTiers(content)
  if (allowed.length === 0) return true
  const current = String(membershipLevel ?? '').trim()
  if (!current) return false
  const normalized = current.toLowerCase()
  const base = baseMembershipLevel(current)
  return allowed.some(name => {
    const allowedName = name.trim().toLowerCase()
    /* An allowed base level (Gold) also covers plan variants (Gold Pro). */
    return allowedName === normalized || allowedName === base
  })
}

/** Picks the first published consumer template the customer's level can use. */
export function pickConsumerTemplate(templates: Template[], membershipLevel?: string | null): Template | null {
  const published = templates.filter(template => template.status === 'published' && template.is_consumer)
  if (published.length === 0) return null
  const current = String(membershipLevel ?? '').trim()
  if (!current) return published[0]
  return published.find(template => templateAllowsMembership(template.content, current)) ?? published[0]
}
