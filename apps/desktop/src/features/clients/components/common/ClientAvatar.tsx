import { useState } from 'react'

import { cn } from '@/lib/utils'

interface ClientAvatarProps {
  name: string
  logoUrl?: string | null
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

const sizes = {
  sm: 'size-7 text-[10px]',
  md: 'size-9 text-[12px]',
  lg: 'size-12 text-[16px]',
  xl: 'size-16 text-[22px]',
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase() || '?'
}

export function ClientAvatar({
  name,
  logoUrl,
  size = 'md',
  className,
}: ClientAvatarProps) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null)

  const showLogo =
    Boolean(logoUrl) &&
    failedUrl !== logoUrl

  return (
    <div
      className={cn(
        'inline-flex shrink-0 items-center',
        'justify-center overflow-hidden rounded-md',
        'border border-border bg-muted',
        'font-semibold text-muted-foreground',
        sizes[size],
        className
      )}
      aria-hidden="true"
    >
      {showLogo && logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          className="size-full object-cover"
          loading="lazy"
          onError={() => setFailedUrl(logoUrl)}
        />
      ) : (
        getInitials(name)
      )}
    </div>
  )
}
