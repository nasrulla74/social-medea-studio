import { useState } from 'react'
import type { FormEvent } from 'react'

import {
  SOCIAL_PLATFORMS,
  SOCIAL_PLATFORM_LABELS,
  SOCIAL_ACCOUNT_TYPES,
  SOCIAL_ACCOUNT_TYPE_LABELS,
  SOCIAL_PROVIDERS,
  SOCIAL_PROVIDER_LABELS,
  type Brand,
  type SocialAccount,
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
  ServiceField,
  ServiceText,
  ServiceTextarea,
  ServiceToggle,
} from '../services/ServiceFormControls'

import { ClientFormSelect } from '../forms/ClientFormControls'

import {
  socialAccountSchema,
  type SocialAccountRequest,
} from '../../schemas/social-account.schema'

type Props = {
  account?: SocialAccount
  brands: Brand[]
  isOnline: boolean
  isPending: boolean
  onClose: () => void
  onSave: (request: SocialAccountRequest) => Promise<void>
}

export function SocialAccountFormDialog({
  account,
  brands,
  isOnline,
  isPending,
  onClose,
  onSave,
}: Props) {
  const [form, setForm] = useState<SocialAccountRequest>(() => ({
    brandId: account?.brandId ??
      brands.find(brand =>
        brand.isPrimary && !brand.archivedAt
      )?.id ??
      brands.find(brand => !brand.archivedAt)?.id ?? '',
    platform: account?.platform ?? 'instagram',
    accountType: account?.accountType ?? 'business',
    platformAccountId: account?.platformAccountId ?? null,
    displayName: account?.displayName ?? '',
    username: account?.username ?? null,
    profileUrl: account?.profileUrl ?? null,
    avatarUrl: account?.avatarUrl ?? null,
    provider: account?.connection.provider ?? 'manual',
    timezone: account?.timezone ?? 'Indian/Maldives',
    publishingEnabled: account?.publishingEnabled ?? false,
    requiresApproval: account?.requiresApproval ?? true,
    isActive: account?.isActive ?? true,
    tags: account?.tags ?? [],
    notes: account?.notes ?? null,
  }))

  const [tags, setTags] = useState(account?.tags.join(', ') ?? '')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const busy = isPending || submitting

  const connected = account?.connection.status === 'connected'

  const canPublish = Boolean(
    connected &&
    account?.capabilities.canPublish &&
    form.isActive &&
    brands.some(brand =>
      brand.id === form.brandId &&
      brand.status === 'active' &&
      !brand.archivedAt
    )
  )

  function update<K extends keyof SocialAccountRequest>(
    key: K,
    value: SocialAccountRequest[K]
  ) {
    setForm(previous => ({ ...previous, [key]: value }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()

    if (busy || !isOnline) return

    setSubmitting(true)
    setError('')

    try {
      const result = socialAccountSchema.safeParse({
        ...form,
        publishingEnabled: canPublish && form.publishingEnabled,
        tags: tags.split(',').map(value => value.trim()).filter(Boolean),
      })

      if (!result.success) {
        setError(result.error.issues.map(issue =>
          `${issue.path.join('.')}: ${issue.message}`
        ).join('\n'))

        return
      }

      await onSave(result.data)
      onClose()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save account.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        className="gap-3 sm:max-w-[640px]"
      >
        <DialogHeader>
          <DialogTitle>
            {account ? 'Edit social account' : 'Add social account'}
          </DialogTitle>

          <DialogDescription>
            Manage platform identity and publishing preferences.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-3">
          <fieldset disabled={busy} className="space-y-3">
            <ServiceField label="Brand">
              <ClientFormSelect
                value={form.brandId}
                onChange={event => {
                  setForm(previous => ({
                    ...previous,
                    brandId: event.target.value,
                    publishingEnabled: false,
                  }))
                }}
              >
                <option value="">Select brand</option>

                {brands.filter(brand =>
                  !brand.archivedAt || brand.id === form.brandId
                ).map(brand => (
                  <option
                    key={brand.id}
                    value={brand.id}
                    disabled={Boolean(brand.archivedAt)}
                  >
                    {brand.name}
                    {brand.archivedAt ? ' (Archived)' : ''}
                  </option>
                ))}
              </ClientFormSelect>
            </ServiceField>

            <div className="grid grid-cols-2 gap-3">
              <ServiceField label="Platform">
                <ClientFormSelect
                  disabled={connected}
                  value={form.platform}
                  onChange={event => update(
                    'platform',
                    event.target.value as SocialAccountRequest['platform']
                  )}
                >
                  {SOCIAL_PLATFORMS.map(platform => (
                    <option key={platform} value={platform}>
                      {SOCIAL_PLATFORM_LABELS[platform]}
                    </option>
                  ))}
                </ClientFormSelect>
              </ServiceField>

              <ServiceField label="Account type">
                <ClientFormSelect
                  value={form.accountType}
                  onChange={event => update(
                    'accountType',
                    event.target.value as SocialAccountRequest['accountType']
                  )}
                >
                  {SOCIAL_ACCOUNT_TYPES.map(type => (
                    <option key={type} value={type}>
                      {SOCIAL_ACCOUNT_TYPE_LABELS[type]}
                    </option>
                  ))}
                </ClientFormSelect>
              </ServiceField>

              <ServiceText
                label="Display name"
                value={form.displayName}
                onChange={value => update('displayName', value)}
              />

              <ServiceText
                label="Username"
                value={form.username}
                disabled={connected}
                onChange={value => update('username', value)}
              />
            </div>

            <ServiceText
              label="Profile URL"
              value={form.profileUrl}
              onChange={value => update('profileUrl', value)}
            />

            <ServiceText
              label="Avatar URL"
              value={form.avatarUrl}
              onChange={value => update('avatarUrl', value)}
            />

            <div className="grid grid-cols-2 gap-3">
              <ServiceField label="Connection provider">
                <ClientFormSelect
                  disabled={connected}
                  value={form.provider}
                  onChange={event => update(
                    'provider',
                    event.target.value as SocialAccountRequest['provider']
                  )}
                >
                  {SOCIAL_PROVIDERS.map(provider => (
                    <option key={provider} value={provider}>
                      {SOCIAL_PROVIDER_LABELS[provider]}
                    </option>
                  ))}
                </ClientFormSelect>
              </ServiceField>

              <ServiceText
                label="Platform account ID"
                value={form.platformAccountId}
                disabled={connected}
                onChange={value => update('platformAccountId', value)}
              />
            </div>

            <ServiceText
              label="Timezone"
              value={form.timezone}
              onChange={value => update('timezone', value)}
            />

            <div className="space-y-3 rounded-md border p-3">
              <p className="text-xs font-medium">
                Publishing preferences
              </p>

              <ServiceToggle
                label="Active account"
                checked={form.isActive}
                onChange={value => setForm(previous => ({
                  ...previous,
                  isActive: value,
                  publishingEnabled: value
                    ? previous.publishingEnabled
                    : false,
                }))}
              />

              <ServiceToggle
                label="Require content approval"
                checked={form.requiresApproval}
                onChange={value => update('requiresApproval', value)}
              />

              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  disabled={!canPublish}
                  checked={canPublish && form.publishingEnabled}
                  onChange={event =>
                    update('publishingEnabled', event.target.checked)
                  }
                />
                Enable publishing
              </label>

              {!canPublish && (
                <p className="text-xs text-muted-foreground">
                  Publishing requires an active brand and verified
                  platform permissions.
                </p>
              )}
            </div>

            <ServiceText
              label="Tags (comma separated)"
              value={tags}
              onChange={setTags}
            />

            <ServiceTextarea
              label="Notes"
              value={form.notes}
              onChange={value => update('notes', value)}
            />
          </fieldset>

          {error && (
            <div role="alert" className="whitespace-pre-wrap rounded border border-danger/30 p-2 text-xs text-danger">
              {error}
            </div>
          )}

          {!isOnline && (
            <p className="text-xs text-warning">
              Reconnect before saving.
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              Cancel
            </Button>

            <Button type="submit" disabled={busy || !isOnline}>
              {busy
                ? 'Saving...'
                : account ? 'Save changes' : 'Add account'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
