import { Injectable, BadRequestException, ForbiddenException, NotFoundException, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { Business } from './entities/business.entity'
import { BusinessCategory } from './entities/business-category.entity'
import { BusinessLocation } from './entities/business-location.entity'
import { BusinessHour } from './entities/business-hour.entity'
import { Brand } from './entities/brand.entity'
import { CreateBusinessDto } from './dto/create-business.dto'
import { UpdateBusinessDto } from './dto/update-business.dto'
import { CreateLocationDto } from './dto/create-location.dto'
import { UpdateLocationDto } from './dto/update-location.dto'
import { CreateBusinessHourDto } from './dto/create-business-hour.dto'
import { UpdateBusinessHourDto } from './dto/update-business-hour.dto'
import { CreateBrandDto } from './dto/create-brand.dto'
import { UpdateBrandDto } from './dto/update-brand.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { slugify } from '../../lib/utils/slug.util'
import { BusinessResponseDto, PublicBusinessResponseDto, BusinessLocationResponseDto, BusinessHourResponseDto, BrandResponseDto, BusinessCategoryResponseDto } from './dto/business-response.dto'
import { Membership } from '../memberships/entities/membership.entity'
import { MembershipTier } from '../memberships/entities/membership-tier.entity'
import { Card, CardType } from '../cards/entities/card.entity'
import { User } from '../users/entities/user.entity'
import { CacheService } from '../../lib/cache/cache.service'
import { CapabilitiesService } from '../capabilities/capabilities.service'
import { AuthService } from '../auth/auth.service'
import { McomService } from '../mcom/mcom.service'
import type { McomEntitlement } from '../mcom/access-decision'
import { decryptMcomToken } from '../../lib/utils/mcom-crypto.util'
import { parseOpeningHours, type ParsedBusinessHour } from './opening-hours.util'

const PROFILE_SYNC_TTL_MS = 60_000

interface CentralBusinessProfile {
  hasProfile: boolean
  name: string | null
  description: string | null
  email: string | null
  phone: string | null
  website: string | null
  address: string | null
  postcode: string | null
  city: string | null
  state: string | null
  country: string | null
  openingHours: string | null
  hasOpeningHours: boolean
  updatedAt: string | null
}

interface EnsureBusinessOptions {
  /** Ignore the short freshness window and pull Central now. */
  forceRefresh?: boolean
  /** Apply Central values even when local changes are newer. */
  forceOverwrite?: boolean
}

@Injectable()
export class BusinessesService {
  private readonly logger = new Logger(BusinessesService.name)
  private readonly provisioningInFlight = new Map<string, Promise<void>>()

  constructor(
    @InjectRepository(Business) private businessesRepo: Repository<Business>,
    @InjectRepository(BusinessCategory) private categoriesRepo: Repository<BusinessCategory>,
    @InjectRepository(BusinessLocation) private locationsRepo: Repository<BusinessLocation>,
    @InjectRepository(BusinessHour) private hoursRepo: Repository<BusinessHour>,
    @InjectRepository(Brand) private brandsRepo: Repository<Brand>,
    @InjectRepository(Membership) private membershipsRepo: Repository<Membership>,
    @InjectRepository(MembershipTier) private membershipTiersRepo: Repository<MembershipTier>,
    @InjectRepository(Card) private cardsRepo: Repository<Card>,
    @InjectRepository(User) private usersRepo: Repository<User>,
    private readonly cache: CacheService,
    private readonly capabilitiesService: CapabilitiesService,
    private readonly authService: AuthService,
    private readonly mcomService: McomService,
  ) {}

  // --- Central Hub business provisioning / profile sync ---

  /**
   * Ensure the local business row (plus its primary location and opening
   * hours) mirrors the canonical Central Hub profile for this owner.
   *
   * Central is the source of truth for company identity, location and opening
   * hours. We pull a fresh profile when the local snapshot is stale (or when
   * forced), persist the resulting identity snapshot on the user, then mirror
   * it onto `businesses`, `business_locations` and `business_hours`. Local
   * edits made after the last Central update are preserved unless a newer
   * Central profile exists (or `forceOverwrite` is explicitly requested).
   * Safe to call on every dashboard load.
   */
  async ensureBusinessForOwner(ownerId: string, options?: EnsureBusinessOptions): Promise<void> {
    const inFlight = this.provisioningInFlight.get(ownerId)
    if (inFlight) return inFlight

    const task = this.provisionBusinessFromCentralProfile(ownerId, options).finally(() => {
      this.provisioningInFlight.delete(ownerId)
    })
    this.provisioningInFlight.set(ownerId, task)
    return task
  }

  private async provisionBusinessFromCentralProfile(ownerId: string, options?: EnsureBusinessOptions): Promise<void> {
    let user = await this.usersRepo.findOne({ where: { id: ownerId } })
    if (!user) return

    const beforeFingerprint = this.profileFingerprint(this.readCentralBusinessProfile(user))

    if (user.mcomUserId && this.shouldRefreshFromCentral(user, options?.forceRefresh === true)) {
      const refreshed = await this.refreshUserFromCentral(user)
      if (refreshed) {
        user = refreshed
      }
    }

    const central = this.readCentralBusinessProfile(user)
    const centralChanged = beforeFingerprint !== this.profileFingerprint(central)

    const existing = await this.businessesRepo.findOne({
      where: { ownerId },
      order: { createdAt: 'ASC' },
      relations: { locations: true, hours: true },
    })

    if (existing) {
      const localLatest = this.latestLocalTimestamp(existing)
      const centralUpdatedAt = this.parseDate(central.updatedAt)
      const overwrite =
        options?.forceOverwrite === true ||
        centralChanged ||
        (centralUpdatedAt !== null &&
          (localLatest === null || centralUpdatedAt.getTime() > localLatest.getTime()))
      await this.syncExistingBusiness(existing, central, user, overwrite)
      return
    }

    if (!central.name) return

    const email = central.email ?? user.email ?? null
    const phone = central.phone ?? user.phone ?? null
    const slug = await this.generateUniqueSlug(central.name)
    const saved = await this.businessesRepo.save(
      this.businessesRepo.create({
        ownerId,
        name: central.name,
        slug,
        description: central.description,
        categoryId: null,
        email,
        phone,
        website: central.website,
      }),
    )
    await this.cache.del(`business:permissions:${ownerId}`).catch(() => undefined)
    if (!saved?.id) return

    const location = {
      address: central.address ?? user.address ?? null,
      city: central.city,
      state: central.state,
      country: central.country ?? user.country ?? null,
      postcode: central.postcode ?? user.postcode ?? null,
    }
    if (Object.values(location).some(Boolean)) {
      await this.locationsRepo.save(
        this.locationsRepo.create({
          businessId: saved.id,
          ...location,
          latitude: null,
          longitude: null,
        }),
      )
    }

    if (central.hasOpeningHours) {
      const parsed = parseOpeningHours(central.openingHours ?? '')
      if (parsed && parsed.length > 0) {
        for (const hour of parsed) {
          await this.hoursRepo.save(
            this.hoursRepo.create({
              businessId: saved.id,
              dayOfWeek: hour.dayOfWeek,
              opensAt: hour.opensAt,
              closesAt: hour.closesAt,
              isClosed: hour.isClosed,
            }),
          )
        }
      }
    }
  }

  /** Pull a fresh canonical profile from Central if the local copy is stale. */
  private shouldRefreshFromCentral(user: User, force: boolean): boolean {
    if (!user.mcomUserId) return false
    if (force) return true
    const lastSync = user.mcomLastSyncAt ? new Date(user.mcomLastSyncAt).getTime() : 0
    return !lastSync || Number.isNaN(lastSync) || Date.now() - lastSync > PROFILE_SYNC_TTL_MS
  }

  private async refreshUserFromCentral(user: User): Promise<User | null> {
    if (!user.mcomUserId) return null

    // Primary path: B2B service-mesh pull — works even after the user's SSO
    // session/refresh token has expired.
    try {
      const fetched = await this.mcomService.fetchEcosystemProfile(user.mcomUserId)
      await this.authService.applyCentralProfile(user.id, fetched.user, fetched.entitlement ?? undefined)
      return (await this.usersRepo.findOne({ where: { id: user.id } })) ?? null
    } catch (err) {
      this.logger.warn(
        `Service-mesh profile refresh failed for ${user.email}: ${err instanceof Error ? err.message : String(err)}`,
      )
    }

    // Fallback: rotate the stored OAuth tokens and fetch /auth/sso/userinfo.
    if (user.mcomRefreshToken) {
      try {
        const refreshToken = decryptMcomToken(user.mcomRefreshToken)
        let accessToken = user.mcomAccessToken ? decryptMcomToken(user.mcomAccessToken) : null
        let expiresIn: number | undefined
        let userInfo
        try {
          if (!accessToken) {
            const refreshed = await this.mcomService.refreshTokens(refreshToken)
            accessToken = refreshed.accessToken
            expiresIn = refreshed.expiresIn
          }
          userInfo = await this.mcomService.getUserInfo(accessToken)
        } catch {
          const refreshed = await this.mcomService.refreshTokens(refreshToken)
          accessToken = refreshed.accessToken
          expiresIn = refreshed.expiresIn
          userInfo = await this.mcomService.getUserInfo(accessToken)
        }
        let entitlement: McomEntitlement | null = null
        try {
          entitlement = await this.mcomService.getEntitlement(accessToken)
        } catch {
          entitlement = null
        }
        await this.authService.syncMcomSession(user.id, accessToken, userInfo, expiresIn, entitlement)
        return (await this.usersRepo.findOne({ where: { id: user.id } })) ?? null
      } catch (err) {
        this.logger.warn(
          `OAuth profile refresh failed for ${user.email}: ${err instanceof Error ? err.message : String(err)}`,
        )
      }
    }

    return null
  }

  private async syncExistingBusiness(
    existing: Business,
    central: CentralBusinessProfile,
    user: User,
    overwrite: boolean,
  ): Promise<void> {
    const patch: Partial<Business> = {}
    const setScalar = (
      key: 'description' | 'email' | 'phone' | 'website',
      next: string | null,
    ) => {
      const current = (existing[key] as string | null | undefined) ?? null
      if (overwrite) {
        if (current !== next) (patch as Record<string, unknown>)[key] = next
      } else if (!current && next) {
        (patch as Record<string, unknown>)[key] = next
      }
    }

    if (central.name && (overwrite || !existing.name)) patch.name = central.name
    if (central.hasProfile && overwrite && existing.status === 'inactive') patch.status = 'active'
    setScalar('description', central.description)
    setScalar('email', central.email ?? this.asString(user.email))
    setScalar('phone', central.phone ?? this.asString(user.phone))
    setScalar('website', central.website)

    let changed = false
    if (Object.keys(patch).length > 0) {
      await this.businessesRepo.update({ id: existing.id }, patch as any)
      changed = true
    }

    const locations = [...(existing.locations ?? [])].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    )
    const primaryLocation = locations[0]
    const centralLocation = {
      address: central.address,
      city: central.city,
      state: central.state,
      country: central.country,
      postcode: central.postcode,
    }
    const hasCentralLocation = Object.values(centralLocation).some((value) => Boolean(value))

    if (primaryLocation) {
      const locPatch: Partial<BusinessLocation> = {}
      for (const key of Object.keys(centralLocation) as (keyof typeof centralLocation)[]) {
        const next = centralLocation[key] ?? null
        const current = (primaryLocation[key] as string | null | undefined) ?? null
        if (overwrite) {
          if (current !== next) (locPatch as Record<string, unknown>)[key] = next
        } else if (!current && next) {
          (locPatch as Record<string, unknown>)[key] = next
        }
      }
      if (Object.keys(locPatch).length > 0) {
        await this.locationsRepo.update({ id: primaryLocation.id }, locPatch as any)
        changed = true
      }
    } else if (hasCentralLocation) {
      await this.locationsRepo.save(
        this.locationsRepo.create({
          businessId: existing.id,
          ...centralLocation,
          latitude: null,
          longitude: null,
        }),
      )
      changed = true
    }

    const existingHours = existing.hours ?? []
    const shouldSyncHours = overwrite || existingHours.length === 0
    if (shouldSyncHours && central.hasOpeningHours) {
      const parsed = parseOpeningHours(central.openingHours ?? '')
      if (parsed !== null) {
        const hoursChanged = await this.applyOpeningHours(existing.id, existingHours, parsed, overwrite)
        changed = changed || hoursChanged
      }
    }

    if (changed) {
      await this.cache.del(`business:permissions:${existing.ownerId}`).catch(() => undefined)
    }
  }

  private async applyOpeningHours(
    businessId: string,
    existingHours: BusinessHour[],
    parsed: ParsedBusinessHour[],
    removeUnlisted: boolean,
  ): Promise<boolean> {
    let changed = false
    const parsedByDay = new Map(parsed.map((hour) => [hour.dayOfWeek, hour]))
    const existingDays = new Set<number>()

    for (const row of existingHours) {
      existingDays.add(row.dayOfWeek)
      const target = parsedByDay.get(row.dayOfWeek)
      if (!target) {
        if (removeUnlisted) {
          await this.hoursRepo.delete({ id: row.id })
          changed = true
        }
        continue
      }
      const currentOpen = row.opensAt ? row.opensAt.slice(0, 5) : null
      const currentClose = row.closesAt ? row.closesAt.slice(0, 5) : null
      if (
        row.isClosed !== target.isClosed ||
        currentOpen !== target.opensAt ||
        currentClose !== target.closesAt
      ) {
        await this.hoursRepo.update(
          { id: row.id },
          {
            opensAt: target.opensAt,
            closesAt: target.closesAt,
            isClosed: target.isClosed,
          } as any,
        )
        changed = true
      }
    }

    for (const target of parsed) {
      if (existingDays.has(target.dayOfWeek)) continue
      await this.hoursRepo.save(
        this.hoursRepo.create({
          businessId,
          dayOfWeek: target.dayOfWeek,
          opensAt: target.opensAt,
          closesAt: target.closesAt,
          isClosed: target.isClosed,
        }),
      )
      changed = true
    }

    return changed
  }

  /**
   * Deactivate a business when Central Hub reports its profile was deleted.
   * A later `profile.updated` (restore) brings the profile back to active via
   * the normal sync path.
   */
  async suspendForCentralDeletion(ownerId: string): Promise<void> {
    const business = await this.businessesRepo.findOne({
      where: { ownerId },
      order: { createdAt: 'ASC' },
    })
    if (!business) return
    await this.businessesRepo.update({ id: business.id }, { status: 'inactive' } as any)
    await this.cache.del(`business:permissions:${ownerId}`).catch(() => undefined)
  }

  private asString(value: unknown): string | null {
    if (typeof value === 'string') {
      const trimmed = value.trim()
      return trimmed || null
    }
    if (typeof value === 'number') return String(value)
    return null
  }

  /** Normalise the business profile snapshot synced from Central Hub. */
  private readCentralBusinessProfile(user: User): CentralBusinessProfile {
    const root = (user.mcomProfile ?? {}) as Record<string, unknown>
    const nested = (
      root.businessProfile &&
      typeof root.businessProfile === 'object' &&
      !Array.isArray(root.businessProfile)
        ? (root.businessProfile as Record<string, unknown>)
        : {}
    ) as Record<string, unknown>
    const sources = [root, nested]

    const pick = (...keys: string[]): { present: boolean; value: string | null } => {
      for (const key of keys) {
        for (const source of sources) {
          if (!Object.prototype.hasOwnProperty.call(source, key)) continue
          const raw = source[key]
          if (raw === undefined) continue
          return { present: true, value: this.asString(raw) }
        }
      }
      return { present: false, value: null }
    }

    const readCity = (): { city: string | null; region: string | null; country: string | null } => {
      for (const source of sources) {
        const raw = source.city
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
          const obj = raw as Record<string, unknown>
          return {
            city: this.asString(obj.name),
            region: this.asString(obj.region) ?? this.asString(obj.state),
            country: this.asString(obj.country),
          }
        }
        const asText = this.asString(raw)
        if (asText) return { city: asText, region: null, country: null }
      }
      return { city: null, region: null, country: null }
    }

    const cityInfo = readCity()
    const name =
      pick('businessName', 'name', 'companyName', 'business_name', 'company_name').value ??
      this.asString(user.companyName)
    const opening = pick('openingHours', 'opening_hours', 'hours')
    const hasProfile =
      Object.keys(root).length > 0 || Object.keys(nested).length > 0

    return {
      hasProfile,
      name,
      description: pick('description', 'about', 'bio', 'shortDescription').value,
      email: pick('email', 'businessEmail', 'companyEmail').value ?? this.asString(user.email),
      phone: pick('phone', 'businessPhone', 'companyPhone').value ?? this.asString(user.phone),
      website:
        pick('website', 'companyWebsite', 'websiteUrl').value ??
        this.asString(user.companyWebsite),
      address: pick('address', 'street', 'streetAddress').value ?? this.asString(user.address),
      postcode:
        pick('postcode', 'postalCode', 'zip').value ?? this.asString(user.postcode),
      city: cityInfo.city ?? pick('cityName', 'town').value,
      state: pick('state', 'region', 'county').value ?? cityInfo.region,
      country:
        pick('country').value ?? cityInfo.country ?? this.asString(user.country),
      openingHours: opening.value,
      hasOpeningHours: opening.present,
      updatedAt: pick('updatedAt', 'updated_at').value,
    }
  }

  private profileFingerprint(profile: CentralBusinessProfile): string {
    return JSON.stringify([
      profile.name,
      profile.description,
      profile.email,
      profile.phone,
      profile.website,
      profile.address,
      profile.postcode,
      profile.city,
      profile.state,
      profile.country,
      profile.openingHours,
      profile.hasOpeningHours,
    ])
  }

  private parseDate(value: string | null): Date | null {
    if (!value) return null
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  }

  private latestLocalTimestamp(business: Business): Date | null {
    const timestamps: number[] = []
    if (business.updatedAt) timestamps.push(new Date(business.updatedAt).getTime())
    for (const location of business.locations ?? []) {
      if (location.updatedAt) timestamps.push(new Date(location.updatedAt).getTime())
    }
    for (const hour of business.hours ?? []) {
      if (hour.updatedAt) timestamps.push(new Date(hour.updatedAt).getTime())
    }
    const valid = timestamps.filter((value) => Number.isFinite(value))
    return valid.length > 0 ? new Date(Math.max(...valid)) : null
  }

  // --- Businesses ---

  async create(ownerId: string, dto: CreateBusinessDto) {
    if (dto.category_id) {
      await this.assertCategoryExists(dto.category_id)
    }

    const slug = await this.generateUniqueSlug(dto.name)

    const saved = await this.businessesRepo.save(
      this.businessesRepo.create({
        ownerId,
        name: dto.name,
        slug,
        description: dto.description ?? null,
        categoryId: dto.category_id ?? null,
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        website: dto.website ?? null,
      }),
    )

    return ApiResponse.success(BusinessResponseDto.fromEntity(await this.findOne(saved.id)), 'Business created', 201)
  }

  async findOne(id: string) {
    const business = await this.businessesRepo.findOne({
      where: { id },
      relations: { category: true, locations: true, hours: true, brands: true },
    })

    if (!business) throw new NotFoundException('Business not found')

    return business
  }

  // Returns the business if it belongs to the given user, else 403/404.
  async findOwned(id: string, ownerId: string) {
    const business = await this.findOne(id)

    if (business.ownerId !== ownerId) {
      throw new ForbiddenException('You do not have access to this business')
    }

    return business
  }

  async findOwnedOrAdmin(id: string, user: { id: string; roles?: string[] }) {
    let business = await this.findOne(id)
    const isAdmin = Array.isArray(user.roles) && user.roles.some((r) => String(r).toUpperCase() === 'ADMIN')
    if (!isAdmin && business.ownerId !== user.id) {
      throw new ForbiddenException('You do not have access to this business')
    }
    if (business.ownerId === user.id) {
      await this.ensureBusinessForOwner(user.id).catch(() => undefined)
      business = await this.findOne(id)
    }
    return business
  }

  async findBySlugOwnedOrAdmin(slug: string, user: { id: string; roles?: string[] }) {
    const business = await this.findBySlug(slug)
    const isAdmin = Array.isArray(user.roles) && user.roles.some((r) => String(r).toUpperCase() === 'ADMIN')
    if (!isAdmin && business.ownerId !== user.id) {
      throw new ForbiddenException('You do not have access to this business')
    }
    return business
  }

  async getPublicBySlug(slug: string) {
    const business = await this.businessesRepo.findOne({
      where: { slug, status: 'active' },
      relations: { category: true, locations: true, hours: true, brands: true },
    })

    if (!business) throw new NotFoundException('Business not found')

    return PublicBusinessResponseDto.fromEntity(business)
  }

  // --- Permissions ---

  /**
   * Resolves the authenticated user's plan limits and current allocation via
   * CapabilitiesService (single source of truth). null = Unlimited.
   */
  async getPermissionsForUser(userId: string) {
    return this.cache.getOrSet(`business:permissions:${userId}`, 60, () => this.computePermissionsForUser(userId))
  }

  private async computePermissionsForUser(userId: string) {
    await this.ensureBusinessForOwner(userId).catch(() => undefined)

    const [business, membership, resolved] = await Promise.all([
      this.businessesRepo.findOne({
        where: { ownerId: userId },
        order: { createdAt: 'DESC' },
      }),
      this.membershipsRepo.findOne({
        where: { userId },
        order: { startedAt: 'DESC' },
        relations: { tier: true },
      }),
      this.capabilitiesService.resolveForUser(userId),
    ])

    const limitOf = (key: string): number | null => {
      if (!resolved.allowed) return 0
      const cap = resolved.capabilities[key]
      if (!cap) return null
      if (cap.mode === 'disabled') return 0
      return cap.limit
    }

    const limits = {
      vcards: limitOf('maxVCards'),
      business_cards: limitOf('maxBusinessCards'),
      friends_family: limitOf('maxFriendsFamily'),
      qr_routing_rules: limitOf('qrRoutingRules'),
    }

    const allocatedVcards = await this.cardsRepo.count({ where: { ownerId: userId, type: CardType.BUSINESS_VCARD } })
    const allocatedBusinessCards = business
      ? await this.cardsRepo.count({ where: { businessId: business.id, type: CardType.BUSINESS_CARD } })
      : 0

    const remaining = (limit: number | null, used: number) => (limit === null ? null : Math.max(0, limit - used))

    return {
      business: business ? { id: business.id, name: business.name } : null,
      has_membership: resolved.allowed || !!membership,
      source: resolved.source,
      tier_name: resolved.planName ?? membership?.tier?.name ?? null,
      plan_level: resolved.planName ?? null,
      plan_tier: resolved.variantName ?? null,
      limits,
      capabilities: resolved.capabilities,
      allocated: {
        vcards: allocatedVcards,
        business_cards: allocatedBusinessCards,
      },
      remaining: {
        vcards: remaining(limits.vcards, allocatedVcards),
        business_cards: remaining(limits.business_cards, allocatedBusinessCards),
      },
    }
  }

  async findBySlug(slug: string) {
    const business = await this.businessesRepo.findOne({
      where: { slug },
      relations: { category: true, locations: true, hours: true, brands: true },
    })

    if (!business) throw new NotFoundException('Business not found')

    return business
  }

  async listCategories() {
    const categories = await this.categoriesRepo.find({ order: { name: 'ASC' } })

    return ApiResponse.success(categories.map(BusinessCategoryResponseDto.fromEntity), 'Business categories retrieved', 200)
  }

  async listDirectory(search?: string, category?: string, featured?: boolean) {
    const qb = this.businessesRepo
      .createQueryBuilder('b')
      .leftJoinAndSelect('b.category', 'category')
      .leftJoinAndSelect('b.locations', 'locations')
      .where('b.status = :status', { status: 'active' })
      .orderBy('b.isFeatured', 'DESC')
      .addOrderBy('b.createdAt', 'DESC')
      .take(100)

    if (featured === true) {
      qb.andWhere('b.isFeatured = :featured', { featured: true })
    }

    if (search) {
      qb.andWhere('(LOWER(b.name) LIKE :search OR LOWER(b.description) LIKE :search)', {
        search: `%${search.toLowerCase()}%`,
      })
    }

    if (category) {
      qb.andWhere('LOWER(category.name) = :category', { category: category.toLowerCase() })
    }

    const businesses = await qb.getMany()

    return ApiResponse.success(
      businesses.map((b) => PublicBusinessResponseDto.fromEntity(b)),
      'Business directory retrieved',
      200,
    )
  }

  async listForOwner(ownerId: string) {
    await this.ensureBusinessForOwner(ownerId).catch(() => undefined)

    const businesses = await this.businessesRepo.find({
      where: { ownerId },
      order: { createdAt: 'DESC' },
      relations: { category: true, locations: true, hours: true, brands: true },
    })

    return ApiResponse.success(businesses.map(BusinessResponseDto.fromEntity), 'Businesses retrieved', 200)
  }

  async update(id: string, ownerId: string, dto: UpdateBusinessDto) {
    await this.findOwned(id, ownerId)

    if (dto.category_id) {
      await this.assertCategoryExists(dto.category_id)
    }

    const patch: Partial<Business> = {}

    if (dto.name !== undefined) patch.name = dto.name
    if (dto.description !== undefined) patch.description = dto.description
    if (dto.category_id !== undefined) patch.categoryId = dto.category_id
    if (dto.email !== undefined) patch.email = dto.email
    if (dto.phone !== undefined) patch.phone = dto.phone
    if (dto.website !== undefined) patch.website = dto.website

    await this.businessesRepo.update({ id }, patch as any)

    return ApiResponse.success(BusinessResponseDto.fromEntity(await this.findOne(id)), 'Business updated', 200)
  }

  async remove(id: string, ownerId: string) {
    await this.findOwned(id, ownerId)

    await this.businessesRepo.delete({ id })

    return ApiResponse.message('Business deleted', 200)
  }

  // --- Locations ---

  async createLocation(businessId: string, ownerId: string, dto: CreateLocationDto) {
    await this.findOwned(businessId, ownerId)

    const saved = await this.locationsRepo.save(
      this.locationsRepo.create({
        businessId,
        address: dto.address ?? null,
        city: dto.city ?? null,
        state: dto.state ?? null,
        country: dto.country ?? null,
        postcode: dto.postcode ?? null,
        latitude: dto.latitude ?? null,
        longitude: dto.longitude ?? null,
      }),
    )

    return ApiResponse.success(BusinessLocationResponseDto.fromEntity(saved), 'Location created', 201)
  }

  async listLocations(businessId: string, ownerId: string) {
    await this.findOwned(businessId, ownerId)

    const locations = await this.locationsRepo.find({ where: { businessId } })

    return ApiResponse.success(locations.map(BusinessLocationResponseDto.fromEntity), 'Locations retrieved', 200)
  }

  async updateLocation(businessId: string, locationId: string, ownerId: string, dto: UpdateLocationDto) {
    await this.findOwned(businessId, ownerId)

    const location = await this.locationsRepo.findOne({ where: { id: locationId, businessId } })
    if (!location) throw new NotFoundException('Location not found')

    const patch: Partial<BusinessLocation> = {}

    if (dto.address !== undefined) patch.address = dto.address
    if (dto.city !== undefined) patch.city = dto.city
    if (dto.state !== undefined) patch.state = dto.state
    if (dto.country !== undefined) patch.country = dto.country
    if (dto.postcode !== undefined) patch.postcode = dto.postcode
    if (dto.latitude !== undefined) patch.latitude = dto.latitude
    if (dto.longitude !== undefined) patch.longitude = dto.longitude

    await this.locationsRepo.update({ id: locationId }, patch as any)

    const updated = await this.locationsRepo.findOneBy({ id: locationId })
    if (!updated) throw new NotFoundException('Location not found')

    return ApiResponse.success(BusinessLocationResponseDto.fromEntity(updated), 'Location updated', 200)
  }

  async removeLocation(businessId: string, locationId: string, ownerId: string) {
    await this.findOwned(businessId, ownerId)

    const location = await this.locationsRepo.findOne({ where: { id: locationId, businessId } })
    if (!location) throw new NotFoundException('Location not found')

    await this.locationsRepo.delete({ id: locationId })

    return ApiResponse.message('Location deleted', 200)
  }

  // Resolves the parent business from the location ID, verifies ownership, then updates.
  async updateLocationByLocation(locationId: string, ownerId: string, dto: UpdateLocationDto) {
    const location = await this.locationsRepo.findOne({ where: { id: locationId } })
    if (!location) throw new NotFoundException('Location not found')

    return this.updateLocation(location.businessId, locationId, ownerId, dto)
  }

  async removeLocationByLocation(locationId: string, ownerId: string) {
    const location = await this.locationsRepo.findOne({ where: { id: locationId } })
    if (!location) throw new NotFoundException('Location not found')

    return this.removeLocation(location.businessId, locationId, ownerId)
  }

  // --- Hours ---

  async createHour(businessId: string, ownerId: string, dto: CreateBusinessHourDto) {
    await this.findOwned(businessId, ownerId)

    await this.assertUniqueDay(businessId, dto.day_of_week)

    const saved = await this.hoursRepo.save(
      this.hoursRepo.create({
        businessId,
        dayOfWeek: dto.day_of_week,
        opensAt: dto.opens_at ?? null,
        closesAt: dto.closes_at ?? null,
        isClosed: dto.is_closed ?? false,
      }),
    )

    return ApiResponse.success(BusinessHourResponseDto.fromEntity(saved), 'Business hours created', 201)
  }

  async listHours(businessId: string, ownerId: string) {
    await this.findOwned(businessId, ownerId)

    const hours = await this.hoursRepo.find({ where: { businessId }, order: { dayOfWeek: 'ASC' } })

    return ApiResponse.success(hours.map(BusinessHourResponseDto.fromEntity), 'Business hours retrieved', 200)
  }

  async updateHour(businessId: string, hourId: string, ownerId: string, dto: UpdateBusinessHourDto) {
    await this.findOwned(businessId, ownerId)

    const hour = await this.hoursRepo.findOne({ where: { id: hourId, businessId } })
    if (!hour) throw new NotFoundException('Business hours not found')

    const patch: Partial<BusinessHour> = {}

    if (dto.day_of_week !== undefined && dto.day_of_week !== hour.dayOfWeek) {
      await this.assertUniqueDay(businessId, dto.day_of_week, hourId)
      patch.dayOfWeek = dto.day_of_week
    }

    if (dto.opens_at !== undefined) patch.opensAt = dto.opens_at
    if (dto.closes_at !== undefined) patch.closesAt = dto.closes_at
    if (dto.is_closed !== undefined) patch.isClosed = dto.is_closed

    await this.hoursRepo.update({ id: hourId }, patch as any)

    const updated = await this.hoursRepo.findOneBy({ id: hourId })
    if (!updated) throw new NotFoundException('Business hours not found')

    return ApiResponse.success(BusinessHourResponseDto.fromEntity(updated), 'Business hours updated', 200)
  }

  async removeHour(businessId: string, hourId: string, ownerId: string) {
    await this.findOwned(businessId, ownerId)

    const hour = await this.hoursRepo.findOne({ where: { id: hourId, businessId } })
    if (!hour) throw new NotFoundException('Business hours not found')

    await this.hoursRepo.delete({ id: hourId })

    return ApiResponse.message('Business hours deleted', 200)
  }

  // Resolves the parent business from the hours row ID, verifies ownership, then updates.
  async updateHourByHour(hourId: string, ownerId: string, dto: UpdateBusinessHourDto) {
    const hour = await this.hoursRepo.findOne({ where: { id: hourId } })
    if (!hour) throw new NotFoundException('Business hours not found')

    return this.updateHour(hour.businessId, hourId, ownerId, dto)
  }

  async removeHourByHour(hourId: string, ownerId: string) {
    const hour = await this.hoursRepo.findOne({ where: { id: hourId } })
    if (!hour) throw new NotFoundException('Business hours not found')

    return this.removeHour(hour.businessId, hourId, ownerId)
  }

  // --- Brands ---

  async createBrand(businessId: string, ownerId: string, dto: CreateBrandDto) {
    await this.findOwned(businessId, ownerId)

    const saved = await this.brandsRepo.save(
      this.brandsRepo.create({
        businessId,
        name: dto.name,
        description: dto.description ?? null,
        logoUrl: dto.logo_url ?? null,
      }),
    )

    return ApiResponse.success(BrandResponseDto.fromEntity(saved), 'Brand created', 201)
  }

  async listBrands(businessId: string, ownerId: string) {
    await this.findOwned(businessId, ownerId)

    const brands = await this.brandsRepo.find({ where: { businessId } })

    return ApiResponse.success(brands.map(BrandResponseDto.fromEntity), 'Brands retrieved', 200)
  }

  async updateBrand(businessId: string, brandId: string, ownerId: string, dto: UpdateBrandDto) {
    await this.findOwned(businessId, ownerId)

    const brand = await this.brandsRepo.findOne({ where: { id: brandId, businessId } })
    if (!brand) throw new NotFoundException('Brand not found')

    const patch: Partial<Brand> = {}

    if (dto.name !== undefined) patch.name = dto.name
    if (dto.description !== undefined) patch.description = dto.description
    if (dto.logo_url !== undefined) patch.logoUrl = dto.logo_url

    await this.brandsRepo.update({ id: brandId }, patch as any)

    const updated = await this.brandsRepo.findOneBy({ id: brandId })
    if (!updated) throw new NotFoundException('Brand not found')

    return ApiResponse.success(BrandResponseDto.fromEntity(updated), 'Brand updated', 200)
  }

  async removeBrand(businessId: string, brandId: string, ownerId: string) {
    await this.findOwned(businessId, ownerId)

    const brand = await this.brandsRepo.findOne({ where: { id: brandId, businessId } })
    if (!brand) throw new NotFoundException('Brand not found')

    await this.brandsRepo.delete({ id: brandId })

    return ApiResponse.message('Brand deleted', 200)
  }

  // Resolves the parent business from the brand ID, verifies ownership, then updates.
  async updateBrandByBrand(brandId: string, ownerId: string, dto: UpdateBrandDto) {
    const brand = await this.brandsRepo.findOne({ where: { id: brandId } })
    if (!brand) throw new NotFoundException('Brand not found')

    return this.updateBrand(brand.businessId, brandId, ownerId, dto)
  }

  async removeBrandByBrand(brandId: string, ownerId: string) {
    const brand = await this.brandsRepo.findOne({ where: { id: brandId } })
    if (!brand) throw new NotFoundException('Brand not found')

    return this.removeBrand(brand.businessId, brandId, ownerId)
  }

  // --- Helpers ---

  // Produces a slug from the business name, appending a numeric suffix if taken.
  private async generateUniqueSlug(name: string): Promise<string> {
    const base = slugify(name)
    let slug = base
    let suffix = 2

    while (await this.businessesRepo.findOneBy({ slug })) {
      slug = `${base}-${suffix}`
      suffix += 1
    }

    return slug
  }

  // Rejects a category UUID that does not exist before a FK insert/update fails.
  private async assertCategoryExists(categoryId: string) {
    const category = await this.categoriesRepo.findOneBy({ id: categoryId })

    if (!category) {
      throw new BadRequestException('Business category not found')
    }
  }

  // Enforces one opening-hours row per day of the week.
  private async assertUniqueDay(businessId: string, dayOfWeek: number, excludeId?: string) {
    const existing = await this.hoursRepo.findOne({ where: { businessId, dayOfWeek } })

    if (existing && existing.id !== excludeId) {
      throw new BadRequestException('Business hours already defined for that day of the week')
    }
  }
}