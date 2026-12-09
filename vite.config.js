import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// In dev, serve api/*.js the way Vercel does in production, so `npm run dev`
// is the whole game: no vercel CLI needed. Secrets load into the server
// process only; nothing without a VITE_ prefix reaches the browser.
function vercelApi() {
  return {
    name: 'vercel-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        const route = req.url.split('?')[0].slice('/api/'.length)
        if (!/^[a-z-]+$/.test(route)) return next()
        try {
          const mod = await server.ssrLoadModule(`/api/${route}.js`)
          let raw = ''
          for await (const chunk of req) raw += chunk
          req.body = raw ? JSON.parse(raw) : {}
          res.status = code => { res.statusCode = code; return res }
          res.json = obj => {
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify(obj))
            return res
          }
          await mod.default(req, res)
        } catch (err) {
          console.error(err)
          res.statusCode = 500
          res.end(JSON.stringify({ error: String(err?.message ?? err) }))
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''))
  return { plugins: [react(), vercelApi()] }
})
