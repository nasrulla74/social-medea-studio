import {
  CLIENT_TYPE_LABELS,
} from '@social-medea/shared-types'

import type {
  ClientType,
} from '@social-medea/shared-types'

import { cn } from '@/lib/utils'

interface ClientTypeLabelProps {
  type: ClientType
  className?: string
}

export function ClientTypeLabel({
  type,
  className,
}: ClientTypeLabelProps) {
  return (
    <span
      className={cn(
        'text-[12px] text-muted-foreground',
        className
      )}
    >
      {CLIENT_TYPE_LABELS[type]}
    </span>
  )
}
