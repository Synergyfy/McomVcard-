import {
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { User } from '../users/entities/user.entity'
import { Business } from '../businesses/entities/business.entity'
import { Notification } from '../notifications/entities/notification.entity'
import { AdminNotice, AdminNoticeAudience } from '../notifications/entities/admin-notice.entity'

const AUDIENCES: AdminNoticeAudience[] = ['all', 'business', 'consumer']
const BATCH_SIZE = 500

class CreateAdminNoticeDto {
  @ApiProperty({ example: 'Scheduled maintenance', description: 'Notice title' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  title!: string

  @ApiProperty({ example: 'The dashboard will be read-only on Sunday 02:00–03:00.', description: 'Notice body' })
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  message!: string

  @ApiProperty({ enum: AUDIENCES, example: 'all', description: 'Who receives the notice' })
  @IsIn(AUDIENCES)
  audience!: AdminNoticeAudience
}

@ApiTags('admin-notices')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/notices')
export class AdminNoticesController {
  constructor(
    @InjectRepository(AdminNotice)
    private readonly noticesRepo: Repository<AdminNotice>,
    @InjectRepository(Notification)
    private readonly notificationsRepo: Repository<Notification>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Send a notice to consumers, businesses or everyone',
    description: 'Creates one notification row per active recipient and records the batch for history.',
  })
  @ApiBody({ type: CreateAdminNoticeDto })
  @ApiCreatedResponse({ description: 'Notice sent' })
  @ApiBadRequestResponse({ description: 'Invalid audience or body' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiForbiddenResponse({ description: 'Admin role required' })
  async send(@CurrentUser() user: UserResponseDto, @Body() body: CreateAdminNoticeDto) {
    const recipients = await this.resolveRecipients(body.audience)

    const notice = await this.noticesRepo.save(
      this.noticesRepo.create({
        title: body.title.trim(),
        message: body.message.trim(),
        audience: body.audience,
        sentById: user.id,
        recipients: recipients.length,
      }),
    )

    const rows = recipients.map(recipientId => ({
      userId: recipientId,
      type: 'admin_notice',
      title: notice.title,
      message: notice.message,
      data: { audience: notice.audience, notice_id: notice.id },
    }))

    for (let offset = 0; offset < rows.length; offset += BATCH_SIZE) {
      await this.notificationsRepo.insert(rows.slice(offset, offset + BATCH_SIZE))
    }

    return ApiResponse.success(
      { id: notice.id, recipients: notice.recipients, audience: notice.audience },
      'Notice sent',
      201,
    )
  }

  @Get()
  @ApiOperation({ summary: 'Recent Admin notices' })
  @ApiOkResponse({ description: 'Notice history' })
  async list() {
    const notices = await this.noticesRepo.find({
      order: { createdAt: 'DESC' },
      take: 50,
    })

    return ApiResponse.success(
      notices.map(notice => ({
        id: notice.id,
        title: notice.title,
        message: notice.message,
        audience: notice.audience,
        recipients: notice.recipients,
        sent_by: notice.sentById,
        created_at: notice.createdAt,
      })),
      'Notices retrieved',
      200,
    )
  }

  /* Resolve the recipient ids once, so the notification insert stays a simple
     bulk operation even when the audience is "everyone". */
  private async resolveRecipients(audience: AdminNoticeAudience): Promise<string[]> {
    if (audience === 'business') {
      const rows = await this.businessRepo
        .createQueryBuilder('b')
        .innerJoin('b.owner', 'owner')
        .where('owner.status = :status', { status: 'active' })
        .select('owner.id', 'id')
        .distinct(true)
        .getRawMany<{ id: string }>()
      return rows.map(row => row.id)
    }

    const query = this.userRepo
      .createQueryBuilder('u')
      .where('u.status = :status', { status: 'active' })
      .select('u.id', 'id')

    if (audience === 'consumer') {
      query
        .innerJoin('u.userRoles', 'ur')
        .innerJoin('ur.role', 'role')
        .andWhere('role.name = :role', { role: 'CUSTOMER' })
    }

    const rows = await query.distinct(true).getRawMany<{ id: string }>()
    return rows.map(row => row.id)
  }
}
