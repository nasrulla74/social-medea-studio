import type {
  ClientContact,
} from '@social-medea/shared-types'

import type {
  ContactLifecycleAction,
} from '../../hooks/use-client-contacts'

import { Button } from '@/components/ui/button'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'

const actionLabels: Record<ContactLifecycleAction, string> = {
  primary: 'Set primary contact',
  activate: 'Activate contact',
  deactivate: 'Deactivate contact',
  archive: 'Archive contact',
  restore: 'Restore contact',
}

const descriptions: Record<ContactLifecycleAction, string> = {
  primary:
    'This contact will replace any existing primary contact.',
  activate:
    'This contact will become active.',
  deactivate:
    'This contact will become inactive and lose its primary designation.',
  archive:
    'The contact will be archived. Its information will be retained.',
  restore:
    'The contact will be restored as inactive.',
}

interface ContactActionDialogProps {
  contact: ClientContact
  action: ContactLifecycleAction
  isPending: boolean
  isOnline: boolean
  error?: string | null
  onClose: () => void
  onConfirm: () => void
}

export function ContactActionDialog({
  contact,
  action,
  isPending,
  isOnline,
  error,
  onClose,
  onConfirm,
}: ContactActionDialogProps) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isPending) onClose()
      }}
    >
      <DialogContent
        showCloseButton={!isPending}
        className="gap-3 sm:max-w-[420px]"
      >
        <DialogHeader>
          <DialogTitle>
            {actionLabels[action]}
          </DialogTitle>

          <DialogDescription>
            {descriptions[action]}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border border-border bg-muted p-3">
          <p className="text-sm font-medium">
            {contact.firstName} {contact.lastName}
          </p>

          <p className="text-xs text-muted-foreground">
            {contact.jobTitle || contact.email || 'Contact'}
          </p>
        </div>

        {!isOnline && (
          <p className="text-xs text-warning">
            Connection unavailable.
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-md border border-danger/20 bg-danger/5 p-2 text-xs text-danger"
          >
            {error}
          </p>
        )}

        <DialogFooter>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={onClose}
          >
            Cancel
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={isPending || !isOnline}
            onClick={onConfirm}
          >
            {isPending
              ? 'Processing...'
              : actionLabels[action]}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
