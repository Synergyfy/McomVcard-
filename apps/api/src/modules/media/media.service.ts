import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { extname } from 'path'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { Media } from './entities/media.entity'
import { MediaStorageProvider } from './media.provider'
import { UploadedFileRecord } from './uploaded-file.type'
import { CreateMediaFromUrlDto } from './dto/media.dto'
import { MediaResponseDto } from './dto/media-response.dto'
import { ApiResponse } from '../../lib/utils/api-response'
import { UserResponseDto } from '../../lib/utils/dto/user-response.dto'

const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
])

const BLOCKED_EXTENSIONS = new Set([
  '.svg',
  '.html',
  '.htm',
  '.xhtml',
  '.xml',
  '.js',
  '.mjs',
  '.cjs',
  '.php',
  '.sh',
])

const ALLOWED_EXTENSIONS_FOR_MIME: Record<string, Set<string>> = {
  'image/jpeg': new Set(['.jpg', '.jpeg']),
  'image/png': new Set(['.png']),
  'image/webp': new Set(['.webp']),
  'application/pdf': new Set(['.pdf']),
}

const BLOCKED_EXTERNAL_MIME_TYPES = new Set([
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'application/javascript',
  'text/javascript',
  'application/xml',
  'text/xml',
])

function detectMagicMimeType(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png'
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp'
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf'
  }
  return null
}

@Injectable()
export class MediaService {
  constructor(
    @InjectRepository(Media) private mediaRepo: Repository<Media>,
    @Inject('MediaStorageProvider') private readonly storage: MediaStorageProvider,
  ) {}

  // Upload: bytes go to the storage provider, only metadata lands in PostgreSQL.
  async upload(user: UserResponseDto, file: UploadedFileRecord) {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('A non-empty file is required')
    }

    const declaredMime = String(file.mimetype || '').toLowerCase().split(';')[0].trim()
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(declaredMime)) {
      throw new BadRequestException(
        'Unsupported file type. Allowed types: image/jpeg, image/png, image/webp, application/pdf',
      )
    }

    const ext = extname(file.originalname || '').toLowerCase()
    if (ext && (BLOCKED_EXTENSIONS.has(ext) || !ALLOWED_EXTENSIONS_FOR_MIME[declaredMime]?.has(ext))) {
      throw new BadRequestException('File extension does not match an allowed media type')
    }

    const detectedMime = detectMagicMimeType(file.buffer)
    if (!detectedMime || detectedMime !== declaredMime) {
      throw new BadRequestException('File content does not match the declared media type')
    }

    const stored = await this.storage.save({
      buffer: file.buffer,
      originalname: file.originalname,
      mimetype: detectedMime,
      size: file.size,
    })

    const saved = await this.mediaRepo.save(
      this.mediaRepo.create({
        uploadedBy: user.id,
        provider: this.storage.providerName,
        key: stored.key,
        url: stored.url,
        mimeType: detectedMime,
        size: file.size,
      }),
    )

    return ApiResponse.success(MediaResponseDto.fromEntity(saved), 'Media uploaded', 201)
  }

  // Register an externally-hosted file by URL (no bytes stored by us).
  async createFromUrl(user: UserResponseDto, dto: CreateMediaFromUrlDto) {
    let parsed: URL
    try {
      parsed = new URL(dto.url)
    } catch {
      throw new BadRequestException('Invalid media URL')
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new BadRequestException('Media URL must use http or https protocol')
    }

    const mime = dto.mime_type?.toLowerCase().split(';')[0].trim()
    if (mime && BLOCKED_EXTERNAL_MIME_TYPES.has(mime)) {
      throw new BadRequestException('Unsupported external media MIME type')
    }

    const saved = await this.mediaRepo.save(
      this.mediaRepo.create({
        uploadedBy: user.id,
        provider: 'external',
        key: dto.url,
        url: dto.url,
        mimeType: mime ?? 'application/octet-stream',
        size: 0,
      }),
    )

    return ApiResponse.success(MediaResponseDto.fromEntity(saved), 'Media registered', 201)
  }

  async listMine(user: UserResponseDto) {
    const media = await this.mediaRepo.find({
      where: { uploadedBy: user.id },
      order: { createdAt: 'DESC' },
    })

    return ApiResponse.success(
      media.map((m) => MediaResponseDto.fromEntity(m)),
      'Media retrieved',
      200,
    )
  }

  async get(id: string) {
    const media = await this.mediaRepo.findOne({ where: { id } })

    if (!media) throw new NotFoundException('Media not found')

    return ApiResponse.success(MediaResponseDto.fromEntity(media), 'Media retrieved', 200)
  }

  async remove(user: UserResponseDto, id: string) {
    const media = await this.mediaRepo.findOne({ where: { id, uploadedBy: user.id } })

    if (!media) throw new NotFoundException('Media not found')

    if (media.provider !== 'external') {
      await this.storage.remove(media.key)
    }

    await this.mediaRepo.delete(id)

    return ApiResponse.success(null, 'Media deleted', 200)
  }
}