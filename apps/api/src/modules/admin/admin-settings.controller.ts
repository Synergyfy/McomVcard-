import { BadRequestException, Body, Controller, Get, Optional, Patch, UseGuards } from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiBody,
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { Roles } from '../roles/decorators/roles.decorator'
import { CurrentUser } from '../auth/current-user.decorator'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { SettingsService } from '../settings/settings.service'
import { Setting } from '../settings/entities/setting.entity'
import { ActivityService } from '../activity/activity.service'

const ALLOWED_KEYS: Record<'general' | 'email' | 'payment', readonly string[]> = {
  general: [
    'site_title',
    'site_name',
    'site_email',
    'site_url',
    'site_description',
    'support_email',
    'default_currency',
    'default_language',
    'timezone',
    'maintenance_mode',
  ],
  email: [
    'mail_driver',
    'mail_host',
    'smtp_host',
    'mail_port',
    'smtp_port',
    'mail_username',
    'smtp_user',
    'mail_password',
    'smtp_pass',
    'mail_from_address',
    'mail_from_name',
    'mail_encryption',
  ],
  payment: [
    'stripe_key',
    'stripe_secret',
    'stripe_webhook_secret',
    'paypal_client_id',
    'paypal_secret',
    'paypal_mode',
    'currency',
    'enable_stripe',
    'enable_paypal',
  ],
}

const SECRET_KEYS = new Set([
  'smtp_pass',
  'mail_password',
  'stripe_secret',
  'stripe_webhook_secret',
  'paypal_secret',
])

const MASKED_VALUE = '••••'

function isSecretKey(key: string): boolean {
  if (SECRET_KEYS.has(key)) return true
  const lower = key.toLowerCase()
  return (
    lower.includes('secret') ||
    lower.includes('password') ||
    lower.includes('pass') ||
    lower.includes('private_key') ||
    lower.includes('api_key')
  )
}

@ApiTags('admin-settings')
@ApiExtraModels(ApiResponse)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    @Optional()
    private readonly activityService?: ActivityService,
  ) {}

  @Get('general')
  @ApiOperation({ summary: 'Get general settings (Admin only)' })
  @ApiOkResponse({ description: 'General settings keyed by setting name' })
  async getGeneralSettings() {
    const settings = await this.settingsService.findByGroup('general')
    const values = this.maskObject(this.toObject(settings))

    return ApiResponse.success(
      {
        ...values,
        site_title: values.site_title ?? values.site_name ?? '',
        site_url: values.site_url ?? '',
      },
      'General settings retrieved',
      200,
    )
  }

  @Patch('general')
  @ApiOperation({ summary: 'Update general settings (Admin only)' })
  @ApiBody({ schema: { properties: { site_title: { type: 'string' }, site_email: { type: 'string' }, site_url: { type: 'string' } } } })
  @ApiOkResponse({ description: 'General settings updated' })
  async updateGeneralSettings(
    @CurrentUser() admin: UserResponseDto,
    @Body() body: Record<string, unknown> | Array<{ key: string; value: string }>,
  ) {
    const pairs = await this.validatedPairs(body, 'general')
    const settings = await this.settingsService.setBulk(pairs, 'general')
    await this.recordAudit(admin?.id, 'general', pairs.map((p) => p.key))
    return ApiResponse.success(this.maskObject(this.toObject(settings)), 'General settings updated', 200)
  }

  @Get('email')
  @ApiOperation({ summary: 'Get email settings (Admin only)' })
  @ApiOkResponse({ description: 'Email settings keyed by setting name' })
  async getEmailSettings() {
    const settings = await this.settingsService.findByGroup('email')
    const raw = this.toObject(settings)
    const values = this.maskObject(raw)

    const rawMailPassword = raw.mail_password ?? raw.smtp_pass ?? ''

    return ApiResponse.success(
      {
        ...values,
        mail_host: values.mail_host ?? values.smtp_host ?? '',
        mail_port: values.mail_port ?? values.smtp_port ?? '',
        mail_username: values.mail_username ?? values.smtp_user ?? '',
        mail_password: rawMailPassword ? MASKED_VALUE : '',
        mail_password_configured: Boolean(rawMailPassword),
        mail_from_address: values.mail_from_address ?? '',
        mail_from_name: values.mail_from_name ?? '',
        mail_encryption: values.mail_encryption ?? '',
        mail_driver: values.mail_driver ?? 'smtp',
      },
      'Email settings retrieved',
      200,
    )
  }

  @Patch('email')
  @ApiOperation({ summary: 'Update email settings (Admin only)' })
  @ApiBody({ schema: { properties: { mail_host: { type: 'string' }, mail_port: { type: 'string' }, mail_username: { type: 'string' }, mail_password: { type: 'string' } } } })
  @ApiOkResponse({ description: 'Email settings updated' })
  async updateEmailSettings(
    @CurrentUser() admin: UserResponseDto,
    @Body() body: Record<string, unknown> | Array<{ key: string; value: string }>,
  ) {
    const pairs = await this.validatedPairs(body, 'email')
    const settings = await this.settingsService.setBulk(pairs, 'email')
    await this.recordAudit(admin?.id, 'email', pairs.map((p) => p.key))
    return ApiResponse.success(this.maskObject(this.toObject(settings)), 'Email settings updated', 200)
  }

  @Get('payment')
  @ApiOperation({ summary: 'Get payment settings (Admin only)' })
  @ApiOkResponse({ description: 'Payment settings keyed by setting name' })
  async getPaymentSettings() {
    const settings = await this.settingsService.findByGroup('payment')
    return ApiResponse.success(this.maskObject(this.toObject(settings)), 'Payment settings retrieved', 200)
  }

  @Patch('payment')
  @ApiOperation({ summary: 'Update payment settings (Admin only)' })
  @ApiBody({ schema: { properties: { stripe_key: { type: 'string' }, stripe_secret: { type: 'string' }, paypal_client_id: { type: 'string' } } } })
  @ApiOkResponse({ description: 'Payment settings updated' })
  async updatePaymentSettings(
    @CurrentUser() admin: UserResponseDto,
    @Body() body: Record<string, unknown> | Array<{ key: string; value: string }>,
  ) {
    const pairs = await this.validatedPairs(body, 'payment')
    const settings = await this.settingsService.setBulk(pairs, 'payment')
    await this.recordAudit(admin?.id, 'payment', pairs.map((p) => p.key))
    return ApiResponse.success(this.maskObject(this.toObject(settings)), 'Payment settings updated', 200)
  }

  private toObject(settings: Setting[]): Record<string, string> {
    return Object.fromEntries(settings.map((setting) => [setting.key, setting.value]))
  }

  private maskObject(raw: Record<string, string>): Record<string, any> {
    const masked: Record<string, any> = {}
    for (const [key, value] of Object.entries(raw)) {
      if (isSecretKey(key)) {
        const configured = Boolean(value && value.trim() !== '')
        masked[key] = configured ? MASKED_VALUE : ''
        masked[`${key}_configured`] = configured
      } else {
        masked[key] = value
      }
    }
    return masked
  }

  private async validatedPairs(
    body: Record<string, unknown> | Array<{ key: string; value: string }>,
    group: 'general' | 'email' | 'payment',
  ): Promise<Array<{ key: string; value: string }>> {
    const allowlist = new Set(ALLOWED_KEYS[group])

    let rawPairs: Array<{ key: string; value: string }>
    if (Array.isArray(body)) {
      rawPairs = body.map((item) => ({
        key: String(item?.key ?? '').trim(),
        value: item?.value == null ? '' : String(item.value),
      }))
    } else {
      if (!body || typeof body !== 'object') {
        throw new BadRequestException('Settings payload must be an object or array of key/value pairs')
      }
      rawPairs = Object.entries(body)
        .filter(([key]) => !key.startsWith('_') && !key.endsWith('_configured'))
        .map(([key, value]) => ({
          key: key.trim(),
          value: value == null ? '' : String(value),
        }))
    }

    const rejected = rawPairs.filter((p) => !allowlist.has(p.key)).map((p) => p.key)
    if (rejected.length > 0) {
      throw new BadRequestException(`Unsupported ${group} setting keys: ${rejected.join(', ')}`)
    }

    const existingSettings = await this.settingsService.findByGroup(group)
    const existingMap = new Map(existingSettings.map((s) => [s.key, s.value]))

    const finalPairs: Array<{ key: string; value: string }> = []
    for (const pair of rawPairs) {
      if (isSecretKey(pair.key) && (pair.value === MASKED_VALUE || pair.value === '********')) {
        // Preserve existing stored secret when masked placeholder is sent back
        const existing = existingMap.get(pair.key)
        if (existing !== undefined) {
          continue
        }
      }
      finalPairs.push(pair)
    }

    return finalPairs
  }

  private async recordAudit(userId: string | undefined, group: string, keys: string[]) {
    if (keys.length === 0) return
    await this.activityService?.logAdminAction({
      userId: userId ?? null,
      type: 'settings',
      title: `Updated ${group} settings`,
      description: `Keys: ${keys.join(', ')}`,
      metadata: { group, keys },
    })
  }
}
