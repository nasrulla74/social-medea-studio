import { useState, useCallback } from 'react'
import { onlineManager } from '@tanstack/react-query'

import {
  Plus,
  Search,
  RefreshCw,
  Eye,
  Pencil,
  Star,
  Archive,
  ArchiveRestore,
  UserCheck,
  UserMinus,
} from 'lucide-react'

import {
  CONTACT_ROLE_LABELS,
} from '@social-medea/shared-types'

import type {
  ClientContact,
  EntityId,
} from '@social-medea/shared-types'

import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'
import { LoadingState } from '@/components/common/LoadingState'
import { ErrorState } from '@/components/common/ErrorState'

import {
  OperationNotification,
} from '@/components/common/OperationNotification'

import type {
  OperationFeedback,
} from '@/components/common/OperationNotification'

import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { cn } from '@/lib/utils'

import {
  useClientContacts,
  useCreateContact,
  useUpdateContact,
  useContactLifecycle,
} from '../../hooks/use-client-contacts'

import type {
  ContactLifecycleAction,
} from '../../hooks/use-client-contacts'

import type {
  ContactFormValues,
} from '../../schemas/contact.schema'

import { ContactFormDialog } from './ContactFormDialog'
import { ContactDetailsPanel } from './ContactDetailsPanel'
import { ContactActionDialog } from './ContactActionDialog'

type ContactFilter =
  | 'all'
  | 'active'
  | 'inactive'
  | 'archived'

type FormTarget =
  | { mode: 'create' }
  | { mode: 'edit'; contact: ClientContact }

interface ClientContactsPanelProps {
  clientId: EntityId
  readOnly?: boolean
  disabled?: boolean
}

function contactName(contact: ClientContact) {
  return [
    contact.firstName,
    contact.lastName,
  ].filter(Boolean).join(' ')
}

export function ClientContactsPanel({
  clientId,
  readOnly = false,
  disabled = false,
}: ClientContactsPanelProps) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] =
    useState<ContactFilter>('all')

  const [selectedId, setSelectedId] =
    useState<EntityId | null>(null)

  const [formTarget, setFormTarget] =
    useState<FormTarget | null>(null)

  const [actionTarget, setActionTarget] =
    useState<{
      contact: ClientContact
      action: ContactLifecycleAction
    } | null>(null)

  const [feedback, setFeedback] =
    useState<OperationFeedback | null>(null)

  const dismissFeedback = useCallback(() => {
    setFeedback(null)
  }, [])

  const isOnline = useOnlineStatus()

  const contacts = useClientContacts(clientId, true)
  const create = useCreateContact(clientId)
  const update = useUpdateContact(clientId)
  const lifecycle = useContactLifecycle(clientId)

  const isSaving =
    create.isPending || update.isPending

  const busy =
    isSaving || lifecycle.isPending

  const actionsDisabled =
    disabled ||
    readOnly ||
    busy ||
    !isOnline ||
    contacts.isFetching ||
    Boolean(formTarget || actionTarget)

  const records = contacts.data ?? []

  const selected = records.find(
    (contact) => contact.id === selectedId
  )

  const term = search.trim().toLowerCase()

  const visible = records.filter((contact) => {
    const archived = contact.archivedAt !== null

    if (filter === 'archived') {
      if (!archived) return false
    } else {
      if (archived) return false

      if (filter === 'active' && !contact.isActive) {
        return false
      }

      if (filter === 'inactive' && contact.isActive) {
        return false
      }
    }

    const searchable = [
      contactName(contact),
      contact.jobTitle,
      contact.department,
      contact.email,
      contact.phone,
      contact.mobile,
      contact.whatsapp,
      contact.viber,
      contact.telegram,
      ...contact.roles.map(
        (role) => CONTACT_ROLE_LABELS[role]
      ),
    ].filter(Boolean).join(' ').toLowerCase()

    return !term || searchable.includes(term)
  })

  function notify(title: string, description: string) {
    setFeedback({
      id: crypto.randomUUID(),
      type: 'success',
      title,
      description,
    })
  }

  async function saveContact(values: ContactFormValues) {
    if (
      !formTarget ||
      busy ||
      readOnly ||
      disabled ||
      !onlineManager.isOnline()
    ) {
      throw new Error('Contact changes are currently unavailable.')
    }

    const target = formTarget

    const result = target.mode === 'create'
      ? await create.mutateAsync(values)
      : await update.mutateAsync({
          contactId: target.contact.id,
          request: values,
        })

    setFormTarget(null)
    setFilter('all')
    setSearch('')
    setSelectedId(result.id)

    notify(
      target.mode === 'create'
        ? 'Contact created'
        : 'Contact updated',
      `${contactName(result)} has been saved.`
    )
  }

  function openAction(
    contact: ClientContact,
    action: ContactLifecycleAction
  ) {
    if (actionsDisabled) return

    lifecycle.reset()

    setActionTarget({
      contact,
      action,
    })
  }

  async function confirmAction() {
    if (
      !actionTarget ||
      busy ||
      readOnly ||
      disabled ||
      !onlineManager.isOnline()
    ) return

    try {
      const result = await lifecycle.mutateAsync({
        contactId: actionTarget.contact.id,
        action: actionTarget.action,
      })

      setActionTarget(null)

      notify(
        'Contact updated',
        `${contactName(result)} has been updated.`
      )
    } catch {
      // Mutation errors remain visible in the dialog.
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <section className="min-w-0 rounded-lg border border-border bg-card">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-3">
          <div>
            <h2 className="text-sm font-semibold">
              Contacts
            </h2>

            <p className="mt-1 text-xs text-muted-foreground">
              Manage contact information and responsibilities.
            </p>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={actionsDisabled}
            onClick={() => setFormTarget({ mode: 'create' })}
          >
            <Plus className="size-3.5" />
            Add Contact
          </Button>
        </header>

        <div className="flex flex-wrap items-center gap-2 p-3">
          <div className="relative min-w-[180px] flex-1">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />

            <input
              aria-label="Search contacts"
              placeholder="Search contacts..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-2 text-xs outline-none focus:ring-1 focus:ring-ring"
            />
          </div>

          <select
            aria-label="Filter contact status"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value as ContactFilter)
            }}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
          >
            <option value="all">All contacts</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </select>

          <IconButton
            icon={RefreshCw}
            label="Refresh contacts"
            disabled={contacts.isFetching || busy}
            onClick={() => {
              void contacts.refetch()
            }}
          />
        </div>

        {readOnly && (
          <p className="px-3 pb-3 text-xs text-muted-foreground">
            This client is archived. Contacts are read-only.
          </p>
        )}

        {!isOnline && (
          <p className="px-3 pb-3 text-xs text-warning">
            Offline — contact changes are unavailable.
          </p>
        )}
      </section>

      {contacts.isPending ? (
        <LoadingState title="Loading contacts..." />
      ) : contacts.isError ? (
        <ErrorState
          title="Unable to load contacts"
          description={contacts.error?.message}
          onRetry={() => {
            void contacts.refetch()
          }}
        />
      ) : (
        <div className="flex min-w-0 flex-col items-start gap-3 xl:flex-row">
          <section className="w-full min-w-0 flex-1 overflow-hidden rounded-lg border border-border bg-card">
            <div className="overflow-x-auto">
              <table
                aria-label="Client contacts"
                className="w-full min-w-[650px] border-collapse text-left text-xs"
              >
                <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">
                      Name
                    </th>

                    <th className="px-3 py-2 font-medium">
                      Contact
                    </th>

                    <th className="px-3 py-2 font-medium">
                      Roles
                    </th>

                    <th className="px-3 py-2 font-medium">
                      Status
                    </th>

                    <th className="w-[170px] px-3 py-2 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {visible.map((contact) => {
                    const archived = Boolean(contact.archivedAt)

                    return (
                      <tr
                        key={contact.id}
                        className={cn(
                          'border-b border-border last:border-b-0',
                          'hover:bg-muted/50',
                          selectedId === contact.id && 'bg-muted'
                        )}
                      >
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => setSelectedId(contact.id)}
                            className="text-left"
                          >
                            <span className="block font-medium">
                              {contactName(contact)}
                            </span>

                            <span className="block text-[11px] text-muted-foreground">
                              {contact.jobTitle || 'Contact'}
                            </span>

                            {contact.isPrimary && !archived && (
                              <span className="mt-1 flex items-center gap-1 text-[11px]">
                                <Star className="size-3" />
                                Primary
                              </span>
                            )}
                          </button>
                        </td>

                        <td className="px-3 py-2">
                          <p className="wrap-anywhere">
                            {contact.email || '—'}
                          </p>

                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {contact.mobile || contact.phone || '—'}
                          </p>
                        </td>

                        <td className="px-3 py-2">
                          <div className="flex max-w-[200px] flex-wrap gap-1">
                            {contact.roles.map((role) => (
                              <span
                                key={role}
                                className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px]"
                              >
                                {CONTACT_ROLE_LABELS[role]}
                              </span>
                            ))}

                            {!contact.roles.length && '—'}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-3 py-2">
                          <span className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                'size-1.5 rounded-full',
                                contact.isActive && !archived
                                  ? 'bg-success'
                                  : 'bg-muted-foreground'
                              )}
                            />

                            {archived
                              ? 'Archived'
                              : contact.isActive
                                ? 'Active'
                                : 'Inactive'}
                          </span>
                        </td>

                        <td className="px-2 py-2">
                          <div className="flex justify-end gap-0.5">
                            <IconButton
                              icon={Eye}
                              label="View contact"
                              onClick={() => setSelectedId(contact.id)}
                            />

                            {archived ? (
                              <IconButton
                                icon={ArchiveRestore}
                                label="Restore contact"
                                disabled={actionsDisabled}
                                onClick={() => openAction(contact, 'restore')}
                              />
                            ) : (
                              <>
                                <IconButton
                                  icon={Pencil}
                                  label="Edit contact"
                                  disabled={actionsDisabled}
                                  onClick={() => {
                                    setFormTarget({
                                      mode: 'edit',
                                      contact,
                                    })
                                  }}
                                />

                                <IconButton
                                  icon={Star}
                                  label="Set primary contact"
                                  disabled={
                                    actionsDisabled ||
                                    !contact.isActive ||
                                    contact.isPrimary
                                  }
                                  onClick={() => openAction(contact, 'primary')}
                                />

                                <IconButton
                                  icon={
                                    contact.isActive
                                      ? UserMinus
                                      : UserCheck
                                  }
                                  label={
                                    contact.isActive
                                      ? 'Deactivate contact'
                                      : 'Activate contact'
                                  }
                                  disabled={actionsDisabled}
                                  onClick={() => openAction(
                                    contact,
                                    contact.isActive
                                      ? 'deactivate'
                                      : 'activate'
                                  )}
                                />

                                <IconButton
                                  icon={Archive}
                                  label="Archive contact"
                                  disabled={actionsDisabled}
                                  onClick={() => openAction(contact, 'archive')}
                                />
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {visible.length === 0 && (
              <div className="p-10 text-center">
                <p className="text-sm font-medium">
                  No contacts found
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  Add a contact or change the search and status filters.
                </p>
              </div>
            )}

            <footer className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
              Showing {visible.length} of {records.length} contacts
            </footer>
          </section>

          {selected && (
            <ContactDetailsPanel
              contact={selected}
              disabled={actionsDisabled}
              onClose={() => setSelectedId(null)}
              onEdit={() => {
                setFormTarget({
                  mode: 'edit',
                  contact: selected,
                })
              }}
            />
          )}
        </div>
      )}

      {formTarget && (
        <ContactFormDialog
          key={
            formTarget.mode === 'edit'
              ? formTarget.contact.id
              : 'new-contact'
          }
          contact={
            formTarget.mode === 'edit'
              ? formTarget.contact
              : undefined
          }
          isPending={isSaving}
          isOnline={isOnline && !readOnly && !disabled}
          onClose={() => {
            if (!isSaving) setFormTarget(null)
          }}
          onSubmit={saveContact}
        />
      )}

      {actionTarget && (
        <ContactActionDialog
          contact={actionTarget.contact}
          action={actionTarget.action}
          isPending={lifecycle.isPending}
          isOnline={isOnline && !readOnly && !disabled}
          error={lifecycle.error?.message}
          onClose={() => {
            if (!lifecycle.isPending) {
              setActionTarget(null)
              lifecycle.reset()
            }
          }}
          onConfirm={() => {
            void confirmAction()
          }}
        />
      )}

      {feedback && (
        <OperationNotification
          key={feedback.id}
          feedback={feedback}
          onDismiss={dismissFeedback}
        />
      )}
    </div>
  )
}
