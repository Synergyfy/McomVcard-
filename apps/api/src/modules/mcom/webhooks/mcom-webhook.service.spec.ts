import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { QueryFailedError } from 'typeorm'
import { McomWebhookService } from './mcom-webhook.service'
import { McomWebhookEvent } from './mcom-webhook-event.entity'
import { UsersService } from '../../users/users.service'
import { McomPackagesService } from '../packages/mcom-packages.service'
import { McomService } from '../mcom.service'

function uniqueViolation(): QueryFailedError {
  const driverError = Object.assign(new Error('duplicate key value violates unique constraint'), {
    code: '23505',
  })
  return new QueryFailedError('INSERT', [], driverError)
}

describe('McomWebhookService idempotency (SEC-22)', () => {
  async function buildService(insert: jest.Mock) {
    const manager = {
      getRepository: jest.fn(() => ({ insert })),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
    }
    const eventsRepo = {
      manager: { transaction: jest.fn(async (cb: (m: unknown) => Promise<unknown>) => cb(manager)) },
    }
    const usersService = {
      findById: jest.fn().mockResolvedValue(null),
      findByMcomUserId: jest.fn().mockResolvedValue(null),
      update: jest.fn(),
    }
    const config = {
      get: jest.fn((key: string) => (key === 'MCOM_PLATFORM_SLUG' ? 'vcards' : undefined)),
    }

    const module = await Test.createTestingModule({
      providers: [
        McomWebhookService,
        { provide: getRepositoryToken(McomWebhookEvent), useValue: eventsRepo },
        { provide: ConfigService, useValue: config },
        { provide: UsersService, useValue: usersService },
        { provide: McomPackagesService, useValue: { activateFromCharge: jest.fn(), revokeFromCharge: jest.fn() } },
        { provide: McomService, useValue: { getEntitlementForUser: jest.fn() } },
      ],
    }).compile()

    return { service: module.get(McomWebhookService), usersService }
  }

  it('acknowledges webhooks for another platform without recording them', async () => {
    const insert = jest.fn()
    const { service } = await buildService(insert)

    const result = await service.process('{}', { platform: 'other-platform', event: 'package.created', data: {} } as any)

    expect(result).toEqual({ handled: false, alreadyProcessed: false, action: 'platform-mismatch' })
    expect(insert).not.toHaveBeenCalled()
  })

  it('treats a duplicate delivery as already processed inside one transaction', async () => {
    const insert = jest.fn().mockRejectedValue(uniqueViolation())
    const { service } = await buildService(insert)

    const result = await service.process('{"event":"package.created"}', {
      platform: 'vcards',
      event: 'package.created',
      data: { externalCustomerId: 'user-1', mcomUserId: 'mcom-1' },
    } as any)

    expect(result).toEqual({ handled: true, alreadyProcessed: true })
    expect(insert).toHaveBeenCalledTimes(1)
  })

  it('records a new delivery and applies the event once', async () => {
    const insert = jest.fn().mockResolvedValue(undefined)
    const { service, usersService } = await buildService(insert)

    const result = await service.process('{"event":"package.created"}', {
      platform: 'vcards',
      event: 'package.created',
      data: { externalCustomerId: 'user-1', mcomUserId: 'mcom-1' },
    } as any)

    expect(result).toEqual({ handled: true, alreadyProcessed: false, action: 'package.created' })
    expect(insert).toHaveBeenCalledTimes(1)
    expect(usersService.findById).toHaveBeenCalledWith('user-1')
  })
})
