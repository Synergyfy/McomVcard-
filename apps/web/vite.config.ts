import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function previewHeadersPlugin(allowedOrigins: string[]): Plugin {
  const ancestorList = ["'self'", ...allowedOrigins].join(' ')
  const applyHeaders = (req: { url?: string }, res: { setHeader: (name: string, value: string) => void }) => {
    if (!req.url || !req.url.startsWith('/preview/dashboard-access')) return
    res.setHeader('Content-Security-Policy', `frame-ancestors ${ancestorList}`)
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  }
  return {
    name: 'dashboard-access-preview-headers',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        applyHeaders(req, res)
        next()
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        applyHeaders(req, res)
        next()
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const port = Number(env.VITE_PORT) || 3000
  const apiTarget = env.VITE_API_TARGET || 'http://localhost:3001'
  const previewOrigins = String(env.VITE_DASHBOARD_ACCESS_PREVIEW_ORIGINS || `http://localhost:${port}`)
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)

  return {
    plugins: [react(), tailwindcss(), previewHeadersPlugin(previewOrigins)],
    server: {
      port,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
  }
})
