import { BadRequestException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { AdminSettingsController } from './admin-settings.controller'
import { SettingsService } from '../settings/settings.service'

describe('AdminSettingsController (SEC-05)', () => {
  let controller: AdminSettingsController
  let settingsService: {
    findByGroup: jest.Mock
    setBulk: jest.Mock
  }

  beforeEach(async () => {
    settingsService = {
      findByGroup: jest.fn(),
      setBulk: jest.fn().mockResolvedValue([]),
    }

    const module = await Test.createTestingModule({
      controllers: [AdminSettingsController],
      providers: [{ provide: SettingsService, useValue: settingsService }],
    }).compile()

    controller = module.get(AdminSettingsController)
  })

  it('masks secret fields on GET /admin/settings/email and /payment', async () => {
    settingsService.findByGroup.mockResolvedValueOnce([
      { key: 'smtp_host', value: 'smtp.example.com' },
      { key: 'smtp_pass', value: 'super-secret-smtp-pass' },
    ])

    const emailRes = await controller.getEmailSettings()
    const emailData = emailRes.data as Record<string, any>
    expect(emailData.smtp_host).toBe('smtp.example.com')
    expect(emailData.smtp_pass).toBe('••••')
    expect(emailData.mail_password).toBe('••••')
    expect(emailData.smtp_pass_configured).toBe(true)

    settingsService.findByGroup.mockResolvedValueOnce([
      { key: 'stripe_key', value: 'pk_live_123' },
      { key: 'stripe_secret', value: 'sk_live_secret' },
    ])

    const payRes = await controller.getPaymentSettings()
    const payData = payRes.data as Record<string, any>
    expect(payData.stripe_key).toBe('pk_live_123')
    expect(payData.stripe_secret).toBe('••••')
    expect(payData.stripe_secret_configured).toBe(true)
  })

  it('preserves existing secret when masked placeholder is submitted on PATCH', async () => {
    settingsService.findByGroup.mockResolvedValue([
      { key: 'stripe_key', value: 'pk_live_123' },
      { key: 'stripe_secret', value: 'sk_live_secret' },
    ])
    settingsService.setBulk.mockResolvedValue([
      { key: 'stripe_key', value: 'pk_live_456' },
      { key: 'stripe_secret', value: 'sk_live_secret' },
    ])

    await controller.updatePaymentSettings(
      { id: 'admin-1' } as any,
      { stripe_key: 'pk_live_456', stripe_secret: '••••' },
    )

    expect(settingsService.setBulk).toHaveBeenCalledWith(
      [{ key: 'stripe_key', value: 'pk_live_456' }],
      'payment',
    )
  })

  it('rejects non-allowlisted setting keys on PATCH', async () => {
    await expect(
      controller.updateGeneralSettings(
        { id: 'admin-1' } as any,
        { site_title: 'MCOM', arbitrary_injected_key: 'evil' },
      ),
    ).rejects.toBeInstanceOf(BadRequestException)
  })
})
