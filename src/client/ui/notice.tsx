import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { cx } from './cx'

type Tone = 'info' | 'success' | 'error' | 'warn'

const tones: Record<Tone, string> = {
  info: 'border-rule bg-paper-raised text-ink',
  success: 'border-success/30 bg-success-soft text-success',
  error: 'border-danger/30 bg-danger-soft text-danger',
  warn: 'border-warn/30 bg-warn-soft text-warn',
}

const icons: Record<Tone, ReactNode> = {
  info: <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0" />,
  success: (
    <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
  ),
  error: <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />,
  warn: <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />,
}

/** An inline message. Errors are announced as alerts, the rest politely. */
export function Notice({
  tone = 'info',
  title,
  children,
  action,
  className,
}: {
  tone?: Tone
  title?: ReactNode
  children?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      aria-live={tone === 'error' ? undefined : 'polite'}
      className={cx(
        'flex flex-col gap-3 rounded-panel border px-4 py-3.5 sm:flex-row sm:items-start',
        tones[tone],
        className,
      )}
    >
      <div className="flex flex-1 gap-3">
        {icons[tone]}
        <div className="flex-1 text-sm leading-relaxed">
          {title && <p className="font-semibold">{title}</p>}
          {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
        </div>
      </div>
      {action && <div className="shrink-0 sm:self-center">{action}</div>}
    </div>
  )
}

/** A full-width empty or error state for a section. */
export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode
  title: ReactNode
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-line-strong px-6 py-14 text-center">
      {icon && (
        <div className="mb-5 grid size-12 place-items-center rounded-full bg-paper-sunk">
          {icon}
        </div>
      )}
      <h2 className="text-xl font-semibold tracking-tight text-balance">
        {title}
      </h2>
      {children && (
        <div className="mt-2 max-w-md text-muted text-pretty">{children}</div>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}
