import api from './api'
import type { AxiosInstance } from 'axios'

/* ------------------------------------------------------------------ */
/*  Sectors & Seasons — admin-managed catalogues that card and vcard   */
/*  template builders reference. Backed by `/seasons` and              */
/*  `/business-categories` APIs with in-memory cache (zero             */
/*  localStorage, zero hardcoded default seasons).                     */
/* ------------------------------------------------------------------ */

export interface Sector {
  id: string
  name: string
  color: string
  description?: string
  createdAt: string
}

export interface Season {
  id: string
  name: string
  startDate: string
  endDate: string
  color: string
  description?: string
  createdAt: string
}

let sectorsMemory: Sector[] = []
let seasonsMemory: Season[] = []

function uid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Date.now().toString(36)}`
}

/* ------------------------------------------------------------------ */
/*  Sectors                                                            */
/* ------------------------------------------------------------------ */

export async function fetchSectors(client: AxiosInstance = api): Promise<Sector[]> {
  try {
    const res = await client.get<any[]>('/business-categories')
    const rows = Array.isArray(res.data) ? res.data : []
    sectorsMemory = rows.map((c) => ({
      id: c.id,
      name: c.name,
      color: '#F97316',
      description: c.description ?? '',
      createdAt: c.created_at ?? new Date().toISOString(),
    }))
  } catch {
    // ignore if unauthenticated
  }
  return sectorsMemory
}

export function loadSectors(): Sector[] {
  return sectorsMemory
}

export function getSector(id: string): Sector | undefined {
  return loadSectors().find((s) => s.id === id)
}

export function sectorName(id: string): string {
  return getSector(id)?.name ?? id
}

export function upsertSector(input: Sector): Sector {
  const list = [...loadSectors()]
  const idx = list.findIndex((s) => s.id === input.id)
  if (idx >= 0) list[idx] = input
  else list.unshift(input)
  sectorsMemory = list
  return input
}

export function newSector(): Sector {
  return { id: uid('sec'), name: '', color: '#F97316', description: '', createdAt: new Date().toISOString() }
}

export function deleteSector(id: string) {
  sectorsMemory = loadSectors().filter((s) => s.id !== id)
}

/* ------------------------------------------------------------------ */
/*  Seasons                                                            */
/* ------------------------------------------------------------------ */

export async function fetchSeasons(client: AxiosInstance = api): Promise<Season[]> {
  try {
    const res = await client.get<any>('/seasons')
    const payload: any = res.data
    const rows: any[] = Array.isArray(payload) ? payload : (Array.isArray(payload?.data) ? payload.data : [])
    seasonsMemory = rows.map((s) => ({
      id: s.id,
      name: s.name,
      startDate: s.starts_at ?? s.startDate ?? '',
      endDate: s.ends_at ?? s.endDate ?? '',
      color: s.color || '#F97316',
      description: s.description ?? '',
      createdAt: s.created_at ?? new Date().toISOString(),
    }))
  } catch {
    // ignore
  }
  return seasonsMemory
}

export function loadSeasons(): Season[] {
  return seasonsMemory
}

export function getSeason(id: string): Season | undefined {
  return loadSeasons().find((s) => s.id === id)
}

export function seasonName(id: string): string {
  return getSeason(id)?.name ?? id
}

export function upsertSeason(input: Season): Season {
  const list = [...loadSeasons()]
  const idx = list.findIndex((s) => s.id === input.id)
  if (idx >= 0) list[idx] = input
  else list.unshift(input)
  seasonsMemory = list
  return input
}

export function newSeason(): Season {
  return { id: uid('sea'), name: '', startDate: '', endDate: '', color: '#F97316', description: '', createdAt: new Date().toISOString() }
}

export function deleteSeason(id: string) {
  seasonsMemory = loadSeasons().filter((s) => s.id !== id)
}

/* ------------------------------------------------------------------ */
/*  Season helpers                                                     */
/* ------------------------------------------------------------------ */

export function seasonStatus(s: Season, now = new Date()): 'upcoming' | 'active' | 'ended' {
  const start = new Date(s.startDate).getTime()
  const end = new Date(s.endDate).getTime()
  const t = now.getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 'upcoming'
  if (t < start) return 'upcoming'
  if (t > end) return 'ended'
  return 'active'
}

export function activeSeason(seasonIds: string[], now = new Date()): Season | undefined {
  const ids = seasonIds.filter(Boolean)
  if (ids.length === 0) return undefined
  const all = loadSeasons()
  return all.find((s) => ids.includes(s.id) && seasonStatus(s, now) === 'active')
}

export function splitSeasonIds(raw?: string): string[] {
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}
