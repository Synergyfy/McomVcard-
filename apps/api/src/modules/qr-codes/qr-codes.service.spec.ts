import { NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { QrCodesService } from './qr-codes.service'
import { QrCode } from './entities/qr-code.entity'
import { CardsService } from '../cards/cards.service'
import { Card } from '../cards/entities/card.entity'

function makeQr(overrides: Partial<QrCode> = {}): QrCode {
  return {
    id: 'qr-1',
    cardId: 'card-1',
    businessId: null,
    title: 'Test QR',
    destinationType: 'VCARD',
    destination: 'my-card',
    isActive: true,
    contentPayload: {},
    activeFrom: null,
    activeUntil: null,
    scheduleRules: {},
    enableSocialShareOnScan: false,
    sharePayload: {},
    maxScans: null,
    card: { id: 'card-1', ownerId: 'user-1', scans: 0 },
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    ...overrides,
  } as QrCode
}

describe('QrCodesService', () => {
  let service: QrCodesService
  let qrRepo: { findOne: jest.Mock; find: jest.Mock; create: jest.Mock; save: jest.Mock; delete: jest.Mock }
  let cardsRepo: { increment: jest.Mock }
  let cardsService: { findOwned: jest.Mock }

  beforeEach(async () => {
    qrRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((value) => value),
      save: jest.fn((value) => Promise.resolve(value)),
      delete: jest.fn(),
    }
    cardsRepo = { increment: jest.fn() }
    cardsService = { findOwned: jest.fn() }

    const module = await Test.createTestingModule({
      providers: [
        QrCodesService,
        { provide: getRepositoryToken(QrCode), useValue: qrRepo },
        { provide: getRepositoryToken(Card), useValue: cardsRepo },
        { provide: CardsService, useValue: cardsService },
      ],
    }).compile()

    service = module.get(QrCodesService)
  })

  it('resolves an active QR code to its destination and increments scan count', async () => {
    qrRepo.findOne.mockResolvedValue(
      makeQr({
        enableSocialShareOnScan: true,
        sharePayload: { text: 'Share this card!' },
        contentPayload: { headline: 'Summer Special' },
      }),
    )

    const result = await service.resolve('qr-1')

    expect(result.data).toMatchObject({
      destination_type: 'VCARD',
      destination: 'my-card',
      active: true,
      status: 'active',
      enable_social_share_on_scan: true,
      share_payload: { text: 'Share this card!' },
      content_payload: { headline: 'Summer Special' },
    })
    expect(cardsRepo.increment).toHaveBeenCalledWith({ id: 'card-1' }, 'scans', 1)
  })

  it('does not resolve an inactive QR code', async () => {
    qrRepo.findOne.mockResolvedValue(makeQr({ isActive: false }))

    await expect(service.resolve('qr-1')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('does not resolve an unknown QR code', async () => {
    qrRepo.findOne.mockResolvedValue(null)

    await expect(service.resolve('missing')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('returns structured expired status when activeUntil has passed', async () => {
    qrRepo.findOne.mockResolvedValue(makeQr({ activeUntil: new Date('2020-01-01T00:00:00Z') }))

    const result = await service.resolve('qr-1')

    expect(result.data).toMatchObject({
      destination_type: 'VCARD',
      destination: 'my-card',
      active: false,
      status: 'expired',
    })
    expect(cardsRepo.increment).not.toHaveBeenCalled()
  })

  it('returns structured max_scans_reached status when maxScans is met', async () => {
    qrRepo.findOne.mockResolvedValue(
      makeQr({ maxScans: 5, card: { id: 'card-1', ownerId: 'user-1', scans: 5 } as Card }),
    )

    const result = await service.resolve('qr-1')

    expect(result.data).toMatchObject({
      active: false,
      status: 'max_scans_reached',
    })
    expect(cardsRepo.increment).not.toHaveBeenCalled()
  })

  it('checks card ownership before creating a QR code', async () => {
    cardsService.findOwned.mockResolvedValue({ id: 'card-1' })

    await service.create(
      { id: 'user-1' } as never,
      { card_id: 'card-1', destination_type: 'VCARD', destination: 'my-card' } as never,
    )

    expect(cardsService.findOwned).toHaveBeenCalledWith('card-1', 'user-1')
    expect(qrRepo.save).toHaveBeenCalled()
  })
})
