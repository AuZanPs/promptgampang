import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'
import type { ProductSummary } from '../lib/api'
import { categoryLabel } from '../lib/catalog'
import { formatIdr } from '../lib/format'
import { Skeleton } from '../ui/skeleton'
import { KindBadge } from './kind-badge'

export function ProductCard({
  product,
  headingLevel = 'h3',
}: {
  product: ProductSummary
  headingLevel?: 'h2' | 'h3'
}) {
  const Heading = headingLevel
  return (
    <Link
      to={`/p/${product.slug}`}
      className="group flex h-full flex-col rounded-card border border-rule bg-paper-raised p-5 transition-colors duration-200 ease-snap hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ink sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <KindBadge kind={product.kind} />
        <span className="eyebrow">{categoryLabel(product.category)}</span>
      </div>
      <Heading className="mt-10 text-[1.625rem] leading-[1.05] font-semibold tracking-tight text-balance">
        {product.title}
      </Heading>
      <p className="mt-3 mb-6 line-clamp-3 text-[0.9375rem] leading-relaxed text-muted">
        {product.summary}
      </p>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-rule pt-4">
        <span className="text-lg font-semibold tabular-nums">
          {formatIdr(product.priceIdr)}
        </span>
        <span
          aria-hidden="true"
          className="grid size-9 place-items-center rounded-full border border-rule transition-[background-color,border-color,transform] duration-200 ease-snap group-hover:-rotate-12 group-hover:border-ink group-hover:bg-volt motion-reduce:group-hover:rotate-0"
        >
          <ArrowUpRight className="size-4" />
        </span>
      </div>
    </Link>
  )
}

export function ProductCardSkeleton() {
  return (
    <div className="flex h-full flex-col rounded-card border border-rule bg-paper-raised p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-6 w-16 rounded-full" />
        <Skeleton className="h-3 w-20" />
      </div>
      <Skeleton className="mt-10 h-7 w-4/5" />
      <Skeleton className="mt-2 h-7 w-3/5" />
      <Skeleton className="mt-4 h-4 w-full" />
      <Skeleton className="mt-2 h-4 w-5/6" />
      <div className="mt-8 flex items-center justify-between border-t border-rule pt-4">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="size-9 rounded-full" />
      </div>
    </div>
  )
}

const SKELETON_KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] as const

export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {SKELETON_KEYS.slice(0, count).map((key) => (
        <li key={key}>
          <ProductCardSkeleton />
        </li>
      ))}
    </ul>
  )
}
