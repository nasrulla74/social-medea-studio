import { useState } from 'react'

import {
  Archive,
  Info,
  LoaderCircle,
  CircleAlert,
} from 'lucide-react'

import type {
  ClientDirectoryItem,
  ArchiveClientRequest,
} from '@social-medea/shared-types'

import { Button } from '@/components/ui/button'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import {
  ClientIdentity,
  ClientStatusBadge,
} from '../common'

import {
  archiveClientSchema,
} from '../../schemas/client-lifecycle.schema'

interface ClientArchiveDialogProps {
  client: ClientDirectoryItem
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (request: ArchiveClientRequest) => void
  isPending?: boolean
  isOnline?: boolean
  isPaused?: boolean
  error?: string | null
}

const MAX_REASON_LENGTH = 500

export function ClientArchiveDialog({
  client,
  open,
  onOpenChange,
  onConfirm,
  isPending = false,
  isOnline = true,
  isPaused = false,
  error = null,
}: ClientArchiveDialogProps) {
  const [reason, setReason] = useState('')

  const [validationError, setValidationError] =
    useState<string | null>(null)

  function handleOpenChange(nextOpen: boolean) {
    if (isPending) return

    onOpenChange(nextOpen)
  }

  function handleConfirm() {
    if (!isOnline) return
    if (isPending) return

    const result = archiveClientSchema.safeParse({
      reason: reason.trim() || undefined,
    })

    if (!result.success) {
      setValidationError(
        result.error.issues[0]?.message ??
          'Invalid archive request.'
      )

      return
    }

    setValidationError(null)
    onConfirm(result.data)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
    >
      <DialogContent
        showCloseButton={!isPending}
        className="gap-3 rounded-lg border border-border bg-card text-card-foreground shadow-lg sm:max-w-[420px]"
      >
        <DialogHeader>
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-muted">
              <Archive
                className="size-4"
                aria-hidden="true"
              />
            </div>

            <DialogTitle className="text-[15px] font-semibold">
              Archive client
            </DialogTitle>
          </div>

          <DialogDescription className="text-xs">
            Are you sure you want to archive this client?
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-md border border-border p-2.5">
          <div className="min-w-0 flex-1">
            <ClientIdentity client={client} />
          </div>

          <div className="shrink-0">
            <ClientStatusBadge status={client.status} />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="client-archive-reason"
            className="text-xs font-medium"
          >
            Reason (optional)
          </label>

          <textarea
            id="client-archive-reason"
            value={reason}
            disabled={isPending}
            maxLength={MAX_REASON_LENGTH}
            rows={3}
            placeholder="Enter a reason for archiving..."
            aria-invalid={!!validationError}
            aria-describedby="client-archive-reason-count"
            onChange={(event) => {
              setReason(event.target.value)
              setValidationError(null)
            }}
            className="min-h-16 max-h-40 w-full min-w-0 resize-y rounded-md border border-input bg-background px-2.5 py-2 text-xs outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          />

          <span
            id="client-archive-reason-count"
            className="text-right text-[11px] tabular-nums text-muted-foreground"
          >
            {reason.length}/{MAX_REASON_LENGTH}
          </span>
        </div>

        <div className="flex min-w-0 items-start gap-2 rounded-md bg-muted/60 p-2.5">
          <Info
            className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />

          <p className="min-w-0 flex-1 wrap-anywhere text-[11px] leading-relaxed text-muted-foreground">
            Archived clients are hidden from the default
            directory. Their associated records are retained,
            and the client can be restored later.
          </p>
        </div>

        {isPaused && (
          <div
            role="status"
            className="flex min-w-0 items-start gap-2 rounded-md border border-border bg-muted p-2.5 text-xs text-muted-foreground"
          >
            <Info
              className="size-4 shrink-0"
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 wrap-anywhere">
              Waiting for a network connection.
              The pending operation may resume automatically.
            </span>
          </div>
        )}

        {(validationError || error) && !isPaused && (
          <div
            role="alert"
            className="flex min-w-0 items-start gap-2 rounded-md border border-danger/20 bg-danger/5 p-2.5 text-xs text-danger"
          >
            <CircleAlert
              className="size-4 shrink-0"
              aria-hidden="true"
            />

            <span className="min-w-0 flex-1 wrap-anywhere">
              {validationError || error}
            </span>
          </div>
        )}

        <DialogFooter className="gap-2 rounded-b-lg px-3 py-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={
              isPending || !isOnline || client.status === 'archived'
            }
            onClick={handleConfirm}
          >
            {isPending ? (
              <LoaderCircle
                className="size-3.5 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <Archive
                className="size-3.5"
                aria-hidden="true"
              />
            )}

            {isPaused
              ? 'Waiting for connection...'
              : isPending
                ? 'Archiving...'
                : !isOnline
                  ? 'Offline'
                  : error
                    ? 'Try again'
                    : 'Archive client'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
