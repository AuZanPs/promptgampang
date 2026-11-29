import {
  Archive,
  ArrowRight,
  ChevronRight,
  CircleCheck,
  Clock,
  Lock,
  ShieldCheck,
} from 'lucide-react'
import { type FormEvent, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { KindBadge } from '../components/kind-badge'
import { ApiError, api, errorMessage, type ProductDetail } from '../lib/api'
import { useSession } from '../lib/auth'
import { categoryLabel, KIND_DELIVERY } from '../lib/catalog'
import { formatBytes, formatIdr, pluralize } from '../lib/format'
import { phoneSchema, readSavedPhone, savePhone } from '../lib/phone'
import { useDocumentTitle } from '../lib/use-document-title'
import { useResource } from '../lib/use-resource'
import { Button, ButtonLink } from '../ui/button'
import { Card } from '../ui/card'
import { Field, Input } from '../ui/input'
import { EmptyState, Notice } from '../ui/notice'
import { LoadingRegion, Skeleton } from '../ui/skeleton'

// Decorative stand-in for the paid part of a prompt. Hidden from assistive tech.
const LOCKED_LINES = [
  'Step two. Rewrite each line in the voice you described, keeping the',
  'rhythm of the originals but swapping every cliché for a concrete detail.',
  'Then rank the results by how likely they are to stop a scroll, and',
  'explain each ranking in one short sentence a busy owner would read.',
  'Finish with three variations of the strongest line for testing.',
] as const

function paragraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
}

function ProductSkeleton() {
  return (
    <LoadingRegion
      label="Loading product"
      className="page-x grid gap-12 pt-10 lg:grid-cols-[1fr_24rem]"
    >
      <div>
        <Skeleton className="h-4 w-48" />
        <Skeleton className="mt-10 h-6 w-24 rounded-full" />
        <Skeleton className="mt-6 h-14 w-full max-w-2xl" />
        <Skeleton className="mt-3 h-14 w-2/3" />
        <Skeleton className="mt-8 h-5 w-full max-w-xl" />
        <Skeleton className="mt-2 h-5 w-4/5 max-w-lg" />
        <Skeleton className="mt-12 h-64 w-full rounded-panel" />
      </div>
      <Skeleton className="h-96 w-full rounded-card" />
    </LoadingRegion>
  )
}

function BuyPanel({
  product,
  owned,
  ownershipKnown,
}: {
  product: ProductDetail
  owned: boolean
  ownershipKnown: boolean
}) {
  const { status, user } = useSession()
  const navigate = useNavigate()
  const [phone, setPhone] = useState(readSavedPhone)
  const [phoneError, setPhoneError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [buying, setBuying] = useState(false)
  const phoneRef = useRef<HTMLInputElement>(null)
  const price = formatIdr(product.priceIdr)

  const signInPath = `/sign-in?next=${encodeURIComponent(`/p/${product.slug}`)}`

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const parsed = phoneSchema.safeParse(phone)
    if (!parsed.success) {
      setPhoneError(parsed.error.issues[0]?.message ?? 'Check this number.')
      phoneRef.current?.focus()
      return
    }
    setPhoneError(undefined)
    savePhone(phone.trim())

    if (!user) {
      navigate(signInPath)
      return
    }

    setBuying(true)
    try {
      const { checkoutUrl } = await api.checkout(product.id, parsed.data)
      const url = new URL(checkoutUrl, window.location.origin)
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        throw new ApiError(502, 'payment_provider_unavailable')
      }
      // Leave the page busy: the browser is heading to the payment page.
      window.location.assign(url.toString())
    } catch (err) {
      setBuying(false)
      if (err instanceof ApiError) {
        if (err.status === 401) {
          navigate(signInPath)
          return
        }
        if (err.code === 'already_owned') {
          navigate('/library')
          return
        }
        const phoneIssue = err.issues.phone?.[0]
        if (phoneIssue) {
          setPhoneError(
            'Use an Indonesian mobile number, like 0812 3456 7890 or +62 812 3456 7890.',
          )
          phoneRef.current?.focus()
          return
        }
      }
      setFormError(errorMessage(err))
    }
  }

  return (
    <Card className="p-6 sm:p-7">
      <p className="eyebrow">One-time price</p>
      <p className="mt-2 text-5xl font-semibold tracking-tight tabular-nums">
        {price}
      </p>
      <p className="mt-3 text-sm text-muted">{KIND_DELIVERY[product.kind]}</p>

      <div className="mt-6 border-t border-rule pt-6">
        {owned ? (
          <div className="flex flex-col gap-4">
            <p className="flex items-center gap-2 font-medium text-success">
              <CircleCheck aria-hidden="true" className="size-5" />
              You own this
            </p>
            <ButtonLink
              to="/library"
              size="lg"
              className="w-full flex-row-reverse"
              icon={<ArrowRight aria-hidden="true" className="size-5" />}
            >
              Open in library
            </ButtonLink>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
            <Field
              label="WhatsApp or mobile number"
              hint="Our payment provider, Mayar, needs it for your invoice."
              error={phoneError}
            >
              {(control) => (
                <Input
                  {...control}
                  ref={phoneRef}
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="0812 3456 7890"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value)
                    if (phoneError) setPhoneError(undefined)
                  }}
                />
              )}
            </Field>
            <Button
              type="submit"
              variant="accent"
              size="lg"
              className="w-full"
              loading={buying}
              disabled={
                status === 'loading' || (Boolean(user) && !ownershipKnown)
              }
            >
              {buying ? 'Opening checkout…' : `Buy for ${price}`}
            </Button>
            {!user && status !== 'loading' && (
              <p className="text-center text-sm text-muted">
                You will sign in with your email first. No password needed.
              </p>
            )}
            {formError && <Notice tone="error">{formError}</Notice>}
          </form>
        )}
      </div>

      <ul className="mt-6 space-y-3 border-t border-rule pt-6 text-sm">
        <li className="flex gap-3">
          <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Delivered to your library the moment payment confirms.
        </li>
        <li className="flex gap-3">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Pay with QRIS, e-wallets, virtual accounts or cards through Mayar.
        </li>
        <li className="flex gap-3">
          <Archive aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Yours to keep. Copy or download again any time.
        </li>
      </ul>
    </Card>
  )
}

function LockedPreview({
  product,
  owned,
}: {
  product: ProductDetail
  owned: boolean
}) {
  return (
    <section aria-labelledby="preview-title" className="mt-14">
      <h2 id="preview-title" className="eyebrow">
        Preview
      </h2>
      <div className="mt-4 overflow-hidden rounded-panel border border-ink bg-ink text-paper">
        <div className="flex items-center justify-between gap-3 border-b border-paper/15 px-5 py-3 font-mono text-xs text-paper/70">
          <span>
            {product.kind === 'pack' ? 'pack/start-here.txt' : 'prompt.txt'}
          </span>
          <span>Opening lines</span>
        </div>
        {product.previewText ? (
          <p className="px-5 pt-5 font-mono text-sm leading-relaxed whitespace-pre-wrap text-paper">
            {product.previewText}
          </p>
        ) : null}
        <div className="relative px-5 pt-3 pb-6">
          <div
            aria-hidden="true"
            className="space-y-1.5 font-mono text-sm leading-relaxed text-paper/80 blur-[5px] select-none"
          >
            {LOCKED_LINES.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          <div className="absolute inset-0 grid place-items-center bg-linear-to-b from-ink/10 via-ink/55 to-ink px-4">
            <p className="inline-flex items-center gap-2 rounded-full bg-volt px-4 py-2 text-center text-sm font-semibold text-ink">
              <Lock aria-hidden="true" className="size-4 shrink-0" />
              {owned
                ? 'The full text is in your library'
                : 'The paid part continues after purchase'}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}

function PackContents({ product }: { product: ProductDetail }) {
  if (product.kind !== 'pack') return null
  const total = product.files.reduce((sum, f) => sum + f.sizeBytes, 0)
  return (
    <section aria-labelledby="contents-title" className="mt-14">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="contents-title" className="eyebrow">
          What you download
        </h2>
        {product.files.length > 0 && (
          <p className="text-sm text-muted">
            {pluralize(product.files.length, 'file')}, {formatBytes(total)}
          </p>
        )}
      </div>
      {product.files.length === 0 ? (
        <p className="mt-4 text-muted">
          The download is being prepared and will be in your library.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-rule border-y border-rule">
          {product.files.map((file) => (
            <li
              key={file.fileName}
              className="flex items-center justify-between gap-4 py-4"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-paper-sunk">
                  <Archive aria-hidden="true" className="size-4" />
                </span>
                <span className="truncate font-medium">{file.fileName}</span>
              </span>
              <span className="shrink-0 text-sm text-muted tabular-nums">
                {formatBytes(file.sizeBytes)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function ProductPage() {
  const { slug = '' } = useParams()
  const { user } = useSession()
  const product = useResource(`product:${slug}`, (signal) =>
    api.product(slug, signal),
  )
  const library = useResource(user ? `library:${user.id}` : null, (signal) =>
    api.library(signal),
  )

  const loaded = product.status === 'success' ? product.data : null
  useDocumentTitle(
    loaded
      ? loaded.title
      : product.status === 'error' && product.error.status === 404
        ? 'Not found'
        : 'Loading',
  )

  if (product.status === 'loading' || product.status === 'idle') {
    return <ProductSkeleton />
  }

  if (product.status === 'error') {
    if (product.error.status === 404) {
      return (
        <div className="page-x pt-16">
          <EmptyState
            title="This prompt is not on the shelf."
            action={<ButtonLink to="/browse">Browse the shop</ButtonLink>}
          >
            It may have been renamed or retired. Everything currently for sale
            is in the shop.
          </EmptyState>
        </div>
      )
    }
    return (
      <div className="page-x pt-16">
        <Notice
          tone="error"
          title="This page did not load."
          action={
            <Button size="sm" variant="outline" onClick={product.reload}>
              Try again
            </Button>
          }
        >
          {errorMessage(product.error)}
        </Notice>
      </div>
    )
  }

  const p = product.data
  const owned = Boolean(library.data?.some((item) => item.productId === p.id))
  // Signed out: nothing to check. Signed in: wait for the library (or give up on error).
  const ownershipKnown =
    !user || library.status === 'success' || library.status === 'error'

  return (
    <article className="page-x pt-8 sm:pt-10">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
          <li>
            <Link to="/browse" className="hover:text-ink hover:underline">
              Shop
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="size-3.5" />
          </li>
          <li>
            <Link
              to={`/browse?category=${p.category}`}
              className="hover:text-ink hover:underline"
            >
              {categoryLabel(p.category)}
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="size-3.5" />
          </li>
          <li aria-current="page" className="truncate text-ink">
            {p.title}
          </li>
        </ol>
      </nav>

      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <KindBadge kind={p.kind} />
            <span className="eyebrow">{categoryLabel(p.category)}</span>
          </div>
          <h1 className="mt-6 text-headline font-semibold text-balance">
            {p.title}
          </h1>
          <p className="mt-6 max-w-2xl text-xl leading-relaxed text-pretty sm:text-2xl sm:leading-snug">
            {p.summary}
          </p>

          {p.description && (
            <section aria-labelledby="about-title" className="mt-12">
              <h2 id="about-title" className="eyebrow">
                What it does
              </h2>
              <div className="mt-4 max-w-2xl space-y-4 text-[1.0625rem] leading-relaxed text-ink-soft">
                {paragraphs(p.description).map((para) => (
                  <p key={para} className="whitespace-pre-line">
                    {para}
                  </p>
                ))}
              </div>
            </section>
          )}

          <LockedPreview product={p} owned={owned} />
          <PackContents product={p} />
        </div>

        <aside
          aria-label="Purchase"
          className="lg:sticky lg:top-24 lg:self-start"
        >
          <BuyPanel product={p} owned={owned} ownershipKnown={ownershipKnown} />
        </aside>
      </div>
    </article>
  )
}
