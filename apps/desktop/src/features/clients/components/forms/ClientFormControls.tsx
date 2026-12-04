import type {
  ComponentProps,
  ReactNode,
} from 'react'

import { cn } from '@/lib/utils'

const controlClassName = cn(
  'h-8 w-full min-w-0 rounded-md',
  'border border-input bg-background',
  'px-2.5 text-xs text-foreground',
  'placeholder:text-muted-foreground',
  'focus-visible:outline-2',
  'focus-visible:outline-offset-1',
  'focus-visible:outline-ring',
  'disabled:cursor-not-allowed disabled:opacity-50',
  'aria-invalid:border-danger'
)

export function ClientFormInput({
  className,
  ...props
}: ComponentProps<'input'>) {
  return (
    <input
      {...props}
      className={cn(controlClassName, className)}
    />
  )
}

export function ClientFormSelect({
  className,
  children,
  ...props
}: ComponentProps<'select'>) {
  return (
    <select
      {...props}
      className={cn(controlClassName, className)}
    >
      {children}
    </select>
  )
}

export function ClientFormTextarea({
  className,
  ...props
}: ComponentProps<'textarea'>) {
  return (
    <textarea
      {...props}
      className={cn(
        controlClassName,
        'h-auto min-h-20 resize-y py-2',
        className
      )}
    />
  )
}

interface ClientFormSectionProps {
  title: string
  description?: string
  children: ReactNode
}

export function ClientFormSection({
  title,
  description,
  children,
}: ClientFormSectionProps) {
  return (
    <section
      className="flex min-w-0 flex-col gap-3"
    >
      <div className="border-b border-border pb-2">
        <h3 className="text-xs font-semibold">
          {title}
        </h3>

        {description && (
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {description}
          </p>
        )}
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        {children}
      </div>
    </section>
  )
}
