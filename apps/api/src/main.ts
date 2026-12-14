import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'
import 'reflect-metadata'
import { ValidationPipe, Logger } from '@nestjs/common'
import { AllExceptionsFilter } from './lib/common/filters/http-exception.filter'
import { TransformInterceptor } from './lib/common/interceptors/transform.interceptor'
import { setupSwagger } from './swagger'
import { requestIdMiddleware } from './lib/common/middleware/request-id.middleware'
import { httpLoggerMiddleware } from './lib/common/middleware/http-logger.middleware'
import helmet from 'helmet'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import { ConfigService } from '@nestjs/config'
import { join } from 'path'
import express from 'express'

async function bootstrap() {
  // rawBody: true keeps the exact incoming bytes on req.rawBody so inbound
  // MCOM webhook signatures (HMAC over the raw payload) can be verified.
  const app = await NestFactory.create(AppModule, { rawBody: true })
  const logger = new Logger('Bootstrap')
  app.setGlobalPrefix('api')

  // API responses are per-user and must not be revalidated from the browser
  // cache. Express's conditional GET can answer with a bodyless 304, which
  // axios/fetch consumers see as an empty payload (blank admin lists).
  app.getHttpAdapter().getInstance().set('etag', false)

  // Serve uploaded media files (spec §45): bytes live on disk, metadata in DB.
  app.use(
    '/media/uploads',
    express.static(join(process.cwd(), 'uploads', 'media'), {
      setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff')
        const lower = filePath.toLowerCase()
        if (lower.endsWith('.pdf')) {
          res.setHeader('Content-Disposition', 'attachment')
        } else {
          res.setHeader('Content-Disposition', 'inline')
        }
      },
    }),
  )

  const config = app.get(ConfigService)
  const nodeEnv = config.get('NODE_ENV') || process.env.NODE_ENV

  // CORS config driven by env; default to permissive in development.
  // credentials: true is required for the HttpOnly refresh-token cookie flow.
  if (nodeEnv === 'production') {
    const rawOrigins = config.get<string>('CORS_ORIGINS') || ''
    const origins = rawOrigins
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
    app.enableCors({ origin: origins, credentials: true })
  } else {
    app.enableCors({ origin: true, credentials: true })
  }

  // request id middleware
  app.use(requestIdMiddleware)
  // request logging (request id must be set first)
  app.use(httpLoggerMiddleware)
  // compression (gzip/deflate for large responses)
  app.use(compression())
  // security headers
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
  // HttpOnly refresh-token cookie parsing
  app.use(cookieParser())

  // MCOM Central redirects the OAuth authorization response to the URI
  // registered for this app (MCOM_REDIRECT_URI — the API host in this
  // deployment). Bridge it to the SPA callback page, preserving ?code&state
  // (and error params). This route intentionally lives outside the /api prefix.
  const webPublicUrl = (config.get<string>('WEB_PUBLIC_URL') || 'http://localhost:9023').replace(/\/+$/, '')
  app.use('/auth/callback', (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed' })
      return
    }

    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(req.query)) {
      if (typeof value === 'string') params.set(key, value)
      else if (Array.isArray(value)) value.forEach((item) => params.append(key, String(item)))
    }

    const query = params.toString()
    res.redirect(302, `${webPublicUrl}/auth/callback${query ? `?${query}` : ''}`)
  })

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  )

  app.useGlobalFilters(new AllExceptionsFilter())
  app.useGlobalInterceptors(new TransformInterceptor())

  if (process.env.NODE_ENV !== 'production') {
    setupSwagger(app)
  }

  // Graceful shutdown: enable NestJS shutdown hooks for SIGTERM/SIGINT
  app.enableShutdownHooks()

  const port = process.env.PORT ? Number(process.env.PORT) : 3001
  await app.listen(port)
  logger.log(`API running on http://localhost:${port}/api [${nodeEnv}]`)
}

// Process-level error handlers — prevent silent failures in production
process.on('unhandledRejection', (reason: unknown) => {
  // eslint-disable-next-line no-console
  console.error('[UNHANDLED_REJECTION]', reason)
})

process.on('uncaughtException', (error: Error) => {
  // eslint-disable-next-line no-console
  console.error('[UNCAUGHT_EXCEPTION]', error)
  process.exit(1)
})

bootstrap()
