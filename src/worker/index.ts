import { and, eq, lt } from 'drizzle-orm'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { csrf } from 'hono/csrf'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'
import { createAuth } from './auth'
import { getDb } from './db/client'
import { orders } from './db/schema'
import { type AppBindings, isAdmin } from './env'
import { loadSession } from './middleware'
import { admin } from './routes/admin'
import { catalog } from './routes/catalog'
import { checkout, orderStatus } from './routes/checkout'
import { download, library } from './routes/library'
import { webhook } from './routes/webhook'

const app = new Hono<AppBindings>()

app.use(secureHeaders())
// Same-origin storefront: refuse cross-site form posts to the API.
app.use('/api/*', csrf({ origin: (origin, c) => origin === c.env.APP_URL }))
// The csrf middleware only checks form posts, so also refuse JSON writes sent from another site.
app.use('/api/*', async (c, next) => {
  const origin = c.req.header('origin')
  const unsafe = !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)
  if (unsafe && origin && origin !== c.env.APP_URL) {
    return c.json({ error: 'forbidden' }, 403)
  }
  return next()
})
app.use('/api/*', async (c, next) => {
  // Zip uploads stream past this limit on their own route.
  if (c.req.method === 'PUT' && c.req.path.endsWith('/files')) return next()
  return bodyLimit({ maxSize: 64 * 1024 })(c, next)
})

app.get('/health', (c) => c.json({ ok: true }))

// Better Auth owns /api/auth: sign-in, callback, session, sign-out.
app.on(['GET', 'POST'], '/api/auth/*', (c) =>
  createAuth(c.env).handler(c.req.raw),
)

app.use('/api/*', loadSession)
app.get('/api/me', (c) => {
  const user = c.get('user')
  c.header('Cache-Control', 'private, no-store')
  return c.json({
    user: user ? { ...user, isAdmin: isAdmin(c.env, user.email) } : null,
  })
})
app.route('/api/products', catalog)
app.route('/api/checkout', checkout)
app.route('/api/orders', orderStatus)
app.route('/api/library', library)
app.route('/api/admin', admin)

app.route('/webhooks/mayar', webhook)
app.route('/dl', download)

app.notFound((c) => c.json({ error: 'not_found' }, 404))
app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse()
  console.error('unhandled', c.req.method, c.req.path, String(err))
  return c.json({ error: 'internal_error' }, 500)
})

export default {
  fetch: app.fetch,
  // Every 15 minutes: close invoices that ran out, so reports stay honest.
  // An expired order can still be paid late; the webhook grants it anyway.
  async scheduled(_controller, env) {
    await getDb(env.DB)
      .update(orders)
      .set({ status: 'expired' })
      .where(
        and(eq(orders.status, 'pending'), lt(orders.expiresAt, new Date())),
      )
  },
} satisfies ExportedHandler<Env>

export { app }
