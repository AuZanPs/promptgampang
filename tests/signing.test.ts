import { describe, expect, it } from 'vitest'
import {
  safeEqual,
  signDownload,
  verifyDownload,
} from '../src/worker/lib/signing'

const SECRET = 'download-secret'

describe('download tokens', () => {
  it('round-trips valid claims', async () => {
    const claims = { fileId: 'f1', userId: 'u1', exp: 2_000_000_000 }
    const token = await signDownload(SECRET, claims)
    expect(await verifyDownload(SECRET, token, 1_000)).toEqual(claims)
  })

  it('rejects expired, tampered and wrong-key tokens', async () => {
    const token = await signDownload(SECRET, {
      fileId: 'f1',
      userId: 'u1',
      exp: 100,
    })
    expect(await verifyDownload(SECRET, token, 101)).toBeNull()

    const fresh = await signDownload(SECRET, {
      fileId: 'f1',
      userId: 'u1',
      exp: 2_000_000_000,
    })
    const [payload, sig] = fresh.split('.') as [string, string]
    const forged = btoa(
      JSON.stringify({ fileId: 'f2', userId: 'u1', exp: 2_000_000_000 }),
    ).replace(/=+$/, '')
    expect(await verifyDownload(SECRET, `${forged}.${sig}`)).toBeNull()
    expect(await verifyDownload('other-secret', fresh)).toBeNull()
    expect(await verifyDownload(SECRET, `${payload}`)).toBeNull()
    expect(await verifyDownload(SECRET, `${payload}.${sig}.extra`)).toBeNull()
    expect(await verifyDownload(SECRET, 'not a token')).toBeNull()
  })

  it('compares secrets safely', async () => {
    expect(await safeEqual('abc', 'abc')).toBe(true)
    expect(await safeEqual('abc', 'abd')).toBe(false)
    expect(await safeEqual('abc', 'abcd')).toBe(false)
  })
})
