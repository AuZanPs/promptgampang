import { describe, expect, it } from 'vitest'
import { call, product } from './helpers'

describe('catalog', () => {
  it('lists published products without the paid prompt', async () => {
    const id = await product({ title: 'Unique Listing Prompt' })
    await product({ status: 'draft', title: 'Hidden Draft' })
    const res = await call('/api/products?q=Unique%20Listing')
    expect(res.status).toBe(200)
    const body = (await res.json()) as { products: Record<string, unknown>[] }
    expect(body.products.map((p) => p.id)).toEqual([id])
    expect(JSON.stringify(body)).not.toContain('SECRET PROMPT BODY')
  })

  it('treats search wildcards literally and rejects unknown categories', async () => {
    const res = await call('/api/products?q=%25')
    const body = (await res.json()) as { products: unknown[] }
    expect(body.products).toEqual([])
    expect((await call('/api/products?category=gambling')).status).toBe(400)
  })

  it('shows a product page with its preview but not its body', async () => {
    const id = await product()
    const res = await call(`/api/products/${id}`)
    expect(res.status).toBe(200)
    const text = await res.text()
    expect(text).toContain('Study the three captions')
    expect(text).not.toContain('SECRET PROMPT BODY')
    expect((await call('/api/products/missing-slug')).status).toBe(404)
  })
})
