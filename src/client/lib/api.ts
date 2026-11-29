import { z } from 'zod'

/* Shapes returned by the Worker API. Parsed at the edge of the app so the
 * rest of the code can trust them. Unknown fields are stripped. */

export const CATEGORY_IDS = [
  'marketing',
  'writing',
  'business',
  'design',
  'coding',
  'education',
] as const
export const PRODUCT_KINDS = ['prompt', 'pack'] as const
export const PRODUCT_STATUSES = ['draft', 'published', 'archived'] as const
export const ORDER_STATUSES = ['pending', 'paid', 'expired', 'failed'] as const

const category = z.enum(CATEGORY_IDS)
const kind = z.enum(PRODUCT_KINDS)
const productStatus = z.enum(PRODUCT_STATUSES)
const orderStatus = z.enum(ORDER_STATUSES)
const date = z.union([z.string(), z.number()]).transform((v) => new Date(v))
const count = z.coerce.number()

const sessionUser = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullable().catch(''),
  isAdmin: z.boolean().catch(false),
})
const meResponse = z.object({ user: sessionUser.nullable() })

const productSummary = z.object({
  id: z.string(),
  slug: z.string(),
  kind,
  category,
  title: z.string(),
  summary: z.string(),
  priceIdr: z.number(),
  createdAt: date,
})
const productList = z.object({ products: z.array(productSummary) })

const productDetail = productSummary.extend({
  description: z.string(),
  previewText: z.string(),
  files: z.array(z.object({ fileName: z.string(), sizeBytes: z.number() })),
})

const checkoutResponse = z.object({
  orderId: z.string(),
  checkoutUrl: z.string(),
})

const order = z.object({
  id: z.string(),
  status: orderStatus,
  productId: z.string(),
  amountIdr: z.number(),
})

const ownedFile = z.object({
  id: z.string(),
  fileName: z.string(),
  sizeBytes: z.number(),
})
const libraryItem = z.object({
  productId: z.string(),
  slug: z.string(),
  kind,
  category,
  title: z.string(),
  promptBody: z.string().nullable(),
  grantedAt: date,
  files: z.array(ownedFile),
})
const libraryResponse = z.object({ items: z.array(libraryItem) })

const fileLink = z.object({ url: z.string(), expiresIn: z.number() })

const adminStats = z.object({
  revenueIdr: count,
  paidOrders: count,
  users: count,
  publishedProducts: count,
  recentOrders: z.array(
    z.object({
      id: z.string(),
      status: orderStatus,
      amountIdr: z.number(),
      createdAt: date,
      paidAt: date.nullable(),
      product: z.string(),
      email: z.string(),
    }),
  ),
})

const adminFile = z.object({
  id: z.string(),
  fileName: z.string(),
  sizeBytes: z.number(),
  createdAt: date.optional(),
})
const adminProduct = z.object({
  id: z.string(),
  slug: z.string(),
  kind,
  category,
  title: z.string(),
  summary: z.string(),
  description: z.string(),
  previewText: z.string(),
  promptBody: z.string().nullable(),
  priceIdr: z.number(),
  status: productStatus,
  updatedAt: date,
  sales: count,
  files: z.array(adminFile),
})
const adminProducts = z.object({ products: z.array(adminProduct) })
const idResponse = z.object({ id: z.string() })

export type Category = (typeof CATEGORY_IDS)[number]
export type ProductKind = (typeof PRODUCT_KINDS)[number]
export type ProductStatus = (typeof PRODUCT_STATUSES)[number]
export type OrderStatus = (typeof ORDER_STATUSES)[number]
export type SessionUser = z.infer<typeof sessionUser>
export type ProductSummary = z.infer<typeof productSummary>
export type ProductDetail = z.infer<typeof productDetail>
export type Order = z.infer<typeof order>
export type LibraryItem = z.infer<typeof libraryItem>
export type OwnedFile = z.infer<typeof ownedFile>
export type AdminStats = z.infer<typeof adminStats>
export type AdminProduct = z.infer<typeof adminProduct>
export type AdminFile = z.infer<typeof adminFile>

export type ProductInput = {
  slug: string
  kind: ProductKind
  category: Category
  title: string
  summary: string
  description: string
  previewText: string
  promptBody: string | null
  priceIdr: number
  status: ProductStatus
}

/* Errors */

export type FieldIssues = Record<string, string[]>

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly issues: FieldIssues

  constructor(status: number, code: string, issues: FieldIssues = {}) {
    super(code)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.issues = issues
  }
}

const errorBody = z.object({
  error: z.string(),
  issues: z
    .record(z.string(), z.array(z.string()).optional())
    .optional()
    .catch(undefined),
})

function toApiError(status: number, body: unknown): ApiError {
  const parsed = errorBody.safeParse(body)
  if (!parsed.success) return new ApiError(status, `http_${status}`)
  const issues: FieldIssues = {}
  for (const [field, messages] of Object.entries(parsed.data.issues ?? {})) {
    if (messages?.length) issues[field] = messages
  }
  return new ApiError(status, parsed.data.error, issues)
}

export function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError'
}

const MESSAGES: Record<string, string> = {
  network_error:
    'We could not reach the shop. Check your connection and try again.',
  bad_response: 'The shop sent back something unexpected. Please try again.',
  bad_request: 'That request was not quite right. Please try again.',
  unauthorized: 'Please sign in to continue.',
  forbidden: 'Your account does not have access to this.',
  not_found: 'We could not find that.',
  already_owned: 'You already own this. It is waiting in your library.',
  payment_provider_unavailable:
    'Our payment provider is not responding right now. Please try again in a minute.',
  too_many_downloads:
    'You have reached the download limit for this hour. Please try again a little later.',
  not_owned: 'This file is not in your library.',
  slug_taken: 'Another product already uses this URL slug.',
  too_large: 'That file is over the 100 MB limit.',
  bad_file_name:
    'File names can use letters, numbers, spaces, dots and hyphens, and must end in .zip.',
  length_required: 'The upload was empty. Choose the file again.',
  empty: 'The upload was empty. Choose the file again.',
  not_a_pack: 'Only packs can have zip files.',
  invalid: 'Some fields need attention.',
  internal_error: 'Something went wrong on our side. Please try again.',
}

/** A sentence to show a person for any thrown value. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const known = MESSAGES[err.code]
    if (known) return known
    if (err.status === 429) return 'Too many attempts. Please wait a moment.'
    if (err.status >= 500) return MESSAGES.internal_error ?? 'Server error.'
    return 'Something went wrong. Please try again.'
  }
  return 'Something went wrong. Please try again.'
}

/* Transport */

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  json?: unknown
  signal?: AbortSignal
}

async function request<S extends z.ZodType>(
  path: string,
  schema: S,
  { method = 'GET', json, signal }: RequestOptions = {},
): Promise<z.infer<S>> {
  const headers = new Headers({ Accept: 'application/json' })
  let body: string | undefined
  if (json !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(json)
  }

  let res: Response
  try {
    res = await fetch(path, {
      method,
      headers,
      body,
      signal,
      credentials: 'same-origin',
    })
  } catch (err) {
    if (isAbortError(err)) throw err
    throw new ApiError(0, 'network_error')
  }

  const data: unknown = await res.json().catch(() => null)
  if (!res.ok) throw toApiError(res.status, data)

  const parsed = schema.safeParse(data)
  if (!parsed.success) throw new ApiError(res.status, 'bad_response')
  return parsed.data
}

const q = (params: Record<string, string | undefined>) => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value)
  }
  const s = search.toString()
  return s ? `?${s}` : ''
}

const seg = encodeURIComponent

export const api = {
  me: (signal?: AbortSignal) =>
    request('/api/me', meResponse, { signal }).then((r) => r.user),

  products: (
    params: { category?: Category; q?: string },
    signal?: AbortSignal,
  ) =>
    request(`/api/products${q(params)}`, productList, { signal }).then(
      (r) => r.products,
    ),

  product: (slug: string, signal?: AbortSignal) =>
    request(`/api/products/${seg(slug)}`, productDetail, { signal }),

  checkout: (productId: string, phone: string) =>
    request('/api/checkout', checkoutResponse, {
      method: 'POST',
      json: { productId, phone },
    }),

  order: (orderId: string, signal?: AbortSignal) =>
    request(`/api/orders/${seg(orderId)}`, order, { signal }),

  library: (signal?: AbortSignal) =>
    request('/api/library', libraryResponse, { signal }).then((r) => r.items),

  fileLink: (fileId: string) =>
    request(`/api/library/files/${seg(fileId)}/link`, fileLink, {
      method: 'POST',
      json: {},
    }),

  admin: {
    stats: (signal?: AbortSignal) =>
      request('/api/admin/stats', adminStats, { signal }),

    products: (signal?: AbortSignal) =>
      request('/api/admin/products', adminProducts, { signal }).then(
        (r) => r.products,
      ),

    createProduct: (input: ProductInput) =>
      request('/api/admin/products', idResponse, {
        method: 'POST',
        json: input,
      }),

    updateProduct: (id: string, input: ProductInput) =>
      request(`/api/admin/products/${seg(id)}`, idResponse, {
        method: 'PUT',
        json: input,
      }),

    deleteFile: (fileId: string) =>
      request(`/api/admin/files/${seg(fileId)}`, z.object({}), {
        method: 'DELETE',
      }),

    /**
     * Streams a zip to the product as the raw request body. XMLHttpRequest
     * rather than fetch, because only XHR reports upload progress.
     */
    uploadFile: (
      productId: string,
      file: File,
      onProgress: (fraction: number) => void,
      signal?: AbortSignal,
    ) =>
      new Promise<{ id: string }>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open(
          'PUT',
          `/api/admin/products/${seg(productId)}/files?name=${seg(file.name)}`,
        )
        xhr.setRequestHeader('Content-Type', 'application/zip')
        xhr.setRequestHeader('Accept', 'application/json')
        xhr.responseType = 'json'
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            onProgress(event.loaded / event.total)
          }
        }
        xhr.onload = () => {
          const body: unknown = xhr.response
          if (xhr.status >= 200 && xhr.status < 300) {
            const parsed = idResponse.safeParse(body)
            if (parsed.success) resolve(parsed.data)
            else reject(new ApiError(xhr.status, 'bad_response'))
            return
          }
          reject(toApiError(xhr.status, body))
        }
        xhr.onerror = () => reject(new ApiError(0, 'network_error'))
        xhr.onabort = () =>
          reject(new DOMException('Upload cancelled', 'AbortError'))
        if (signal) {
          if (signal.aborted) {
            reject(new DOMException('Upload cancelled', 'AbortError'))
            return
          }
          signal.addEventListener('abort', () => xhr.abort(), { once: true })
        }
        xhr.send(file)
      }),
  },
}
