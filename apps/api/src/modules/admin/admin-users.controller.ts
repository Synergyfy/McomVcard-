import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Optional,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiExtraModels,
  ApiProperty,
  ApiParam,
  ApiBody,
  ApiNotFoundResponse,
  ApiBadRequestResponse,
} from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { User } from '../users/entities/user.entity'
import { Card, CardType } from '../cards/entities/card.entity'
import { IsIn, IsString, IsEmail, IsInt, IsOptional, Min, MinLength } from 'class-validator'
import { ApiPropertyOptional } from '@nestjs/swagger'
import { CurrentUser } from '../auth/current-user.decorator'
import { ApiResponse } from '../../lib/utils/api-response'
import { CacheService } from '../../lib/cache/cache.service'
import { AdminPaginatedQueryDto } from './dto/admin-paginated-query.dto'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { RolesService } from '../roles/roles.service'
import { AuthService } from '../auth/auth.service'
import { ActivityService } from '../activity/activity.service'
import * as bcrypt from 'bcryptjs'
import { JwtService } from '@nestjs/jwt'
import { getSchemaPath } from '@nestjs/swagger'


class UserListResponseDto {
  @ApiProperty({ type: [Object] })
  data: any[]

  @ApiProperty()
  meta: { total: number; page: number; limit: number; totalPages: number }
}


class UpdateStatusBodyDto {
  @ApiProperty({ enum: ['active', 'suspended', 'banned'], example: 'active', description: 'New status for the user' })
  @IsString()
  @IsIn(['active', 'suspended', 'banned'])
  status!: 'active' | 'suspended' | 'banned'
}


class CreateUserBodyDto {
  @ApiProperty({ example: 'user@example.com', description: 'User email' })
  @IsEmail()
  email!: string

  @ApiProperty({ example: 'secret123', description: 'User password (min 8 chars)' })
  @IsString()
  @MinLength(8)
  password!: string

  @ApiProperty({ example: 'secret123', description: 'Password confirmation' })
  @IsString()
  password_confirmation!: string

  @ApiPropertyOptional({ example: 'John', description: 'First name' })
  @IsOptional()
  @IsString()
  first_name?: string

  @ApiPropertyOptional({ example: 'Doe', description: 'Last name' })
  @IsOptional()
  @IsString()
  last_name?: string

  @ApiPropertyOptional({ example: '+447700900123' })
  @IsOptional()
  @IsString()
  phone?: string

  @ApiPropertyOptional({ example: 'Managing Director' })
  @IsOptional()
  @IsString()
  job_title?: string

  @ApiPropertyOptional({ example: '1 High Street, London' })
  @IsOptional()
  @IsString()
  address?: string

  @ApiPropertyOptional({ example: 'https://example.com' })
  @IsOptional()
  @IsString()
  company_website?: string

  @ApiPropertyOptional({ enum: ['active', 'suspended'], example: 'active' })
  @IsOptional()
  @IsIn(['active', 'suspended'])
  status?: 'active' | 'suspended'

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  is_verified?: boolean
}

class UpdateUserBodyDto {
  @ApiPropertyOptional({ example: 'John' })
  @IsOptional()
  @IsString()
  first_name?: string

  @ApiPropertyOptional({ example: 'Doe' })
  @IsOptional()
  @IsString()
  last_name?: string

  @ApiPropertyOptional({ example: 'user@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string

  @ApiPropertyOptional({ example: '+447700900123' })
  @IsOptional()
  @IsString()
  phone?: string

  @ApiPropertyOptional({ example: 'Managing Director' })
  @IsOptional()
  @IsString()
  job_title?: string

  @ApiPropertyOptional({ example: '1 High Street, London' })
  @IsOptional()
  @IsString()
  address?: string

  @ApiPropertyOptional({ example: 'https://example.com' })
  @IsOptional()
  @IsString()
  company_website?: string

  @ApiPropertyOptional({ enum: ['active', 'suspended', 'banned', 'deactivated'] })
  @IsOptional()
  @IsIn(['active', 'suspended', 'banned', 'deactivated'])
  status?: 'active' | 'suspended' | 'banned' | 'deactivated'

  @ApiPropertyOptional({ example: 'secret123', description: 'New password (min 8 chars)' })
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string

  @ApiPropertyOptional({ example: 'secret123', description: 'Must match password' })
  @IsOptional()
  @IsString()
  password_confirmation?: string

  @ApiPropertyOptional({ example: 5, description: 'Admin override for family-card allowance (null clears the override)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  family_card_limit?: number | null

  @ApiPropertyOptional({ example: 5, description: 'Admin override for friend-card allowance (null clears the override)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  friend_card_limit?: number | null
}


@ApiTags('admin-users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiExtraModels(ApiResponse, UserListResponseDto, UserResponseDto)
@Controller('admin/users')
export class AdminUsersController {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Card)
    private readonly cardRepo: Repository<Card>,
    private readonly rolesService: RolesService,
    private readonly jwtService: JwtService,
    private readonly cache: CacheService,
    @Optional() private readonly authService?: AuthService,
    @Optional() private readonly activityService?: ActivityService,
  ) {}


  @Get()
  @ApiOperation({
    summary: 'List all users (admin)',
    description: 'Returns a paginated list of users with search, status filter, and sorting. Requires ADMIN role.',
  })
  @ApiOkResponse({ description: 'Paginated list of users with roles' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN)' })
  async listUsers(@Query() query: AdminPaginatedQueryDto) {
    const { page = 1, limit = 20, search, status, role, sort = 'created_at', order = 'DESC' } = query
    const sortMap: Record<string, string> = { created_at: 'u.createdAt', updated_at: 'u.updatedAt', name: 'u.firstName', first_name: 'u.firstName', last_name: 'u.lastName', id: 'u.id', email: 'u.email', status: 'u.status' }
    const sortField = typeof sort === 'string' && Object.prototype.hasOwnProperty.call(sortMap, sort) ? sortMap[sort] : 'u.createdAt'
    const sortOrder: 'ASC' | 'DESC' = String(order).toUpperCase() === 'ASC' ? 'ASC' : 'DESC'

    const qb = this.userRepo.createQueryBuilder('u')
      .leftJoinAndSelect('u.userRoles', 'ur')
      .leftJoinAndSelect('ur.role', 'r')

    if (search) {
      qb.andWhere(
        '(u.email ILIKE :search OR u.firstName ILIKE :search OR u.lastName ILIKE :search)',
        { search: `%${search}%` },
      )
    }

    if (status) {
      qb.andWhere('u.status = :status', { status })
    }

    // Role is the authoritative discriminator for dashboard identity (set from
    // Central Hub during SSO). A CUSTOMER filter must never leak business,
    // staff or admin accounts into the consumer list.
    if (role) {
      const roleName = role.trim().toUpperCase()

      if (roleName === 'CUSTOMER') {
        // Central's profile type wins when present; the local CUSTOMER role is
        // only the fallback for accounts with no Central profile snapshot yet.
        // This keeps the list correct even before a changed role is re-synced.
        qb.andWhere(
          `(
            UPPER(u.mcomProfileType) = 'CUSTOMER'
            OR (
              NULLIF(TRIM(u.mcomProfileType), '') IS NULL
              AND EXISTS (
                SELECT 1 FROM user_roles ur_filter
                INNER JOIN roles r_filter ON r_filter.id = ur_filter.role_id
                WHERE ur_filter.user_id = u.id AND UPPER(r_filter.name) = 'CUSTOMER'
              )
            )
          )`,
        )
      } else {
        qb.andWhere(
          `EXISTS (
            SELECT 1 FROM user_roles ur_filter
            INNER JOIN roles r_filter ON r_filter.id = ur_filter.role_id
            WHERE ur_filter.user_id = u.id AND UPPER(r_filter.name) = :role
          )`,
          { role: roleName },
        )
      }
    }

    const total = await qb.getCount()

    const users = await qb
      .orderBy(sortField, sortOrder)
      .skip((page - 1) * limit)
      .take(limit)
      .getMany()

    const data = users.map((user) => {
      const roleNames: string[] = []
      if (user.userRoles) {
        for (const ur of user.userRoles) {
          if (ur.role) {
            roleNames.push(ur.role.name)
          }
        }
      }

      return {
        id: user.id,
        email: user.email,
        first_name: user.firstName ?? null,
        last_name: user.lastName ?? null,
        phone: user.phone ?? null,
        job_title: user.jobTitle ?? null,
        address: user.address ?? null,
        company_website: user.companyWebsite ?? null,
        status: user.status,
        is_verified: user.isVerified,
        created_at: user.createdAt,
        roles: roleNames,
      }
    })

    return ApiResponse.success(
      {
        data,
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
      'Users retrieved',
      200,
    )
  }


  @Get(':id')
  @ApiOperation({
    summary: 'Get a single user by ID',
    description: 'Returns the full user object with roles array. Requires ADMIN role.',
  })
  @ApiParam({ name: 'id', description: 'User UUID', type: String })
  @ApiOkResponse({ description: 'User details with roles' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN)' })
  async getUser(@Param('id', ParseUUIDPipe) id: string) {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: ['userRoles', 'userRoles.role'],
    })

    if (!user) {
      return ApiResponse.message('User not found', 404)
    }

    const roleNames: string[] = []
    if (user.userRoles) {
      for (const ur of user.userRoles) {
        if (ur.role) {
          roleNames.push(ur.role.name)
        }
      }
    }

    const cards = await this.cardRepo.find({
      where: { ownerId: user.id },
      relations: { template: true },
      order: { createdAt: 'DESC' },
    })

    const pickCard = (type: CardType) => cards.find((card) => card.type === type) ?? null
    const consumerVcard = pickCard(CardType.CONSUMER_VCARD)
    const consumerCard = pickCard(CardType.CONSUMER_STORE_CARD)
    const cardStatus = (card: Card | null) =>
      card ? (String(card.status).toLowerCase() === 'active' ? 'Active' : 'Issued') : 'Not Assigned'

    const data = {
      id: user.id,
      email: user.email,
      first_name: user.firstName ?? null,
      last_name: user.lastName ?? null,
      phone: user.phone ?? null,
      job_title: user.jobTitle ?? null,
      address: user.address ?? null,
      company_website: user.companyWebsite ?? null,
      status: user.status,
      is_verified: user.isVerified,
      created_at: user.createdAt,
      roles: roleNames,
      family_card_limit: user.familyCardLimit ?? null,
      friend_card_limit: user.friendCardLimit ?? null,
      membership_level: user.mcomMembershipLevel ?? null,
      membership_status: user.mcomMembershipStatus ?? null,
      vcard_status: cardStatus(consumerVcard),
      vcard_id: consumerVcard?.id ?? null,
      vcard_name: consumerVcard?.name ?? null,
      vcard_slug: consumerVcard?.slug ?? null,
      vcard_issued_at: consumerVcard?.assignedAt ?? consumerVcard?.createdAt ?? null,
      card_status: cardStatus(consumerCard),
      card_id: consumerCard?.id ?? null,
      card_name: consumerCard?.name ?? null,
      card_slug: consumerCard?.slug ?? null,
      card_template: consumerCard?.template?.name ?? null,
      card_issued_at: consumerCard?.assignedAt ?? consumerCard?.createdAt ?? null,
    }

    return ApiResponse.success(data, 'User retrieved', 200)
  }


  @Patch(':id')
  @ApiOperation({ summary: 'Update a user (admin)' })
  @ApiParam({ name: 'id', description: 'User UUID', type: String })
  @ApiBody({ type: UpdateUserBodyDto })
  @ApiOkResponse({ description: 'Updated user' })
  async updateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUserBodyDto,
    @CurrentUser() admin?: UserResponseDto,
  ) {
    const user = await this.userRepo.findOne({ where: { id } })
    if (!user) return ApiResponse.message('User not found', 404)

    if (body.email && body.email.toLowerCase() !== user.email) {
      const existing = await this.userRepo.findOne({ where: { email: body.email.toLowerCase() } })
      if (existing) return ApiResponse.message('Email already in use', 400)
      user.email = body.email.toLowerCase()
    }

    if (body.first_name !== undefined) user.firstName = body.first_name
    if (body.last_name !== undefined) user.lastName = body.last_name
    if (body.phone !== undefined) user.phone = body.phone
    if (body.job_title !== undefined) user.jobTitle = body.job_title
    if (body.address !== undefined) user.address = body.address
    if (body.company_website !== undefined) user.companyWebsite = body.company_website
    if (body.status !== undefined) user.status = body.status
    if (body.family_card_limit !== undefined) user.familyCardLimit = body.family_card_limit
    if (body.friend_card_limit !== undefined) user.friendCardLimit = body.friend_card_limit

    if (body.password !== undefined) {
      if (body.password !== body.password_confirmation) {
        return ApiResponse.message('Passwords do not match', 400)
      }
      user.passwordHash = await bcrypt.hash(body.password, 10)
    }

    const saved = await this.userRepo.save(user)

    if (body.family_card_limit !== undefined || body.friend_card_limit !== undefined) {
      await Promise.all([
        this.cache.del(`consumer:${saved.id}:profile`),
        this.cache.del(`consumer:${saved.id}:dashboard`),
      ])
    }

    const roles = await this.rolesService.getRoleNamesForUser(saved.id)

    await this.activityService?.logAdminAction({
      userId: admin?.id ?? null,
      type: 'user',
      title: `Admin updated user ${saved.email}`,
      metadata: { targetUserId: saved.id },
    })

    return ApiResponse.success(
      {
        id: saved.id,
        email: saved.email,
        first_name: saved.firstName ?? null,
        last_name: saved.lastName ?? null,
        phone: saved.phone ?? null,
        job_title: saved.jobTitle ?? null,
        address: saved.address ?? null,
        company_website: saved.companyWebsite ?? null,
        status: saved.status,
        is_verified: saved.isVerified,
        created_at: saved.createdAt,
        roles,
        family_card_limit: saved.familyCardLimit ?? null,
        friend_card_limit: saved.friendCardLimit ?? null,
      },
      'User updated',
      200,
    )
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Update user status',
    description: 'Sets the user status to active, suspended, or banned. Requires ADMIN role.',
  })
  @ApiParam({ name: 'id', description: 'User UUID', type: String })
  @ApiBody({ type: UpdateStatusBodyDto })
  @ApiOkResponse({ description: 'Updated user with new status' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN)' })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateStatusBodyDto,
    @CurrentUser() admin?: UserResponseDto,
  ) {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: ['userRoles', 'userRoles.role'],
    })

    if (!user) {
      return ApiResponse.message('User not found', 404)
    }

    user.status = body.status
    await this.userRepo.save(user)

    await this.activityService?.logAdminAction({
      userId: admin?.id ?? null,
      type: 'user',
      title: `Updated user ${user.email} status to ${body.status}`,
      metadata: { targetUserId: user.id, status: body.status },
    })

    const roleNames: string[] = []
    if (user.userRoles) {
      for (const ur of user.userRoles) {
        if (ur.role) {
          roleNames.push(ur.role.name)
        }
      }
    }

    const data = {
      id: user.id,
      email: user.email,
      first_name: user.firstName ?? null,
      last_name: user.lastName ?? null,
      phone: user.phone ?? null,
      job_title: user.jobTitle ?? null,
      address: user.address ?? null,
      company_website: user.companyWebsite ?? null,
      status: user.status,
      is_verified: user.isVerified,
      created_at: user.createdAt,
      roles: roleNames,
    }

    return ApiResponse.success(data, 'User status updated', 200)
  }


  @Delete(':id')
  @ApiOperation({
    summary: 'Deactivate a user (soft-delete)',
    description: 'Sets user status to "deactivated". Requires ADMIN role.',
  })
  @ApiParam({ name: 'id', description: 'User UUID', type: String })
  @ApiOkResponse({ description: 'Deactivation confirmation' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN)' })
  async deactivateUser(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() admin?: UserResponseDto) {
    const user = await this.userRepo.findOne({ where: { id } })

    if (!user) {
      return ApiResponse.message('User not found', 404)
    }

    user.status = 'deactivated'
    await this.userRepo.save(user)

    await this.activityService?.logAdminAction({
      userId: admin?.id ?? null,
      type: 'user',
      title: `Deactivated user ${user.email}`,
      metadata: { targetUserId: user.id },
    })

    return ApiResponse.success(
      { success: true, message: 'User deactivated' },
      'User deactivated',
      200,
    )
  }


  @Post()
  @ApiOperation({
    summary: 'Create a user (admin)',
    description: 'Creates a new user with the specified email, password, and optional name. Requires ADMIN role.',
  })
  @ApiBody({ type: CreateUserBodyDto, examples: { default: { summary: 'Create user', value: { email: 'newuser@example.com', password: 'secret123', password_confirmation: 'secret123', first_name: 'John', last_name: 'Doe' } } } })
  @ApiCreatedResponse({ description: 'User created', schema: { allOf: [{ $ref: getSchemaPath(ApiResponse) }, { properties: { data: { $ref: getSchemaPath(UserResponseDto) } } }] } })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN)' })
  @ApiBadRequestResponse({ description: 'Email already in use or invalid input' })
  async createUser(@Body() body: CreateUserBodyDto, @CurrentUser() admin?: UserResponseDto) {
    if (body.password !== body.password_confirmation) {
      return ApiResponse.message('Passwords do not match', 400)
    }

    const existing = await this.userRepo.findOne({ where: { email: body.email.toLowerCase() } })
    if (existing) {
      return ApiResponse.message('Email already in use', 400)
    }

    const hashed = await bcrypt.hash(body.password, 10)

    const saved = await this.userRepo.save(
      this.userRepo.create({
        email: body.email.toLowerCase(),
        passwordHash: hashed,
        firstName: body.first_name ?? null,
        lastName: body.last_name ?? null,
        phone: body.phone ?? null,
        jobTitle: body.job_title ?? null,
        address: body.address ?? null,
        companyWebsite: body.company_website ?? null,
        status: body.status ?? 'active',
        isVerified: body.is_verified ?? false,
        emailVerifiedAt: body.is_verified ? new Date() : null,
      }),
    )

    await this.rolesService.ensureDefaultRole()
    await this.rolesService.assignDefaultRole(saved.id)

    const roleNames = await this.rolesService.getRoleNamesForUser(saved.id)

    await this.activityService?.logAdminAction({
      userId: admin?.id ?? null,
      type: 'user',
      title: `Created user ${saved.email}`,
      metadata: { targetUserId: saved.id },
    })

    const data = {
      id: saved.id,
      email: saved.email,
      first_name: saved.firstName ?? null,
      last_name: saved.lastName ?? null,
      phone: saved.phone ?? null,
      status: saved.status,
      is_verified: saved.isVerified,
      created_at: saved.createdAt,
      roles: roleNames,
    }

    return ApiResponse.success(data, 'User created', 201)
  }


  @Post(':id/impersonate')
  @ApiOperation({
    summary: 'Impersonate a user (admin)',
    description: 'Generates an impersonation session for an active non-admin user. Requires ADMIN role.',
  })
  @ApiParam({ name: 'id', description: 'User UUID', type: String })
  @ApiOkResponse({ description: 'Impersonation token generated' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN) or cannot impersonate ADMIN' })
  @ApiNotFoundResponse({ description: 'User not found' })
  async impersonate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() admin?: UserResponseDto) {
    const user = await this.userRepo.findOne({ where: { id } })

    if (!user) {
      return ApiResponse.message('User not found', 404)
    }

    if (user.status !== 'active') {
      throw new BadRequestException('Cannot impersonate an inactive user')
    }

    const roles = await this.rolesService.getRoleNamesForUser(user.id)
    if (roles.some((r) => String(r).toUpperCase() === 'ADMIN')) {
      throw new ForbiddenException('Cannot impersonate an admin account')
    }

    await this.activityService?.logAdminAction({
      userId: admin?.id ?? null,
      type: 'impersonation',
      title: `Admin started impersonating ${user.email}`,
      metadata: { adminId: admin?.id ?? null, targetUserId: user.id },
    })

    if (this.authService) {
      return this.authService.impersonate(user.id, { userAgent: 'admin-impersonation', ip: 'admin' })
    }

    const token = this.jwtService.sign({ user_id: user.id, roles, impersonated_by: admin?.id ?? null })

    const data = {
      token,
      user: {
        id: user.id,
        email: user.email,
        first_name: user.firstName ?? null,
        last_name: user.lastName ?? null,
        phone: user.phone ?? null,
        job_title: user.jobTitle ?? null,
        address: user.address ?? null,
        company_website: user.companyWebsite ?? null,
        status: user.status,
        is_verified: user.isVerified,
        created_at: user.createdAt,
        roles,
      },
    }

    return ApiResponse.success(data, 'Impersonation token generated', 200)
  }
}
