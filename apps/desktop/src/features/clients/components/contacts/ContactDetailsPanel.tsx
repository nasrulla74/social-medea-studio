import { X, Pencil, Star } from 'lucide-react'

import {
  CONTACT_ROLE_LABELS,
  COMMUNICATION_CHANNEL_LABELS,
} from '@social-medea/shared-types'

import type {
  ClientContact,
} from '@social-medea/shared-types'

import { IconButton } from '@/components/common/IconButton'

interface ContactDetailsPanelProps {
  contact: ClientContact
  onClose: () => void
  onEdit: () => void
  disabled?: boolean
}

function DetailField({
  label,
  value,
}: {
  label: string
  value?: string | null
}) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-[11px] text-muted-foreground">
        {label}
      </p>

      <p className="wrap-anywhere text-xs font-medium">
        {value || '—'}
      </p>
    </div>
  )
}

export function ContactDetailsPanel({
  contact,
  onClose,
  onEdit,
  disabled = false,
}: ContactDetailsPanelProps) {
  const name = [
    contact.firstName,
    contact.lastName,
  ].filter(Boolean).join(' ')

  const status = contact.archivedAt
    ? 'Archived'
    : contact.isActive
      ? 'Active'
      : 'Inactive'

  return (
    <aside className="w-full min-w-0 shrink-0 rounded-lg border border-border bg-card xl:w-[300px]">
      <header className="flex items-center justify-between border-b border-border px-3 py-2">
        <h3 className="text-xs font-semibold">
          Contact details
        </h3>

        <div className="flex items-center gap-1">
          {!contact.archivedAt && (
            <IconButton
              icon={Pencil}
              label="Edit contact"
              disabled={disabled}
              onClick={onEdit}
            />
          )}

          <IconButton
            icon={X}
            label="Close contact details"
            onClick={onClose}
          />
        </div>
      </header>

      <div className="flex flex-col gap-4 p-3">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-muted font-semibold">
            {contact.firstName.charAt(0).toUpperCase()}
            {contact.lastName?.charAt(0).toUpperCase()}
          </div>

          <div className="min-w-0">
            <h3 className="wrap-anywhere text-sm font-semibold">
              {name}
            </h3>

            <p className="text-xs text-muted-foreground">
              {contact.jobTitle || 'Contact'}
            </p>

            {contact.isPrimary && !contact.archivedAt && (
              <span className="mt-1 flex items-center gap-1 text-[11px]">
                <Star className="size-3" />
                Primary contact
              </span>
            )}
          </div>
        </div>

        <section className="grid grid-cols-2 gap-3 border-t border-border pt-3">
          <DetailField label="Status" value={status} />
          <DetailField label="Department" value={contact.department} />
        </section>

        <section className="flex flex-col gap-3 border-t border-border pt-3">
          <h4 className="text-xs font-semibold">
            Communication
          </h4>

          <DetailField label="Email" value={contact.email} />
          <DetailField label="Phone" value={contact.phone} />
          <DetailField label="Mobile" value={contact.mobile} />
          <DetailField label="WhatsApp" value={contact.whatsapp} />
          <DetailField label="Viber" value={contact.viber} />
          <DetailField label="Telegram" value={contact.telegram} />

          <DetailField
            label="Preferred channel"
            value={
              contact.preferredChannel
                ? COMMUNICATION_CHANNEL_LABELS[
                    contact.preferredChannel
                  ]
                : null
            }
          />

          <DetailField
            label="Language"
            value={contact.languageCode}
          />
        </section>

        <section className="space-y-2 border-t border-border pt-3">
          <h4 className="text-xs font-semibold">
            Responsibilities
          </h4>

          <div className="flex flex-wrap gap-1">
            {contact.roles.map((role) => (
              <span
                key={role}
                className="rounded-md border border-border bg-muted px-2 py-1 text-[11px]"
              >
                {CONTACT_ROLE_LABELS[role]}
              </span>
            ))}

            {contact.roles.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No roles assigned.
              </p>
            )}
          </div>
        </section>

        <section className="space-y-2 border-t border-border pt-3">
          <h4 className="text-xs font-semibold">
            Notes
          </h4>

          <p className="whitespace-pre-wrap wrap-anywhere text-xs">
            {contact.notes || 'No notes.'}
          </p>
        </section>

        <section className="space-y-3 border-t border-border pt-3">
          <DetailField
            label="Created"
            value={new Date(contact.createdAt).toLocaleString()}
          />

          <DetailField
            label="Last updated"
            value={new Date(contact.updatedAt).toLocaleString()}
          />
        </section>
      </div>
    </aside>
  )
}
