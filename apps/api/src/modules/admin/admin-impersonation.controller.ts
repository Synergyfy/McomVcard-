import {
  BadRequestException,
  Controller,
  ForbiddenException,
  HttpCode,
  NotFoundException,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { UsersService } from '../users/users.service'
import { AuthService } from '../auth/auth.service'
import { RolesService } from '../roles/roles.service'
import { ActivityService } from '../activity/activity.service'
import { setRefreshTokenCookie } from '../../lib/utils/refresh-cookie.util'
import { Request, Response } from 'express'

@ApiTags('admin')
@ApiExtraModels(ApiResponse, UserResponseDto)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
@Controller('admin')
export class AdminImpersonationController {
  constructor(
    private readonly usersService: UsersService,
    private readonly authService: AuthService,
    @Optional() private readonly rolesService?: RolesService,
    @Optional() private readonly activityService?: ActivityService,
  ) {}

  @Post('impersonate/stop')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Stop impersonation',
    description: 'Revokes the impersonation refresh token, clears the cookie, and records an audit log.',
  })
  @ApiOkResponse({
    description: 'Impersonation stopped',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        { properties: { message: { type: 'string', example: 'Impersonation stopped' } } },
      ],
    },
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN)' })
  async stopImpersonating(
    @CurrentUser() admin: UserResponseDto,
    @Req() req?: Request,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const refreshToken = (req as any)?.cookies?.refresh_token as string | undefined
    if (refreshToken && typeof (this.authService as any).logout === 'function') {
      await (this.authService as any).logout(refreshToken).catch(() => undefined)
    }
    if (res && typeof res.clearCookie === 'function') {
      res.clearCookie('refresh_token', { path: '/' })
    }

    await this.activityService?.logAdminAction({
      userId: admin?.id ?? null,
      type: 'impersonation',
      title: 'Admin stopped impersonation',
      metadata: { adminId: admin?.id ?? null },
    })

    return ApiResponse.message('Impersonation stopped', 200)
  }

  @Post('impersonate/:userId')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Impersonate a user',
    description: 'Allows an admin to impersonate an active non-admin user. Returns a new token pair for the target user.',
  })
  @ApiParam({ name: 'userId', description: 'UUID of the user to impersonate' })
  @ApiOkResponse({
    description: 'Impersonation successful',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        {
          properties: {
            data: {
              type: 'object',
              properties: {
                token: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
                refresh_token: { type: 'string', example: 'opaque-random-refresh-token' },
                user: { $ref: getSchemaPath(UserResponseDto) },
              },
            },
          },
        },
      ],
    },
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN) or cannot impersonate ADMIN' })
  @ApiNotFoundResponse({ description: 'User not found' })
  async impersonate(
    @CurrentUser() admin: UserResponseDto,
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const targetUser = await this.usersService.findById(userId)
    if (!targetUser) {
      throw new NotFoundException('User not found')
    }

    if (targetUser.status !== 'active') {
      throw new BadRequestException('Cannot impersonate an inactive user')
    }

    if (this.rolesService) {
      const targetRoles = await this.rolesService.getRoleNamesForUser(userId)
      if (targetRoles.some((r) => String(r).toUpperCase() === 'ADMIN')) {
        throw new ForbiddenException('Cannot impersonate an admin account')
      }
    }

    const meta = { userAgent: 'admin-impersonation', ip: 'admin' }
    const auth = await this.authService.impersonate(userId, meta)

    setRefreshTokenCookie(res, auth.data!.refresh_token, this.authService.refreshTokenTtl())

    await this.activityService?.logAdminAction({
      userId: admin?.id ?? null,
      type: 'impersonation',
      title: `Admin started impersonating ${targetUser.email}`,
      metadata: { adminId: admin?.id ?? null, targetUserId: userId },
    })

    return auth
  }
}
