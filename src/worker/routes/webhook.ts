import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { type Db, getDb } from '../db/client'
import { orders, purchases, webhookEvents } from '../db/schema'
import type { AppBindings } from '../env'
import { getTransaction, MayarError, webhookPayload } from '../lib/mayar'
import { safeEqual } from '../lib/signing'

/**
 * Mayar webhook: POST /webhooks/mayar/:secret
 *
 * Mayar documents no signature header, so the endpoint is defended in two layers:
 *  1. an unguessable path segment, so random POSTs get a 404;
 *  2. the payload is never trusted. The transaction is re-read from Mayar's API with
 *     our key, and access is granted only if Mayar says it is paid in full.
 *
 * 2xx means done (also for events we ignore); 5xx asks Mayar to retry.
 */
export const webhook = new Hono<AppBindings>().post('/:secret', async (c) => {
  if (
    !c.env.MAYAR_WEBHOOK_PATH_SECRET ||
    !(await safeEqual(c.req.param('secret'), c.env.MAYAR_WEBHOOK_PATH_SECRET))
  ) {
    return c.notFound()
  }

  const parsed = webhookPayload.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ ok: false, reason: 'bad_payload' }, 400)
  const { event, data } = parsed.data
  const transactionId = data.transactionId ?? data.id
  const db = getDb(c.env.DB)
  const eventId = `${event}:${transactionId}`

  if (event !== 'payment.received') {
    await logEvent(db, eventId, event, transactionId, 'ignored')
    return c.json({ ok: true, ignored: event })
  }

  // Already paid means a duplicate delivery: answer without spending a Mayar API call.
  let [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.mayarTransactionId, transactionId))
    .limit(1)
  if (order?.status === 'paid') return c.json({ ok: true, duplicate: true })

  let tx: Awaited<ReturnType<typeof getTransaction>>
  try {
    tx = await getTransaction(c.env, transactionId)
  } catch (err) {
    if (err instanceof MayarError && err.statusCode === 404) {
      await logEvent(db, eventId, event, transactionId, 'rejected')
      return c.json({ ok: false, reason: 'unknown_transaction' })
    }
    console.error('mayar transaction lookup failed', String(err))
    return c.json({ ok: false, reason: 'lookup_failed' }, 500)
  }

  // Fallback match: the orderId that checkout put in the invoice's extraData.
  const extraOrderId =
    typeof tx.extraData?.orderId === 'string' ? tx.extraData.orderId : null
  if (!order && extraOrderId) {
    ;[order] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, extraOrderId))
      .limit(1)
  }

  if (!order) {
    // A sale made outside this app, such as a Mayar product page. Kept for review.
    await logEvent(db, eventId, event, transactionId, 'unmatched')
    return c.json({ ok: true, matched: false })
  }
  if (order.status === 'paid') return c.json({ ok: true, duplicate: true })

  const paid = tx.status.toLowerCase() === 'paid'
  const amountOk = tx.amount >= order.amountIdr
  const orderOk = extraOrderId === null || extraOrderId === order.id
  if (!paid || !amountOk || !orderOk) {
    console.warn('mayar webhook rejected', {
      transactionId,
      paid,
      amountOk,
      orderOk,
    })
    await logEvent(db, eventId, event, transactionId, 'rejected')
    return c.json({ ok: false, reason: 'not_paid' })
  }

  // Grant atomically: order paid, entitlement and event log in one D1 batch.
  // A late payment on an expired invoice still counts: the buyer paid.
  await db.batch([
    db
      .update(orders)
      .set({
        status: 'paid',
        paidAt: new Date(),
        mayarTransactionId: transactionId,
      })
      .where(eq(orders.id, order.id)),
    db
      .insert(purchases)
      .values({
        id: crypto.randomUUID(),
        userId: order.userId,
        productId: order.productId,
        orderId: order.id,
      })
      .onConflictDoNothing(),
    db
      .insert(webhookEvents)
      .values({ id: eventId, event, transactionId, outcome: 'granted' })
      .onConflictDoUpdate({
        target: webhookEvents.id,
        set: { outcome: 'granted' },
      }),
  ])

  return c.json({ ok: true, granted: true })
})

function logEvent(
  db: Db,
  id: string,
  event: string,
  transactionId: string,
  outcome: string,
) {
  return db
    .insert(webhookEvents)
    .values({ id, event, transactionId, outcome })
    .onConflictDoNothing()
}
