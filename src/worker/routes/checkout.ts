import { and, eq, gt } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { getDb } from '../db/client'
import { orders, products, purchases } from '../db/schema'
import type { AppBindings } from '../env'
import { createInvoice, MayarError } from '../lib/mayar'
import { currentUser, requireUser } from '../middleware'

const ORDER_TTL_MS = 60 * 60 * 1000 // an invoice stays payable for one hour

// Mayar's invoice API requires a mobile number for the customer.
export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .pipe(
    z.string().regex(/^(\+62|62|0)8\d{7,12}$/, 'an Indonesian mobile number'),
  )

const body = z.object({
  productId: z.string().min(1).max(64),
  phone: phoneSchema,
})

export const checkout = new Hono<AppBindings>().post(
  '/',
  requireUser,
  async (c) => {
    const parsed = body.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) {
      return c.json(
        { error: 'invalid', issues: z.flattenError(parsed.error).fieldErrors },
        422,
      )
    }
    const { productId, phone } = parsed.data
    const user = currentUser(c)
    const db = getDb(c.env.DB)

    const [product] = await db
      .select({
        id: products.id,
        slug: products.slug,
        title: products.title,
        priceIdr: products.priceIdr,
      })
      .from(products)
      .where(and(eq(products.id, productId), eq(products.status, 'published')))
      .limit(1)
    if (!product) return c.json({ error: 'not_found' }, 404)

    const [owned] = await db
      .select({ id: purchases.id })
      .from(purchases)
      .where(
        and(eq(purchases.userId, user.id), eq(purchases.productId, productId)),
      )
      .limit(1)
    if (owned) return c.json({ error: 'already_owned' }, 409)

    // Reuse an open invoice rather than creating a duplicate when the buyer clicks twice.
    const [open] = await db
      .select({ id: orders.id, checkoutUrl: orders.checkoutUrl })
      .from(orders)
      .where(
        and(
          eq(orders.userId, user.id),
          eq(orders.productId, productId),
          eq(orders.status, 'pending'),
          eq(orders.amountIdr, product.priceIdr),
          gt(orders.expiresAt, new Date(Date.now() + 5 * 60 * 1000)),
        ),
      )
      .limit(1)
    if (open?.checkoutUrl) {
      return c.json({ orderId: open.id, checkoutUrl: open.checkoutUrl })
    }

    const orderId = crypto.randomUUID()
    const expiresAt = new Date(Date.now() + ORDER_TTL_MS)
    await db.insert(orders).values({
      id: orderId,
      userId: user.id,
      productId,
      amountIdr: product.priceIdr,
      expiresAt,
    })

    try {
      const invoice = await createInvoice(c.env, {
        orderId,
        customer: {
          name: user.name || user.email.split('@')[0] || 'Customer',
          email: user.email,
          mobile: phone,
        },
        itemDescription: product.title,
        amountIdr: product.priceIdr,
        expiresAt,
        redirectUrl: `${c.env.APP_URL}/library?order=${orderId}`,
      })
      await db
        .update(orders)
        .set({
          mayarInvoiceId: invoice.id,
          mayarTransactionId: invoice.transactionId,
          checkoutUrl: invoice.link,
        })
        .where(eq(orders.id, orderId))
      return c.json({ orderId, checkoutUrl: invoice.link })
    } catch (err) {
      await db
        .update(orders)
        .set({ status: 'failed' })
        .where(eq(orders.id, orderId))
      const status = err instanceof MayarError ? err.statusCode : 0
      console.error('mayar invoice create failed', status, String(err))
      return c.json({ error: 'payment_provider_unavailable' }, 502)
    }
  },
)

/** Lets the storefront poll one order after Mayar redirects back. */
export const orderStatus = new Hono<AppBindings>().get(
  '/:orderId',
  requireUser,
  async (c) => {
    const user = currentUser(c)
    const [order] = await getDb(c.env.DB)
      .select({
        id: orders.id,
        status: orders.status,
        productId: orders.productId,
        amountIdr: orders.amountIdr,
      })
      .from(orders)
      .where(
        and(eq(orders.id, c.req.param('orderId')), eq(orders.userId, user.id)),
      )
      .limit(1)
    if (!order) return c.json({ error: 'not_found' }, 404)
    c.header('Cache-Control', 'private, no-store')
    return c.json(order)
  },
)
