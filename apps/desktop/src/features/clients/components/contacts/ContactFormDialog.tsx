import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Save, LoaderCircle } from 'lucide-react'

import {
  CONTACT_ROLES,
  CONTACT_ROLE_LABELS,
  COMMUNICATION_CHANNELS,
  COMMUNICATION_CHANNEL_LABELS,
} from '@social-medea/shared-types'

import type {
  ClientContact,
} from '@social-medea/shared-types'

import { Button } from '@/components/ui/button'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'

import {
  contactSchema,
} from '../../schemas/contact.schema'

import type {
  ContactFormInput,
  ContactFormValues,
} from '../../schemas/contact.schema'

interface ContactFormDialogProps {
  contact?: ClientContact
  onClose: () => void
  onSubmit: (values: ContactFormValues) => Promise<void>
  isPending: boolean
  isOnline: boolean
}

const inputClass =
  'h-8 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-xs outline-none focus:ring-1 focus:ring-ring disabled:opacity-50'

const fields = [
  ['firstName', 'First name'],
  ['lastName', 'Last name'],
  ['jobTitle', 'Job title'],
  ['department', 'Department'],
  ['email', 'Email'],
  ['phone', 'Phone'],
  ['mobile', 'Mobile'],
  ['whatsapp', 'WhatsApp'],
  ['viber', 'Viber'],
  ['telegram', 'Telegram'],
  ['languageCode', 'Language code'],
] as const

export function ContactFormDialog({
  contact,
  onClose,
  onSubmit,
  isPending,
  isOnline,
}: ContactFormDialogProps) {
  const [submitError, setSubmitError] =
    useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<
    ContactFormInput,
    unknown,
    ContactFormValues
  >({
    resolver: zodResolver(contactSchema),

    defaultValues: {
      firstName: contact?.firstName ?? '',
      lastName: contact?.lastName ?? '',
      jobTitle: contact?.jobTitle ?? '',
      department: contact?.department ?? '',
      roles: contact?.roles ?? [],
      email: contact?.email ?? '',
      phone: contact?.phone ?? '',
      mobile: contact?.mobile ?? '',
      whatsapp: contact?.whatsapp ?? '',
      viber: contact?.viber ?? '',
      telegram: contact?.telegram ?? '',
      preferredChannel:
        contact?.preferredChannel ?? null,
      languageCode: contact?.languageCode ?? 'en',
      isPrimary: contact?.isPrimary ?? false,
      isActive: contact?.isActive ?? true,
      notes: contact?.notes ?? '',
    },
  })

  const busy = isPending || isSubmitting

  async function submit(values: ContactFormValues) {
    if (!isOnline || isPending) return

    setSubmitError(null)

    try {
      await onSubmit(values)
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Unable to save contact.'
      )
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        className="gap-3 sm:max-w-[680px]"
      >
        <DialogHeader>
          <DialogTitle>
            {contact ? 'Edit contact' : 'Add contact'}
          </DialogTitle>

          <DialogDescription>
            Manage contact information and responsibilities.
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          onSubmit={handleSubmit(submit)}
          className="flex flex-col gap-4"
        >
          <fieldset
            disabled={busy}
            className="flex min-w-0 flex-col gap-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {fields.map(([name, label]) => (
                <div
                  key={name}
                  className="flex min-w-0 flex-col gap-1"
                >
                  <label
                    htmlFor={`contact-${name}`}
                    className="text-xs font-medium"
                  >
                    {label}

                    {name === 'firstName' && (
                      <span className="ml-1 text-danger">
                        *
                      </span>
                    )}
                  </label>

                  <input
                    id={`contact-${name}`}
                    className={inputClass}
                    type={name === 'email' ? 'email' : 'text'}
                    aria-invalid={Boolean(errors[name])}
                    {...register(name)}
                  />

                  {errors[name]?.message && (
                    <p className="text-[11px] text-danger">
                      {errors[name]?.message}
                    </p>
                  )}
                </div>
              ))}

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="contact-channel"
                  className="text-xs font-medium"
                >
                  Preferred channel
                </label>

                <select
                  id="contact-channel"
                  className={inputClass}
                  {...register('preferredChannel', {
                    setValueAs: (value) => value || null,
                  })}
                >
                  <option value="">Not specified</option>

                  {COMMUNICATION_CHANNELS.map((channel) => (
                    <option key={channel} value={channel}>
                      {COMMUNICATION_CHANNEL_LABELS[channel]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <section className="space-y-2 border-t border-border pt-3">
              <h3 className="text-xs font-semibold">
                Contact roles
              </h3>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {CONTACT_ROLES.map((role) => (
                  <label
                    key={role}
                    className="flex items-center gap-2 rounded-md border border-border p-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      value={role}
                      className="accent-foreground"
                      {...register('roles')}
                    />

                    {CONTACT_ROLE_LABELS[role]}
                  </label>
                ))}
              </div>
            </section>

            <section className="flex flex-wrap gap-4 border-t border-border pt-3">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  className="accent-foreground"
                  {...register('isActive', {
                    onChange: (event) => {
                      if (!event.target.checked) {
                        setValue('isPrimary', false)
                      }
                    },
                  })}
                />

                Active contact
              </label>

              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  className="accent-foreground"
                  {...register('isPrimary', {
                    onChange: (event) => {
                      if (event.target.checked) {
                        setValue('isActive', true)
                      }
                    },
                  })}
                />

                Primary contact
              </label>
            </section>

            {errors.isPrimary?.message && (
              <p className="text-xs text-danger">
                {errors.isPrimary.message}
              </p>
            )}

            <div className="flex flex-col gap-1">
              <label
                htmlFor="contact-notes"
                className="text-xs font-medium"
              >
                Notes
              </label>

              <textarea
                id="contact-notes"
                className={`${inputClass} h-auto min-h-20 py-2`}
                {...register('notes')}
              />

              {errors.notes?.message && (
                <p className="text-xs text-danger">
                  {errors.notes.message}
                </p>
              )}
            </div>
          </fieldset>

          {!isOnline && (
            <p className="text-xs text-warning">
              Connection unavailable. Reconnect before saving.
            </p>
          )}

          {Object.keys(errors).length > 0 && (
            <p role="alert" className="text-xs text-danger">
              Please correct the invalid fields.
            </p>
          )}

          {submitError && (
            <div
              role="alert"
              className="rounded-md border border-danger/20 bg-danger/5 p-2 text-xs text-danger"
            >
              {submitError}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={onClose}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              size="sm"
              disabled={busy || !isOnline}
            >
              {busy ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" />
              )}

              {contact ? 'Save changes' : 'Create contact'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
