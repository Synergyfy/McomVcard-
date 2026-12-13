import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { CapabilitiesService } from './capabilities.service'
import { CAPABILITY_KEY } from './require-capability.decorator'

/**
 * Enforces `@RequireCapability('featureKey')` against the caller's active plan
 * variant. Usage can be supplied via `?used=` (or `used` in the body) so a
 * finite quota can be checked without the guard needing to know the resource.
 */
@Injectable()
export class CapabilityGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly capabilities: CapabilitiesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const key = this.reflector.getAllAndOverride<string>(CAPABILITY_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (!key) return true

    const request = context.switchToHttp().getRequest()
    const userId: string | undefined = request.user?.id
    if (!userId) throw new UnauthorizedException('Authentication required')

    const roles: string[] = Array.isArray(request.user?.roles)
      ? request.user.roles.map((r: unknown) => String(r).toUpperCase())
      : []
    if (roles.includes('ADMIN')) {
      return true
    }

    // Consumer VCards are issued through a business and the consumer never buys
    // a business plan. Editing their own card content and protecting it with a
    // passcode must not require a business-plan capability. The card service
    // still enforces ownership on every one of these routes.
    const consumerOwnedCardCapabilities = new Set(['content', 'passwordAccess'])
    if (roles.includes('CUSTOMER') && consumerOwnedCardCapabilities.has(key)) {
      return true
    }

    // Feature flags are enforced here. Numeric quotas are enforced by the
    // service that creates the resource, because only that service can count
    // the caller's current usage reliably (never trust `?used=` from a client).
    await this.capabilities.assertFeature(userId, key)

    return true
  }
}
