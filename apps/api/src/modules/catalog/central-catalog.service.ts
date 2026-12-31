import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

export interface CatalogSector {
  id: string
  name: string
  slug: string
  imageUrl: string | null
}

export interface CatalogCategory extends CatalogSector {
  sectorId: string
}

export interface CatalogSubcategory extends CatalogSector {
  categoryId: string
}

export interface CatalogTreeCategory extends CatalogCategory {
  subcategories: CatalogSubcategory[]
}

export interface CatalogTreeSector extends CatalogSector {
  categories: CatalogTreeCategory[]
}

interface CacheEntry<T> {
  data: T
  expiresAt: number
  fetchedAt: number
}

interface CentralCatalogNode {
  id?: unknown
  name?: unknown
  slug?: unknown
  imageUrl?: unknown
  image_url?: unknown
  sectorId?: unknown
  sector_id?: unknown
  categoryId?: unknown
  category_id?: unknown
  [key: string]: unknown
}

const CACHE_TTL_MS = 60_000
const REQUEST_TIMEOUT_MS = 5_000

/**
 * MCOM Central Hub Solution is the single source of truth for the platform
 * taxonomy (`sector -> category -> subcategory`).
 *
 * Central's public catalog endpoints live under `/api/v1` and return arrays
 * of `{ id, name, slug, imageUrl, sectorId | categoryId }`. This service
 * proxies and briefly caches them server-side so:
 *  - the SPA never needs Central's URL or CORS permissions;
 *  - concurrent requests share a single upstream fetch;
 *  - a transient Central outage serves the last successful snapshot instead
 *    of showing stale hardcoded/local seed data.
 */
@Injectable()
export class CentralCatalogService {
  private readonly logger = new Logger(CentralCatalogService.name)
  private readonly baseUrl: string
  private readonly cache = new Map<string, CacheEntry<unknown>>()
  private readonly inFlight = new Map<string, Promise<unknown>>()

  constructor(private readonly configService: ConfigService) {
    const configured =
      this.configService.get<string>('MCOM_SOLUTIONS_URL') ||
      process.env.MCOM_SOLUTIONS_URL ||
      'http://localhost:3010'
    this.baseUrl = configured.replace(/\/+$/, '')
  }

  /** Top-level business sectors, in Central's configured order. */
  getSectors(): Promise<CatalogSector[]> {
    return this.getCollection<CatalogSector>('/sectors', (node) => ({
      id: this.requiredString(node.id, 'id'),
      name: this.requiredString(node.name, 'name'),
      slug: this.optionalString(node.slug) ?? '',
      imageUrl: this.imageUrl(node),
    }))
  }

  /** Categories, optionally narrowed to a Central sector id. */
  async getCategories(sectorId?: string): Promise<CatalogCategory[]> {
    const categories = await this.getCollection<CatalogCategory>('/categories', (node) => ({
      id: this.requiredString(node.id, 'id'),
      name: this.requiredString(node.name, 'name'),
      slug: this.optionalString(node.slug) ?? '',
      imageUrl: this.imageUrl(node),
      sectorId: this.requiredString(node.sectorId ?? node.sector_id, 'sectorId'),
    }))
    return sectorId ? categories.filter((category) => category.sectorId === sectorId) : categories
  }

  /** Subcategories, optionally narrowed to a Central category id. */
  async getSubcategories(categoryId?: string): Promise<CatalogSubcategory[]> {
    const subcategories = await this.getCollection<CatalogSubcategory>('/subcategories', (node) => ({
      id: this.requiredString(node.id, 'id'),
      name: this.requiredString(node.name, 'name'),
      slug: this.optionalString(node.slug) ?? '',
      imageUrl: this.imageUrl(node),
      categoryId: this.requiredString(node.categoryId ?? node.category_id, 'categoryId'),
    }))
    return categoryId
      ? subcategories.filter((subcategory) => subcategory.categoryId === categoryId)
      : subcategories
  }

  /** Complete Central taxonomy tree for admin catalog screens. */
  async getTree(): Promise<CatalogTreeSector[]> {
    const [sectors, categories, subcategories] = await Promise.all([
      this.getSectors(),
      this.getCategories(),
      this.getSubcategories(),
    ])

    const subcategoriesByCategory = new Map<string, CatalogSubcategory[]>()
    for (const subcategory of subcategories) {
      const list = subcategoriesByCategory.get(subcategory.categoryId) ?? []
      list.push(subcategory)
      subcategoriesByCategory.set(subcategory.categoryId, list)
    }

    const categoriesBySector = new Map<string, CatalogTreeCategory[]>()
    for (const category of categories) {
      const list = categoriesBySector.get(category.sectorId) ?? []
      list.push({
        ...category,
        subcategories: subcategoriesByCategory.get(category.id) ?? [],
      })
      categoriesBySector.set(category.sectorId, list)
    }

    return sectors.map((sector) => ({
      ...sector,
      categories: categoriesBySector.get(sector.id) ?? [],
    }))
  }

  private async getCollection<T extends { id: string; name: string }>(
    path: string,
    normalize: (node: CentralCatalogNode) => T,
  ): Promise<T[]> {
    const cacheKey = path.replace(/^\/+/, '')
    const cached = this.cache.get(cacheKey) as CacheEntry<T[]> | undefined
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data
    }

    const existingRequest = this.inFlight.get(cacheKey) as Promise<T[]> | undefined
    if (existingRequest) return existingRequest

    const request = this.fetchCollection(path, normalize, cacheKey).finally(() => {
      this.inFlight.delete(cacheKey)
    })
    this.inFlight.set(cacheKey, request)
    return request
  }

  private async fetchCollection<T extends { id: string; name: string }>(
    path: string,
    normalize: (node: CentralCatalogNode) => T,
    cacheKey: string,
  ): Promise<T[]> {
    const url = `${this.baseUrl}/api/v1${path}`
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'ngrok-skip-browser-warning': 'true',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })

      if (!res.ok) {
        throw new Error(`Central Hub responded with HTTP ${res.status}`)
      }

      const payload = (await res.json()) as unknown
      const rows = this.extractRows(payload)
      const normalized = rows
        .map((node) => normalize(node))
        .filter((item) => Boolean(item.id && item.name))

      const now = Date.now()
      this.cache.set(cacheKey, {
        data: normalized,
        expiresAt: now + CACHE_TTL_MS,
        fetchedAt: now,
      })
      return normalized
    } catch (error) {
      const stale = this.cache.get(cacheKey) as CacheEntry<T[]> | undefined
      const reason = error instanceof Error ? error.message : String(error)
      this.logger.warn(`Central Hub catalog request failed for ${path}: ${reason}`)

      // Prefer a stale snapshot over falling back to local seeded taxonomy.
      if (stale) return stale.data

      throw new ServiceUnavailableException(
        'Unable to load the business catalogue from MCOM Central Hub Solution',
      )
    }
  }

  private extractRows(payload: unknown): CentralCatalogNode[] {
    if (Array.isArray(payload)) {
      return payload.filter(
        (row): row is CentralCatalogNode => Boolean(row) && typeof row === 'object',
      )
    }

    if (payload && typeof payload === 'object') {
      const record = payload as Record<string, unknown>
      const candidates = [record.data, record.items, record.results]
      for (const candidate of candidates) {
        if (Array.isArray(candidate)) {
          return candidate.filter(
            (row): row is CentralCatalogNode => Boolean(row) && typeof row === 'object',
          )
        }
      }
      if (record.data && typeof record.data === 'object') {
        const nested = record.data as Record<string, unknown>
        for (const candidate of [nested.data, nested.items, nested.sectors, nested.categories, nested.subcategories]) {
          if (Array.isArray(candidate)) {
            return candidate.filter(
              (row): row is CentralCatalogNode => Boolean(row) && typeof row === 'object',
            )
          }
        }
      }
    }

    return []
  }

  private requiredString(value: unknown, field: string): string {
    const text = this.optionalString(value)
    if (!text) throw new Error(`Central Hub catalog node is missing "${field}"`)
    return text
  }

  private optionalString(value: unknown): string | null {
    if (typeof value === 'string') {
      const trimmed = value.trim()
      return trimmed || null
    }
    if (typeof value === 'number') return String(value)
    return null
  }

  private imageUrl(node: CentralCatalogNode): string | null {
    return this.optionalString(node.imageUrl ?? node.image_url)
  }
}
