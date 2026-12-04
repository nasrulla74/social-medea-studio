import type { LucideIcon } from 'lucide-react'

import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface ClientStatCardProps {
  label: string
  value: number
  icon: LucideIcon
  description?: string
  selected?: boolean
  onClick?: () => void
  className?: string
}

export function ClientStatCard({
  label,
  value,
  icon: Icon,
  description,
  selected = false,
  onClick,
  className,
}: ClientStatCardProps) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 text-[12px] text-muted-foreground">
          {label}
        </span>

        <Icon
          className="size-4 shrink-0 text-muted-foreground"
          strokeWidth={1.7}
          aria-hidden="true"
        />
      </div>

      <div className="text-[22px] font-semibold leading-tight tabular-nums text-card-foreground">
        {value.toLocaleString()}
      </div>

      {description && (
        <div className="min-w-0 wrap-anywhere text-[11px] text-muted-foreground">
          {description}
        </div>
      )}
    </>
  )

  return (
    <Card
      className={cn(
        'min-w-0 gap-0 rounded-md p-0 shadow-none',
        selected && 'border-ring bg-muted',
        className
      )}
    >
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          aria-pressed={selected}
          className={cn(
            'flex min-h-[76px] w-full min-w-0 flex-col',
            'gap-1 rounded-md p-2.5 text-left',
            'transition-colors motion-reduce:transition-none',
            !selected && 'hover:bg-muted/50',
            'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'
          )}
        >
          {content}
        </button>
      ) : (
        <div className="flex min-h-[76px] min-w-0 flex-col gap-1 p-2.5">
          {content}
        </div>
      )}
    </Card>
  )
}
