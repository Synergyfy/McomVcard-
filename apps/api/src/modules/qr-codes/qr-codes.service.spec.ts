import { NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { QrCodesService } from './qr-codes.service'
import { QrCode } from './entities/qr-code.entity'
import { CardsService } from '../cards/cards.service'

function makeQr(overrides: Partial<QrCode> = {}): QrCode {
  return {
    id: 'qr-1',
    cardId: 'card-1',
    destinationType: 'VCARD',
    destination: 'my-card',
    isActive: true,
    card: { id: 'card-1', ownerId: 'user-1' },
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    ...overrides,
  } as QrCode
}

describe('QrCodesService', () => {
  let service: QrCodesService
  let qrRepo: { findOne: jest.Mock; find: jest.Mock; create: jest.Mock; save: jest.Mock; delete: jest.Mock }
  let cardsService: { findOwned: jest.Mock }

  beforeEach(async () => {
    qrRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((value) => value),
      save: jest.fn((value) => Promise.resolve(value)),
      delete: jest.fn(),
    }
    cardsService = { findOwned: jest.fn() }

    const module = await Test.createTestingModule({
      providers: [
        QrCodesService,
        { provide: getRepositoryToken(QrCode), useValue: qrRepo },
        { provide: CardsService, useValue: cardsService },
      ],
    }).compile()

    service = module.get(QrCodesService)
  })

  it('resolves an active QR code to its destination', async () => {
    qrRepo.findOne.mockResolvedValue(makeQr())

    const result = await service.resolve('qr-1')

    expect(result.data).toMatchObject({ destination_type: 'VCARD', destination: 'my-card' })
  })

  it('does not resolve an inactive QR code', async () => {
    qrRepo.findOne.mockResolvedValue(makeQr({ isActive: false }))

    await expect(service.resolve('qr-1')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('does not resolve an unknown QR code', async () => {
    qrRepo.findOne.mockResolvedValue(null)

    await expect(service.resolve('missing')).rejects.toBeInstanceOf(NotFoundException)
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
