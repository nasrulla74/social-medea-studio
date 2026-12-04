import {
  CLIENT_STATUS_LABELS,
} from '@social-medea/shared-types'

import type {
  ClientStatus,
} from '@social-medea/shared-types'

import { cn } from '@/lib/utils'

interface ClientStatusBadgeProps {
  status: ClientStatus
  className?: string
}

const statusColors: Record<ClientStatus, string> = {
  lead: 'bg-neutral',
  onboarding: 'bg-info',
  active: 'bg-success',
  on_hold: 'bg-warning',
  inactive: 'bg-neutral',
  archived: 'bg-neutral',
}

export function ClientStatusBadge({
  status,
  className,
}: ClientStatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5',
        'whitespace-nowrap text-[12px]',
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-1.5 shrink-0 rounded-full',
          statusColors[status]
        )}
      />

      {CLIENT_STATUS_LABELS[status]}
    </span>
  )
}
