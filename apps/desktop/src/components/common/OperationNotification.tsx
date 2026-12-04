import { useEffect } from 'react'

import {
  CircleCheck,
  CircleAlert,
  Info,
  X,
} from 'lucide-react'

import { cn } from '@/lib/utils'
import { IconButton } from './IconButton'

export interface OperationFeedback {
  id: string
  type: 'success' | 'error' | 'info'
  title: string
  description?: string
}

interface OperationNotificationProps {
  feedback: OperationFeedback
  onDismiss: () => void
  duration?: number
}

const FEEDBACK_ICONS = {
  success: CircleCheck,
  error: CircleAlert,
  info: Info,
}

export function OperationNotification({
  feedback,
  onDismiss,
  duration = 5000,
}: OperationNotificationProps) {
  const Icon = FEEDBACK_ICONS[feedback.type]

  useEffect(() => {
    if (
      duration <= 0 ||
      feedback.type === 'error'
    ) {
      return
    }

    const timer = window.setTimeout(
      onDismiss,
      duration
    )

    return () => window.clearTimeout(timer)
  }, [feedback.id, feedback.type, duration, onDismiss])

  return (
    <div className="pointer-events-none fixed bottom-3 right-3 z-[60] w-[320px] max-w-[calc(100vw-1.5rem)]">
      <div
        role={
          feedback.type === 'error'
            ? 'alert'
            : 'status'
        }
        aria-atomic="true"
        className="pointer-events-auto flex min-w-0 max-h-[calc(100dvh-1.5rem)] items-start gap-2.5 overflow-x-hidden overflow-y-auto overscroll-contain rounded-md border border-border bg-card p-2.5 text-card-foreground shadow-lg"
      >
        <Icon
          className={cn(
            'mt-0.5 size-4 shrink-0',
            feedback.type === 'success' &&
              'text-emerald-600 dark:text-emerald-400',
            feedback.type === 'error' &&
              'text-red-600 dark:text-red-400',
            feedback.type === 'info' &&
              'text-muted-foreground'
          )}
          aria-hidden="true"
        />

        <div className="min-w-0 flex-1">
          <p className="min-w-0 wrap-anywhere text-xs font-semibold leading-snug">
            {feedback.title}
          </p>

          {feedback.description && (
            <p className="mt-1 min-w-0 wrap-anywhere text-[11px] leading-relaxed text-muted-foreground">
              {feedback.description}
            </p>
          )}
        </div>

        <IconButton
          icon={X}
          label="Dismiss notification"
          onClick={onDismiss}
          className="-mr-0.5 -mt-0.5 size-6 shrink-0"
        />
      </div>
    </div>
  )
}
