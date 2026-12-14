import { useState, useCallback } from 'react'
import { onlineManager } from '@tanstack/react-query'

import {
  Plus,
  Search,
  RefreshCw,
  Eye,
  Pencil,
  Archive,
  ArchiveRestore,
  Share2,
  Users,
  Camera,
  Video,
  BriefcaseBusiness,
  Music2,
  Globe,
} from 'lucide-react'

import {
  SOCIAL_PLATFORMS,
  SOCIAL_PLATFORM_LABELS,
  SOCIAL_CONNECTION_STATUSES,
  SOCIAL_CONNECTION_STATUS_LABELS,
  SOCIAL_PROVIDER_LABELS,
  type EntityId,
  type SocialAccount,
  type SocialPlatform,
} from '@social-medea/shared-types'

import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'

import {
  OperationNotification,
  type OperationFeedback,
} from '@/components/common/OperationNotification'

import { useClientBrands } from '../../hooks/use-client-brands'

import {
  useClientSocialAccounts,
  useSaveSocialAccount,
  useArchiveSocialAccount,
} from '../../hooks/use-client-social-accounts'

import type {
  SocialAccountRequest,
} from '../../schemas/social-account.schema'

import {
  SocialAccountFormDialog,
} from './SocialAccountFormDialog'

import {
  SocialAccountDetailsPanel,
} from './SocialAccountDetailsPanel'

type Props = {
  clientId: EntityId
  scopedBrand?: EntityId
  readOnly?: boolean
  disabled?: boolean
}

const selectClass =
  'h-8 max-w-full rounded-md border bg-background px-2 text-xs'

function PlatformIcon({ platform }: { platform: SocialPlatform }) {
  const Icon = {
    facebook: Users,
    instagram: Camera,
    youtube: Video,
    linkedin: BriefcaseBusiness,
    tiktok: Music2,
    google_business: Globe,
  }[platform as 'facebook' | 'instagram' | 'youtube' |
    'linkedin' | 'tiktok' | 'google_business'] ?? Share2

  return <Icon className="size-4 shrink-0" />
}

export function ClientSocialAccountsPanel({
  clientId,
  scopedBrand,
  readOnly = false,
  disabled = false,
}: Props) {
  const [search, setSearch] = useState('')
  const [brandFilter, setBrandFilter] = useState('')
  const [platformFilter, setPlatformFilter] = useState('')
  const [connectionFilter, setConnectionFilter] = useState('')
  const [managementFilter, setManagementFilter] = useState('all')

  const [selectedId, setSelectedId] = useState<EntityId | null>(null)
  const [form, setForm] = useState<{ account?: SocialAccount } | null>(null)
  const [archiveTarget, setArchiveTarget] = useState<SocialAccount | null>(null)
  const [feedback, setFeedback] = useState<OperationFeedback | null>(null)

  const isOnline = useOnlineStatus()

  const brands = useClientBrands(clientId, true)
  const accounts = useClientSocialAccounts(clientId, true)
  const save = useSaveSocialAccount(clientId)
  const archive = useArchiveSocialAccount(clientId)

  const busy = save.isPending || archive.isPending

  const blocked =
    readOnly || disabled || busy || !isOnline

  const actionsDisabled =
    blocked ||
    brands.isFetching ||
    accounts.isFetching ||
    Boolean(form || archiveTarget)

  const brandRecords = (brands.data ?? []).filter(b => !scopedBrand || b.id === scopedBrand)
  const records = (accounts.data ?? []).filter(a => !scopedBrand || a.brandId === scopedBrand)
  const selected = records.find(account => account.id === selectedId)

  const brandName = (id: EntityId) =>
    brandRecords.find(brand => brand.id === id)?.name ?? 'Unknown brand'

  const brandArchived = (id: EntityId) =>
    Boolean(brandRecords.find(brand => brand.id === id)?.archivedAt)

  const availableBrands = brandRecords.filter(brand => !brand.archivedAt)

  const current = records.filter(account => !account.archivedAt)

  const stats = [
    ['Accounts', current.length],
    ['Active', current.filter(account =>
      account.isActive && !brandArchived(account.brandId)
    ).length],
    ['Connected', current.filter(account =>
      account.connection.status === 'connected'
    ).length],
    ['Needs attention', current.filter(account =>
      ['expired', 'revoked', 'error'].includes(account.connection.status) ||
      account.connection.requiresReauthorization
    ).length],
  ] as const

  const query = search.trim().toLowerCase()

  const visible = records.filter(account => {
    if (managementFilter === 'archived') {
      if (!account.archivedAt) return false
    } else {
      if (account.archivedAt) return false

      if (managementFilter === 'active' && !account.isActive) {
        return false
      }

      if (managementFilter === 'inactive' && account.isActive) {
        return false
      }
    }

    if (brandFilter && account.brandId !== brandFilter) return false
    if (platformFilter && account.platform !== platformFilter) return false

    if (
      connectionFilter &&
      account.connection.status !== connectionFilter
    ) return false

    return [
      account.displayName,
      account.username,
      account.platformAccountId,
      account.profileUrl,
      SOCIAL_PLATFORM_LABELS[account.platform],
      brandName(account.brandId),
      ...account.tags,
    ].filter(Boolean).join(' ').toLowerCase().includes(query)
  })

  const dismissFeedback = useCallback(() => setFeedback(null), [])

  function notify(title: string, description: string) {
    setFeedback({
      id: crypto.randomUUID(),
      type: 'success',
      title,
      description,
    })
  }

  async function saveAccount(request: SocialAccountRequest) {
    if (!form || blocked || !onlineManager.isOnline()) {
      throw new Error('This operation is currently unavailable.')
    }

    const result = await save.mutateAsync({
      id: form.account?.id,
      request,
    })

    notify(
      form.account ? 'Account updated' : 'Account created',
      result.displayName
    )

    setSelectedId(result.id)
    setSearch('')
    setBrandFilter('')
    setPlatformFilter('')
    setConnectionFilter('')
    setManagementFilter('all')
  }

  async function confirmArchive() {
    if (!archiveTarget || blocked || !onlineManager.isOnline()) {
      return
    }

    try {
      const archived = !archiveTarget.archivedAt

      const result = await archive.mutateAsync({
        id: archiveTarget.id,
        archived,
      })

      setArchiveTarget(null)

      notify(
        archived ? 'Account archived' : 'Account restored',
        result.displayName
      )
    } catch {
      // Keep the dialog open and display the mutation error.
    }
  }

  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Social accounts</h2>
          <p className="text-xs text-muted-foreground">
            Manage platform accounts and publishing preferences.
          </p>
        </div>

        <Button
          size="sm"
          disabled={actionsDisabled || availableBrands.length === 0}
          onClick={() => setForm({})}
        >
          <Plus className="size-4" />
          Add account
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-md border bg-card p-3">
            <div className="text-xs text-muted-foreground">
              {label}
            </div>

            <div className="mt-1 text-xl font-semibold tabular-nums">
              {value}
            </div>
          </div>
        ))}
      </div>

      {(readOnly || !isOnline) && (
        <p className="rounded-md border bg-muted p-2 text-xs text-muted-foreground">
          {readOnly
            ? 'This client is archived. Accounts are read-only.'
            : 'Offline. Account editing is unavailable.'}
        </p>
      )}

      {!brands.isPending && !brands.isError &&
        availableBrands.length === 0 && (
          <p className="rounded-md border bg-muted p-3 text-xs">
            Create or restore a brand in the Brands tab before adding
            a social account.
          </p>
        )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" />

          <input
            aria-label="Search social accounts"
            placeholder="Search accounts..."
            value={search}
            onChange={event => setSearch(event.target.value)}
            className="h-8 w-full rounded-md border bg-background pl-8 pr-2 text-xs outline-none focus:ring-1 focus:ring-ring"
          />
        </div>

        <select
          hidden={!!scopedBrand}
          aria-label="Filter by brand"
          value={brandFilter}
          onChange={event => setBrandFilter(event.target.value)}
          className={selectClass}
        >
          <option value="">All brands</option>
          {brandRecords.map(brand => (
            <option key={brand.id} value={brand.id}>
              {brand.name}
              {brand.archivedAt ? ' (Archived)' : ''}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by platform"
          value={platformFilter}
          onChange={event => setPlatformFilter(event.target.value)}
          className={selectClass}
        >
          <option value="">All platforms</option>
          {SOCIAL_PLATFORMS.map(platform => (
            <option key={platform} value={platform}>
              {SOCIAL_PLATFORM_LABELS[platform]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by connection"
          value={connectionFilter}
          onChange={event => setConnectionFilter(event.target.value)}
          className={selectClass}
        >
          <option value="">All connections</option>
          {SOCIAL_CONNECTION_STATUSES.map(status => (
            <option key={status} value={status}>
              {SOCIAL_CONNECTION_STATUS_LABELS[status]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by management status"
          value={managementFilter}
          onChange={event => setManagementFilter(event.target.value)}
          className={selectClass}
        >
          <option value="all">All accounts</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="archived">Archived</option>
        </select>

        <IconButton
          icon={RefreshCw}
          label="Refresh social accounts"
          disabled={busy || accounts.isFetching || brands.isFetching}
          onClick={() => {
            void Promise.all([
              accounts.refetch(),
              brands.refetch(),
            ])
          }}
        />
      </div>

      {accounts.isPending || brands.isPending ? (
        <div className="rounded-md border p-8 text-center text-xs text-muted-foreground">
          Loading social accounts...
        </div>
      ) : accounts.isError || brands.isError ? (
        <div className="space-y-3 rounded-md border p-6 text-center">
          <p role="alert" className="text-xs text-danger">
            {accounts.error?.message ?? brands.error?.message}
          </p>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void Promise.all([
                accounts.refetch(),
                brands.refetch(),
              ])
            }}
          >
            Retry
          </Button>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col items-start gap-3 xl:flex-row">
          <div className="w-full min-w-0 flex-1 overflow-hidden rounded-lg border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="border-b bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Account</th>
                    <th className="px-3 py-2 font-medium">Brand</th>
                    <th className="px-3 py-2 font-medium">Connection</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {visible.map(account => (
                    <tr
                      key={account.id}
                      className={
                        'border-b last:border-0 hover:bg-muted/50 ' +
                        (selectedId === account.id ? 'bg-muted' : '')
                      }
                    >
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          className="flex items-center gap-2 text-left"
                          onClick={() => setSelectedId(account.id)}
                        >
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-muted">
                            <PlatformIcon platform={account.platform} />
                          </span>

                          <span className="min-w-0">
                            <span className="block font-medium">
                              {account.displayName}
                            </span>

                            <span className="block text-[11px] text-muted-foreground">
                              {SOCIAL_PLATFORM_LABELS[account.platform]}
                              {account.username
                                ? ` · ${account.username}`
                                : ''}
                            </span>
                          </span>
                        </button>
                      </td>

                      <td className="px-3 py-2">
                        {brandName(account.brandId)}

                        {brandArchived(account.brandId) && (
                          <div className="text-[11px] text-warning">
                            Brand archived
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-2">
                        <span className={
                          'inline-flex items-center gap-1.5 whitespace-nowrap ' +
                          (account.connection.status === 'connected'
                            ? 'text-success'
                            : ['expired', 'error', 'revoked'].includes(
                                account.connection.status
                              )
                              ? 'text-warning'
                              : 'text-muted-foreground')
                        }>
                          <span className="size-1.5 rounded-full bg-current" />
                          {SOCIAL_CONNECTION_STATUS_LABELS[
                            account.connection.status
                          ]}
                        </span>

                        <div className="text-[11px] text-muted-foreground">
                          {SOCIAL_PROVIDER_LABELS[
                            account.connection.provider
                          ]}
                        </div>
                      </td>

                      <td className="px-3 py-2">
                        {account.archivedAt
                          ? 'Archived'
                          : account.isActive ? 'Active' : 'Inactive'}
                      </td>

                      <td className="px-2 py-1">
                        <div className="flex justify-end">
                          <IconButton
                            icon={Eye}
                            label="View account"
                            onClick={() => setSelectedId(account.id)}
                          />

                          {!account.archivedAt && (
                            <IconButton
                              icon={Pencil}
                              label="Edit account"
                              disabled={
                                actionsDisabled ||
                                brandArchived(account.brandId)
                              }
                              onClick={() => setForm({ account })}
                            />
                          )}

                          <IconButton
                            icon={account.archivedAt ? ArchiveRestore : Archive}
                            label={account.archivedAt
                              ? 'Restore account'
                              : 'Archive account'}
                            disabled={
                              actionsDisabled ||
                              Boolean(
                                account.archivedAt &&
                                brandArchived(account.brandId)
                              )
                            }
                            onClick={() => {
                              archive.reset()
                              setArchiveTarget(account)
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}

                  {visible.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="p-10 text-center text-muted-foreground"
                      >
                        No social accounts found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t px-3 py-2 text-xs text-muted-foreground">
              Showing {visible.length} of {records.length} accounts
            </div>
          </div>

          {selected && (
            <SocialAccountDetailsPanel
              account={selected}
              brand={brandRecords.find(
                brand => brand.id === selected.brandId
              )}
              disabled={
                actionsDisabled || brandArchived(selected.brandId)
              }
              onClose={() => setSelectedId(null)}
              onEdit={() => setForm({ account: selected })}
            />
          )}
        </div>
      )}

      {form && (
        <SocialAccountFormDialog
          key={form.account?.id ?? 'new-account'}
          account={form.account}
          brands={brandRecords}
          isOnline={isOnline}
          isPending={save.isPending}
          onClose={() => setForm(null)}
          onSave={saveAccount}
        />
      )}

      {archiveTarget && (
        <Dialog
          open
          onOpenChange={open => {
            if (!open && !busy) setArchiveTarget(null)
          }}
        >
          <DialogContent
            showCloseButton={!busy}
            className="sm:max-w-[420px]"
          >
            <DialogHeader>
              <DialogTitle>
                {archiveTarget.archivedAt
                  ? 'Restore account'
                  : 'Archive account'}
              </DialogTitle>

              <DialogDescription>
                {archiveTarget.displayName}
              </DialogDescription>
            </DialogHeader>

            <p className="text-xs text-muted-foreground">
              {archiveTarget.archivedAt
                ? 'The account will be restored as inactive with publishing disabled.'
                : 'The account will be archived and publishing disabled. Connection metadata and history will be retained.'}
            </p>

            {archive.error && (
              <p role="alert" className="text-xs text-danger">
                {archive.error.message}
              </p>
            )}

            <DialogFooter>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setArchiveTarget(null)}
              >
                Cancel
              </Button>

              <Button
                disabled={blocked}
                onClick={() => void confirmArchive()}
              >
                {busy
                  ? 'Processing...'
                  : archiveTarget.archivedAt ? 'Restore' : 'Archive'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {feedback && (
        <OperationNotification
          feedback={feedback}
          onDismiss={dismissFeedback}
        />
      )}
    </section>
  )
}
