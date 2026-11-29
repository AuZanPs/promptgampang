import {
  Archive,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { z } from 'zod'
import {
  KindBadge,
  OrderStatusBadge,
  ProductStatusBadge,
} from '../components/kind-badge'
import {
  type AdminFile,
  type AdminProduct,
  type AdminStats,
  ApiError,
  api,
  CATEGORY_IDS,
  type Category,
  errorMessage,
  isAbortError,
  PRODUCT_KINDS,
  PRODUCT_STATUSES,
  type ProductInput,
  type ProductKind,
  type ProductStatus,
} from '../lib/api'
import { useSession } from '../lib/auth'
import { CATEGORIES, categoryLabel, KIND_LABEL } from '../lib/catalog'
import {
  formatBytes,
  formatCount,
  formatDateTime,
  formatIdr,
  slugify,
} from '../lib/format'
import { useDocumentTitle } from '../lib/use-document-title'
import { type Resource, useResource } from '../lib/use-resource'
import { Button, ButtonLink } from '../ui/button'
import { Card } from '../ui/card'
import { cx } from '../ui/cx'
import { Dialog } from '../ui/dialog'
import { Field, Input, Select, Textarea } from '../ui/input'
import { EmptyState, Notice } from '../ui/notice'
import { LoadingRegion, Skeleton } from '../ui/skeleton'

/* Validation mirrors the API so most mistakes are caught before a round trip. */

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const ZIP_NAME_RE = /^[\w.\- ]+\.zip$/i
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024

const LIMITS = {
  title: 120,
  summary: 240,
  description: 5000,
  previewText: 600,
  promptBody: 20_000,
} as const

const productSchema = z.object({
  slug: z
    .string()
    .min(3, 'Use at least 3 characters.')
    .max(80, 'Keep it under 80 characters.')
    .regex(
      SLUG_RE,
      'Use lowercase letters and numbers, with hyphens between words.',
    ),
  kind: z.enum(PRODUCT_KINDS),
  category: z.enum(CATEGORY_IDS),
  title: z
    .string()
    .min(3, 'Use at least 3 characters.')
    .max(LIMITS.title, `Keep it under ${LIMITS.title} characters.`),
  summary: z
    .string()
    .min(10, 'Use at least 10 characters.')
    .max(LIMITS.summary, `Keep it under ${LIMITS.summary} characters.`),
  description: z
    .string()
    .max(
      LIMITS.description,
      `Keep it under ${formatCount(LIMITS.description)} characters.`,
    ),
  previewText: z
    .string()
    .max(LIMITS.previewText, `Keep it under ${LIMITS.previewText} characters.`),
  promptBody: z
    .string()
    .max(
      LIMITS.promptBody,
      `Keep it under ${formatCount(LIMITS.promptBody)} characters.`,
    )
    .nullable(),
  priceIdr: z
    .number({ error: 'Enter a price in rupiah.' })
    .int('Use whole rupiah.')
    .min(1000, `The minimum price is ${formatIdr(1000)}.`)
    .max(10_000_000, `The maximum price is ${formatIdr(10_000_000)}.`),
  status: z.enum(PRODUCT_STATUSES),
})

type Draft = {
  slug: string
  kind: ProductKind
  category: Category
  title: string
  summary: string
  description: string
  previewText: string
  promptBody: string
  priceIdr: string
  status: ProductStatus
}

type Errors = Partial<Record<keyof Draft, string>>

const EMPTY_DRAFT: Draft = {
  slug: '',
  kind: 'prompt',
  category: 'marketing',
  title: '',
  summary: '',
  description: '',
  previewText: '',
  promptBody: '',
  priceIdr: '',
  status: 'draft',
}

function draftFrom(product: AdminProduct | null): Draft {
  if (!product) return EMPTY_DRAFT
  return {
    slug: product.slug,
    kind: product.kind,
    category: product.category,
    title: product.title,
    summary: product.summary,
    description: product.description,
    previewText: product.previewText,
    promptBody: product.promptBody ?? '',
    priceIdr: String(product.priceIdr),
    status: product.status,
  }
}

const DRAFT_KEYS = Object.keys(EMPTY_DRAFT) as Array<keyof Draft>

function isDraftKey(key: string): key is keyof Draft {
  return DRAFT_KEYS.some((k) => k === key)
}

function sameDraft(a: Draft, b: Draft) {
  return DRAFT_KEYS.every((k) => a[k] === b[k])
}

function parsePrice(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '')
  return digits ? Number(digits) : Number.NaN
}

function validate(
  draft: Draft,
  fileCount: number,
): { input: ProductInput; errors: null } | { input: null; errors: Errors } {
  const candidate = {
    slug: draft.slug.trim(),
    kind: draft.kind,
    category: draft.category,
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    description: draft.description.trim(),
    previewText: draft.previewText.trim(),
    promptBody: draft.promptBody.trim() || null,
    priceIdr: parsePrice(draft.priceIdr),
    status: draft.status,
  }
  const errors: Errors = {}
  const parsed = productSchema.safeParse(candidate)
  if (!parsed.success) {
    for (const [field, messages] of Object.entries(
      z.flattenError(parsed.error).fieldErrors,
    )) {
      const first = messages?.[0]
      if (first && isDraftKey(field)) errors[field] = first
    }
  }
  if (candidate.status === 'published') {
    if (candidate.kind === 'prompt' && !candidate.promptBody) {
      errors.promptBody = 'A published prompt needs its full text.'
    }
    if (candidate.kind === 'pack' && fileCount === 0) {
      errors.status = 'Upload a zip before publishing this pack.'
    }
  }
  if (Object.keys(errors).length > 0 || !parsed.success) {
    return { input: null, errors }
  }
  return { input: parsed.data, errors: null }
}

/* Pieces */

function Stat({
  label,
  value,
  emphasis = false,
}: {
  label: string
  value: ReactNode
  emphasis?: boolean
}) {
  return (
    <div
      className={cx(
        'flex flex-col justify-between gap-8 rounded-card border p-5 sm:p-6',
        emphasis
          ? 'border-ink bg-volt text-ink'
          : 'border-rule bg-paper-raised',
      )}
    >
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="text-[clamp(1.75rem,1.4rem+1.4vw,2.75rem)] leading-none font-semibold tracking-tight tabular-nums">
        {value}
      </dd>
    </div>
  )
}

const STAT_SKELETONS = ['a', 'b', 'c', 'd'] as const

function StatsGrid({ stats }: { stats: Resource<AdminStats> }) {
  if (!stats.data) {
    if (stats.status === 'error') {
      return (
        <Notice
          tone="error"
          title="Numbers did not load."
          action={
            <Button size="sm" variant="outline" onClick={stats.reload}>
              Try again
            </Button>
          }
        >
          {errorMessage(stats.error)}
        </Notice>
      )
    }
    return (
      <LoadingRegion
        label="Loading numbers"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {STAT_SKELETONS.map((key) => (
          <Skeleton key={key} className="h-36 rounded-card" />
        ))}
      </LoadingRegion>
    )
  }
  const s = stats.data
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Revenue" value={formatIdr(s.revenueIdr)} emphasis />
      <Stat label="Paid orders" value={formatCount(s.paidOrders)} />
      <Stat label="Accounts" value={formatCount(s.users)} />
      <Stat label="Live products" value={formatCount(s.publishedProducts)} />
    </dl>
  )
}

const th =
  'px-4 py-3 text-left text-xs font-semibold tracking-[0.1em] text-muted uppercase'
const td = 'px-4 py-3.5 align-middle'

function RecentOrders({ stats }: { stats: Resource<AdminStats> }) {
  return (
    <section aria-labelledby="orders-title" className="mt-14">
      <h2 id="orders-title" className="text-2xl font-semibold tracking-tight">
        Recent orders
      </h2>
      <div className="mt-5">
        {!stats.data ? (
          stats.status === 'error' ? null : (
            <LoadingRegion label="Loading orders">
              <Skeleton className="h-64 w-full rounded-card" />
            </LoadingRegion>
          )
        ) : stats.data.recentOrders.length === 0 ? (
          <EmptyState title="No orders yet">
            Orders show up here the moment a buyer starts checkout.
          </EmptyState>
        ) : (
          <Card className="overflow-hidden">
            <table className="w-full text-sm">
              <caption className="sr-only">The 25 most recent orders</caption>
              <thead className="border-b border-rule bg-paper">
                <tr>
                  <th scope="col" className={th}>
                    Placed
                  </th>
                  <th scope="col" className={th}>
                    Product
                  </th>
                  <th scope="col" className={cx(th, 'hidden md:table-cell')}>
                    Buyer
                  </th>
                  <th
                    scope="col"
                    className={cx(th, 'hidden text-right sm:table-cell')}
                  >
                    Amount
                  </th>
                  <th scope="col" className={cx(th, 'text-right')}>
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {stats.data.recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td
                      className={cx(
                        td,
                        'whitespace-nowrap text-muted tabular-nums',
                      )}
                    >
                      {formatDateTime(o.createdAt)}
                    </td>
                    <td className={cx(td, 'font-medium')}>
                      {o.product}
                      <span className="block text-xs font-normal text-muted md:hidden">
                        {o.email}
                      </span>
                    </td>
                    <td
                      className={cx(
                        td,
                        'hidden max-w-56 truncate md:table-cell',
                      )}
                    >
                      {o.email}
                    </td>
                    <td
                      className={cx(
                        td,
                        'hidden text-right tabular-nums sm:table-cell',
                      )}
                    >
                      {formatIdr(o.amountIdr)}
                    </td>
                    <td className={cx(td, 'text-right')}>
                      <OrderStatusBadge status={o.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </section>
  )
}

type StatusFilter = ProductStatus | 'all'

function ProductsSection({
  products,
  onNew,
  onEdit,
}: {
  products: Resource<AdminProduct[]>
  onNew: () => void
  onEdit: (id: string) => void
}) {
  const [filter, setFilter] = useState<StatusFilter>('all')
  const all = products.data ?? []
  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = {
      all: all.length,
      published: 0,
      draft: 0,
      archived: 0,
    }
    for (const p of all) c[p.status]++
    return c
  }, [all])
  const visible =
    filter === 'all' ? all : all.filter((p) => p.status === filter)
  const filters: StatusFilter[] = ['all', ...PRODUCT_STATUSES]

  return (
    <section aria-labelledby="products-title" className="mt-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2
          id="products-title"
          className="text-2xl font-semibold tracking-tight"
        >
          Products
        </h2>
        <Button
          variant="accent"
          icon={<Plus aria-hidden="true" className="size-4" />}
          onClick={onNew}
        >
          New product
        </Button>
      </div>

      {all.length > 0 && (
        <fieldset className="mt-5">
          <legend className="sr-only">Show products by status</legend>
          <div className="flex flex-wrap gap-2">
            {filters.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={cx(
                  'inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors',
                  filter === f
                    ? 'border-ink bg-ink text-paper'
                    : 'border-rule bg-paper-raised hover:border-ink',
                )}
              >
                {f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
                <span className="tabular-nums opacity-70">{counts[f]}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div className="mt-5">
        {!products.data ? (
          products.status === 'error' ? (
            <Notice
              tone="error"
              title="Products did not load."
              action={
                <Button size="sm" variant="outline" onClick={products.reload}>
                  Try again
                </Button>
              }
            >
              {errorMessage(products.error)}
            </Notice>
          ) : (
            <LoadingRegion label="Loading products">
              <Skeleton className="h-80 w-full rounded-card" />
            </LoadingRegion>
          )
        ) : all.length === 0 ? (
          <EmptyState
            title="No products yet"
            action={
              <Button
                variant="accent"
                icon={<Plus aria-hidden="true" className="size-4" />}
                onClick={onNew}
              >
                Add the first one
              </Button>
            }
          >
            Start with a single prompt: it only needs a title, a summary, the
            text and a price.
          </EmptyState>
        ) : visible.length === 0 ? (
          <EmptyState title="Nothing with this status" />
        ) : (
          <Card className="overflow-hidden">
            <table className="w-full text-sm">
              <caption className="sr-only">
                All products, most recently updated first
              </caption>
              <thead className="border-b border-rule bg-paper">
                <tr>
                  <th scope="col" className={th}>
                    Product
                  </th>
                  <th scope="col" className={cx(th, 'hidden md:table-cell')}>
                    Format
                  </th>
                  <th
                    scope="col"
                    className={cx(th, 'hidden text-right sm:table-cell')}
                  >
                    Price
                  </th>
                  <th
                    scope="col"
                    className={cx(th, 'hidden text-right lg:table-cell')}
                  >
                    Sales
                  </th>
                  <th scope="col" className={th}>
                    Status
                  </th>
                  <th scope="col" className={cx(th, 'text-right')}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {visible.map((p) => (
                  <tr key={p.id}>
                    <td className={td}>
                      <span className="block font-medium">{p.title}</span>
                      <span className="block font-mono text-xs text-muted">
                        /p/{p.slug}
                      </span>
                    </td>
                    <td className={cx(td, 'hidden md:table-cell')}>
                      <span className="flex items-center gap-2">
                        <KindBadge kind={p.kind} />
                        <span className="text-muted">
                          {categoryLabel(p.category)}
                        </span>
                      </span>
                    </td>
                    <td
                      className={cx(
                        td,
                        'hidden text-right tabular-nums sm:table-cell',
                      )}
                    >
                      {formatIdr(p.priceIdr)}
                    </td>
                    <td
                      className={cx(
                        td,
                        'hidden text-right tabular-nums lg:table-cell',
                      )}
                    >
                      {formatCount(p.sales)}
                    </td>
                    <td className={td}>
                      <ProductStatusBadge status={p.status} />
                    </td>
                    <td className={cx(td, 'text-right')}>
                      <span className="inline-flex items-center gap-1">
                        {p.status === 'published' && (
                          <Link
                            to={`/p/${p.slug}`}
                            className="grid size-9 place-items-center rounded-full hover:bg-paper-sunk"
                          >
                            <ExternalLink
                              aria-hidden="true"
                              className="size-4"
                            />
                            <span className="sr-only">
                              View {p.title} in the shop
                            </span>
                          </Link>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          icon={
                            <Pencil aria-hidden="true" className="size-3.5" />
                          }
                          onClick={() => onEdit(p.id)}
                        >
                          Edit
                          <span className="sr-only"> {p.title}</span>
                        </Button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </section>
  )
}

/* Files */

type UploadState =
  | { phase: 'idle' }
  | { phase: 'uploading'; fileName: string; fraction: number }
  | { phase: 'done'; fileName: string }
  | { phase: 'error'; message: string }

/** Keeps a chosen file's bytes but gives it a name the API accepts. */
function normalizeZip(file: File): File | string {
  if (!/\.zip$/i.test(file.name)) return 'Choose a .zip file.'
  if (file.size === 0) return 'That file is empty.'
  if (file.size > MAX_UPLOAD_BYTES) return 'That file is over the 100 MB limit.'
  if (ZIP_NAME_RE.test(file.name) && file.name.length <= 120) return file
  const base = file.name
    .replace(/\.zip$/i, '')
    .replace(/[^\w.\- ]+/g, '-')
    .replace(/-{2,}/g, '-')
    .slice(0, 110)
  return new File([file], `${base || 'pack'}.zip`, { type: 'application/zip' })
}

function FileManager({
  productId,
  files,
  onChanged,
}: {
  productId: string
  files: AdminFile[]
  onChanged: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const [upload, setUpload] = useState<UploadState>({ phase: 'idle' })
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const progressId = useId()

  useEffect(() => () => controllerRef.current?.abort(), [])

  async function start(chosen: File) {
    const file = normalizeZip(chosen)
    if (typeof file === 'string') {
      setUpload({ phase: 'error', message: file })
      return
    }
    const controller = new AbortController()
    controllerRef.current = controller
    setUpload({ phase: 'uploading', fileName: file.name, fraction: 0 })
    try {
      await api.admin.uploadFile(
        productId,
        file,
        (fraction) =>
          setUpload({ phase: 'uploading', fileName: file.name, fraction }),
        controller.signal,
      )
      setUpload({ phase: 'done', fileName: file.name })
      onChanged()
    } catch (err) {
      if (isAbortError(err)) {
        setUpload({ phase: 'idle' })
        return
      }
      setUpload({ phase: 'error', message: errorMessage(err) })
    } finally {
      controllerRef.current = null
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function remove(fileId: string) {
    setDeleteError(null)
    setDeletingId(fileId)
    try {
      await api.admin.deleteFile(fileId)
      setConfirmId(null)
      onChanged()
    } catch (err) {
      setDeleteError(errorMessage(err))
    } finally {
      setDeletingId(null)
    }
  }

  const uploading = upload.phase === 'uploading'

  return (
    <div className="flex flex-col gap-4">
      {files.length > 0 ? (
        <ul className="divide-y divide-rule rounded-panel border border-rule bg-paper-raised">
          {files.map((f) => (
            <li
              key={f.id}
              className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="flex min-w-0 items-center gap-3">
                <Archive aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {f.fileName}
                  </span>
                  <span className="block text-xs text-muted tabular-nums">
                    {formatBytes(f.sizeBytes)}
                  </span>
                </span>
              </span>
              {confirmId === f.id ? (
                <span className="flex items-center gap-2">
                  <span className="text-sm">Delete for good?</span>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={deletingId === f.id}
                    onClick={() => void remove(f.id)}
                  >
                    Delete
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmId(null)}
                  >
                    Keep
                  </Button>
                </span>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 aria-hidden="true" className="size-4" />}
                  onClick={() => setConfirmId(f.id)}
                >
                  Remove
                  <span className="sr-only"> {f.fileName}</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">
          No zip yet. Buyers download whatever you upload here.
        </p>
      )}

      {deleteError && <Notice tone="error">{deleteError}</Notice>}

      <div className="rounded-panel border border-dashed border-line-strong p-4">
        <input
          ref={inputRef}
          type="file"
          accept=".zip,application/zip,application/x-zip-compressed"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const chosen = e.target.files?.[0]
            if (chosen) void start(chosen)
          }}
        />
        {uploading ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate font-medium">{upload.fileName}</span>
              <span className="shrink-0 tabular-nums">
                {Math.round(upload.fraction * 100)}%
              </span>
            </div>
            <progress
              id={progressId}
              max={1}
              value={upload.fraction}
              aria-label={`Uploading ${upload.fileName}`}
            />
            <div>
              <Button
                size="sm"
                variant="ghost"
                icon={<X aria-hidden="true" className="size-4" />}
                onClick={() => controllerRef.current?.abort()}
              >
                Cancel upload
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted">
              A single .zip, up to 100 MB. Adding another keeps the first.
            </p>
            <Button
              size="sm"
              variant="outline"
              icon={<Upload aria-hidden="true" className="size-4" />}
              onClick={() => inputRef.current?.click()}
            >
              Choose a .zip
            </Button>
          </div>
        )}
        <p aria-live="polite" className="empty:hidden mt-3 text-sm">
          {upload.phase === 'uploading'
            ? `Uploading ${upload.fileName}.`
            : upload.phase === 'done'
              ? `${upload.fileName} uploaded.`
              : ''}
        </p>
        {upload.phase === 'error' && (
          <Notice tone="error" className="mt-3">
            {upload.message}
          </Notice>
        )}
      </div>
    </div>
  )
}

/* Editor */

function Counter({ value, max }: { value: string; max: number }) {
  const length = value.trim().length
  return (
    <span className={cx('tabular-nums', length > max && 'text-danger')}>
      {formatCount(length)} / {formatCount(max)}
    </span>
  )
}

function ProductEditor({
  initial,
  live,
  onSaved,
  onDirtyChange,
  onCancel,
  onFilesChanged,
}: {
  initial: AdminProduct | null
  live: AdminProduct | undefined
  onSaved: (id: string) => void
  onDirtyChange: (dirty: boolean) => void
  onCancel: () => void
  onFilesChanged: () => void
}) {
  const [productId, setProductId] = useState<string | null>(initial?.id ?? null)
  const [baseline, setBaseline] = useState<Draft>(() => draftFrom(initial))
  const [draft, setDraft] = useState<Draft>(baseline)
  const [slugTouched, setSlugTouched] = useState(Boolean(initial))
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [savedNote, setSavedNote] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const dirty = !sameDraft(draft, baseline)
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])

  const files = live?.files ?? initial?.files ?? []

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => {
      const next = { ...d, [key]: value }
      if (key === 'title' && !slugTouched) next.slug = slugify(String(value))
      return next
    })
    setSavedNote(null)
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const focusFirstError = () => {
    window.requestAnimationFrame(() => {
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus()
    })
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    setSavedNote(null)
    const result = validate(draft, files.length)
    if (result.errors) {
      setErrors(result.errors)
      focusFirstError()
      return
    }
    setErrors({})
    setSaving(true)
    try {
      const created = productId === null
      const { id } = created
        ? await api.admin.createProduct(result.input)
        : await api.admin.updateProduct(productId, result.input)
      setProductId(id)
      setBaseline(draft)
      setSlugTouched(true)
      setSavedNote(
        created && draft.kind === 'pack'
          ? 'Draft saved. Upload the zip below, then set the status to Published.'
          : 'Saved.',
      )
      onSaved(id)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'slug_taken') {
          setErrors({ slug: 'Another product already uses this slug.' })
          focusFirstError()
          return
        }
        if (err.code === 'invalid') {
          const next: Errors = {}
          for (const [field, messages] of Object.entries(err.issues)) {
            const first = messages[0]
            if (first && isDraftKey(field)) {
              next[field] = first.charAt(0).toUpperCase() + first.slice(1)
            }
          }
          if (Object.keys(next).length > 0) {
            setErrors(next)
            focusFirstError()
            return
          }
        }
      }
      setFormError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const pricePreview = (() => {
    const n = parsePrice(draft.priceIdr)
    return Number.isFinite(n) ? formatIdr(n) : null
  })()

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-6"
    >
      <Field
        label="Title"
        error={errors.title}
        hint={<Counter value={draft.title} max={LIMITS.title} />}
      >
        {(c) => (
          <Input
            {...c}
            value={draft.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder="Scroll-Stopping Captions"
            autoComplete="off"
          />
        )}
      </Field>

      <div className="grid gap-6 sm:grid-cols-[1fr_12rem]">
        <Field
          label="URL slug"
          error={errors.slug}
          hint={`Shop address: /p/${draft.slug || 'your-slug'}`}
        >
          {(c) => (
            <Input
              {...c}
              value={draft.slug}
              onChange={(e) => {
                setSlugTouched(true)
                set('slug', e.target.value.toLowerCase())
              }}
              className="font-mono text-[0.9375rem]"
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </Field>
        <Field
          label="Price (IDR)"
          error={errors.priceIdr}
          hint={pricePreview ?? 'Whole rupiah'}
        >
          {(c) => (
            <Input
              {...c}
              value={draft.priceIdr}
              onChange={(e) => set('priceIdr', e.target.value)}
              inputMode="numeric"
              placeholder="25000"
              autoComplete="off"
              className="tabular-nums"
            />
          )}
        </Field>
      </div>

      <div className="grid gap-6 sm:grid-cols-3">
        <Field label="Format" error={errors.kind}>
          {(c) => (
            <Select
              {...c}
              value={draft.kind}
              onChange={(e) => {
                const v = e.target.value
                if (v === 'prompt' || v === 'pack') set('kind', v)
              }}
            >
              {PRODUCT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Category" error={errors.category}>
          {(c) => (
            <Select
              {...c}
              value={draft.category}
              onChange={(e) => {
                const found = CATEGORIES.find((x) => x.id === e.target.value)
                if (found) set('category', found.id)
              }}
            >
              {CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Status" error={errors.status}>
          {(c) => (
            <Select
              {...c}
              value={draft.status}
              onChange={(e) => {
                const found = PRODUCT_STATUSES.find((s) => s === e.target.value)
                if (found) set('status', found)
              }}
            >
              <option value="draft">Draft (hidden)</option>
              <option value="published">Published</option>
              <option value="archived">Archived (hidden)</option>
            </Select>
          )}
        </Field>
      </div>

      <Field
        label="Summary"
        error={errors.summary}
        hint={
          <span className="flex justify-between gap-4">
            <span>One or two lines for the listing card.</span>
            <Counter value={draft.summary} max={LIMITS.summary} />
          </span>
        }
      >
        {(c) => (
          <Textarea
            {...c}
            rows={2}
            value={draft.summary}
            onChange={(e) => set('summary', e.target.value)}
            className="min-h-20"
          />
        )}
      </Field>

      <Field
        label="Description"
        optional
        error={errors.description}
        hint="The long form on the product page. Leave a blank line between paragraphs."
      >
        {(c) => (
          <Textarea
            {...c}
            rows={5}
            value={draft.description}
            onChange={(e) => set('description', e.target.value)}
          />
        )}
      </Field>

      <Field
        label="Public preview"
        optional
        error={errors.previewText}
        hint={
          <span className="flex justify-between gap-4">
            <span>The opening lines anyone can read before buying.</span>
            <Counter value={draft.previewText} max={LIMITS.previewText} />
          </span>
        }
      >
        {(c) => (
          <Textarea
            {...c}
            rows={3}
            value={draft.previewText}
            onChange={(e) => set('previewText', e.target.value)}
            className="font-mono text-sm"
          />
        )}
      </Field>

      <Field
        label="Full prompt text"
        optional={draft.kind === 'pack'}
        error={errors.promptBody}
        hint={
          <span className="flex justify-between gap-4">
            <span>
              {draft.kind === 'prompt'
                ? 'Revealed in the buyer’s library after payment. Never shown before.'
                : 'Optional for packs: shown in the library beside the download.'}
            </span>
            <Counter value={draft.promptBody} max={LIMITS.promptBody} />
          </span>
        }
      >
        {(c) => (
          <Textarea
            {...c}
            rows={8}
            value={draft.promptBody}
            onChange={(e) => set('promptBody', e.target.value)}
            className="font-mono text-sm"
            spellCheck={false}
          />
        )}
      </Field>

      {draft.kind === 'pack' && (
        <section aria-labelledby="files-title" className="flex flex-col gap-3">
          <h3 id="files-title" className="text-sm font-medium">
            Download
          </h3>
          {productId ? (
            <FileManager
              productId={productId}
              files={files}
              onChanged={onFilesChanged}
            />
          ) : (
            <p className="rounded-panel border border-dashed border-line-strong p-4 text-sm text-muted">
              Save this draft first, then upload the zip here.
            </p>
          )}
        </section>
      )}

      <div className="sticky bottom-0 -mx-5 -mb-5 flex flex-col gap-3 border-t border-rule bg-paper px-5 py-4 sm:-mx-7 sm:-mb-6 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <div aria-live="polite" className="text-sm">
          {savedNote ? (
            <span className="font-medium text-success">{savedNote}</span>
          ) : dirty ? (
            <span className="text-muted">Unsaved changes</span>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onCancel}>
            {dirty ? 'Cancel' : 'Close'}
          </Button>
          <Button
            type="submit"
            loading={saving}
            disabled={!dirty && productId !== null}
          >
            {productId ? 'Save changes' : 'Create product'}
          </Button>
        </div>
      </div>
      {formError && <Notice tone="error">{formError}</Notice>}
    </form>
  )
}

/* Page */

type EditorSession = {
  key: number
  productId: string | null
  initial: AdminProduct | null
}

function AdminDashboard() {
  const stats = useResource('admin:stats', (signal) => api.admin.stats(signal))
  const products = useResource('admin:products', (signal) =>
    api.admin.products(signal),
  )
  const [editor, setEditor] = useState<EditorSession | null>(null)
  const sessionCounter = useRef(0)
  const dirtyRef = useRef(false)

  const open = (product: AdminProduct | null) => {
    sessionCounter.current += 1
    dirtyRef.current = false
    setEditor({
      key: sessionCounter.current,
      productId: product?.id ?? null,
      initial: product,
    })
  }

  const close = () => {
    if (
      dirtyRef.current &&
      !window.confirm('Discard your unsaved changes to this product?')
    ) {
      return
    }
    dirtyRef.current = false
    setEditor(null)
  }

  const live = editor?.productId
    ? products.data?.find((p) => p.id === editor.productId)
    : undefined

  const refreshAll = () => {
    stats.reload()
    products.reload()
  }

  return (
    <div className="page-x pt-12 sm:pt-16">
      <header className="flex flex-col gap-6 border-b border-ink pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Back office</p>
          <h1 className="mt-3 text-headline font-semibold">
            Shop{' '}
            <span className="font-serif font-normal italic">dashboard</span>
          </h1>
        </div>
        <Button
          variant="outline"
          size="sm"
          loading={stats.status === 'loading' || products.status === 'loading'}
          icon={<RefreshCw aria-hidden="true" className="size-4" />}
          onClick={refreshAll}
        >
          Refresh
        </Button>
      </header>

      <section aria-label="Totals" className="mt-8">
        <StatsGrid stats={stats} />
      </section>

      <RecentOrders stats={stats} />

      <ProductsSection
        products={products}
        onNew={() => open(null)}
        onEdit={(id) => {
          const found = products.data?.find((p) => p.id === id)
          if (found) open(found)
        }}
      />

      <Dialog
        open={editor !== null}
        onClose={close}
        size="lg"
        title={editor?.initial ? 'Edit product' : 'New product'}
        description={
          editor?.initial
            ? editor.initial.title
            : 'Saved as a draft until you publish it.'
        }
      >
        {editor && (
          <ProductEditor
            key={editor.key}
            initial={editor.initial}
            live={live}
            onDirtyChange={(d) => {
              dirtyRef.current = d
            }}
            onSaved={(id) => {
              setEditor((e) => (e ? { ...e, productId: id } : e))
              refreshAll()
            }}
            onFilesChanged={products.reload}
            onCancel={close}
          />
        )}
      </Dialog>
    </div>
  )
}

export function AdminPage() {
  useDocumentTitle('Admin')
  const { status, user } = useSession()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <LoadingRegion label="Checking access" className="page-x pt-16">
        <Skeleton className="h-40 w-full rounded-card" />
      </LoadingRegion>
    )
  }
  if (!user) {
    return (
      <Navigate
        to={`/sign-in?next=${encodeURIComponent(location.pathname)}`}
        replace
      />
    )
  }
  if (!user.isAdmin) {
    return (
      <div className="page-x pt-16">
        <EmptyState
          icon={<ShieldAlert aria-hidden="true" className="size-5" />}
          title="This area is for the shop team."
          action={<ButtonLink to="/library">Go to your library</ButtonLink>}
        >
          You are signed in as {user.email}, which does not have admin access.
        </EmptyState>
      </div>
    )
  }
  return <AdminDashboard />
}
