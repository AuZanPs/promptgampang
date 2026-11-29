import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

const now = sql`(unixepoch() * 1000)`
const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(now),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(now)
    .$onUpdate(() => new Date()),
}

/* Better Auth core tables. Field names match Better Auth 1.7. */

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' })
    .notNull()
    .default(false),
  image: text('image'),
  ...timestamps,
})

export const session = sqliteTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    token: text('token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (t) => [index('session_user_idx').on(t.userId)],
)

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', {
      mode: 'timestamp_ms',
    }),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', {
      mode: 'timestamp_ms',
    }),
    scope: text('scope'),
    password: text('password'),
    ...timestamps,
  },
  (t) => [index('account_user_idx').on(t.userId)],
)

export const verification = sqliteTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    ...timestamps,
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
)

// Better Auth's rate limiter keeps its counters here so limits hold across isolates.
export const rateLimit = sqliteTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: integer('last_request').notNull(),
})

/* Catalog */

export const PRODUCT_KINDS = ['prompt', 'pack'] as const
export const PRODUCT_STATUSES = ['draft', 'published', 'archived'] as const
export const CATEGORIES = [
  'marketing',
  'writing',
  'business',
  'design',
  'coding',
  'education',
] as const

export const products = sqliteTable(
  'products',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    // "prompt": text revealed after purchase. "pack": a zip delivered from R2.
    kind: text('kind', { enum: PRODUCT_KINDS }).notNull(),
    category: text('category', { enum: CATEGORIES }).notNull(),
    title: text('title').notNull(),
    summary: text('summary').notNull(), // public, shown on the listing
    description: text('description').notNull().default(''), // public, long form
    // A short public taste of the prompt so buyers know what they get.
    previewText: text('preview_text').notNull().default(''),
    // Paid content for kind = "prompt". Never returned before purchase.
    promptBody: text('prompt_body'),
    priceIdr: integer('price_idr').notNull(), // whole rupiah, no decimals
    status: text('status', { enum: PRODUCT_STATUSES })
      .notNull()
      .default('draft'),
    ...timestamps,
  },
  (t) => [
    index('products_status_idx').on(t.status, t.createdAt),
    index('products_category_idx').on(t.category),
  ],
)

export const productFiles = sqliteTable(
  'product_files',
  {
    id: text('id').primaryKey(),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    r2Key: text('r2_key').notNull().unique(),
    fileName: text('file_name').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    ...timestamps,
  },
  (t) => [index('product_files_product_idx').on(t.productId)],
)

/* Orders, entitlements, webhooks */

export const ORDER_STATUSES = ['pending', 'paid', 'expired', 'failed'] as const

export const orders = sqliteTable(
  'orders',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    productId: text('product_id')
      .notNull()
      .references(() => products.id),
    amountIdr: integer('amount_idr').notNull(), // price locked at checkout
    status: text('status', { enum: ORDER_STATUSES })
      .notNull()
      .default('pending'),
    mayarInvoiceId: text('mayar_invoice_id'),
    mayarTransactionId: text('mayar_transaction_id').unique(),
    checkoutUrl: text('checkout_url'),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }),
    paidAt: integer('paid_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (t) => [
    index('orders_user_idx').on(t.userId, t.productId, t.status),
    index('orders_status_expiry_idx').on(t.status, t.expiresAt),
  ],
)

// What a user owns. One row per user per product, whatever the number of orders.
export const purchases = sqliteTable(
  'purchases',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id),
    orderId: text('order_id').references(() => orders.id),
    grantedAt: integer('granted_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(now),
  },
  (t) => [
    uniqueIndex('purchases_user_product_uq').on(t.userId, t.productId),
  ],
)

// Idempotency and audit log: Mayar may deliver the same webhook more than once.
export const webhookEvents = sqliteTable('webhook_events', {
  id: text('id').primaryKey(), // `${event}:${transactionId}`
  event: text('event').notNull(),
  transactionId: text('transaction_id'),
  outcome: text('outcome').notNull(), // granted | ignored | unmatched | rejected
  receivedAt: integer('received_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(now),
})

export const downloadEvents = sqliteTable(
  'download_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: text('user_id').notNull(),
    fileId: text('file_id').notNull(),
    at: integer('at', { mode: 'timestamp_ms' }).notNull().default(now),
  },
  (t) => [index('download_events_user_idx').on(t.userId, t.at)],
)
