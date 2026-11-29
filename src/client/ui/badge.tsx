import type { ReactNode } from 'react'
import { cx } from './cx'

export type BadgeTone =
  | 'neutral'
  | 'ink'
  | 'volt'
  | 'success'
  | 'warn'
  | 'danger'
  | 'outline'

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-paper-sunk text-ink',
  ink: 'bg-ink text-paper',
  volt: 'bg-volt text-ink',
  success: 'bg-success-soft text-success',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  outline: 'border border-line-strong text-ink',
}

export function Badge({
  tone = 'neutral',
  icon,
  className,
  children,
}: {
  tone?: BadgeTone
  icon?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cx(
        'inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-semibold tracking-wide',
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  )
}
