import path from 'path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function civicfixDevBanner(mode: string, env: Record<string, string>): Plugin {
  return {
    name: 'civicfix-dev-banner',
    configureServer(server) {
      server.middlewares.use('/__dev-log', (req, res, next) => {
        if (req.method !== 'POST') return next()
        let raw = ''
        req.on('data', (chunk) => {
          raw += chunk
          if (raw.length > 4096) req.destroy()
        })
        req.on('end', () => {
          try {
            const parsed = JSON.parse(raw || '{}') as {
              level?: string
              event?: string
              detail?: string
            }
            const level = parsed.level || 'info'
            const color =
              level === 'error' ? '\x1b[31mERR' : level === 'warn' ? '\x1b[33mWARN' : '\x1b[36mINFO'
            const detail = parsed.detail ? ` \x1b[90m- ${parsed.detail}\x1b[0m` : ''
            console.log(`  ${color}\x1b[0m ${parsed.event || 'event'}${detail}`)
          } catch {
            // Ignore malformed dev log payload
          }
          res.statusCode = 204
          res.end()
        })
      })

      server.httpServer?.once('listening', () => {
        const apiUrl = env.VITE_API_URL || 'http://localhost:8000/api/v1'
        const supabaseUrl = env.VITE_SUPABASE_URL
        let authLabel = 'Supabase (not configured)'
        if (supabaseUrl && !supabaseUrl.includes('your-project-ref')) {
          try {
            const ref = new URL(supabaseUrl).hostname.split('.')[0]
            authLabel = `Supabase (project: ${ref})`
          } catch {
            authLabel = 'Supabase (configured)'
          }
        }
        const addr = server.httpServer?.address()
        const webPort = typeof addr === 'object' && addr ? addr.port : 5173
        const webUrl = `http://localhost:${webPort}`

        setTimeout(() => {
          console.log(
            `\n  \x1b[1;36mCivicFix Web\x1b[0m  \x1b[90m(${mode})\x1b[0m\n` +
              `  \x1b[36m->\x1b[0m  Local:    \x1b[32m${webUrl}\x1b[0m\n` +
              `  \x1b[36m->\x1b[0m  API:      \x1b[32m${apiUrl}\x1b[0m\n` +
              `  \x1b[36m->\x1b[0m  Auth:     \x1b[32m${authLabel}\x1b[0m\n`,
          )
        }, 50)
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [react(), tailwindcss(), civicfixDevBanner(mode, env)],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
  }
})
