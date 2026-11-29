import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { purchases } from '../src/worker/db/schema'
import { call, db, grant, packFile, product, signedInUser } from './helpers'

describe('library and downloads', () => {
  it('reveals a prompt only to its owner', async () => {
    const buyer = await signedInUser()
    const other = await signedInUser()
    const productId = await product()
    await grant(buyer.id, productId)
    const mine = await call('/api/library', {
      headers: { cookie: buyer.cookie },
    })
    expect(await mine.text()).toContain('SECRET PROMPT BODY')
    const theirs = await call('/api/library', {
      headers: { cookie: other.cookie },
    })
    expect(await theirs.text()).not.toContain('SECRET PROMPT BODY')
  })

  it('signs a download link and stops it when access is removed', async () => {
    const buyer = await signedInUser()
    const productId = await product({ kind: 'pack', promptBody: null })
    const fileId = await packFile(productId)
    await grant(buyer.id, productId)

    const stranger = await signedInUser()
    const denied = await call(`/api/library/files/${fileId}/link`, {
      method: 'POST',
      headers: { cookie: stranger.cookie },
    })
    expect(denied.status).toBe(403)

    const link = await call(`/api/library/files/${fileId}/link`, {
      method: 'POST',
      headers: { cookie: buyer.cookie },
    })
    expect(link.status).toBe(200)
    const { url } = (await link.json()) as { url: string }
    const path = new URL(url).pathname
    const file = await call(path)
    expect(file.status).toBe(200)
    expect(file.headers.get('content-disposition')).toContain('pack.zip')
    expect(await file.text()).toBe('PK-fake-zip')

    await db().delete(purchases).where(eq(purchases.userId, buyer.id))
    expect((await call(path)).status).toBe(403)
  })
})
