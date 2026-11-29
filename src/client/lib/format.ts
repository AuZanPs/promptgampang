const idr = new Intl.NumberFormat('en-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

/** Whole rupiah, e.g. "IDR 49,000" in the en-ID locale. */
export function formatIdr(amount: number): string {
  return idr.format(amount)
}

const integer = new Intl.NumberFormat('en-ID', { maximumFractionDigits: 0 })

export function formatCount(n: number): string {
  return integer.format(n)
}

const day = new Intl.DateTimeFormat('en-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const dayTime = new Intl.DateTimeFormat('en-ID', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

export function formatDate(date: Date): string {
  return Number.isNaN(date.getTime()) ? '' : day.format(date)
}

export function formatDateTime(date: Date): string {
  return Number.isNaN(date.getTime()) ? '' : dayTime.format(date)
}

const UNITS = ['B', 'KB', 'MB', 'GB'] as const

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return ''
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024
    unit++
  }
  const digits = unit === 0 || value >= 10 ? 0 : 1
  return `${value.toFixed(digits)} ${UNITS[unit]}`
}

export function pluralize(n: number, one: string, many = `${one}s`): string {
  return `${formatCount(n)} ${n === 1 ? one : many}`
}

/** "Launch Week Kit!" -> "launch-week-kit" */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '')
}
