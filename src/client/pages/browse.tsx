import { Search, SearchX, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ProductCard, ProductGridSkeleton } from '../components/product-card'
import { api, type Category, type ProductKind } from '../lib/api'
import { CATEGORIES, categoryLabel, isCategory } from '../lib/catalog'
import { pluralize } from '../lib/format'
import { useDocumentTitle } from '../lib/use-document-title'
import { useResource } from '../lib/use-resource'
import { Button } from '../ui/button'
import { cx } from '../ui/cx'
import { EmptyState, Notice } from '../ui/notice'

const SEARCH_DELAY_MS = 300

const KIND_FILTERS: ReadonlyArray<{ id: ProductKind | null; label: string }> = [
  { id: null, label: 'All formats' },
  { id: 'prompt', label: 'Prompts' },
  { id: 'pack', label: 'Packs' },
]

const chip = (active: boolean) =>
  cx(
    'inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors duration-150',
    active
      ? 'border-ink bg-ink text-paper'
      : 'border-rule bg-paper-raised text-ink hover:border-ink',
  )

export function BrowsePage() {
  const [params, setParams] = useSearchParams()
  const rawCategory = params.get('category')
  const category: Category | null = isCategory(rawCategory) ? rawCategory : null
  const rawKind = params.get('kind')
  const kind: ProductKind | null =
    rawKind === 'prompt' || rawKind === 'pack' ? rawKind : null
  const urlQuery = (params.get('q') ?? '').slice(0, 80)

  useDocumentTitle(category ? `${categoryLabel(category)} prompts` : 'Browse')

  // The box updates at once; the URL (and the request) follow after a pause.
  const [draft, setDraft] = useState(urlQuery)
  const lastPushed = useRef(urlQuery)
  useEffect(() => {
    if (urlQuery !== lastPushed.current) {
      lastPushed.current = urlQuery
      setDraft(urlQuery)
    }
  }, [urlQuery])

  useEffect(() => {
    const next = draft.trim()
    if (next === urlQuery.trim()) return
    const timer = window.setTimeout(() => {
      lastPushed.current = next
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          if (next) p.set('q', next)
          else p.delete('q')
          return p
        },
        { replace: true },
      )
    }, SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [draft, urlQuery, setParams])

  const setFilter = (key: 'category' | 'kind', value: string | null) => {
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        if (value) p.set(key, value)
        else p.delete(key)
        return p
      },
      { replace: true, preventScrollReset: true },
    )
  }

  const clearAll = () => {
    lastPushed.current = ''
    setDraft('')
    setParams(new URLSearchParams(), { replace: true })
  }

  const query = urlQuery.trim()
  const products = useResource(`browse:${category ?? ''}:${query}`, (signal) =>
    api.products(
      { category: category ?? undefined, q: query || undefined },
      signal,
    ),
  )

  const visible = useMemo(
    () => (products.data ?? []).filter((p) => (kind ? p.kind === kind : true)),
    [products.data, kind],
  )

  const searchId = useId()
  const hasFilters = Boolean(category || kind || query)
  const loadingFirst = products.status === 'loading' && !products.data
  const refreshing = products.status === 'loading' && Boolean(products.data)

  return (
    <div className="page-x pt-12 sm:pt-16">
      <header className="flex flex-col gap-6 border-b border-ink pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow">The shop</p>
          <h1 className="mt-3 text-headline font-semibold">
            {category ? (
              <>
                {categoryLabel(category)}{' '}
                <span className="font-serif font-normal italic">prompts</span>
              </>
            ) : (
              <>
                Every prompt,{' '}
                <span className="font-serif font-normal italic">one shelf</span>
              </>
            )}
          </h1>
        </div>

        {/* biome-ignore lint/a11y/useSemanticElements: role on the form keeps support in older browsers */}
        <form
          role="search"
          className="w-full lg:max-w-md"
          onSubmit={(e) => {
            e.preventDefault()
            const next = draft.trim()
            lastPushed.current = next
            setParams(
              (prev) => {
                const p = new URLSearchParams(prev)
                if (next) p.set('q', next)
                else p.delete('q')
                return p
              },
              { replace: true },
            )
          }}
        >
          <label htmlFor={searchId} className="sr-only">
            Search prompts
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted"
            />
            <input
              id={searchId}
              type="search"
              value={draft}
              maxLength={80}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Search captions, pitch decks, lesson plans…"
              autoComplete="off"
              enterKeyHint="search"
              className="h-14 w-full rounded-full border border-line-strong bg-paper-raised pr-12 pl-12 text-base placeholder:text-muted hover:border-ink focus-visible:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-search-cancel-button]:appearance-none"
            />
            {draft && (
              <button
                type="button"
                onClick={() => {
                  setDraft('')
                  document.getElementById(searchId)?.focus()
                }}
                className="absolute top-1/2 right-2 grid size-10 -translate-y-1/2 place-items-center rounded-full hover:bg-paper-sunk"
              >
                <X aria-hidden="true" className="size-4" />
                <span className="sr-only">Clear search</span>
              </button>
            )}
          </div>
        </form>
      </header>

      <div className="flex flex-col gap-4 py-6 lg:flex-row lg:items-center lg:justify-between">
        <fieldset className="-mx-4 min-w-0 px-4 sm:mx-0 sm:px-0">
          <legend className="sr-only">Category</legend>
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible">
            <button
              type="button"
              aria-pressed={category === null}
              onClick={() => setFilter('category', null)}
              className={chip(category === null)}
            >
              All
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={category === c.id}
                onClick={() =>
                  setFilter('category', category === c.id ? null : c.id)
                }
                className={chip(category === c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="shrink-0">
          <legend className="sr-only">Format</legend>
          <div className="inline-flex rounded-full border border-rule bg-paper-raised p-1">
            {KIND_FILTERS.map((k) => (
              <button
                key={k.label}
                type="button"
                aria-pressed={kind === k.id}
                onClick={() => setFilter('kind', k.id)}
                className={cx(
                  'h-8 rounded-full px-3.5 text-sm font-medium transition-colors',
                  kind === k.id ? 'bg-ink text-paper' : 'hover:bg-paper-sunk',
                )}
              >
                {k.label}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <p aria-live="polite" className="mb-5 text-sm text-muted">
        {loadingFirst
          ? 'Loading prompts…'
          : products.status === 'error'
            ? ''
            : `${pluralize(visible.length, 'result')}${query ? ` for “${query}”` : ''}`}
      </p>

      {loadingFirst ? (
        <ProductGridSkeleton count={6} />
      ) : products.status === 'error' && !products.data ? (
        <Notice
          tone="error"
          title="We could not load the shop."
          action={
            <Button size="sm" variant="outline" onClick={products.reload}>
              Try again
            </Button>
          }
        >
          Check your connection, then try again.
        </Notice>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<SearchX aria-hidden="true" className="size-5" />}
          title={query ? `Nothing matches “${query}”` : 'Nothing here yet'}
          action={
            hasFilters ? (
              <Button variant="outline" onClick={clearAll}>
                Clear filters
              </Button>
            ) : undefined
          }
        >
          {hasFilters
            ? 'Try a shorter search, or look across every category.'
            : 'New prompts are being tested. Check back soon.'}
        </EmptyState>
      ) : (
        <ul
          className={cx(
            'grid gap-4 transition-opacity duration-200 sm:grid-cols-2 lg:grid-cols-3',
            refreshing && 'opacity-60',
          )}
        >
          {visible.map((p) => (
            <li key={p.id}>
              <ProductCard product={p} headingLevel="h2" />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
