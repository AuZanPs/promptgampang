import { and, eq } from 'drizzle-orm'
import { afterEach, describe, expect, it } from 'vitest'
import { orders, purchases } from '../src/worker/db/schema'
import {
  call,
  db,
  mayarTransaction,
  pendingOrder,
  product,
  signedInUser,
} from './helpers'

const HOOK = '/webhooks/mayar/test-webhook-path-secret'
let mock: ReturnType<typeof mayarTransaction> | undefined
afterEach(() => mock?.restore())

async function owns(userId: string, productId: string) {
  const rows = await db()
    .select()
    .from(purchases)
    .where(
      and(eq(purchases.userId, userId), eq(purchases.productId, productId)),
    )
  return rows.length > 0
}

describe('Mayar webhook', () => {
  it('hides behind the path secret', async () => {
    const res = await call('/webhooks/mayar/wrong', {
      method: 'POST',
      body: { event: 'payment.received', data: { id: 'x' } },
    })
    expect(res.status).toBe(404)
  })

  it('grants access once Mayar confirms payment, and only once', async () => {
    const buyer = await signedInUser()
    const productId = await product()
    const order = await pendingOrder(buyer.id, productId)
    mock = mayarTransaction({
      id: order.transactionId,
      amount: 15000,
      status: 'paid',
      extraData: { orderId: order.id },
    })
    const hook = {
      event: 'payment.received',
      data: { id: order.transactionId },
    }
    const first = await call(HOOK, { method: 'POST', body: hook })
    expect(await first.json()).toMatchObject({ granted: true })
    expect(await owns(buyer.id, productId)).toBe(true)

    const again = await call(HOOK, { method: 'POST', body: hook })
    expect(await again.json()).toMatchObject({ duplicate: true })
    expect(mock.calls.filter((u) => u.includes('/transactions/'))).toHaveLength(
      1,
    )
  })

  it('ignores a forged payload when Mayar says unpaid or short', async () => {
    const buyer = await signedInUser()
    const productId = await product({ priceIdr: 50000 })
    const order = await pendingOrder(buyer.id, productId, 50000)
    mock = mayarTransaction({
      id: order.transactionId,
      amount: 50000,
      status: 'unpaid',
    })
    await call(HOOK, {
      method: 'POST',
      body: {
        event: 'payment.received',
        data: { id: order.transactionId, status: 'paid' },
      },
    })
    expect(await owns(buyer.id, productId)).toBe(false)
    mock.restore()

    mock = mayarTransaction({
      id: order.transactionId,
      amount: 1000,
      status: 'paid',
    })
    await call(HOOK, {
      method: 'POST',
      body: { event: 'payment.received', data: { id: order.transactionId } },
    })
    expect(await owns(buyer.id, productId)).toBe(false)
    const [row] = await db()
      .select()
      .from(orders)
      .where(eq(orders.id, order.id))
    expect(row?.status).toBe('pending')
  })
})
