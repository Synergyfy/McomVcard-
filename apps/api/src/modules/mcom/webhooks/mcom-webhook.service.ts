import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { ConfigService } from '@nestjs/config'
import { EntityManager, QueryFailedError, Repository } from 'typeorm'
import { createHash } from 'crypto'
import { UsersService } from '../../users/users.service'
import { McomWebhookEvent } from './mcom-webhook-event.entity'
import { McomWebhookDto } from '../dto/mcom-webhook.dto'
import { McomPackagesService } from '../packages/mcom-packages.service'
import { McomService } from '../mcom.service'
import { decideAccess } from '../access-decision'
import { AuthService } from '../../auth/auth.service'
import { BusinessesService } from '../../businesses/businesses.service'
import { SubscribedPlan } from '../../subscriptions/entities/subscribed-plan.entity'
import { AccessPassPurchase } from '../../access-passes/entities/access-pass-purchase.entity'

export interface WebhookProcessResult {
  handled: boolean
  alreadyProcessed: boolean
  action?: string
}

/**
 * Processes MCOM Solutions lifecycle webhooks (`package.created`,
 * `package.renewed`, `package.cancelled`, `package.expired`,
 * `payment.failed`).
 *
 * The handler is idempotent: every delivery is hashed (SHA-256 of the raw
 * body) and recorded in `mcom_webhook_events` with a unique PK, so retried
 * deliveries never double-apply an entitlement change.
 */
@Injectable()
export class McomWebhookService {
  private readonly logger = new Logger('McomWebhook')
  private readonly platformSlug: string

  constructor(
    @InjectRepository(McomWebhookEvent) private readonly eventsRepo: Repository<McomWebhookEvent>,
    private readonly config: ConfigService,
    private readonly usersService: UsersService,
    private readonly packagesService: McomPackagesService,
    private readonly mcomService: McomService,
    private readonly authService: AuthService,
    private readonly businessesService: BusinessesService,
  ) {
    this.platformSlug = (this.config.get<string>('MCOM_PLATFORM_SLUG') || 'vcards')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  }

  /**
   * Handle a verified webhook. `rawBody` must be the exact bytes MCOM Solutions
   * signed (used for dedupe only — signature verification happens upstream).
   */
  async process(rawBody: Buffer | string, dto: McomWebhookDto): Promise<WebhookProcessResult> {
    // Accept the current slug (`vcards`) and the legacy `vcard` spelling.
    const incomingPlatform = String(dto.platform || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
    if (incomingPlatform !== this.platformSlug && !incomingPlatform.includes('vcard')) {
      // Webhook for another platform slug — acknowledge but do nothing.
      return { handled: false, alreadyProcessed: false, action: 'platform-mismatch' }
    }

    const eventHash = createHash('sha256').update(rawBody).digest('hex')

    return this.eventsRepo.manager.transaction(async (manager) => {
      try {
        await manager.getRepository(McomWebhookEvent).insert({
          eventHash,
          event: dto.event,
          platform: dto.platform,
          packageId: dto.data?.packageId ?? dto.data?.chargeId ?? null,
        })
      } catch (err) {
        if (err instanceof QueryFailedError && (err.driverError as { code?: string } | undefined)?.code === '23505') {
          return { handled: true, alreadyProcessed: true }
        }
        throw err
      }

      await this.applyEvent(dto, manager)

      return { handled: true, alreadyProcessed: false, action: dto.event }
    })
  }

  // ── per-event application logic ───────────────────────────────────────────

  /**
   * Re-read the user's entitlement from Central and apply the normalized
   * decision locally. Used for membership/entitlement lifecycle webhooks so a
   * membership change or `entitlement.trial_started` takes effect immediately.
   */
  private async refreshEntitlement(userId: string, mcomUserId: string | null): Promise<void> {
    if (!mcomUserId) {
      this.logger.warn(`Entitlement webhook for ${userId} has no MCOM user id — skipped`)
      return
    }

    const entitlement = await this.mcomService.getEntitlementForUser(mcomUserId)
    if (!entitlement) {
      this.logger.warn(
        `Entitlement re-introspection failed for ${mcomUserId} — keeping current access`,
      )
      return
    }

    const decision = decideAccess(entitlement)
    await this.usersService.update(userId, {
      mcomEntitlement: entitlement as unknown as Record<string, unknown>,
      mcomAccess: decision,
      mcomCanAccessVcard: decision.allowed,
      mcomMembershipLevel: decision.membershipLevel ?? undefined,
      mcomMembershipStatus: decision.membershipStatus ?? (decision.allowed ? 'active' : 'inactive'),
      mcomLastSyncAt: new Date(),
    })

    this.logger.log(
      `Entitlement synced for ${mcomUserId}: ${decision.accessType} (${decision.source}) allowed=${decision.allowed}`,
    )
  }

  private async hasActiveLocalPlan(userId: string, manager: EntityManager): Promise<boolean> {
    const [activePlan, activePass] = await Promise.all([
      manager.getRepository(SubscribedPlan).findOne({
        where: { userId, status: 'active' },
        order: { expiresAt: 'DESC' },
      }),
      manager.getRepository(AccessPassPurchase).findOne({
        where: { userId, status: 'active' },
        order: { expiresAt: 'DESC' },
      }),
    ])
    const planActive = activePlan ? !activePlan.expiresAt || activePlan.expiresAt.getTime() > Date.now() : false
    const passActive = activePass ? activePass.expiresAt.getTime() > Date.now() : false
    return planActive || passActive
  }

  /**
   * Profile synchronization signal from Central: the payload only carries the
   * Central user id. Pull the canonical profile over the service mesh, apply
   * it to the local account and mirror it onto the business, location and
   * opening hours.
   */
  private async applyProfileEvent(dto: McomWebhookDto): Promise<void> {
    const centralUserId = dto.data.userId ?? dto.data.mcomUserId
    if (!centralUserId) return

    const user = await this.usersService.findByMcomUserId(centralUserId)
    if (!user) {
      // The user has not signed in to VCard yet. SSO will provision them from
      // the same canonical profile when they do.
      this.logger.log(`Profile webhook for unknown local user ${centralUserId} — skipped`)
      return
    }

    if (dto.event === 'profile.deleted') {
      await this.usersService.update(user.id, { status: 'inactive' })
      await this.businessesService.suspendForCentralDeletion(user.id).catch(() => undefined)
      this.logger.log(`Central profile ${centralUserId} deleted — deactivated local user ${user.id}`)
      return
    }

    const fetched = await this.mcomService.fetchEcosystemProfile(centralUserId)
    await this.authService.applyCentralProfile(user.id, fetched.user, fetched.entitlement ?? undefined)
    await this.businessesService.ensureBusinessForOwner(user.id, {
      forceRefresh: false,
      forceOverwrite: true,
    })
    this.logger.log(`Synced Central profile ${centralUserId} onto local user ${user.id}`)
  }

  private async applyEvent(dto: McomWebhookDto, manager: EntityManager): Promise<void> {
    if (dto.event.startsWith('profile.')) {
      await this.applyProfileEvent(dto)
      return
    }

    // Attribute the event to the Central Hub Solution user first (the payer on
    // the ledger). `externalCustomerId` is our own reference and is only a
    // fallback for deliveries that omit the CHS id.
    const user =
      (dto.data.mcomUserId
        ? await this.usersService.findByMcomUserId(dto.data.mcomUserId).catch(() => null)
        : null) ??
      (dto.data.externalCustomerId
        ? await this.usersService.findById(dto.data.externalCustomerId).catch(() => null)
        : null)

    if (!user) {
      // The account may not exist locally yet (user has never visited this
      // platform). Nothing to update — the OAuth SSO flow provisions them.
      this.logger.log(
        `Webhook ${dto.event} for unknown user ${dto.data.externalCustomerId ?? dto.data.mcomUserId} — skipped`,
      )
      return
    }

    // Membership / entitlement lifecycle events are a signal to re-introspect
    // Central — never the source of truth themselves.
    if (dto.event.startsWith('entitlement.') || dto.event.startsWith('membership.')) {
      await this.refreshEntitlement(user.id, dto.data.mcomUserId ?? dto.data.userId ?? user.mcomUserId)
      return
    }

    switch (dto.event) {
      case 'package.created': {
        await this.usersService.update(user.id, {
          mcomCanAccessVcard: true,
          mcomMembershipStatus: dto.data.status || 'active',
        })
        this.logger.log(`package.created granted VCard access to ${dto.data.mcomUserId}`)
        break
      }

      case 'package.renewed': {
        await this.usersService.update(user.id, {
          mcomCanAccessVcard: true,
          mcomMembershipStatus: dto.data.status || 'active',
        })
        this.logger.log(`package.renewed extended VCard access for ${dto.data.mcomUserId}`)
        break
      }

      case 'package.cancelled': {
        // Auto-renew cancelled — access remains until the current period ends,
        // at which point Central dispatches `package.expired`.
        await this.usersService.update(user.id, { mcomMembershipStatus: 'cancelled' })
        this.logger.log(`package.cancelled marked pending cancellation for ${dto.data.mcomUserId}`)
        break
      }

      case 'package.expired': {
        const localPlanActive = await this.hasActiveLocalPlan(user.id, manager)
        if (localPlanActive) {
          await this.usersService.update(user.id, {
            mcomCanAccessVcard: true,
            mcomMembershipStatus: 'active',
          })
          this.logger.log(`package.expired preserved VCard access for ${user.id} due to active local plan`)
        } else {
          await this.usersService.update(user.id, {
            mcomCanAccessVcard: false,
            mcomMembershipStatus: 'inactive',
          })
          this.logger.log(`package.expired revoked VCard access for ${dto.data.mcomUserId}`)
        }
        break
      }

      case 'payment.failed': {
        // Recurring charge failed — flag the account for a billing update but
        // keep current access until the retry/grace window elapses.
        await this.usersService.update(user.id, { mcomMembershipStatus: 'payment_failed' })
        this.logger.warn(`payment.failed flagged billing for ${dto.data.mcomUserId}`)
        break
      }

      case 'payment.succeeded': {
        // Backstop for a plan charge the browser never confirmed. Activation is
        // idempotent on the MCOM Pay charge id.
        const activated = await this.packagesService.activateFromCharge({
          id: dto.data.chargeId as string,
          status: dto.data.status || 'paid',
          reference: dto.data.reference ?? null,
          externalCustomerId: user.id,
        })
        this.logger.log(
          activated
            ? `payment.succeeded activated the paid plan for ${user.id}`
            : `payment.succeeded received for ${user.id} (not a plan charge)`,
        )
        break
      }

      case 'payment.refunded': {
        const chargeTotal = dto.data.chargeAmountMinor
        const refunded = dto.data.totalRefundedMinor ?? dto.data.amountMinor
        const fullyRefunded = Boolean(chargeTotal && refunded && BigInt(refunded) >= BigInt(chargeTotal))

        if (fullyRefunded) {
          await this.packagesService.revokeFromCharge({
            id: dto.data.chargeId as string,
            status: 'refunded',
            reference: dto.data.reference ?? null,
            externalCustomerId: user.id,
          })
          this.logger.log(`payment.refunded revoked the plan for ${user.id}`)
        } else {
          this.logger.log(`payment.refunded partially refunded charge ${dto.data.chargeId} — access kept`)
        }
        break
      }
    }
  }
}