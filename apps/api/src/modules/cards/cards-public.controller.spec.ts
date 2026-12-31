import { Test } from '@nestjs/testing'
import { CardsPublicController } from './cards-public.controller'
import { CardsService } from './cards.service'

describe('CardsPublicController', () => {
  let controller: CardsPublicController
  let cardsService: { findResolvedBySlug: jest.Mock; findPublicTemplateByCode: jest.Mock; trackPublicEvent: jest.Mock }

  beforeEach(async () => {
    cardsService = {
      findResolvedBySlug: jest.fn(),
      findPublicTemplateByCode: jest.fn(),
      trackPublicEvent: jest.fn(),
    }

    const module = await Test.createTestingModule({
      controllers: [CardsPublicController],
      providers: [{ provide: CardsService, useValue: cardsService }],
    }).compile()

    controller = module.get(CardsPublicController)
  })

  it('has no authentication guards on the controller', () => {
    expect(Reflect.getMetadata('__guards__', CardsPublicController)).toBeUndefined()
  })

  it('resolves a public BUSINESS_VCARD without a user context', async () => {
    cardsService.findResolvedBySlug.mockResolvedValue({
      data: { slug: 'long-card', type: 'BUSINESS_VCARD' },
    })

    const result = await controller.resolved('long-card')

    expect(cardsService.findResolvedBySlug).toHaveBeenCalledWith('long-card')
    expect(result.data).toMatchObject({ type: 'BUSINESS_VCARD' })
  })

  it('resolves a public BUSINESS_CARD without a user context', async () => {
    cardsService.findResolvedBySlug.mockResolvedValue({
      data: { slug: 'short-card', type: 'BUSINESS_CARD' },
    })

    const result = await controller.resolved('short-card')

    expect(cardsService.findResolvedBySlug).toHaveBeenCalledWith('short-card')
    expect(result.data).toMatchObject({ type: 'BUSINESS_CARD' })
  })

  it('delegates template lookup for the public builder preview', async () => {
    cardsService.findPublicTemplateByCode.mockResolvedValue({ data: { code: 'BVT-1' } })

    const result = await controller.template('BVT-1')

    expect(cardsService.findPublicTemplateByCode).toHaveBeenCalledWith('BVT-1')
    expect(result.data).toMatchObject({ code: 'BVT-1' })
  })
})
