import { BadRequestException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { MediaService } from './media.service'
import { Media } from './entities/media.entity'

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])

function file(overrides: Partial<{ originalname: string; mimetype: string; buffer: Buffer; size: number }> = {}) {
  const buffer = overrides.buffer ?? PNG_MAGIC
  return {
    originalname: overrides.originalname ?? 'photo.png',
    mimetype: overrides.mimetype ?? 'image/png',
    buffer,
    size: overrides.size ?? buffer.length,
  }
}

describe('MediaService upload validation (SEC-10)', () => {
  async function buildService() {
    const mediaRepo = {
      save: jest.fn(async (v: any) => ({ id: 'media-1', createdAt: new Date(), updatedAt: new Date(), ...v })),
      create: jest.fn((v: any) => v),
      findOne: jest.fn(),
      find: jest.fn(),
      delete: jest.fn(),
    }
    const storage = {
      providerName: 'local',
      save: jest.fn(async (input: any) => ({ key: 'uploads/photo.png', url: '/media/uploads/photo.png', ...input })),
      remove: jest.fn(),
    }

    const module = await Test.createTestingModule({
      providers: [
        MediaService,
        { provide: getRepositoryToken(Media), useValue: mediaRepo },
        { provide: 'MediaStorageProvider', useValue: storage },
      ],
    }).compile()

    return { service: module.get(MediaService), storage }
  }

  const user = { id: 'user-1' } as any

  it('accepts a real PNG and stores the detected MIME type', async () => {
    const { service, storage } = await buildService()

    const result = await service.upload(user, file() as any)

    expect(result.success).toBe(true)
    expect(storage.save).toHaveBeenCalledWith(
      expect.objectContaining({ mimetype: 'image/png', originalname: 'photo.png' }),
    )
  })

  it('rejects SVG (stored XSS vector) even when declared as an image', async () => {
    const { service } = await buildService()

    await expect(
      service.upload(user, file({ originalname: 'x.svg', mimetype: 'image/svg+xml' }) as any),
    ).rejects.toThrow(BadRequestException)
  })

  it('rejects HTML relabelled as an allowed image MIME', async () => {
    const { service } = await buildService()

    await expect(
      service.upload(
        user,
        file({ originalname: 'x.png', mimetype: 'image/png', buffer: Buffer.from('<html><script>alert(1)</script>') }) as any,
      ),
    ).rejects.toThrow(BadRequestException)
  })

  it('rejects a JPEG whose declared MIME is PNG', async () => {
    const { service } = await buildService()

    await expect(
      service.upload(user, file({ originalname: 'x.png', mimetype: 'image/png', buffer: JPEG_MAGIC }) as any),
    ).rejects.toThrow(BadRequestException)
  })

  it('rejects an extension that does not match the allowed type', async () => {
    const { service } = await buildService()

    await expect(
      service.upload(user, file({ originalname: 'x.html', mimetype: 'image/png' }) as any),
    ).rejects.toThrow(BadRequestException)
  })

  it('rejects external media URLs with a blocked MIME type', async () => {
    const { service } = await buildService()

    await expect(
      service.createFromUrl(user, { url: 'https://example.com/x.svg', mime_type: 'image/svg+xml' } as any),
    ).rejects.toThrow(BadRequestException)
  })
})
