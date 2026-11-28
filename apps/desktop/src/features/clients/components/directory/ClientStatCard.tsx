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
        <span className="text-[12px] text-muted-foreground">
          {label}
        </span>

        <Icon
          className="size-4 shrink-0 text-muted-foreground"
          strokeWidth={1.7}
          aria-hidden="true"
        />
      </div>

      <div className="text-[24px] font-semibold leading-tight tabular-nums">
        {value.toLocaleString()}
      </div>

      {description && (
        <div className="text-[11px] text-muted-foreground">
          {description}
        </div>
      )}
    </>
  )

  return (
    <Card
      className={cn(
        'min-w-0 gap-0 rounded-md p-0 shadow-none',
        selected && 'border-ring',
        className
      )}
    >
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          aria-pressed={selected}
          className={cn(
            'flex min-h-[92px] w-full flex-col',
            'gap-2 rounded-md p-3 text-left',
            'transition-colors hover:bg-muted/50',
            'focus-visible:outline focus-visible:outline-ring'
          )}
        >
          {content}
        </button>
      ) : (
        <div className="flex min-h-[92px] flex-col gap-2 p-3">
          {content}
        </div>
      )}
    </Card>
  )
}
