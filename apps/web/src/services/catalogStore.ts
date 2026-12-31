import api from './api'
import type { AxiosInstance } from 'axios'

/* ------------------------------------------------------------------ */
/*  Taxonomy & Seasons                                                 */
/*  Sectors, categories and subcategories come from MCOM Central Hub   */
/*  Solution via the platform API (`/catalog/*`), which proxies        */
/*  Central's `/api/v1/sectors|categories|subcategories` endpoints.    */
/*  Seasons remain backed by the local `/seasons` API.                 */
/* ------------------------------------------------------------------ */

export interface Sector {
  id: string
  name: string
  slug?: string
  color: string
  description?: string
  imageUrl?: string | null
  createdAt: string
}

export interface CatalogCategory {
  id: string
  name: string
  slug?: string
  sectorId: string
  imageUrl?: string | null
}

export interface CatalogSubcategory {
  id: string
  name: string
  slug?: string
  categoryId: string
  imageUrl?: string | null
}

export interface CatalogTreeCategory extends CatalogCategory {
  subcategories: CatalogSubcategory[]
}

export interface CatalogTreeSector extends Sector {
  categories: CatalogTreeCategory[]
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

const CENTRAL_SECTOR_COLOR = '#F97316'

let sectorsMemory: Sector[] = []
let categoriesMemory: CatalogCategory[] = []
let subcategoriesMemory: CatalogSubcategory[] = []
let treeMemory: CatalogTreeSector[] = []
let categoriesLoaded = false
let subcategoriesLoaded = false
let lastCatalogError: string | null = null
let seasonsMemory: Season[] = []

function uid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Date.now().toString(36)}`
}

function unwrapList(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data as Record<string, unknown>[]
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>
    if (Array.isArray(record.data)) return record.data as Record<string, unknown>[]
    if (record.data && typeof record.data === 'object') {
      const nested = record.data as Record<string, unknown>
      if (Array.isArray(nested.data)) return nested.data as Record<string, unknown>[]
    }
  }
  return []
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''
}

function mapSector(row: Record<string, unknown>): Sector | null {
  const id = text(row.id)
  const name = text(row.name)
  if (!id || !name) return null
  return {
    id,
    name,
    slug: text(row.slug) || undefined,
    color: CENTRAL_SECTOR_COLOR,
    description: text(row.description),
    imageUrl: text(row.imageUrl ?? row.image_url) || null,
    createdAt: text(row.createdAt ?? row.created_at) || new Date().toISOString(),
  }
}

function mapCategory(row: Record<string, unknown>): CatalogCategory | null {
  const id = text(row.id)
  const name = text(row.name)
  const sectorId = text(row.sectorId ?? row.sector_id)
  if (!id || !name || !sectorId) return null
  return {
    id,
    name,
    slug: text(row.slug) || undefined,
    sectorId,
    imageUrl: text(row.imageUrl ?? row.image_url) || null,
  }
}

function mapSubcategory(row: Record<string, unknown>): CatalogSubcategory | null {
  const id = text(row.id)
  const name = text(row.name)
  const categoryId = text(row.categoryId ?? row.category_id)
  if (!id || !name || !categoryId) return null
  return {
    id,
    name,
    slug: text(row.slug) || undefined,
    categoryId,
    imageUrl: text(row.imageUrl ?? row.image_url) || null,
  }
}

function mapTreeSector(row: Record<string, unknown>): CatalogTreeSector | null {
  const sector = mapSector(row)
  if (!sector) return null
  const categories = Array.isArray(row.categories)
    ? (row.categories as Record<string, unknown>[]).map((categoryRow) => {
        const category = mapCategory(categoryRow)
        if (!category) return null
        const subcategories = Array.isArray(categoryRow.subcategories)
          ? (categoryRow.subcategories as Record<string, unknown>[])
              .map(mapSubcategory)
              .filter((item): item is CatalogSubcategory => Boolean(item))
          : []
        return { ...category, subcategories }
      }).filter((item): item is CatalogTreeCategory => Boolean(item))
    : []
  return { ...sector, categories }
}

export function getCatalogError(): string | null {
  return lastCatalogError
}

/** Clear cached Central Hub taxonomy (mainly for explicit refreshes/tests). */
export function clearCatalogCache() {
  sectorsMemory = []
  categoriesMemory = []
  subcategoriesMemory = []
  treeMemory = []
  categoriesLoaded = false
  subcategoriesLoaded = false
  lastCatalogError = null
}

/* ------------------------------------------------------------------ */
/*  Sectors (MCOM Central Hub Solution)                                */
/* ------------------------------------------------------------------ */

export async function fetchSectors(client: AxiosInstance = api): Promise<Sector[]> {
  try {
    const res = await client.get<unknown>('/catalog/sectors')
    sectorsMemory = unwrapList(res.data)
      .map(mapSector)
      .filter((item): item is Sector => Boolean(item))
    lastCatalogError = null
  } catch {
    lastCatalogError = 'Unable to load sectors from MCOM Central Hub Solution'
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
  return { id: uid('sec'), name: '', color: CENTRAL_SECTOR_COLOR, description: '', createdAt: new Date().toISOString() }
}

export function deleteSector(id: string) {
  sectorsMemory = loadSectors().filter((s) => s.id !== id)
}

/* ------------------------------------------------------------------ */
/*  Categories & Subcategories (MCOM Central Hub Solution)             */
/* ------------------------------------------------------------------ */

export async function fetchCategories(
  client: AxiosInstance = api,
  sectorId?: string,
  refresh = false,
): Promise<CatalogCategory[]> {
  if (!categoriesLoaded || refresh) {
    try {
      const res = await client.get<unknown>('/catalog/categories')
      categoriesMemory = unwrapList(res.data)
        .map(mapCategory)
        .filter((item): item is CatalogCategory => Boolean(item))
      categoriesLoaded = true
      lastCatalogError = null
    } catch {
      lastCatalogError = 'Unable to load categories from MCOM Central Hub Solution'
    }
  }
  return sectorId ? categoriesMemory.filter((category) => category.sectorId === sectorId) : [...categoriesMemory]
}

export function loadCategories(): CatalogCategory[] {
  return categoriesMemory
}

export async function fetchSubcategories(
  client: AxiosInstance = api,
  categoryId?: string,
  refresh = false,
): Promise<CatalogSubcategory[]> {
  if (!subcategoriesLoaded || refresh) {
    try {
      const res = await client.get<unknown>('/catalog/subcategories')
      subcategoriesMemory = unwrapList(res.data)
        .map(mapSubcategory)
        .filter((item): item is CatalogSubcategory => Boolean(item))
      subcategoriesLoaded = true
      lastCatalogError = null
    } catch {
      lastCatalogError = 'Unable to load subcategories from MCOM Central Hub Solution'
    }
  }
  return categoryId
    ? subcategoriesMemory.filter((subcategory) => subcategory.categoryId === categoryId)
    : [...subcategoriesMemory]
}

export function loadSubcategories(): CatalogSubcategory[] {
  return subcategoriesMemory
}

export function categoryName(id: string): string {
  return loadCategories().find((category) => category.id === id)?.name ?? id
}

export function subcategoryName(id: string): string {
  return loadSubcategories().find((subcategory) => subcategory.id === id)?.name ?? id
}

export async function fetchCatalogTree(
  client: AxiosInstance = api,
  refresh = false,
): Promise<CatalogTreeSector[]> {
  if (treeMemory.length > 0 && !refresh) return treeMemory
  try {
    const res = await client.get<unknown>('/catalog/tree')
    treeMemory = unwrapList(res.data)
      .map(mapTreeSector)
      .filter((item): item is CatalogTreeSector => Boolean(item))

    sectorsMemory = treeMemory.map(({ categories: _categories, ...sector }) => sector)
    categoriesMemory = treeMemory.flatMap((sector) =>
      sector.categories.map(({ subcategories: _subcategories, ...category }) => category),
    )
    subcategoriesMemory = treeMemory.flatMap((sector) =>
      sector.categories.flatMap((category) => category.subcategories),
    )
    categoriesLoaded = true
    subcategoriesLoaded = true
    lastCatalogError = null
  } catch {
    lastCatalogError = 'Unable to load the catalogue from MCOM Central Hub Solution'
  }
  return treeMemory
}

export function loadCatalogTree(): CatalogTreeSector[] {
  return treeMemory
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
    notifySeasonsChange()
  } catch {
    // ignore
  }
  return seasonsMemory
}

export function loadSeasons(): Season[] {
  return seasonsMemory
}

/* Listeners notified whenever the season store changes (fetch, upsert,
   delete) so components reading loadSeasons() can re-render. */
const seasonListeners = new Set<() => void>()

export function onSeasonsChange(fn: () => void): () => void {
  seasonListeners.add(fn)
  return () => { seasonListeners.delete(fn) }
}

function notifySeasonsChange() {
  seasonListeners.forEach(fn => fn())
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
  notifySeasonsChange()
  return input
}

export function newSeason(): Season {
  return { id: uid('sea'), name: '', startDate: '', endDate: '', color: '#F97316', description: '', createdAt: new Date().toISOString() }
}

export function deleteSeason(id: string) {
  seasonsMemory = loadSeasons().filter((s) => s.id !== id)
  notifySeasonsChange()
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
