import { eq } from 'drizzle-orm'
import { afterEach, describe, expect, it } from 'vitest'
import { orders } from '../src/worker/db/schema'
import {
  call,
  db,
  grant,
  mayarTransaction,
  product,
  signedInUser,
} from './helpers'

let mock: ReturnType<typeof mayarTransaction> | undefined
afterEach(() => mock?.restore())

describe('checkout', () => {
  it('needs a signed-in buyer', async () => {
    const res = await call('/api/checkout', {
      method: 'POST',
      body: { productId: 'x', phone: '081234567890' },
    })
    expect(res.status).toBe(401)
  })

  it('creates one Mayar invoice and reuses it on a second click', async () => {
    const buyer = await signedInUser()
    const productId = await product()
    mock = mayarTransaction({
      id: 'tx-checkout',
      amount: 15000,
      status: 'unpaid',
    })
    const body = { productId, phone: '0812-3456-7890' }
    const first = await call('/api/checkout', {
      method: 'POST',
      headers: { cookie: buyer.cookie },
      body,
    })
    expect(first.status).toBe(200)
    const second = await call('/api/checkout', {
      method: 'POST',
      headers: { cookie: buyer.cookie },
      body,
    })
    expect(await second.json()).toEqual(await first.json())
    expect(
      mock.calls.filter((u) => u.endsWith('/invoices/create')),
    ).toHaveLength(1)
    const rows = await db()
      .select()
      .from(orders)
      .where(eq(orders.userId, buyer.id))
    expect(rows).toHaveLength(1)
    expect(rows[0]?.amountIdr).toBe(15000)
  })

  it('rejects a bad phone number and an owned product', async () => {
    const buyer = await signedInUser()
    const productId = await product()
    const bad = await call('/api/checkout', {
      method: 'POST',
      headers: { cookie: buyer.cookie },
      body: { productId, phone: '12345' },
    })
    expect(bad.status).toBe(422)
    await grant(buyer.id, productId)
    const owned = await call('/api/checkout', {
      method: 'POST',
      headers: { cookie: buyer.cookie },
      body: { productId, phone: '081234567890' },
    })
    expect(owned.status).toBe(409)
  })

  it('refuses cross-site posts', async () => {
    const buyer = await signedInUser()
    const res = await call('/api/checkout', {
      method: 'POST',
      headers: { cookie: buyer.cookie, origin: 'https://evil.test' },
      body: { productId: 'x', phone: '081234567890' },
    })
    expect(res.status).toBe(403)
  })
})
