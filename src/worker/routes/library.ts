import { and, count, desc, eq, gt, inArray } from 'drizzle-orm'
import { Hono } from 'hono'
import { getDb } from '../db/client'
import { downloadEvents, productFiles, products, purchases } from '../db/schema'
import type { AppBindings } from '../env'
import { signDownload, verifyDownload } from '../lib/signing'
import { currentUser, requireUser } from '../middleware'

const MAX_DOWNLOADS_PER_HOUR = 30

/** The signed-in user's purchases, with prompt text and downloadable files. */
export const library = new Hono<AppBindings>()
  .use(requireUser)
  .get('/', async (c) => {
    const user = currentUser(c)
    const db = getDb(c.env.DB)

    const owned = await db
      .select({
        productId: products.id,
        slug: products.slug,
        kind: products.kind,
        category: products.category,
        title: products.title,
        promptBody: products.promptBody,
        grantedAt: purchases.grantedAt,
      })
      .from(purchases)
      .innerJoin(products, eq(products.id, purchases.productId))
      .where(eq(purchases.userId, user.id))
      .orderBy(desc(purchases.grantedAt))

    const ids = owned.map((o) => o.productId)
    const files = ids.length
      ? await db
          .select({
            id: productFiles.id,
            productId: productFiles.productId,
            fileName: productFiles.fileName,
            sizeBytes: productFiles.sizeBytes,
          })
          .from(productFiles)
          .where(inArray(productFiles.productId, ids))
      : []

    c.header('Cache-Control', 'private, no-store')
    return c.json({
      items: owned.map((o) => ({
        ...o,
        files: files.filter((f) => f.productId === o.productId),
      })),
    })
  })
  // Issues a short-lived link for one file the user owns.
  .post('/files/:fileId/link', async (c) => {
    const user = currentUser(c)
    const fileId = c.req.param('fileId')
    const db = getDb(c.env.DB)

    if (!(await ownsFile(db, user.id, fileId))) {
      return c.json({ error: 'not_owned' }, 403)
    }

    const [recent] = await db
      .select({ n: count() })
      .from(downloadEvents)
      .where(
        and(
          eq(downloadEvents.userId, user.id),
          gt(downloadEvents.at, new Date(Date.now() - 60 * 60 * 1000)),
        ),
      )
    if ((recent?.n ?? 0) >= MAX_DOWNLOADS_PER_HOUR) {
      return c.json({ error: 'too_many_downloads' }, 429)
    }

    const ttl = Number(c.env.DOWNLOAD_TTL_SECONDS) || 300
    const token = await signDownload(c.env.DOWNLOAD_SIGNING_SECRET, {
      fileId,
      userId: user.id,
      exp: Math.floor(Date.now() / 1000) + ttl,
    })
    return c.json({ url: `${c.env.APP_URL}/dl/${token}`, expiresIn: ttl })
  })

async function ownsFile(
  db: ReturnType<typeof getDb>,
  userId: string,
  fileId: string,
) {
  const [row] = await db
    .select({ id: productFiles.id })
    .from(productFiles)
    .innerJoin(
      purchases,
      and(
        eq(purchases.productId, productFiles.productId),
        eq(purchases.userId, userId),
      ),
    )
    .where(eq(productFiles.id, fileId))
    .limit(1)
  return !!row
}

/** GET /dl/:token: no cookie needed, so it works from a plain link on any device. */
export const download = new Hono<AppBindings>().get('/:token', async (c) => {
  const claims = await verifyDownload(
    c.env.DOWNLOAD_SIGNING_SECRET,
    c.req.param('token'),
  )
  if (!claims) return c.text('This download link has expired.', 403)

  const db = getDb(c.env.DB)
  // Re-check ownership, so a refunded purchase stops downloading at once.
  if (!(await ownsFile(db, claims.userId, claims.fileId))) {
    return c.text('This download link is no longer valid.', 403)
  }
  const [file] = await db
    .select({ r2Key: productFiles.r2Key, fileName: productFiles.fileName })
    .from(productFiles)
    .where(eq(productFiles.id, claims.fileId))
    .limit(1)
  if (!file) return c.text('Not found', 404)

  const object = await c.env.FILES.get(file.r2Key)
  if (!object) return c.text('Not found', 404)

  c.executionCtx.waitUntil(
    db
      .insert(downloadEvents)
      .values({ userId: claims.userId, fileId: claims.fileId })
      .then(() => {}),
  )

  const headers = new Headers()
  object.writeHttpMetadata(headers)
  headers.set('Content-Type', headers.get('Content-Type') ?? 'application/zip')
  headers.set(
    'Content-Disposition',
    `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
  )
  headers.set('Content-Length', String(object.size))
  headers.set('Cache-Control', 'private, no-store')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('ETag', object.httpEtag)
  return new Response(object.body, { headers })
})
