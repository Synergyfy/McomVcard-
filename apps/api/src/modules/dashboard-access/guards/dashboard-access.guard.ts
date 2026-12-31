import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import {
  findPageDefinition,
  isAdminRoles,
  normalizeRoles,
  resolveAudienceFromRoles,
  resolveEffectiveDecision,
} from '@mcom/dashboard-access-catalog'
import { IS_PUBLIC_KEY } from '../../auth/public.decorator'
import { DASHBOARD_PAGE_KEY } from '../decorators/require-dashboard-page.decorator'
import { DashboardAccessService } from '../dashboard-access.service'

@Injectable()
export class DashboardAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly dashboardAccess: DashboardAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) return true

    const pageKey = this.reflector.getAllAndOverride<string>(DASHBOARD_PAGE_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (!pageKey) return true

    const request = context.switchToHttp().getRequest()
    const user = request.user
    // Auth runs before this guard in every decorated chain. If no principal is
    // present, leave the 401 to the authentication guard instead of masking it.
    if (!user) return true

    const roles = normalizeRoles(
      Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : user.role,
    )

    // Platform admins are exempt from end-user dashboard navigation switches.
    if (isAdminRoles(roles)) return true

    const resolution = resolveAudienceFromRoles(roles)
    if (!resolution.audience) return true

    const entry = findPageDefinition(resolution.audience, pageKey)
    // A key that does not exist for this audience is not a page gate for this
    // caller. This keeps shared/multi-audience endpoints from being blocked by
    // a page key owned by the other audience.
    if (!entry) return true

    let snapshot
    try {
      snapshot = await this.dashboardAccess.getSnapshotOrFail()
    } catch (error) {
      if (error instanceof HttpException) throw error
      throw new ServiceUnavailableException({
        error: 'DASHBOARD_ACCESS_UNAVAILABLE',
        code: 'DASHBOARD_ACCESS_UNAVAILABLE',
        message: 'Dashboard access settings are temporarily unavailable. Please try again shortly.',
      })
    }

    const decision = resolveEffectiveDecision(
      resolution.audience,
      snapshot.states[resolution.audience],
      pageKey,
    )
    if (!decision) return true

    if (!decision.allowed) {
      throw new ForbiddenException({
        error: 'DASHBOARD_PAGE_DISABLED',
        code: 'DASHBOARD_PAGE_DISABLED',
        message: `${entry.page.label} is currently unavailable for your account. Please contact your account manager for assistance.`,
        details: { pageKey },
      })
    }

    return true
  }
}
