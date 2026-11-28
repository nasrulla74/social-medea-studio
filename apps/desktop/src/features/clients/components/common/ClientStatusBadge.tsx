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
  lead: 'bg-slate-400',
  onboarding: 'bg-slate-500',
  active: 'bg-emerald-500',
  on_hold: 'bg-amber-500',
  inactive: 'bg-zinc-400',
  archived: 'bg-zinc-500',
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
