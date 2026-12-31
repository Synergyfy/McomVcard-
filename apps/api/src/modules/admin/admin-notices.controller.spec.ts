import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { AdminNoticesController } from './admin-notices.controller'
import { AdminNotice } from '../notifications/entities/admin-notice.entity'
import { Notification } from '../notifications/entities/notification.entity'
import { User } from '../users/entities/user.entity'
import { Business } from '../businesses/entities/business.entity'

const ADMIN = { id: 'admin-1' } as never

function queryBuilder(rows: { id: string }[]) {
  const builder: Record<string, jest.Mock> = {}
  for (const method of ['where', 'select', 'innerJoin', 'andWhere', 'distinct']) {
    builder[method] = jest.fn(() => builder)
  }
  builder.getRawMany = jest.fn().mockResolvedValue(rows)
  return builder
}

describe('AdminNoticesController', () => {
  let controller: AdminNoticesController
  let noticesRepo: { create: jest.Mock; save: jest.Mock; find: jest.Mock }
  let notificationsRepo: { create: jest.Mock; insert: jest.Mock }
  let userRepo: { createQueryBuilder: jest.Mock }
  let businessRepo: { createQueryBuilder: jest.Mock }

  beforeEach(async () => {
    noticesRepo = {
      create: jest.fn(value => value),
      save: jest.fn(value => Promise.resolve({ id: 'notice-1', createdAt: new Date(), ...value })),
      find: jest.fn().mockResolvedValue([]),
    }
    notificationsRepo = {
      create: jest.fn(value => value),
      insert: jest.fn().mockResolvedValue(undefined),
    }
    userRepo = { createQueryBuilder: jest.fn() }
    businessRepo = { createQueryBuilder: jest.fn() }

    const module = await Test.createTestingModule({
      controllers: [AdminNoticesController],
      providers: [
        { provide: getRepositoryToken(AdminNotice), useValue: noticesRepo },
        { provide: getRepositoryToken(Notification), useValue: notificationsRepo },
        { provide: getRepositoryToken(User), useValue: userRepo },
        { provide: getRepositoryToken(Business), useValue: businessRepo },
      ],
    }).compile()

    controller = module.get(AdminNoticesController)
  })

  it('sends to every active user for the all audience', async () => {
    userRepo.createQueryBuilder.mockReturnValue(queryBuilder([{ id: 'u1' }, { id: 'u2' }]))

    const result = await controller.send(ADMIN, {
      title: 'Maintenance',
      message: 'Read-only on Sunday',
      audience: 'all',
    })

    expect(notificationsRepo.insert).toHaveBeenCalledTimes(1)
    expect(notificationsRepo.insert.mock.calls[0][0]).toHaveLength(2)
    expect(notificationsRepo.insert.mock.calls[0][0][0]).toMatchObject({
      userId: 'u1',
      type: 'admin_notice',
      title: 'Maintenance',
    })
    expect(result.data).toMatchObject({ id: 'notice-1', recipients: 2, audience: 'all' })
  })

  it('limits the consumer audience to active CUSTOMER role users', async () => {
    const builder = queryBuilder([{ id: 'c1' }])
    userRepo.createQueryBuilder.mockReturnValue(builder)

    await controller.send(ADMIN, {
      title: 'Consumer update',
      message: 'New rewards are live',
      audience: 'consumer',
    })

    expect(builder.innerJoin).toHaveBeenCalledWith('u.userRoles', 'ur')
    expect(builder.innerJoin).toHaveBeenCalledWith('ur.role', 'role')
    expect(builder.andWhere).toHaveBeenCalledWith('role.name = :role', { role: 'CUSTOMER' })
    expect(notificationsRepo.insert).toHaveBeenCalledWith([
      expect.objectContaining({ userId: 'c1', type: 'admin_notice' }),
    ])
  })

  it('sends to active business owners for the business audience', async () => {
    businessRepo.createQueryBuilder.mockReturnValue(queryBuilder([{ id: 'owner-1' }]))

    await controller.send(ADMIN, {
      title: 'Business update',
      message: 'New card templates are available',
      audience: 'business',
    })

    expect(businessRepo.createQueryBuilder).toHaveBeenCalledWith('b')
    expect(userRepo.createQueryBuilder).not.toHaveBeenCalled()
    expect(notificationsRepo.insert).toHaveBeenCalledWith([
      expect.objectContaining({ userId: 'owner-1' }),
    ])
  })

  it('inserts large audiences in batches', async () => {
    const recipients = Array.from({ length: 1200 }, (_, i) => ({ id: `u${i}` }))
    userRepo.createQueryBuilder.mockReturnValue(queryBuilder(recipients))

    await controller.send(ADMIN, {
      title: 'Everyone',
      message: 'Hello',
      audience: 'all',
    })

    expect(notificationsRepo.insert).toHaveBeenCalledTimes(3)
    const inserted = notificationsRepo.insert.mock.calls.reduce(
      (total, call) => total + call[0].length,
      0,
    )
    expect(inserted).toBe(1200)
  })

  it('returns the recent notice history in snake_case', async () => {
    noticesRepo.find.mockResolvedValue([
      {
        id: 'notice-1',
        title: 'Maintenance',
        message: 'Read-only',
        audience: 'all',
        sentById: 'admin-1',
        recipients: 2,
        createdAt: new Date('2026-12-12T10:00:00Z'),
      },
    ])

    const result = await controller.list()

    expect(result.data).toEqual([
      expect.objectContaining({ id: 'notice-1', recipients: 2, sent_by: 'admin-1' }),
    ])
  })
})
