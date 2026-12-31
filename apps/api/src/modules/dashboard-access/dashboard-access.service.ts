import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectRepository } from '@nestjs/typeorm'
import { DataSource, EntityManager, Repository } from 'typeorm'
import {
  DASHBOARD_AUDIENCES,
  DASHBOARD_CATALOG_VERSION,
  applyAccessChangesBySurface,
  cloneStatesBySurface,
  computeEffectiveImpactBySurface,
  computeRawDiffBySurface,
  emptyStateMap,
  resolveAudienceFromRoles,
  validateAccessChanges,
  type AccessChange,
  type DashboardAccessStateMap,
  type DashboardAudience,
  type DashboardStatesBySurface,
  type EffectiveImpact,
  type NormalizedAccessChange,
} from '@mcom/dashboard-access-catalog'
import { DashboardAccessControl } from './entities/dashboard-access-control.entity'
import { DashboardAccessState } from './entities/dashboard-access-state.entity'
import { DashboardAccessAuditLog } from './entities/dashboard-access-audit-log.entity'

// pg ships without bundled TypeScript declarations in this project; keep the
// runtime require local so we don't depend on @types/pg.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { Client: PgClient } = require('pg')

const CONTROL_ID = 1
const NOTIFY_CHANNEL = 'dashboard_access_changed'
const DEFAULT_TTL_MS = 30_000

export interface DashboardAccessActor {
  id?: string | null
  name?: string | null
  email?: string | null
  firstName?: string | null
  lastName?: string | null
  roles?: string[]
}

export interface DashboardAccessSnapshot {
  version: number
  updatedAt: string
  updatedBy: {
    id: string | null
    name: string | null
    email: string | null
  } | null
  catalogVersion: string
  states: DashboardStatesBySurface
}

export interface MemberDashboardAccessSnapshot {
  surface: DashboardAudience
  version: number
  catalogVersion: string
  updatedAt: string
  states: DashboardAccessStateMap
}

export interface PreviewResult {
  valid: true
  version: number
  catalogVersion: string
  rawChanges: NormalizedAccessChange[]
  impact: Record<DashboardAudience, EffectiveImpact>
  changes: AccessChange[]
}

export interface SaveResult {
  changed: boolean
  version: number
  catalogVersion: string
  updatedAt: string
  updatedBy: DashboardAccessSnapshot['updatedBy']
  states: DashboardStatesBySurface
  rawChanges: NormalizedAccessChange[]
  impact: Record<DashboardAudience, EffectiveImpact>
  auditId: string | null
}

function actorName(actor: DashboardAccessActor): string | null {
  const explicit = actor.name
  if (explicit && String(explicit).trim()) return String(explicit).trim()
  const combined = [actor.firstName, actor.lastName].filter(Boolean).join(' ').trim()
  return combined || actor.email || null
}

function entityError(status: number, error: string, message: string, details?: Record<string, unknown>) {
  if (status === 400) {
    return new BadRequestException({ error, code: error, message, ...(details ? { details } : {}) })
  }
  if (status === 403) {
    return new ForbiddenException({ error, code: error, message, ...(details ? { details } : {}) })
  }
  if (status === 409) {
    return new ConflictException({ error, code: error, message, ...(details ? { details } : {}) })
  }
  return new ServiceUnavailableException({ error, code: error, message, ...(details ? { details } : {}) })
}

@Injectable()
export class DashboardAccessService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('DashboardAccess')
  private cache: { snapshot: DashboardAccessSnapshot; fetchedAt: number } | null = null
  private loadPromise: Promise<DashboardAccessSnapshot> | null = null
  private cacheEpoch = 0
  private listenerClient: any = null
  private listenerConnected = false
  private listenerReconnectTimer: NodeJS.Timeout | null = null
  private listenerBackoffMs = 1000
  private destroyed = false
  private hasLoggedListenerFailure = false

  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    @InjectRepository(DashboardAccessControl)
    private readonly controlRepo: Repository<DashboardAccessControl>,
    @InjectRepository(DashboardAccessState)
    private readonly stateRepo: Repository<DashboardAccessState>,
    @InjectRepository(DashboardAccessAuditLog)
    private readonly auditRepo: Repository<DashboardAccessAuditLog>,
  ) {}

  onModuleInit(): void {
    this.startListenerSafely()
  }

  async onModuleDestroy(): Promise<void> {
    this.destroyed = true
    if (this.listenerReconnectTimer) {
      clearTimeout(this.listenerReconnectTimer)
      this.listenerReconnectTimer = null
    }
    const client = this.listenerClient
    this.listenerClient = null
    this.listenerConnected = false
    if (client) {
      try {
        await client.end()
      } catch {
        // ignore shutdown errors
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Cache + listener                                                   */
  /* ------------------------------------------------------------------ */

  private get ttlMs(): number {
    const raw =
      this.config.get<string | number>('DASHBOARD_ACCESS_CACHE_TTL_MS') ??
      process.env.DASHBOARD_ACCESS_CACHE_TTL_MS
    const parsed = Number(raw)
    if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_TTL_MS
    // Bound the fallback at 5 minutes; LISTEN/NOTIFY is the immediate path.
    return Math.min(parsed, 300_000)
  }

  private get listenerEnabled(): boolean {
    const raw =
      this.config.get<string>('DASHBOARD_ACCESS_LISTEN_ENABLED') ??
      process.env.DASHBOARD_ACCESS_LISTEN_ENABLED
    return String(raw ?? 'true').toLowerCase() !== 'false'
  }

  private startListenerSafely(): void {
    if (!this.listenerEnabled || process.env.NODE_ENV === 'test') return
    try {
      void this.connectListener()
    } catch (error) {
      this.logListenerFailure(error)
    }
  }

  private logListenerFailure(error: unknown): void {
    if (this.hasLoggedListenerFailure) return
    this.hasLoggedListenerFailure = true
    const message = error instanceof Error ? error.message : String(error)
    this.logger.warn(
      `Dashboard access LISTEN/NOTIFY unavailable (${message}); using ${this.ttlMs}ms TTL fallback`,
    )
  }

  private scheduleListenerReconnect(): void {
    if (this.destroyed || !this.listenerEnabled || this.listenerReconnectTimer) return
    const delay = this.listenerBackoffMs
    this.listenerBackoffMs = Math.min(this.listenerBackoffMs * 2, 30_000)
    this.listenerReconnectTimer = setTimeout(() => {
      this.listenerReconnectTimer = null
      void this.connectListener()
    }, delay)
    this.listenerReconnectTimer.unref?.()
  }

  private async connectListener(): Promise<void> {
    if (this.destroyed || !this.listenerEnabled) return
    if (this.listenerClient || this.listenerConnected) return

    const options = (this.dataSource.options || {}) as Record<string, any>
    if (options.type && options.type !== 'postgres') return

    let client: any = null
    try {
      client = new PgClient({
        host: options.host || process.env.POSTGRES_HOST || 'localhost',
        port: Number(options.port || process.env.POSTGRES_PORT || 5432),
        user: options.username || process.env.POSTGRES_USERNAME || 'postgres',
        password: options.password ?? process.env.POSTGRES_PASSWORD ?? 'postgres',
        database: options.database || process.env.POSTGRES_NAME || 'mcomvcard',
      })
      this.listenerClient = client
      client.on('notification', (message: { channel?: string }) => {
        if (message?.channel === NOTIFY_CHANNEL) {
          this.invalidateLocalCache()
        }
      })
      client.on('error', (error: unknown) => {
        this.listenerConnected = false
        this.listenerClient = null
        this.logListenerFailure(error)
        try {
          void client.end()
        } catch {
          // ignore
        }
        this.scheduleListenerReconnect()
      })
      client.on('end', () => {
        this.listenerConnected = false
        if (this.listenerClient === client) this.listenerClient = null
        if (!this.destroyed) this.scheduleListenerReconnect()
      })
      await client.connect()
      if (this.destroyed) {
        await client.end().catch(() => undefined)
        return
      }
      await client.query(`LISTEN ${NOTIFY_CHANNEL}`)
      this.listenerConnected = true
      this.listenerBackoffMs = 1000
      this.logger.log('Dashboard access LISTEN/NOTIFY listener connected')
    } catch (error) {
      this.listenerConnected = false
      if (this.listenerClient === client) this.listenerClient = null
      if (client) {
        try {
          await client.end()
        } catch {
          // ignore
        }
      }
      this.logListenerFailure(error)
      this.scheduleListenerReconnect()
    }
  }

  invalidateLocalCache(): void {
    this.cache = null
    this.cacheEpoch += 1
  }

  private primeLocalCache(snapshot: DashboardAccessSnapshot): void {
    this.cacheEpoch += 1
    this.cache = { snapshot, fetchedAt: Date.now() }
  }

  /* ------------------------------------------------------------------ */
  /*  Snapshot loading                                                   */
  /* ------------------------------------------------------------------ */

  private buildStateMap(rows: DashboardAccessState[]): DashboardStatesBySurface {
    const states: DashboardStatesBySurface = {
      business: emptyStateMap(),
      customer: emptyStateMap(),
    }
    for (const row of rows) {
      if (!(DASHBOARD_AUDIENCES as readonly string[]).includes(row.surface)) continue
      const surface = row.surface as DashboardAudience
      if (row.entityType === 'section') states[surface].sections[row.entityKey] = row.enabled !== false
      else if (row.entityType === 'page') states[surface].pages[row.entityKey] = row.enabled !== false
    }
    return states
  }

  private buildSnapshot(control: DashboardAccessControl, rows: DashboardAccessState[]): DashboardAccessSnapshot {
    const updatedBy =
      control.updatedBy || control.updatedByName || control.updatedByEmail
        ? {
            id: control.updatedBy ?? null,
            name: control.updatedByName ?? null,
            email: control.updatedByEmail ?? null,
          }
        : null
    return {
      version: Number(control.version) || 1,
      updatedAt: (control.updatedAt instanceof Date ? control.updatedAt : new Date(control.updatedAt)).toISOString(),
      updatedBy,
      catalogVersion: DASHBOARD_CATALOG_VERSION,
      states: this.buildStateMap(rows),
    }
  }

  private async readSnapshotInTransaction(manager: EntityManager): Promise<DashboardAccessSnapshot> {
    const control = await manager.getRepository(DashboardAccessControl).findOne({ where: { id: CONTROL_ID } })
    if (!control) throw new Error('Dashboard access control singleton is missing (run migrations)')
    const rows = await manager.getRepository(DashboardAccessState).find()
    return this.buildSnapshot(control, rows)
  }

  private async loadFreshSnapshot(): Promise<DashboardAccessSnapshot> {
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      return this.readSnapshotInTransaction(manager)
    })
  }

  private toUnavailable(error: unknown): ServiceUnavailableException {
    if (error instanceof HttpException) return error
    this.logger.error(
      `Failed to load dashboard access snapshot: ${error instanceof Error ? error.message : String(error)}`,
      error instanceof Error ? error.stack : undefined,
    )
    return entityError(
      503,
      'DASHBOARD_ACCESS_UNAVAILABLE',
      'Dashboard access settings are temporarily unavailable. Please try again shortly.',
    )
  }

  /** Cached per-process snapshot used by guards and member endpoints. */
  async getSnapshotOrFail(): Promise<DashboardAccessSnapshot> {
    const ttl = this.ttlMs
    if (this.cache && Date.now() - this.cache.fetchedAt < ttl) {
      return this.cache.snapshot
    }
    if (this.loadPromise) return this.loadPromise

    const epoch = this.cacheEpoch
    const promise = this.loadFreshSnapshot()
      .then((snapshot) => {
        if (epoch === this.cacheEpoch) {
          this.cache = { snapshot, fetchedAt: Date.now() }
        }
        return snapshot
      })
      .catch((error) => {
        // Never cache errors: clear any entry and surface a fail-closed 503.
        this.cache = null
        throw this.toUnavailable(error)
      })
      .finally(() => {
        if (this.loadPromise === promise) this.loadPromise = null
      })

    this.loadPromise = promise
    return promise
  }

  /** Fresh committed snapshot straight from PostgreSQL (admin editor/audit). */
  async getFreshSnapshotOrFail(): Promise<DashboardAccessSnapshot> {
    try {
      const snapshot = await this.loadFreshSnapshot()
      return snapshot
    } catch (error) {
      throw this.toUnavailable(error)
    }
  }

  async getMemberSnapshot(user: DashboardAccessActor): Promise<MemberDashboardAccessSnapshot> {
    const resolution = resolveAudienceFromRoles(user.roles ?? [])
    if (!resolution.audience) {
      const code = resolution.reason === 'AMBIGUOUS_ROLE' ? 'AUDIENCE_AMBIGUOUS' : 'AUDIENCE_UNSUPPORTED'
      throw entityError(403, code, 'This account does not have a supported dashboard audience', {
        reason: resolution.reason,
      })
    }

    const snapshot = await this.getSnapshotOrFail()
    return {
      surface: resolution.audience,
      version: snapshot.version,
      catalogVersion: snapshot.catalogVersion,
      updatedAt: snapshot.updatedAt,
      states: snapshot.states[resolution.audience],
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Validation + preview                                               */
  /* ------------------------------------------------------------------ */

  private assertValidChanges(changes: AccessChange[]): void {
    const result = validateAccessChanges(changes)
    if (result.valid) return
    const first = result.errors[0]
    throw entityError(400, first.code, first.message, {
      ...first.details,
      errors: result.errors,
    })
  }

  private computeImpact(
    before: DashboardStatesBySurface,
    after: DashboardStatesBySurface,
    rawChanges: NormalizedAccessChange[],
  ): Record<DashboardAudience, EffectiveImpact> {
    return computeEffectiveImpactBySurface(before, after, rawChanges)
  }

  async previewChanges(changes: AccessChange[]): Promise<PreviewResult> {
    this.assertValidChanges(changes)
    const snapshot = await this.getFreshSnapshotOrFail()
    const before = snapshot.states
    const after = applyAccessChangesBySurface(before, changes)
    const rawChanges = computeRawDiffBySurface(before, after)
    const impact = this.computeImpact(before, after, rawChanges)
    return {
      valid: true,
      version: snapshot.version,
      catalogVersion: snapshot.catalogVersion,
      rawChanges,
      impact,
      changes,
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Atomic save                                                        */
  /* ------------------------------------------------------------------ */

  async saveChanges(
    input: { expectedVersion: number; catalogVersion: string; changes: AccessChange[] },
    actor: DashboardAccessActor,
  ): Promise<SaveResult> {
    this.assertValidChanges(input.changes)

    if (input.catalogVersion !== DASHBOARD_CATALOG_VERSION) {
      throw entityError(
        409,
        'CATALOG_VERSION_MISMATCH',
        'The dashboard navigation catalog has changed. Reload the page before saving.',
        { currentCatalogVersion: DASHBOARD_CATALOG_VERSION },
      )
    }

    const now = new Date()
    const name = actorName(actor)
    const email = actor.email ?? null
    const actorId = actor.id ?? null

    try {
      const result = await this.dataSource.transaction<{ saveResult: SaveResult; snapshot: DashboardAccessSnapshot | null }>(async (manager) => {
        const controlRepo = manager.getRepository(DashboardAccessControl)
        const control = await controlRepo
          .createQueryBuilder('control')
          .setLock('pessimistic_write')
          .where('control.id = :id', { id: CONTROL_ID })
          .getOne()
        if (!control) throw new Error('Dashboard access control singleton is missing (run migrations)')

        if (Number(control.version) !== Number(input.expectedVersion)) {
          throw entityError(
            409,
            'VERSION_CONFLICT',
            `Dashboard access changed by another administrator (current version ${control.version}). Reload the latest settings and re-review your changes.`,
            { currentVersion: Number(control.version), expectedVersion: Number(input.expectedVersion) },
          )
        }

        const before = await this.readSnapshotInTransaction(manager)
        const beforeStates = before.states
        const afterStates = applyAccessChangesBySurface(beforeStates, input.changes)
        const rawChanges = computeRawDiffBySurface(beforeStates, afterStates)

        if (rawChanges.length === 0) {
          const snapshot = this.buildSnapshot(control, await manager.getRepository(DashboardAccessState).find())
          return {
            saveResult: {
              changed: false,
              version: snapshot.version,
              catalogVersion: snapshot.catalogVersion,
              updatedAt: snapshot.updatedAt,
              updatedBy: snapshot.updatedBy,
              states: snapshot.states,
              rawChanges: [],
              impact: this.computeImpact(beforeStates, afterStates, []),
              auditId: null,
            },
            snapshot: null,
          }
        }

        const impact = this.computeImpact(beforeStates, afterStates, rawChanges)
        const changedSurfaces = DASHBOARD_AUDIENCES.filter((surface) =>
          rawChanges.some((change) => change.surface === surface),
        )

        for (const change of rawChanges) {
          await manager.query(
            `INSERT INTO "dashboard_access_states" ("surface", "entity_type", "entity_key", "enabled", "updated_by", "updated_at")
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT ("surface", "entity_type", "entity_key")
             DO UPDATE SET "enabled" = EXCLUDED."enabled", "updated_by" = EXCLUDED."updated_by", "updated_at" = EXCLUDED."updated_at"`,
            [change.surface, change.entityType, change.entityKey, change.enabled, actorId, now],
          )
        }

        const nextVersion = Number(control.version) + 1
        const effectiveSummary = {
          changedSurfaces,
          business: impact.business,
          customer: impact.customer,
          totals: {
            newlyHidden: impact.business.newlyHidden.length + impact.customer.newlyHidden.length,
            newlyAvailable: impact.business.newlyAvailable.length + impact.customer.newlyAvailable.length,
          },
        }

        const audit = manager.getRepository(DashboardAccessAuditLog).create({
          version: nextVersion,
          actorId,
          actorName: name,
          actorEmail: email,
          catalogVersion: DASHBOARD_CATALOG_VERSION,
          rawChanges,
          effectiveSummary,
        })
        const savedAudit = await manager.getRepository(DashboardAccessAuditLog).save(audit)

        await controlRepo.update(
          { id: CONTROL_ID },
          {
            version: nextVersion,
            updatedBy: actorId,
            updatedByName: name,
            updatedByEmail: email,
            updatedAt: now,
          },
        )

        // Delivered to other API instances only after this transaction commits.
        await manager.query(`SELECT pg_notify($1, $2)`, [
          NOTIFY_CHANNEL,
          JSON.stringify({ version: nextVersion, updatedAt: now.toISOString() }),
        ])

        const updatedControl: DashboardAccessControl = {
          ...control,
          version: nextVersion,
          updatedBy: actorId,
          updatedByName: name,
          updatedByEmail: email,
          updatedAt: now,
        }
        const nextSnapshot = this.buildSnapshot(
          updatedControl,
          await manager.getRepository(DashboardAccessState).find(),
        )

        return {
          saveResult: {
            changed: true,
            version: nextVersion,
            catalogVersion: nextSnapshot.catalogVersion,
            updatedAt: nextSnapshot.updatedAt,
            updatedBy: nextSnapshot.updatedBy,
            states: nextSnapshot.states,
            rawChanges,
            impact,
            auditId: savedAudit.id,
          },
          snapshot: nextSnapshot,
        }
      })
      if (result.snapshot) {
        this.primeLocalCache(result.snapshot)
      } else {
        // No-op save: refresh the local snapshot from the committed row.
        this.invalidateLocalCache()
      }
      return result.saveResult
    } catch (error) {
      if (error instanceof HttpException) throw error
      throw this.toUnavailable(error)
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Audit                                                              */
  /* ------------------------------------------------------------------ */

  async getAuditLogs(page = 1, limit = 20) {
    const safePage = Math.max(1, Math.floor(Number(page) || 1))
    const safeLimit = Math.min(Math.max(1, Math.floor(Number(limit) || 20)), 100)
    try {
      const [rows, total] = await this.auditRepo.findAndCount({
        order: { createdAt: 'DESC', version: 'DESC' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
      })
      return {
        items: rows.map((row) => ({
          id: row.id,
          version: row.version,
          actorId: row.actorId,
          actorName: row.actorName,
          actorEmail: row.actorEmail,
          catalogVersion: row.catalogVersion,
          rawChanges: row.rawChanges,
          effectiveSummary: row.effectiveSummary,
          createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
        })),
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      }
    } catch (error) {
      throw this.toUnavailable(error)
    }
  }
}
