import { env } from 'cloudflare:workers'
import { getDb } from '../src/worker/db/client'
import {
  orders,
  productFiles,
  products,
  purchases,
  session,
  user,
} from '../src/worker/db/schema'
import { app } from '../src/worker/index'

export const ORIGIN = 'http://shop.test'

export const db = () => getDb(env.DB)

export function call(
  path: string,
  init: {
    method?: string
    headers?: Record<string, string>
    body?: unknown
  } = {},
) {
  const headers: Record<string, string> = { origin: ORIGIN, ...init.headers }
  let body: BodyInit | undefined
  if (init.body !== undefined) {
    headers['content-type'] = 'application/json'
    body = JSON.stringify(init.body)
  }
  return app.request(
    `${ORIGIN}${path}`,
    { method: init.method ?? 'GET', headers, body },
    env,
    { waitUntil: () => {}, passThroughOnException: () => {}, props: {} },
  )
}

let seq = 0
const uid = (p: string) => `${p}-${Date.now().toString(36)}-${++seq}`

/** A user with a live Better Auth session; returns the cookie to send. */
export async function signedInUser(email = `${uid('buyer')}@shop.test`) {
  const id = uid('user')
  const token = uid('token')
  await db()
    .insert(user)
    .values({ id, name: 'Test Buyer', email, emailVerified: true })
  await db()
    .insert(session)
    .values({
      id: uid('session'),
      token,
      userId: id,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    })
  const signature = await signCookie(token, env.BETTER_AUTH_SECRET)
  return {
    id,
    email,
    cookie: `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`,
  }
}

// Better Auth signs the session cookie like better-call: base64 HMAC-SHA256.
async function signCookie(value: string, secret: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(value),
  )
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
}

export async function product(
  overrides: Partial<typeof products.$inferInsert> = {},
) {
  const id = uid('prod')
  await db()
    .insert(products)
    .values({
      id,
      slug: id,
      kind: 'prompt',
      category: 'marketing',
      title: 'Caption Prompt',
      summary: 'Writes ten captions in your voice.',
      previewText: 'Study the three captions below...',
      promptBody: 'SECRET PROMPT BODY',
      priceIdr: 15000,
      status: 'published',
      ...overrides,
    })
  return id
}

export async function packFile(productId: string) {
  const id = uid('file')
  const r2Key = `packs/${productId}/${id}.zip`
  await env.FILES.put(r2Key, 'PK-fake-zip')
  await db()
    .insert(productFiles)
    .values({ id, productId, r2Key, fileName: 'pack.zip', sizeBytes: 11 })
  return id
}

export async function grant(userId: string, productId: string) {
  await db()
    .insert(purchases)
    .values({ id: uid('purchase'), userId, productId })
}

export async function pendingOrder(
  userId: string,
  productId: string,
  amountIdr = 15000,
) {
  const id = uid('order')
  const transactionId = uid('tx')
  await db()
    .insert(orders)
    .values({
      id,
      userId,
      productId,
      amountIdr,
      mayarTransactionId: transactionId,
      checkoutUrl: 'https://pay.mayar.test/inv/1',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    })
  return { id, transactionId }
}

/** Replaces outbound fetch to Mayar with a canned transaction. */
export function mayarTransaction(tx: {
  id: string
  amount: number
  status: string
  extraData?: Record<string, unknown>
}) {
  const real = globalThis.fetch
  const calls: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input)
    if (!url.startsWith('https://mayar.test/')) return real(input, init)
    calls.push(url)
    if (url.includes('/transactions/')) {
      return Response.json({ statusCode: 200, messages: 'success', data: tx })
    }
    if (url.endsWith('/invoices/create')) {
      return Response.json({
        statusCode: 200,
        messages: 'success',
        data: {
          id: 'inv-1',
          transactionId: tx.id,
          link: 'https://pay.mayar.test/inv/1',
        },
      })
    }
    return Response.json({ statusCode: 404, messages: 'not found' })
  }) as typeof fetch
  return {
    calls,
    restore: () => {
      globalThis.fetch = real
    },
  }
}
