import { BadRequestException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { PaymentsService } from './payments.service'
import { UsersService } from '../users/users.service'
import { WalletService } from '../finance/wallet.service'
import { McomWalletService } from '../mcom/mcom-wallet.service'

describe('PaymentsService (MCOM wallet summary)', () => {
  async function buildService(options: { user: any; walletEnabled?: boolean; balance?: any }) {
    const usersService = { findById: jest.fn().mockResolvedValue(options.user) }
    const walletService = { getCardBalance: jest.fn(), creditCardBalance: jest.fn() }
    const mcomWallet = {
      enabled: options.walletEnabled ?? true,
      getBalance: jest.fn().mockResolvedValue(options.balance),
      debit: jest.fn(),
      credit: jest.fn(),
      idempotencyKey: jest.fn((...parts: string[]) => parts.join(':')),
    }
    const config = {
      get: jest.fn((key: string) => (key === 'MCOM_SOLUTIONS_URL' ? 'http://central.test' : undefined)),
    }

    const module = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: ConfigService, useValue: config },
        { provide: UsersService, useValue: usersService },
        { provide: WalletService, useValue: walletService },
        { provide: McomWalletService, useValue: mcomWallet },
      ],
    }).compile()

    return { service: module.get(PaymentsService), mcomWallet }
  }

  it('returns an unlinked summary (not a 400) for local accounts without an MCOM identity', async () => {
    const { service, mcomWallet } = await buildService({ user: { id: 'u1', mcomUserId: null } })

    const summary = await service.getWalletSummary('u1')

    expect(summary).toMatchObject({
      enabled: false,
      linked: false,
      balance: 0,
      availableBalance: 0,
      currency: 'MCOM',
      status: 'UNLINKED',
    })
    expect(summary.topUpUrl).toContain('/dashboard/wallet')
    expect(mcomWallet.getBalance).not.toHaveBeenCalled()
  })

  it('reports linked but unavailable when MCOM wallet integration is disabled', async () => {
    const { service } = await buildService({
      user: { id: 'u1', mcomUserId: 'mcom-1' },
      walletEnabled: false,
    })

    const summary = await service.getWalletSummary('u1')

    expect(summary).toMatchObject({ enabled: false, linked: true, status: 'UNAVAILABLE' })
  })

  it('returns the live central balance for linked accounts', async () => {
    const { service } = await buildService({
      user: { id: 'u1', mcomUserId: 'mcom-1' },
      walletEnabled: true,
      balance: { balance: 42.5, availableBalance: 40, currency: 'GBP', status: 'active' },
    })

    const summary = await service.getWalletSummary('u1')

    expect(summary).toMatchObject({
      enabled: true,
      linked: true,
      balance: 42.5,
      availableBalance: 40,
      currency: 'GBP',
      status: 'active',
    })
  })

  it('still rejects a card top-up for unlinked accounts', async () => {
    const { service } = await buildService({ user: { id: 'u1', mcomUserId: null } })

    await expect(
      service.topUpCard('u1', { amount: 10, idempotencyKey: 'idem-1' } as any),
    ).rejects.toThrow(BadRequestException)
  })
})
