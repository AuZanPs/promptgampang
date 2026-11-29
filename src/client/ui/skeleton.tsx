import type { ReactNode } from 'react'
import { cx } from './cx'

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cx(
        'animate-pulse rounded-md bg-paper-sunk motion-reduce:animate-none',
        className,
      )}
    />
  )
}

/** Wraps placeholder shapes and tells assistive tech what is loading. */
export function LoadingRegion({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className} aria-busy="true">
      <span className="sr-only" aria-live="polite">
        {label}
      </span>
      {children}
    </div>
  )
}
