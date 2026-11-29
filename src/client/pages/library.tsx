import {
  Archive,
  ArrowRight,
  Check,
  Copy,
  Download,
  LibraryBig,
  LoaderCircle,
} from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router'
import { KindBadge } from '../components/kind-badge'
import {
  ApiError,
  api,
  errorMessage,
  isAbortError,
  type LibraryItem,
  type Order,
  type OwnedFile,
  type ProductKind,
} from '../lib/api'
import { useSession } from '../lib/auth'
import { categoryLabel } from '../lib/catalog'
import { formatBytes, formatDate, formatIdr, pluralize } from '../lib/format'
import { useDocumentTitle } from '../lib/use-document-title'
import { useResource } from '../lib/use-resource'
import { Button, ButtonLink } from '../ui/button'
import { Card } from '../ui/card'
import { cx } from '../ui/cx'
import { EmptyState, Notice } from '../ui/notice'
import { LoadingRegion, Skeleton } from '../ui/skeleton'

const POLL_INTERVAL_MS = 2000
const POLL_ATTEMPTS = 30 // about a minute

type OrderPhase =
  | { kind: 'checking' }
  | { kind: 'paid'; order: Order }
  | { kind: 'expired' }
  | { kind: 'failed' }
  | { kind: 'timeout' }
  | { kind: 'missing' }

/** After Mayar sends the buyer back, wait for its webhook to mark the order paid. */
function useOrderPolling(orderId: string | null, onPaid: () => void) {
  const [phase, setPhase] = useState<OrderPhase>({ kind: 'checking' })
  const [round, setRound] = useState(0)
  const onPaidRef = useRef(onPaid)
  useEffect(() => {
    onPaidRef.current = onPaid
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: round restarts polling on "Check again"
  useEffect(() => {
    if (!orderId) return
    const controller = new AbortController()
    let timer: number | undefined
    let attempts = 0
    setPhase({ kind: 'checking' })

    const tick = async () => {
      attempts++
      try {
        const order = await api.order(orderId, controller.signal)
        if (order.status === 'paid') {
          setPhase({ kind: 'paid', order })
          onPaidRef.current()
          return
        }
        if (order.status === 'failed') {
          setPhase({ kind: 'failed' })
          return
        }
        // "expired" can still turn paid if the payment lands late: keep
        // checking, but tell the buyer if it never does.
        if (order.status === 'expired' && attempts >= 3) {
          setPhase({ kind: 'expired' })
          return
        }
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return
        if (
          err instanceof ApiError &&
          (err.status === 404 || err.status === 401)
        ) {
          setPhase({ kind: 'missing' })
          return
        }
        // Anything else is probably transient: try again on the next tick.
      }
      if (attempts >= POLL_ATTEMPTS) {
        setPhase({ kind: 'timeout' })
        return
      }
      timer = window.setTimeout(() => void tick(), POLL_INTERVAL_MS)
    }
    void tick()

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [orderId, round])

  return { phase, retry: () => setRound((n) => n + 1) }
}

function OrderBanner({
  orderId,
  items,
  onPaid,
  onDismiss,
}: {
  orderId: string
  items: LibraryItem[] | undefined
  onPaid: () => void
  onDismiss: () => void
}) {
  const { phase, retry } = useOrderPolling(orderId, onPaid)
  const dismiss = (
    <Button size="sm" variant="outline" onClick={onDismiss}>
      Dismiss
    </Button>
  )

  switch (phase.kind) {
    case 'checking':
      return (
        <div
          aria-live="polite"
          className="flex items-start gap-3 rounded-panel border border-ink bg-volt px-4 py-4 text-ink"
        >
          <LoaderCircle
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0 animate-spin motion-reduce:animate-none"
          />
          <div className="text-sm leading-relaxed">
            <p className="font-semibold">Confirming your payment…</p>
            <p>
              This usually takes a few seconds. You can keep this page open.
            </p>
          </div>
        </div>
      )
    case 'paid': {
      const title = items?.find(
        (i) => i.productId === phase.order.productId,
      )?.title
      return (
        <Notice tone="success" title="Payment confirmed." action={dismiss}>
          {title ? (
            <>
              <span className="font-medium">{title}</span> is in your library
              below. Paid {formatIdr(phase.order.amountIdr)}.
            </>
          ) : (
            `Paid ${formatIdr(phase.order.amountIdr)}. Your purchase is in your library below.`
          )}
        </Notice>
      )
    }
    case 'expired':
      return (
        <Notice tone="warn" title="This payment link expired." action={dismiss}>
          If you did pay, it will still appear here once the payment arrives.
          Otherwise you can start again from the product page.
        </Notice>
      )
    case 'failed':
      return (
        <Notice
          tone="error"
          title="The payment did not go through."
          action={dismiss}
        >
          You were not charged for this order. You can try again from the
          product page.
        </Notice>
      )
    case 'timeout':
      return (
        <Notice
          tone="warn"
          title="Still waiting for confirmation."
          action={
            <Button size="sm" variant="outline" onClick={retry}>
              Check again
            </Button>
          }
        >
          The payment provider has not confirmed yet. If you paid, your purchase
          will appear here within a few minutes.
        </Notice>
      )
    case 'missing':
      return (
        <Notice
          tone="warn"
          title="We could not find that order."
          action={dismiss}
        >
          It may belong to another account. Your purchases are listed below.
        </Notice>
      )
  }
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    if (state === 'idle') return
    const timer = window.setTimeout(() => setState('idle'), 2000)
    return () => window.clearTimeout(timer)
  }, [state])

  return (
    <>
      <Button
        size="sm"
        variant="inverse"
        icon={
          state === 'copied' ? (
            <Check aria-hidden="true" className="size-4" />
          ) : (
            <Copy aria-hidden="true" className="size-4" />
          )
        }
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            setState('copied')
          } catch {
            setState('failed')
          }
        }}
      >
        {state === 'copied'
          ? 'Copied'
          : state === 'failed'
            ? 'Select to copy'
            : 'Copy'}
        <span className="sr-only"> {label}</span>
      </Button>
      <span className="sr-only" aria-live="polite">
        {state === 'copied'
          ? 'Prompt copied to clipboard.'
          : state === 'failed'
            ? 'Copying is blocked in this browser. Select the text to copy it.'
            : ''}
      </span>
    </>
  )
}

const LONG_PROMPT = 900

function PromptPanel({ item, body }: { item: LibraryItem; body: string }) {
  const long = body.length > LONG_PROMPT
  const [expanded, setExpanded] = useState(!long)
  const panelId = useId()

  return (
    <div className="overflow-hidden rounded-panel bg-ink text-paper">
      <div className="flex items-center justify-between gap-3 border-b border-paper/15 py-2.5 pr-2.5 pl-5">
        <span className="font-mono text-xs text-paper/70">prompt.txt</span>
        <CopyButton text={body} label={`the ${item.title} prompt`} />
      </div>
      <div className="relative">
        <pre
          id={panelId}
          className={cx(
            'px-5 py-5 font-mono text-[0.875rem] leading-relaxed break-words whitespace-pre-wrap',
            !expanded && 'max-h-72 overflow-hidden',
          )}
        >
          {body}
        </pre>
        {!expanded && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-b from-ink/0 to-ink"
          />
        )}
      </div>
      {long && (
        <div className="border-t border-paper/15 px-5 py-2.5">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={() => setExpanded((v) => !v)}
            className="text-sm font-medium text-paper underline-offset-4 hover:underline focus-visible:outline-paper"
          >
            {expanded ? 'Show less' : 'Show the full prompt'}
          </button>
        </div>
      )}
    </div>
  )
}

function FileList({ files }: { files: OwnedFile[] }) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function download(file: OwnedFile) {
    setError(null)
    setBusyId(file.id)
    try {
      const { url } = await api.fileLink(file.id)
      window.location.assign(url)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      // The download starts in place; give the browser a moment before re-enabling.
      window.setTimeout(() => setBusyId(null), 1200)
    }
  }

  if (files.length === 0) {
    return (
      <p className="text-sm text-muted">
        The download for this pack is being prepared. Check back shortly.
      </p>
    )
  }

  return (
    <div>
      <ul className="divide-y divide-rule rounded-panel border border-rule">
        {files.map((file) => (
          <li
            key={file.id}
            className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-paper-sunk">
                <Archive aria-hidden="true" className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {file.fileName}
                </span>
                <span className="block text-sm text-muted tabular-nums">
                  {formatBytes(file.sizeBytes)}
                </span>
              </span>
            </span>
            <Button
              size="sm"
              variant="primary"
              loading={busyId === file.id}
              icon={<Download aria-hidden="true" className="size-4" />}
              onClick={() => void download(file)}
            >
              Download
              <span className="sr-only"> {file.fileName}</span>
            </Button>
          </li>
        ))}
      </ul>
      {error && (
        <Notice tone="error" className="mt-3">
          {error}
        </Notice>
      )}
    </div>
  )
}

function LibraryEntry({ item }: { item: LibraryItem }) {
  const headingId = useId()
  return (
    <Card className="p-5 sm:p-7">
      <article aria-labelledby={headingId}>
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <KindBadge kind={item.kind} />
              <span className="eyebrow">{categoryLabel(item.category)}</span>
            </div>
            <h2
              id={headingId}
              className="mt-4 text-2xl font-semibold tracking-tight text-balance"
            >
              {item.title}
            </h2>
            <p className="mt-1 text-sm text-muted">
              Added {formatDate(item.grantedAt)}
            </p>
          </div>
          <Link
            to={`/p/${item.slug}`}
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline"
          >
            Product page <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </header>

        <div className="mt-6 flex flex-col gap-5">
          {item.promptBody && (
            <PromptPanel item={item} body={item.promptBody} />
          )}
          {item.kind === 'pack' && <FileList files={item.files} />}
          {item.kind === 'prompt' && !item.promptBody && (
            <p className="text-sm text-muted">
              This prompt's text is being updated. Check back shortly.
            </p>
          )}
        </div>
      </article>
    </Card>
  )
}

function LibrarySkeleton() {
  return (
    <LoadingRegion label="Loading your library" className="flex flex-col gap-4">
      {['a', 'b', 'c'].map((key) => (
        <div
          key={key}
          className="rounded-card border border-rule bg-paper-raised p-7"
        >
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="mt-5 h-7 w-2/3" />
          <Skeleton className="mt-2 h-4 w-32" />
          <Skeleton className="mt-6 h-32 w-full rounded-panel" />
        </div>
      ))}
    </LoadingRegion>
  )
}

const FILTERS: ReadonlyArray<{ id: ProductKind | null; label: string }> = [
  { id: null, label: 'Everything' },
  { id: 'prompt', label: 'Prompts' },
  { id: 'pack', label: 'Packs' },
]

function LibraryContent({ userId }: { userId: string }) {
  const [params, setParams] = useSearchParams()
  const orderId = params.get('order')
  const library = useResource(`library:${userId}`, (signal) =>
    api.library(signal),
  )
  const [filter, setFilter] = useState<ProductKind | null>(null)

  const items = library.data
  const visible = useMemo(
    () => (items ?? []).filter((i) => (filter ? i.kind === filter : true)),
    [items, filter],
  )
  const counts = useMemo(
    () => ({
      prompt: (items ?? []).filter((i) => i.kind === 'prompt').length,
      pack: (items ?? []).filter((i) => i.kind === 'pack').length,
    }),
    [items],
  )

  const dismissOrder = () =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.delete('order')
        return p
      },
      { replace: true },
    )

  return (
    <div className="page-x pt-12 sm:pt-16">
      <header className="flex flex-col gap-6 border-b border-ink pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Yours to keep</p>
          <h1 className="mt-3 text-headline font-semibold">
            Your <span className="font-serif font-normal italic">library</span>
          </h1>
        </div>
        {items && items.length > 0 && (
          <p className="text-muted">
            {pluralize(counts.prompt, 'prompt')} and{' '}
            {pluralize(counts.pack, 'pack')}
          </p>
        )}
      </header>

      {orderId && (
        <div className="mt-6">
          <OrderBanner
            key={orderId}
            orderId={orderId}
            items={items}
            onPaid={library.reload}
            onDismiss={dismissOrder}
          />
        </div>
      )}

      {items && items.length > 1 && (
        <fieldset className="mt-6">
          <legend className="sr-only">Show</legend>
          <div className="inline-flex rounded-full border border-rule bg-paper-raised p-1">
            {FILTERS.map((f) => (
              <button
                key={f.label}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cx(
                  'h-8 rounded-full px-3.5 text-sm font-medium transition-colors',
                  filter === f.id ? 'bg-ink text-paper' : 'hover:bg-paper-sunk',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div className="mt-6">
        {library.status === 'loading' && !items ? (
          <LibrarySkeleton />
        ) : library.status === 'error' && !items ? (
          <Notice
            tone="error"
            title="Your library did not load."
            action={
              <Button size="sm" variant="outline" onClick={library.reload}>
                Try again
              </Button>
            }
          >
            {errorMessage(library.error)}
          </Notice>
        ) : !items || items.length === 0 ? (
          <EmptyState
            icon={<LibraryBig aria-hidden="true" className="size-5" />}
            title="Nothing here yet"
            action={<ButtonLink to="/browse">Browse the shop</ButtonLink>}
          >
            {orderId
              ? 'Your purchase will appear here as soon as the payment is confirmed.'
              : 'Prompts and packs you buy land here, ready to copy or download.'}
          </EmptyState>
        ) : visible.length === 0 ? (
          <EmptyState title="Nothing in this filter">
            Switch back to everything to see all your purchases.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-4">
            {visible.map((item) => (
              <li key={item.productId}>
                <LibraryEntry item={item} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function LibraryPage() {
  useDocumentTitle('Your library')
  const { status, user, refresh } = useSession()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div className="page-x pt-16">
        <LibrarySkeleton />
      </div>
    )
  }
  if (status === 'error' && !user) {
    return (
      <div className="page-x pt-16">
        <Notice
          tone="error"
          title="We could not check your session."
          action={
            <Button size="sm" variant="outline" onClick={() => void refresh()}>
              Try again
            </Button>
          }
        >
          Check your connection, then try again.
        </Notice>
      </div>
    )
  }
  if (!user) {
    const next = `${location.pathname}${location.search}`
    return <Navigate to={`/sign-in?next=${encodeURIComponent(next)}`} replace />
  }
  return <LibraryContent userId={user.id} />
}
