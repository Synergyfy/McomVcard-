import { Test } from '@nestjs/testing'
import { INestApplication } from '@nestjs/common'
import request from 'supertest'
import { AdminImpersonationController } from './admin-impersonation.controller'
import { UsersService } from '../users/users.service'
import { AuthService } from '../auth/auth.service'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { RolesGuard } from '../roles/guards/roles.guard'
import { ApiResponse } from '../../lib/utils/api-response'

const TARGET_ID = '11111111-1111-4111-8111-111111111111'

describe('AdminImpersonationController', () => {
  let app: INestApplication
  let authService: { impersonate: jest.Mock; refreshTokenTtl: jest.Mock }
  let usersService: { findById: jest.Mock }

  beforeAll(async () => {
    authService = {
      impersonate: jest.fn().mockResolvedValue(
        ApiResponse.success(
          {
            token: 'access-token',
            refresh_token: 'refresh-token',
            user: { id: TARGET_ID, email: 'target@example.com' },
          },
          'Impersonation successful',
          200,
        ),
      ),
      refreshTokenTtl: jest.fn().mockReturnValue(60_000),
    }
    usersService = {
      findById: jest.fn().mockResolvedValue({ id: TARGET_ID, email: 'target@example.com', status: 'active' }),
    }

    const module = await Test.createTestingModule({
      controllers: [AdminImpersonationController],
      providers: [
        { provide: UsersService, useValue: usersService },
        { provide: AuthService, useValue: authService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile()

    app = module.createNestApplication()
    await app.init()
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  afterAll(async () => {
    await app.close()
  })

  it('sets the refresh cookie on the real response object', async () => {
    const res = await request(app.getHttpServer())
      .post(`/admin/impersonate/${TARGET_ID}`)
      .expect(200)

    expect(res.body.data.token).toBe('access-token')
    expect(String(res.headers['set-cookie'] ?? '')).toContain('refresh_token=refresh-token')
    expect(authService.impersonate).toHaveBeenCalledWith(TARGET_ID, {
      userAgent: 'admin-impersonation',
      ip: 'admin',
    })
  })

  it('returns 404 without issuing a token when the target does not exist', async () => {
    usersService.findById.mockResolvedValueOnce(null)

    await request(app.getHttpServer())
      .post(`/admin/impersonate/${TARGET_ID}`)
      .expect(404)

    expect(authService.impersonate).not.toHaveBeenCalled()
  })
})
