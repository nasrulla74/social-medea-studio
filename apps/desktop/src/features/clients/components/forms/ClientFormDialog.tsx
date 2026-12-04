import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Building2, LoaderCircle, Save } from 'lucide-react'

import type {
  Client,
  CreateClientRequest,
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
  createClientSchema,
  type CreateClientInput,
} from '../../schemas/client-request.schema'

import {
  CLIENT_TYPE_OPTIONS,
  CLIENT_INDUSTRY_OPTIONS,
} from '../../constants/client-options'

import {
  MOCK_ACCOUNT_MANAGERS,
} from '../../mocks/mock-config'

import { ClientFormField } from './ClientFormField'

import {
  ClientFormInput,
  ClientFormSelect,
  ClientFormTextarea,
  ClientFormSection,
} from './ClientFormControls'

import {
  createClientFormDefaults,
  normalizeClientFormRequest,
  parseClientTags,
} from './client-form.utils'

interface ClientFormDialogProps {
  client?: Client
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (request: CreateClientRequest) => Promise<void>
  isPending?: boolean
  isOnline?: boolean
  error?: string | null
}

export function ClientFormDialog({
  client,
  open,
  onOpenChange,
  onSubmit,
  isPending = false,
  isOnline = true,
  error = null,
}: ClientFormDialogProps) {
  const isEditing = !!client

  const [tagsText, setTagsText] = useState(
    client?.tags.join(', ') ?? ''
  )

  const [submitError, setSubmitError] =
    useState<string | null>(null)

  const {
    register,
    setValue,
    handleSubmit,
    formState: {
      errors,
      isSubmitting,
    },
  } = useForm<
    CreateClientInput,
    unknown,
    CreateClientRequest
  >({
    resolver: zodResolver(createClientSchema),
    defaultValues: createClientFormDefaults(client),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  })

  const busy = isPending || isSubmitting
  const formError = error ?? submitError

  const submit = handleSubmit(async (values) => {
    if (!isOnline || isPending) return

    setSubmitError(null)

    try {
      await onSubmit(
        normalizeClientFormRequest(values)
      )
    } catch (cause) {
      setSubmitError(
        cause instanceof Error
          ? cause.message
          : 'Unable to save client. Please try again.'
      )
    }
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!busy) onOpenChange(nextOpen)
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        className="gap-3 rounded-lg sm:max-w-[720px]"
      >
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted">
              <Building2
                className="size-4"
                aria-hidden="true"
              />
            </div>

            <div className="min-w-0">
              <DialogTitle>
                {isEditing ? 'Edit client' : 'Add client'}
              </DialogTitle>

              <DialogDescription>
                {isEditing
                  ? `Update ${client.name}`
                  : 'Create a new agency client record.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form
          noValidate
          onSubmit={submit}
          className="flex min-w-0 flex-col gap-4"
        >
          <fieldset
            disabled={busy}
            className="flex min-w-0 flex-col gap-5"
          >
            <ClientFormSection title="General information">
              <ClientFormField
                label="Client name"
                htmlFor="client-name"
                required
                error={errors.name?.message}
                className="sm:col-span-2"
              >
                <ClientFormInput
                  id="client-name"
                  placeholder="Enter client name"
                  aria-required="true"
                  aria-invalid={!!errors.name}
                  aria-describedby={
                    errors.name
                      ? 'client-name-error'
                      : undefined
                  }
                  {...register('name')}
                />
              </ClientFormField>

              <ClientFormField
                label="Client type"
                htmlFor="client-type"
                error={errors.type?.message}
              >
                <ClientFormSelect
                  id="client-type"
                  aria-invalid={!!errors.type}
                  {...register('type')}
                >
                  {CLIENT_TYPE_OPTIONS.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                    >
                      {option.label}
                    </option>
                  ))}
                </ClientFormSelect>
              </ClientFormField>

              <ClientFormField
                label="Industry"
                htmlFor="client-industry"
                error={errors.industry?.message}
              >
                <ClientFormSelect
                  id="client-industry"
                  aria-invalid={!!errors.industry}
                  {...register('industry', {
                    setValueAs: (value) => value || null,
                  })}
                >
                  <option value="">Select industry</option>

                  {CLIENT_INDUSTRY_OPTIONS.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                    >
                      {option.label}
                    </option>
                  ))}
                </ClientFormSelect>
              </ClientFormField>
            </ClientFormSection>

            <ClientFormSection title="Business information">
              <ClientFormField
                label="Legal name"
                htmlFor="client-legal-name"
                error={errors.legalName?.message}
                className="sm:col-span-2"
              >
                <ClientFormInput
                  id="client-legal-name"
                  placeholder="Registered business name"
                  {...register('legalName')}
                />
              </ClientFormField>

              <ClientFormField
                label="Registration number"
                htmlFor="client-registration"
                error={errors.registrationNumber?.message}
              >
                <ClientFormInput
                  id="client-registration"
                  {...register('registrationNumber')}
                />
              </ClientFormField>

              <ClientFormField
                label="Tax number"
                htmlFor="client-tax-number"
                error={errors.taxNumber?.message}
              >
                <ClientFormInput
                  id="client-tax-number"
                  {...register('taxNumber')}
                />
              </ClientFormField>

              <ClientFormField
                label="Logo URL"
                htmlFor="client-logo"
                error={errors.logoUrl?.message}
                className="sm:col-span-2"
              >
                <ClientFormInput
                  id="client-logo"
                  type="url"
                  placeholder="https://"
                  {...register('logoUrl')}
                />
              </ClientFormField>
            </ClientFormSection>

            <ClientFormSection title="Contact information">
              <ClientFormField
                label="Email"
                htmlFor="client-email"
                error={errors.email?.message}
              >
                <ClientFormInput
                  id="client-email"
                  type="email"
                  placeholder="Email address"
                  {...register('email')}
                />
              </ClientFormField>

              <ClientFormField
                label="Phone"
                htmlFor="client-phone"
                error={errors.phone?.message}
              >
                <ClientFormInput
                  id="client-phone"
                  type="tel"
                  placeholder="+960"
                  {...register('phone')}
                />
              </ClientFormField>

              <ClientFormField
                label="Website"
                htmlFor="client-website"
                error={errors.website?.message}
                className="sm:col-span-2"
              >
                <ClientFormInput
                  id="client-website"
                  type="url"
                  placeholder="https://"
                  {...register('website')}
                />
              </ClientFormField>
            </ClientFormSection>

            <ClientFormSection title="Address">
              <ClientFormField
                label="Address line 1"
                htmlFor="client-address-1"
                error={errors.address?.addressLine1?.message}
                className="sm:col-span-2"
              >
                <ClientFormInput
                  id="client-address-1"
                  {...register('address.addressLine1')}
                />
              </ClientFormField>

              <ClientFormField
                label="Address line 2"
                htmlFor="client-address-2"
                error={errors.address?.addressLine2?.message}
                className="sm:col-span-2"
              >
                <ClientFormInput
                  id="client-address-2"
                  {...register('address.addressLine2')}
                />
              </ClientFormField>

              <ClientFormField
                label="City / Island"
                htmlFor="client-city"
                error={errors.address?.city?.message}
              >
                <ClientFormInput
                  id="client-city"
                  {...register('address.city')}
                />
              </ClientFormField>

              <ClientFormField
                label="State / Atoll"
                htmlFor="client-state"
                error={errors.address?.state?.message}
              >
                <ClientFormInput
                  id="client-state"
                  {...register('address.state')}
                />
              </ClientFormField>

              <ClientFormField
                label="Postal code"
                htmlFor="client-postal"
                error={errors.address?.postalCode?.message}
              >
                <ClientFormInput
                  id="client-postal"
                  {...register('address.postalCode')}
                />
              </ClientFormField>

              <ClientFormField
                label="Country code"
                htmlFor="client-country"
                error={errors.address?.countryCode?.message}
              >
                <ClientFormInput
                  id="client-country"
                  placeholder="MV"
                  maxLength={2}
                  className="uppercase"
                  {...register('address.countryCode')}
                />
              </ClientFormField>
            </ClientFormSection>

            <ClientFormSection title="Regional settings">
              <ClientFormField
                label="Currency"
                htmlFor="client-currency"
                error={errors.currencyCode?.message}
              >
                <ClientFormInput
                  id="client-currency"
                  maxLength={3}
                  className="uppercase"
                  placeholder="MVR"
                  {...register('currencyCode')}
                />
              </ClientFormField>

              <ClientFormField
                label="Language"
                htmlFor="client-language"
                error={errors.languageCode?.message}
              >
                <ClientFormInput
                  id="client-language"
                  placeholder="en"
                  {...register('languageCode')}
                />
              </ClientFormField>

              <ClientFormField
                label="Timezone"
                htmlFor="client-timezone"
                error={errors.timezone?.message}
                className="sm:col-span-2"
              >
                <ClientFormInput
                  id="client-timezone"
                  placeholder="Indian/Maldives"
                  {...register('timezone')}
                />
              </ClientFormField>
            </ClientFormSection>

            <ClientFormSection title="Account management">
              <ClientFormField
                label="Account manager"
                htmlFor="client-manager"
                error={errors.accountManagerId?.message}
              >
                <ClientFormSelect
                  id="client-manager"
                  {...register('accountManagerId')}
                >
                  <option value="">Unassigned</option>

                  {MOCK_ACCOUNT_MANAGERS.map((manager) => (
                    <option
                      key={manager.id}
                      value={manager.id}
                    >
                      {manager.name}
                    </option>
                  ))}
                </ClientFormSelect>
              </ClientFormField>

              <ClientFormField
                label="Onboarding date"
                htmlFor="client-onboarding"
                error={errors.onboardingDate?.message}
              >
                <ClientFormInput
                  id="client-onboarding"
                  type="date"
                  {...register('onboardingDate')}
                />
              </ClientFormField>

              <ClientFormField
                label="Tags"
                htmlFor="client-tags"
                error={errors.tags?.message}
                description="Separate tags with commas."
                className="sm:col-span-2"
              >
                <ClientFormInput
                  id="client-tags"
                  value={tagsText}
                  placeholder="priority, hospitality"
                  onChange={(event) => {
                    const value = event.target.value

                    setTagsText(value)

                    setValue(
                      'tags',
                      parseClientTags(value),
                      {
                        shouldDirty: true,
                        shouldValidate: true,
                      }
                    )
                  }}
                />
              </ClientFormField>

              <ClientFormField
                label="Description"
                htmlFor="client-description"
                error={errors.description?.message}
                className="sm:col-span-2"
              >
                <ClientFormTextarea
                  id="client-description"
                  maxLength={2000}
                  placeholder="Additional client information..."
                  {...register('description')}
                />
              </ClientFormField>
            </ClientFormSection>
          </fieldset>

          {!isOnline && (
            <div
              role="status"
              className="rounded-md border border-warning/20 bg-warning/5 p-2.5 text-xs text-warning"
            >
              Connection unavailable. Reconnect before saving.
            </div>
          )}

          {Object.keys(errors).length > 0 && (
            <div
              role="alert"
              className="rounded-md border border-danger/20 bg-danger/5 p-2.5 text-xs text-danger"
            >
              Please correct the highlighted form errors.
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="wrap-anywhere rounded-md border border-danger/20 bg-danger/5 p-2.5 text-xs text-danger"
            >
              {formError}
            </div>
          )}

          <DialogFooter className="px-4 py-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              size="sm"
              disabled={busy || !isOnline}
            >
              {busy ? (
                <LoaderCircle
                  className="size-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Save
                  className="size-3.5"
                  aria-hidden="true"
                />
              )}

              {busy
                ? 'Saving...'
                : isEditing
                  ? 'Save changes'
                  : 'Create client'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
