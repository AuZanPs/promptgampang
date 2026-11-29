import { createMiddleware } from 'hono/factory'
import { createAuth } from './auth'
import { type AppBindings, isAdmin } from './env'

/** Reads the Better Auth session (cookie-cached, so usually no D1 read). */
export const loadSession = createMiddleware<AppBindings>(async (c, next) => {
  const result = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  c.set(
    'user',
    result
      ? {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
        }
      : null,
  )
  await next()
})

export const requireUser = createMiddleware<AppBindings>(async (c, next) => {
  if (!c.get('user')) return c.json({ error: 'unauthorized' }, 401)
  await next()
})

export const requireAdmin = createMiddleware<AppBindings>(async (c, next) => {
  const user = c.get('user')
  if (!user) return c.json({ error: 'unauthorized' }, 401)
  if (!isAdmin(c.env, user.email)) return c.json({ error: 'forbidden' }, 403)
  await next()
})

/** Reads the signed-in user set by requireUser. */
export function currentUser(c: {
  get(key: 'user'): AppBindings['Variables']['user']
}) {
  const user = c.get('user')
  if (!user) throw new Error('currentUser() used without requireUser')
  return user
}
