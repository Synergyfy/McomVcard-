import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common'
import { AuthGuard } from '@nestjs/passport'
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
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { CurrentUser } from '../auth/current-user.decorator'
import { ApiResponse } from '../../lib/utils/api-response'
import { SharesService, type ShareActor } from './shares.service'
import { CreateShareableContentDto, CreateShareDto, UpdateShareableContentDto } from './dto/share.dto'
import { ShareResponseDto, ShareStatsResponseDto } from './dto/share-response.dto'

@Injectable()
class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  override handleRequest<TUser = ShareActor | null>(_err: unknown, user: TUser): TUser {
    return (user || null) as TUser
  }
}

@ApiTags('shares')
@ApiExtraModels(ApiResponse, ShareResponseDto, ShareStatsResponseDto)
@Controller('shares')
export class SharesController {
  constructor(private readonly sharesService: SharesService) {}

  // --- Shareable Content (must precede :id routes) ---

  @Get('content')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'List shareable content',
    description: 'Lists active shareable business, event, product, offer, or local_story content.',
  })
  @ApiQuery({ name: 'business_id', required: false })
  @ApiQuery({ name: 'content_type', required: false })
  @ApiQuery({ name: 'include_inactive', required: false })
  async listContent(
    @Query('business_id') businessId?: string,
    @Query('content_type') contentType?: string,
    @Query('include_inactive') includeInactive?: string,
    @CurrentUser() user?: ShareActor | null,
  ) {
    return this.sharesService.listShareableContent({
      businessId,
      contentType,
      includeInactive: includeInactive === 'true',
      actor: user ?? undefined,
    })
  }

  @Post('content')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create shareable content (ADMIN or owning BUSINESS_OWNER)' })
  async createContent(@CurrentUser() user: ShareActor, @Body() body: CreateShareableContentDto) {
    return this.sharesService.createShareableContent(user, body)
  }

  @Patch('content/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update shareable content' })
  async updateContent(
    @CurrentUser() user: ShareActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateShareableContentDto,
  ) {
    return this.sharesService.updateShareableContent(user, id, body)
  }

  @Delete('content/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete shareable content' })
  async deleteContent(@CurrentUser() user: ShareActor, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.sharesService.deleteShareableContent(user, id)
  }

  // --- Share tracking ---

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Record a card or content share',
    description: 'Records that the authenticated user shared a card or shareable content on a platform/channel.',
  })
  @ApiBody({
    type: CreateShareDto,
    examples: { default: { summary: 'Share a card on WhatsApp', value: { card_id: 'b9e0e8d4-6f1a-4c4e-9b1d-2c3d4e5f6a7b', platform: 'whatsapp' } } },
  })
  @ApiCreatedResponse({
    description: 'Share recorded',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        { properties: { data: { $ref: getSchemaPath(ShareResponseDto) } } },
      ],
    },
  })
  @ApiNotFoundResponse({ description: 'Card or content not found' })
  @ApiForbiddenResponse({ description: 'Card belongs to a different user' })
  @ApiBadRequestResponse({ description: 'Invalid input' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  async create(@CurrentUser() user: ShareActor, @Body() body: CreateShareDto) {
    return this.sharesService.create(user, body)
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List my card shares', description: 'Returns every share the authenticated user has recorded, newest first.' })
  @ApiOkResponse({
    description: 'Shares',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        {
          properties: {
            data: { type: 'array', items: { $ref: getSchemaPath(ShareResponseDto) } },
          },
        },
      ],
    },
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  async listForUser(@CurrentUser() user: ShareActor) {
    return this.sharesService.listForUser(user)
  }

  @Get('cards/:cardId/stats')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get share stats for a card' })
  @ApiOkResponse({
    description: 'Share stats',
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiResponse) },
        { properties: { data: { $ref: getSchemaPath(ShareStatsResponseDto) } } },
      ],
    },
  })
  @ApiNotFoundResponse({ description: 'Card not found' })
  @ApiForbiddenResponse({ description: 'Card belongs to a different user' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  async statsForCard(@CurrentUser() user: ShareActor, @Param('cardId', new ParseUUIDPipe()) cardId: string) {
    return this.sharesService.statsForCard(user, cardId)
  }
}
