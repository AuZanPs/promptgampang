import { FileText, Package } from 'lucide-react'
import type { OrderStatus, ProductKind, ProductStatus } from '../lib/api'
import { KIND_LABEL } from '../lib/catalog'
import { Badge, type BadgeTone } from '../ui/badge'

export function KindBadge({ kind }: { kind: ProductKind }) {
  return (
    <Badge
      tone={kind === 'pack' ? 'ink' : 'volt'}
      icon={
        kind === 'pack' ? (
          <Package aria-hidden="true" className="size-3.5" />
        ) : (
          <FileText aria-hidden="true" className="size-3.5" />
        )
      }
    >
      {KIND_LABEL[kind]}
    </Badge>
  )
}

const ORDER_TONE: Record<OrderStatus, BadgeTone> = {
  paid: 'success',
  pending: 'warn',
  expired: 'neutral',
  failed: 'danger',
}

const ORDER_LABEL: Record<OrderStatus, string> = {
  paid: 'Paid',
  pending: 'Pending',
  expired: 'Expired',
  failed: 'Failed',
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={ORDER_TONE[status]}>{ORDER_LABEL[status]}</Badge>
}

const PRODUCT_TONE: Record<ProductStatus, BadgeTone> = {
  published: 'success',
  draft: 'warn',
  archived: 'neutral',
}

const PRODUCT_LABEL: Record<ProductStatus, string> = {
  published: 'Published',
  draft: 'Draft',
  archived: 'Archived',
}

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  return <Badge tone={PRODUCT_TONE[status]}>{PRODUCT_LABEL[status]}</Badge>
}
