import { Body, Controller, Delete, Get, Optional, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { IsArray, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'
import { Repository } from 'typeorm'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { RolesService } from '../roles/roles.service'
import { Role } from '../roles/entities/role.entity'
import { SettingsService } from '../settings/settings.service'
import { ActivityService } from '../activity/activity.service'

const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  ADMIN: [
    'admin:dashboard',
    'users:manage',
    'businesses:manage',
    'cards:manage',
    'memberships:manage',
    'subcards:unlock',
    'qr:manage',
    'ecards:manage',
    'settings:manage',
    'roles:manage',
  ],
  BUSINESS_OWNER: [
    'business:manage',
    'vcards:manage',
    'cards:manage',
    'qr:manage',
    'ecards:issue',
    'campaigns:manage',
    'events:manage',
    'share_content:manage',
  ],
  CUSTOMER: [
    'consumer:vcard',
    'consumer:wallet',
    'consumer:subcards',
    'consumer:ecards',
    'consumer:share',
    'consumer:exchange',
    'consumer:redeem',
  ],
  STAFF: ['business:read', 'cards:read', 'redeem:confirm'],
  USER: ['profile:read', 'profile:update'],
}

class RoleResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string

  @ApiProperty()
  name!: string

  @ApiProperty({ nullable: true })
  description!: string | null

  @ApiProperty({ type: [String] })
  permissions!: string[]

  @ApiProperty()
  created_at!: Date

  @ApiProperty()
  updated_at!: Date

  static fromEntity(entity: Role, permissions: string[] = []): RoleResponseDto {
    const dto = new RoleResponseDto()
    dto.id = entity.id
    dto.name = entity.name
    dto.description = entity.description
    dto.permissions = permissions
    dto.created_at = entity.createdAt
    dto.updated_at = entity.updatedAt
    return dto
  }
}

class CreateRoleBodyDto {
  @ApiProperty({ example: 'MANAGER', description: 'Role name (uppercase, unique)' })
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  name!: string

  @ApiPropertyOptional({ example: 'Business manager role', description: 'Role description' })
  @IsOptional()
  @IsString()
  description?: string

  @ApiPropertyOptional({ example: ['business:read', 'business:write'], description: 'Permission keys' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissions?: string[]
}

class UpdateRoleBodyDto {
  @ApiPropertyOptional({ example: 'Manager', description: 'Role name' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  name?: string

  @ApiPropertyOptional({ example: 'Updated description', description: 'Role description' })
  @IsOptional()
  @IsString()
  description?: string

  @ApiPropertyOptional({ example: ['business:read'], description: 'Permission keys' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissions?: string[]
}

class UpdateRolePermissionsBodyDto {
  @ApiProperty({ example: ['business:read', 'business:write'], type: [String] })
  @IsArray()
  @IsString({ each: true })
  permissions!: string[]
}

@ApiTags('admin-roles')
@ApiExtraModels(ApiResponse, RoleResponseDto)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
@Controller('admin/roles')
export class AdminRolesController {
  constructor(
    private readonly rolesService: RolesService,
    @Optional() private readonly settingsService?: SettingsService,
    @Optional() private readonly activityService?: ActivityService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a role (Admin only)' })
  @ApiBody({ type: CreateRoleBodyDto })
  @ApiCreatedResponse({ description: 'Role created' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN)' })
  @ApiBadRequestResponse({ description: 'Role already exists or invalid input' })
  async create(@CurrentUser() admin: UserResponseDto, @Body() body: CreateRoleBodyDto) {
    const existing = await this.rolesService.getRoleByName(body.name)
    if (existing) {
      return ApiResponse.message('Role already exists', 400)
    }

    const role = await this.rolesService.createRole(body.name, body.description)
    const permissions = await this.saveRolePermissions(role, body.permissions ?? [])

    await this.recordAudit(admin?.id, `Created role "${role.name}"`, { roleId: role.id, permissions })

    return ApiResponse.success(RoleResponseDto.fromEntity(role, permissions), 'Role created', 201)
  }

  @Get()
  @ApiOperation({ summary: 'List all roles (Admin only)' })
  @ApiOkResponse({ description: 'List of roles' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN)' })
  async findAll() {
    const roles = await this.rolesService.getAllRoles()
    const mapped = await Promise.all(
      roles.map(async (r) => RoleResponseDto.fromEntity(r, await this.loadRolePermissions(r))),
    )
    return ApiResponse.success(mapped, 'Roles retrieved', 200)
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a role by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ description: 'Role found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN)' })
  @ApiNotFoundResponse({ description: 'Role not found' })
  async findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    const role = await this.rolesService.getRoleById(id)
    if (!role) return ApiResponse.message('Role not found', 404)
    const permissions = await this.loadRolePermissions(role)
    return ApiResponse.success(RoleResponseDto.fromEntity(role, permissions), 'Role retrieved', 200)
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a role (Admin only)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiBody({ type: UpdateRoleBodyDto })
  @ApiOkResponse({ description: 'Role updated' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN)' })
  @ApiNotFoundResponse({ description: 'Role not found' })
  @ApiBadRequestResponse({ description: 'Invalid input' })
  async update(
    @CurrentUser() admin: UserResponseDto,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateRoleBodyDto,
  ) {
    const role = await this.rolesService.getRoleById(id)
    if (!role) return ApiResponse.message('Role not found', 404)

    if (body.name !== undefined) role.name = body.name
    if (body.description !== undefined) role.description = body.description

    const saved = await this.rolesService.updateRole(role)
    const permissions =
      body.permissions !== undefined
        ? await this.saveRolePermissions(saved, body.permissions)
        : await this.loadRolePermissions(saved)

    await this.recordAudit(admin?.id, `Updated role "${saved.name}"`, { roleId: saved.id, permissions })

    return ApiResponse.success(RoleResponseDto.fromEntity(saved, permissions), 'Role updated', 200)
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a role (Admin only)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ description: 'Role deleted' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions (not ADMIN)' })
  @ApiNotFoundResponse({ description: 'Role not found' })
  async remove(@CurrentUser() admin: UserResponseDto, @Param('id', new ParseUUIDPipe()) id: string) {
    const role = await this.rolesService.getRoleById(id)
    if (!role) return ApiResponse.message('Role not found', 404)

    await this.rolesService.deleteRole(id)
    await this.recordAudit(admin?.id, `Deleted role "${role.name}"`, { roleId: id })

    return ApiResponse.message('Role deleted', 200)
  }

  @Get(':id/permissions')
  @ApiOperation({ summary: 'Get role permissions' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ description: 'Role permissions' })
  async getPermissions(@Param('id', new ParseUUIDPipe()) id: string) {
    const role = await this.rolesService.getRoleById(id)
    if (!role) return ApiResponse.message('Role not found', 404)
    const permissions = await this.loadRolePermissions(role)
    return ApiResponse.success({ role_id: role.id, role_name: role.name, permissions }, 'Permissions retrieved', 200)
  }

  @Patch(':id/permissions')
  @ApiOperation({ summary: 'Update role permissions (Admin only)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiBody({ type: UpdateRolePermissionsBodyDto })
  async updatePermissions(
    @CurrentUser() admin: UserResponseDto,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateRolePermissionsBodyDto,
  ) {
    const role = await this.rolesService.getRoleById(id)
    if (!role) return ApiResponse.message('Role not found', 404)
    const permissions = await this.saveRolePermissions(role, body.permissions)
    await this.recordAudit(admin?.id, `Updated permissions for role "${role.name}"`, {
      roleId: role.id,
      permissions,
    })
    return ApiResponse.success({ role_id: role.id, role_name: role.name, permissions }, 'Permissions updated', 200)
  }

  private permissionKey(roleId: string): string {
    return `role_permissions:${roleId}`
  }

  private async loadRolePermissions(role: Role): Promise<string[]> {
    if (this.settingsService) {
      const raw = await this.settingsService.get(this.permissionKey(role.id))
      if (raw) {
        try {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed)) return parsed.map(String)
        } catch {
          // ignore invalid JSON
        }
      }
    }
    return DEFAULT_ROLE_PERMISSIONS[role.name.toUpperCase()] ?? []
  }

  private async saveRolePermissions(role: Role, permissions: string[]): Promise<string[]> {
    const normalized = Array.from(new Set(permissions.map((p) => String(p).trim()).filter(Boolean)))
    if (this.settingsService) {
      await this.settingsService.set(this.permissionKey(role.id), JSON.stringify(normalized), 'role_permissions', 'json')
    }
    return normalized
  }

  private async recordAudit(userId: string | undefined, title: string, metadata?: Record<string, unknown>) {
    await this.activityService?.logAdminAction({
      userId: userId ?? null,
      type: 'role',
      title,
      metadata: metadata ?? null,
    })
  }
}
