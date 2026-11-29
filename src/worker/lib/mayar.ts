import { z } from 'zod'

/**
 * Thin Mayar Headless API V2 client (docs.mayar.id/api-reference-v2).
 * Sandbox base: https://api.mayar.io/hl/v2, production: https://api.mayar.id/hl/v2.
 * V2 can answer HTTP 200 with a non-200 `statusCode` in the body, so the body is
 * always checked. Rate limit: 50 requests a minute per API key.
 */

const envelope = <T extends z.ZodType>(data: T) =>
  z.object({
    statusCode: z.number(),
    messages: z.string().optional(),
    message: z.string().optional(),
    data: data.optional(),
  })

const invoiceCreated = z.object({
  id: z.string(),
  transactionId: z.string(),
  link: z.url(),
  expiredAt: z.number().optional(),
})

const transactionDetail = z.object({
  id: z.string(),
  amount: z.number(),
  status: z.string(), // "paid" | "unpaid" | "created" | "expired"
  extraData: z.record(z.string(), z.unknown()).nullable().optional(),
})
export type MayarTransaction = z.infer<typeof transactionDetail>

export class MayarError extends Error {
  readonly statusCode: number

  constructor(message: string, statusCode: number) {
    super(message)
    this.statusCode = statusCode
    this.name = 'MayarError'
  }
}

const TIMEOUT_MS = 10_000

async function call<T extends z.ZodType>(
  env: Env,
  path: string,
  schema: T,
  init?: RequestInit,
): Promise<z.infer<T>> {
  let res: Response
  try {
    res = await fetch(`${env.MAYAR_API_BASE}${path}`, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${env.MAYAR_API_KEY}`,
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    })
  } catch (err) {
    throw new MayarError(`Mayar unreachable: ${String(err)}`, 0)
  }
  const json = await res.json().catch(() => null)
  const parsed = envelope(schema).safeParse(json)
  if (!parsed.success) {
    throw new MayarError(
      `Unexpected Mayar response (${res.status})`,
      res.status,
    )
  }
  const body = parsed.data
  if (body.statusCode !== 200 || body.data === undefined) {
    throw new MayarError(
      body.messages ?? body.message ?? 'Mayar error',
      body.statusCode,
    )
  }
  return body.data as z.infer<T>
}

export function createInvoice(
  env: Env,
  input: {
    orderId: string
    customer: { name: string; email: string; mobile: string }
    itemDescription: string
    amountIdr: number
    expiresAt: Date
    redirectUrl: string
  },
) {
  return call(env, '/invoices/create', invoiceCreated, {
    method: 'POST',
    body: JSON.stringify({
      name: input.customer.name,
      email: input.customer.email,
      mobile: input.customer.mobile,
      description: `promptGampang order ${input.orderId}`,
      redirectUrl: input.redirectUrl,
      expiredAt: input.expiresAt.toISOString(),
      items: [
        {
          quantity: 1,
          rate: input.amountIdr,
          description: input.itemDescription,
        },
      ],
      extraData: { orderId: input.orderId },
    }),
  })
}

/** Source of truth for whether a webhook's transaction is really paid. */
export function getTransaction(env: Env, transactionId: string) {
  return call(
    env,
    `/transactions/${encodeURIComponent(transactionId)}`,
    transactionDetail,
  )
}

// Only the fields we use are required; everything else passes through. Mayar does
// not document a signature header, so the payload is a hint, re-checked with
// getTransaction() before anything is granted.
export const webhookPayload = z.object({
  event: z.string(),
  data: z.looseObject({
    id: z.string().min(1),
    transactionId: z.string().min(1).optional(),
  }),
})
