import type {
  ClientSummary,
} from '@social-medea/shared-types'

import { cn } from '@/lib/utils'

import { ClientAvatar } from './ClientAvatar'

interface ClientIdentityProps {
  client: Pick<
    ClientSummary,
    'name' | 'code' | 'logoUrl'
  >

  onClick?: () => void
  className?: string
}

export function ClientIdentity({
  client,
  onClick,
  className,
}: ClientIdentityProps) {
  const content = (
    <>
      <ClientAvatar
        name={client.name}
        logoUrl={client.logoUrl}
      />

      <span className="flex min-w-0 flex-col gap-0.5">
        <span
          className="truncate text-[13px] font-medium"
          title={client.name}
        >
          {client.name}
        </span>

        <span className="text-[11px] text-muted-foreground">
          {client.code}
        </span>
      </span>
    </>
  )

  const classes = cn(
    'flex min-w-0 items-center gap-2.5',
    className
  )

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          classes,
          'cursor-pointer rounded-md text-left',
          'hover:underline focus-visible:outline',
          'focus-visible:outline-ring'
        )}
      >
        {content}
      </button>
    )
  }

  return (
    <div className={classes}>
      {content}
    </div>
  )
}
