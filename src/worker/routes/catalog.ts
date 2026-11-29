import { and, desc, eq, like, or, type SQL } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { getDb } from '../db/client'
import { CATEGORIES, productFiles, products } from '../db/schema'
import type { AppBindings } from '../env'

// Public fields only. promptBody is never selected here.
export const publicProductFields = {
  id: products.id,
  slug: products.slug,
  kind: products.kind,
  category: products.category,
  title: products.title,
  summary: products.summary,
  priceIdr: products.priceIdr,
  createdAt: products.createdAt,
}

const listQuery = z.object({
  category: z.enum(CATEGORIES).optional(),
  q: z.string().trim().max(80).optional(),
})

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (ch) => `\\${ch}`)

export const catalog = new Hono<AppBindings>()
  .get('/', async (c) => {
    const parsed = listQuery.safeParse(c.req.query())
    if (!parsed.success) return c.json({ error: 'bad_request' }, 400)
    const { category, q } = parsed.data

    const filters: SQL[] = [eq(products.status, 'published')]
    if (category) filters.push(eq(products.category, category))
    if (q) {
      const pattern = `%${escapeLike(q)}%`
      const match = or(
        like(products.title, pattern),
        like(products.summary, pattern),
      )
      if (match) filters.push(match)
    }

    const rows = await getDb(c.env.DB)
      .select(publicProductFields)
      .from(products)
      .where(and(...filters))
      .orderBy(desc(products.createdAt))
      .limit(200)
    c.header('Cache-Control', 'public, max-age=60')
    return c.json({ products: rows })
  })
  .get('/:slug', async (c) => {
    const db = getDb(c.env.DB)
    const [row] = await db
      .select({
        ...publicProductFields,
        description: products.description,
        previewText: products.previewText,
      })
      .from(products)
      .where(
        and(
          eq(products.slug, c.req.param('slug')),
          eq(products.status, 'published'),
        ),
      )
      .limit(1)
    if (!row) return c.json({ error: 'not_found' }, 404)

    const files = await db
      .select({
        fileName: productFiles.fileName,
        sizeBytes: productFiles.sizeBytes,
      })
      .from(productFiles)
      .where(eq(productFiles.productId, row.id))
    c.header('Cache-Control', 'public, max-age=60')
    return c.json({ ...row, files })
  })
