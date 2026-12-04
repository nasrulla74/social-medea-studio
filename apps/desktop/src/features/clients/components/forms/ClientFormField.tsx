import type {
  ReactNode,
} from 'react'

import { cn } from '@/lib/utils'

interface ClientFormFieldProps {
  label: string
  htmlFor: string
  required?: boolean
  error?: string
  description?: string
  className?: string
  children: ReactNode
}

export function ClientFormField({
  label,
  htmlFor,
  required = false,
  error,
  description,
  className,
  children,
}: ClientFormFieldProps) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-1',
        className
      )}
    >
      <label
        htmlFor={htmlFor}
        className="text-xs font-medium"
      >
        {label}
        {required && (
          <span className="ml-0.5 text-danger">
            *
          </span>
        )}
      </label>

      {children}

      {description && !error && (
        <p className="text-[11px] text-muted-foreground">
          {description}
        </p>
      )}

      {error && (
        <p
          id={`${htmlFor}-error`}
          role="alert"
          className="text-[11px] text-danger"
        >
          {error}
        </p>
      )}
    </div>
  )
}
