import { Injectable, UnauthorizedException } from '@nestjs/common'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'
import { ConfigService } from '@nestjs/config'
import { UsersService } from '../users/users.service'
import { RolesService } from '../roles/roles.service'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private config: ConfigService,
    private users: UsersService,
    private rolesService: RolesService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get('JWT_SECRET'),
    })
  }

  async validate(payload: any) {
    if (!payload || payload.type === 'password_reset' || !payload.user_id) {
      throw new UnauthorizedException('Invalid token')
    }

    const user = await this.users.findById(payload.user_id)
    if (!user) throw new UnauthorizedException('User not found')

    if (user.status !== 'active') {
      throw new UnauthorizedException('Account is deactivated')
    }

    const roles = await this.rolesService.getRoleNamesForUser(user.id)

    return {
      ...UserResponseDto.fromEntity(user, roles),
      roles,
      ...(payload.impersonated_by ? { impersonated_by: payload.impersonated_by } : {}),
    }
  }
}
