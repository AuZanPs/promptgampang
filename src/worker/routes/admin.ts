import { count, desc, eq, sql, sum } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { getDb } from '../db/client'
import {
  CATEGORIES,
  orders,
  PRODUCT_KINDS,
  PRODUCT_STATUSES,
  productFiles,
  products,
  purchases,
  user,
} from '../db/schema'
import type { AppBindings } from '../env'
import { requireAdmin } from '../middleware'

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024 // 100 MB per pack

const productInput = z.object({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'lowercase words joined by hyphens'),
  kind: z.enum(PRODUCT_KINDS),
  category: z.enum(CATEGORIES),
  title: z.string().trim().min(3).max(120),
  summary: z.string().trim().min(10).max(240),
  description: z.string().trim().max(5000).default(''),
  previewText: z.string().trim().max(600).default(''),
  promptBody: z.string().trim().max(20_000).nullable().default(null),
  priceIdr: z.number().int().min(1000).max(10_000_000),
  status: z.enum(PRODUCT_STATUSES).default('draft'),
})

const fileName = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[\w.\- ]+\.zip$/i, 'a .zip file name')

export const admin = new Hono<AppBindings>()
  .use(requireAdmin)
  .get('/stats', async (c) => {
    const db = getDb(c.env.DB)
    const [revenue, buyers, published, recent] = await Promise.all([
      db
        .select({ total: sum(orders.amountIdr), n: count() })
        .from(orders)
        .where(eq(orders.status, 'paid')),
      db.select({ n: count() }).from(user),
      db
        .select({ n: count() })
        .from(products)
        .where(eq(products.status, 'published')),
      db
        .select({
          id: orders.id,
          status: orders.status,
          amountIdr: orders.amountIdr,
          createdAt: orders.createdAt,
          paidAt: orders.paidAt,
          product: products.title,
          email: user.email,
        })
        .from(orders)
        .innerJoin(products, eq(products.id, orders.productId))
        .innerJoin(user, eq(user.id, orders.userId))
        .orderBy(desc(orders.createdAt))
        .limit(25),
    ])
    c.header('Cache-Control', 'private, no-store')
    return c.json({
      revenueIdr: Number(revenue[0]?.total ?? 0),
      paidOrders: revenue[0]?.n ?? 0,
      users: buyers[0]?.n ?? 0,
      publishedProducts: published[0]?.n ?? 0,
      recentOrders: recent,
    })
  })
  .get('/products', async (c) => {
    const db = getDb(c.env.DB)
    const rows = await db
      .select({
        id: products.id,
        slug: products.slug,
        kind: products.kind,
        category: products.category,
        title: products.title,
        summary: products.summary,
        description: products.description,
        previewText: products.previewText,
        promptBody: products.promptBody,
        priceIdr: products.priceIdr,
        status: products.status,
        updatedAt: products.updatedAt,
        sales: sql<number>`(select count(*) from ${purchases} where ${purchases.productId} = ${products.id})`,
      })
      .from(products)
      .orderBy(desc(products.updatedAt))
    const files = await db.select().from(productFiles)
    c.header('Cache-Control', 'private, no-store')
    return c.json({
      products: rows.map((p) => ({
        ...p,
        files: files.filter((f) => f.productId === p.id),
      })),
    })
  })
  .post('/products', async (c) => {
    const parsed = productInput.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) {
      return c.json(
        { error: 'invalid', issues: z.flattenError(parsed.error).fieldErrors },
        422,
      )
    }
    const problem = contentProblem(parsed.data)
    if (problem) return c.json({ error: 'invalid', issues: problem }, 422)
    if (parsed.data.kind === 'pack' && parsed.data.status === 'published') {
      return c.json(
        { error: 'invalid', issues: { status: ['upload a zip first'] } },
        422,
      )
    }
    const id = crypto.randomUUID()
    try {
      await getDb(c.env.DB)
        .insert(products)
        .values({ id, ...parsed.data })
    } catch (err) {
      if (
        `${String(err)} ${String((err as { cause?: unknown }).cause)}`.includes(
          'UNIQUE',
        )
      ) {
        return c.json({ error: 'slug_taken' }, 409)
      }
      throw err
    }
    return c.json({ id }, 201)
  })
  .put('/products/:id', async (c) => {
    const parsed = productInput.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) {
      return c.json(
        { error: 'invalid', issues: z.flattenError(parsed.error).fieldErrors },
        422,
      )
    }
    const problem = contentProblem(parsed.data)
    if (problem) return c.json({ error: 'invalid', issues: problem }, 422)
    const db = getDb(c.env.DB)
    const id = c.req.param('id')
    if (parsed.data.status === 'published' && parsed.data.kind === 'pack') {
      const [file] = await db
        .select({ id: productFiles.id })
        .from(productFiles)
        .where(eq(productFiles.productId, id))
        .limit(1)
      if (!file) {
        return c.json(
          { error: 'invalid', issues: { status: ['upload a zip first'] } },
          422,
        )
      }
    }
    try {
      const updated = await db
        .update(products)
        .set(parsed.data)
        .where(eq(products.id, id))
        .returning({ id: products.id })
      if (!updated.length) return c.json({ error: 'not_found' }, 404)
    } catch (err) {
      if (
        `${String(err)} ${String((err as { cause?: unknown }).cause)}`.includes(
          'UNIQUE',
        )
      ) {
        return c.json({ error: 'slug_taken' }, 409)
      }
      throw err
    }
    return c.json({ id })
  })
  // Raw upload: PUT the zip as the body, with ?name=pack.zip
  .put('/products/:id/files', async (c) => {
    const id = c.req.param('id')
    const name = fileName.safeParse(c.req.query('name'))
    if (!name.success) return c.json({ error: 'bad_file_name' }, 400)
    const size = Number(c.req.header('Content-Length'))
    if (!Number.isFinite(size) || size <= 0) {
      return c.json({ error: 'length_required' }, 411)
    }
    if (size > MAX_UPLOAD_BYTES) return c.json({ error: 'too_large' }, 413)
    const body = c.req.raw.body
    if (!body) return c.json({ error: 'empty' }, 400)

    const db = getDb(c.env.DB)
    const [product] = await db
      .select({ id: products.id, kind: products.kind })
      .from(products)
      .where(eq(products.id, id))
      .limit(1)
    if (!product) return c.json({ error: 'not_found' }, 404)
    if (product.kind !== 'pack') return c.json({ error: 'not_a_pack' }, 400)

    const fileId = crypto.randomUUID()
    const r2Key = `packs/${id}/${fileId}.zip`
    await c.env.FILES.put(r2Key, body, {
      httpMetadata: { contentType: 'application/zip' },
    })
    await db.insert(productFiles).values({
      id: fileId,
      productId: id,
      r2Key,
      fileName: name.data,
      sizeBytes: size,
    })
    return c.json({ id: fileId }, 201)
  })
  .delete('/files/:fileId', async (c) => {
    const db = getDb(c.env.DB)
    const [file] = await db
      .delete(productFiles)
      .where(eq(productFiles.id, c.req.param('fileId')))
      .returning({ r2Key: productFiles.r2Key })
    if (!file) return c.json({ error: 'not_found' }, 404)
    await c.env.FILES.delete(file.r2Key)
    return c.json({ ok: true })
  })

function contentProblem(p: z.infer<typeof productInput>) {
  if (p.kind === 'prompt' && p.status === 'published' && !p.promptBody) {
    return { promptBody: ['a published prompt needs its text'] }
  }
  return null
}
