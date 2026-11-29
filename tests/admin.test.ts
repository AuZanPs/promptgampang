import { describe, expect, it } from 'vitest'
import { call, signedInUser } from './helpers'

const draft = {
  slug: 'admin-made-prompt',
  kind: 'prompt',
  category: 'writing',
  title: 'Admin Made Prompt',
  summary: 'A prompt created from the admin panel.',
  priceIdr: 20000,
}

describe('admin', () => {
  it('is closed to buyers', async () => {
    const buyer = await signedInUser()
    const res = await call('/api/admin/products', {
      headers: { cookie: buyer.cookie },
    })
    expect(res.status).toBe(403)
  })

  it('creates a draft and refuses to publish a prompt without its text', async () => {
    const owner = await signedInUser('owner@shop.test')
    const created = await call('/api/admin/products', {
      method: 'POST',
      headers: { cookie: owner.cookie },
      body: draft,
    })
    expect(created.status).toBe(201)
    const { id } = (await created.json()) as { id: string }

    const publish = await call(`/api/admin/products/${id}`, {
      method: 'PUT',
      headers: { cookie: owner.cookie },
      body: { ...draft, status: 'published' },
    })
    expect(publish.status).toBe(422)

    const ok = await call(`/api/admin/products/${id}`, {
      method: 'PUT',
      headers: { cookie: owner.cookie },
      body: {
        ...draft,
        status: 'published',
        promptBody: 'Write a story about...',
      },
    })
    expect(ok.status).toBe(200)

    const dupe = await call('/api/admin/products', {
      method: 'POST',
      headers: { cookie: owner.cookie },
      body: draft,
    })
    expect(dupe.status).toBe(409)
  })
})
