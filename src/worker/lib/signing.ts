/**
 * Short-lived signed download tokens, verified by this Worker, which then streams
 * the object from R2 through the binding. Chosen over R2 presigned URLs because
 * there are no S3 keys to manage, links work on our own domain, and every download
 * passes through code that can log, re-check ownership and rate-limit it.
 *
 * Token format: base64url(json payload) + "." + base64url(HMAC-SHA256(payload)).
 */

export type DownloadClaims = {
  fileId: string
  userId: string
  exp: number // unix seconds
}

const enc = new TextEncoder()

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ''
  for (const b of arr) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4))
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad)
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

function hmacKey(secret: string) {
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
}

export async function signDownload(
  secret: string,
  claims: DownloadClaims,
): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify(claims)))
  const sig = await crypto.subtle.sign(
    'HMAC',
    await hmacKey(secret),
    enc.encode(payload),
  )
  return `${payload}.${b64url(sig)}`
}

export async function verifyDownload(
  secret: string,
  token: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<DownloadClaims | null> {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [payload, sig] = parts as [string, string]
  let sigBytes: Uint8Array<ArrayBuffer>
  try {
    sigBytes = fromB64url(sig)
  } catch {
    return null
  }
  // subtle.verify compares in constant time.
  const ok = await crypto.subtle.verify(
    'HMAC',
    await hmacKey(secret),
    sigBytes,
    enc.encode(payload),
  )
  if (!ok) return null
  try {
    const claims = JSON.parse(
      new TextDecoder().decode(fromB64url(payload)),
    ) as Partial<DownloadClaims>
    if (
      typeof claims.fileId !== 'string' ||
      typeof claims.userId !== 'string' ||
      typeof claims.exp !== 'number' ||
      claims.exp < nowSeconds
    ) {
      return null
    }
    return claims as DownloadClaims
  } catch {
    return null
  }
}

/** Constant-time string comparison, for the webhook path secret. */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ])
  const x = new Uint8Array(ha)
  const y = new Uint8Array(hb)
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}
