import { Controller, ForbiddenException, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common'
import {
  ApiTags,
  ApiOperation,
  ApiOkResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiBearerAuth,
  ApiExtraModels,
  getSchemaPath,
} from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { UserActionsService } from './user-actions.service'
import { UserBasicResponseDto } from './dto/user-basic-response.dto'
import { FamilyCardResponseDto } from './dto/family-card-response.dto'
import { ShareContentResponseDto } from './dto/share-content-response.dto'

@ApiTags('users')
@ApiExtraModels(ApiResponse, UserBasicResponseDto, FamilyCardResponseDto, ShareContentResponseDto)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER', 'ADMIN')
@Controller('users')
export class UsersController {
  constructor(private readonly userActionsService: UserActionsService) {}


  @Get('by-email/:email')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Find a user by email',
    description: 'Returns basic user info (id, name, email, status, created_at) for the given email address. Used by the consumer to look up a profile before sharing or sending invites.',
  })
  @ApiOkResponse({
    description: 'User found',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        { properties: { data: { $ref: getSchemaPath(UserBasicResponseDto) } } },
      ],
    },
  })
  @ApiNotFoundResponse({ description: 'No user with that email' })
  async findByEmail(@Param('email') email: string) {
    return this.userActionsService.findByEmail(email)
  }


  @Get(':id/family-cards')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get family/child cards for a user',
    description: 'Returns child cards shared with the specified user (self or ADMIN).',
  })
  @ApiOkResponse({
    description: 'Family cards',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        {
          properties: {
            data: { type: 'array', items: { $ref: getSchemaPath(FamilyCardResponseDto) } },
          },
        },
      ],
    },
  })
  @ApiForbiddenResponse({ description: 'You can only access your own records' })
  @ApiNotFoundResponse({ description: 'User not found' })
  async getFamilyCards(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: UserResponseDto & { roles?: string[] },
  ) {
    const isAdmin = Array.isArray(user.roles) && user.roles.some((r) => String(r).toUpperCase() === 'ADMIN')
    if (id !== user.id && !isAdmin) {
      throw new ForbiddenException('You can only access your own family cards')
    }
    return this.userActionsService.getFamilyCards(id)
  }


  @Get(':id/share-content')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get share content for a user',
    description: 'Returns the cards shared by the specified user (self or ADMIN).',
  })
  @ApiOkResponse({
    description: 'Share content',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        {
          properties: {
            data: { type: 'array', items: { $ref: getSchemaPath(ShareContentResponseDto) } },
          },
        },
      ],
    },
  })
  @ApiForbiddenResponse({ description: 'You can only access your own records' })
  @ApiNotFoundResponse({ description: 'User not found' })
  async getShareContent(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: UserResponseDto & { roles?: string[] },
  ) {
    const isAdmin = Array.isArray(user.roles) && user.roles.some((r) => String(r).toUpperCase() === 'ADMIN')
    if (id !== user.id && !isAdmin) {
      throw new ForbiddenException('You can only access your own share content')
    }
    return this.userActionsService.getShareContent(id)
  }
}
