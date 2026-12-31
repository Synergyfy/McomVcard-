import { QrCodeResponseDto } from './dto/qr-code-response.dto'
import { QrDestinationType, qrPublicBaseUrl, qrPublicUrl, type QrCode } from './entities/qr-code.entity'

describe('QR public URL generation', () => {
  const originalWeb = process.env.WEB_PUBLIC_URL
  const originalApi = process.env.API_PUBLIC_URL

  const restore = () => {
    if (originalWeb === undefined) delete process.env.WEB_PUBLIC_URL
    else process.env.WEB_PUBLIC_URL = originalWeb
    if (originalApi === undefined) delete process.env.API_PUBLIC_URL
    else process.env.API_PUBLIC_URL = originalApi
  }

  afterEach(restore)

  it('uses WEB_PUBLIC_URL and strips a trailing slash', () => {
    process.env.WEB_PUBLIC_URL = 'https://cards.example.com/'
    delete process.env.API_PUBLIC_URL

    expect(qrPublicBaseUrl()).toBe('https://cards.example.com/qr')
    expect(qrPublicUrl('qr-1')).toBe('https://cards.example.com/qr/qr-1')
  })

  it('strips a trailing /api from the configured web URL', () => {
    process.env.WEB_PUBLIC_URL = 'https://cards.example.com/api/'
    delete process.env.API_PUBLIC_URL

    expect(qrPublicUrl('qr-1')).toBe('https://cards.example.com/qr/qr-1')
  })

  it('falls back to API_PUBLIC_URL when WEB_PUBLIC_URL is missing', () => {
    delete process.env.WEB_PUBLIC_URL
    process.env.API_PUBLIC_URL = 'https://api.example.com'

    expect(qrPublicUrl('qr-1')).toBe('https://api.example.com/qr/qr-1')
  })

  it('falls back to localhost when neither URL is configured', () => {
    delete process.env.WEB_PUBLIC_URL
    delete process.env.API_PUBLIC_URL

    expect(qrPublicUrl('qr-1')).toBe('http://localhost:9023/qr/qr-1')
  })

  it('serialises the public URL on the QR response', () => {
    process.env.WEB_PUBLIC_URL = 'https://cards.example.com'
    delete process.env.API_PUBLIC_URL

    const qr = {
      id: 'qr-1',
      cardId: 'card-1',
      destinationType: QrDestinationType.VCARD,
      destination: 'my-card',
      isActive: true,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    } as QrCode

    const dto = QrCodeResponseDto.fromEntity(qr)

    expect(dto.url).toBe('https://cards.example.com/qr/qr-1')
  })
})
