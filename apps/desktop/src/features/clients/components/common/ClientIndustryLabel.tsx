import {
  CLIENT_INDUSTRY_LABELS,
} from '@social-medea/shared-types'

import type {
  ClientIndustry,
} from '@social-medea/shared-types'

import { cn } from '@/lib/utils'

interface ClientIndustryLabelProps {
  industry: ClientIndustry | null
  className?: string
}

export function ClientIndustryLabel({
  industry,
  className,
}: ClientIndustryLabelProps) {
  return (
    <span
      className={cn(
        'text-[12px]',
        !industry && 'text-muted-foreground',
        className
      )}
    >
      {industry
        ? CLIENT_INDUSTRY_LABELS[industry]
        : 'Unclassified'}
    </span>
  )
}
