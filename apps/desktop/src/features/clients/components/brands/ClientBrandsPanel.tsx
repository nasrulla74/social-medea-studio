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
} from 'lucide-react'

import {
  BRAND_STATUS_LABELS,
  type Brand,
  type BrandStatus,
  type EntityId,
} from '@social-medea/shared-types'

import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'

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

import { useOnlineStatus } from '@/hooks/useOnlineStatus'

import {
  useClientBrands,
  useSaveBrand,
  useArchiveBrand,
} from '../../hooks/use-client-brands'

import type { BrandRequest } from '../../schemas/brand.schema'
import { BrandFormDialog } from './BrandFormDialog'
import { BrandDetailsPanel } from './BrandDetailsPanel'

type Props = {
  clientId: EntityId
  readOnly?: boolean
  disabled?: boolean
}

type FormTarget = {
  brand?: Brand
}

export function ClientBrandsPanel({
  clientId,
  readOnly = false,
  disabled = false,
}: Props) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<BrandStatus | 'all'>('all')
  const [selectedId, setSelectedId] = useState<EntityId | null>(null)
  const [form, setForm] = useState<FormTarget | null>(null)
  const [archiveTarget, setArchiveTarget] = useState<Brand | null>(null)
  const [feedback, setFeedback] = useState<OperationFeedback | null>(null)

  const isOnline = useOnlineStatus()
  const brands = useClientBrands(clientId, true)
  const save = useSaveBrand(clientId)
  const archive = useArchiveBrand(clientId)

  const busy = save.isPending || archive.isPending

  const blocked =
    readOnly || disabled || busy || !isOnline

  const actionsDisabled =
    blocked || brands.isFetching || Boolean(form || archiveTarget)

  const records = brands.data ?? []
  const selected = records.find(item => item.id === selectedId)

  const query = search.trim().toLowerCase()

  const visible = records.filter(brand => {
    if (filter === 'all' && brand.archivedAt) return false
    if (filter !== 'all' && brand.status !== filter) return false

    return [
      brand.name,
      brand.code,
      brand.tagline,
      brand.website,
      ...brand.tags,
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

  async function saveBrand(request: BrandRequest) {
    if (!form || blocked || !onlineManager.isOnline()) return

    const result = await save.mutateAsync({
      id: form.brand?.id,
      request,
    })

    notify(
      form.brand ? 'Brand updated' : 'Brand created',
      result.name
    )

    setForm(null)
    setSelectedId(result.id)
    setSearch('')
    setFilter('all')
  }

  async function confirmArchive() {
    if (!archiveTarget || blocked || !onlineManager.isOnline()) return

    const archived = !archiveTarget.archivedAt

    try {
      const result = await archive.mutateAsync({
        id: archiveTarget.id,
        archived,
      })

      setArchiveTarget(null)

      notify(
        archived ? 'Brand archived' : 'Brand restored',
        result.name
      )
    } catch {
      // Keep the dialog open and display the mutation error.
    }
  }

  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Brands</h2>
          <p className="text-xs text-muted-foreground">
            Manage client brands and creative guidelines.
          </p>
        </div>

        <Button
          size="sm"
          disabled={actionsDisabled}
          onClick={() => setForm({})}
        >
          <Plus className="size-4" />
          Add brand
        </Button>
      </div>

      {(readOnly || !isOnline) && (
        <p className="rounded-md border bg-muted p-2 text-xs text-muted-foreground">
          {readOnly
            ? 'This client is archived. Brand records are read-only.'
            : 'Offline. Changes are temporarily disabled.'}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" />
          <input
            aria-label="Search brands"
            placeholder="Search brands..."
            value={search}
            onChange={event => setSearch(event.target.value)}
            className="h-8 w-full rounded-md border bg-background pl-8 pr-2 text-sm outline-none focus:ring-1 focus:ring-ring"
          />
        </div>

        <select
          aria-label="Filter brands"
          value={filter}
          onChange={event =>
            setFilter(event.target.value as BrandStatus | 'all')
          }
          className="h-8 rounded-md border bg-background px-2 text-xs"
        >
          <option value="all">All brands</option>
          <option value="draft">Draft</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="archived">Archived</option>
        </select>

        <IconButton
          icon={RefreshCw}
          label="Refresh brands"
          disabled={brands.isFetching || busy || !isOnline}
          onClick={() => void brands.refetch()}
        />
      </div>

      {brands.isPending ? (
        <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
          Loading brands...
        </div>
      ) : brands.isError ? (
        <div className="space-y-3 rounded-lg border p-6 text-center">
          <p className="text-sm text-danger">{brands.error.message}</p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void brands.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col items-start gap-3 xl:flex-row">
          <div className="w-full min-w-0 flex-1 overflow-hidden rounded-lg border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[580px] text-left text-xs">
                <thead className="border-b bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Brand</th>
                    <th className="px-3 py-2 font-medium">Website</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {visible.map(brand => (
                    <tr
                      key={brand.id}
                      className={
                        'border-b last:border-0 hover:bg-muted/50 ' +
                        (selectedId === brand.id ? 'bg-muted' : '')
                      }
                    >
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => setSelectedId(brand.id)}
                          className="flex items-center gap-2 text-left"
                        >
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-muted font-medium">
                            {brand.name.slice(0, 2).toUpperCase()}
                          </span>

                          <span>
                            <span className="block font-medium">{brand.name}</span>
                            <span className="block text-muted-foreground">
                              {brand.code}
                              {brand.isPrimary && !brand.archivedAt
                                ? ' · Primary'
                                : ''}
                            </span>
                          </span>
                        </button>
                      </td>

                      <td className="max-w-[180px] truncate px-3 py-2">
                        {brand.website ?? '—'}
                      </td>

                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span className={
                            'size-1.5 rounded-full ' +
                            (brand.status === 'active'
                              ? 'bg-success'
                              : 'bg-muted-foreground')
                          } />
                          {BRAND_STATUS_LABELS[brand.status]}
                        </span>
                      </td>

                      <td className="px-2 py-1">
                        <div className="flex justify-end">
                          <IconButton
                            icon={Eye}
                            label="View brand"
                            onClick={() => setSelectedId(brand.id)}
                          />

                          {!brand.archivedAt && (
                            <IconButton
                              icon={Pencil}
                              label="Edit brand"
                              disabled={actionsDisabled}
                              onClick={() => setForm({ brand })}
                            />
                          )}

                          <IconButton
                            icon={brand.archivedAt ? ArchiveRestore : Archive}
                            label={brand.archivedAt ? 'Restore brand' : 'Archive brand'}
                            disabled={actionsDisabled}
                            onClick={() => {
                              archive.reset()
                              setArchiveTarget(brand)
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}

                  {visible.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="p-10 text-center text-muted-foreground"
                      >
                        No brands found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t px-3 py-2 text-xs text-muted-foreground">
              Showing {visible.length} of {records.length} brands
            </div>
          </div>

          {selected && (
            <BrandDetailsPanel
              brand={selected}
              disabled={actionsDisabled}
              onClose={() => setSelectedId(null)}
              onEdit={() => setForm({ brand: selected })}
            />
          )}
        </div>
      )}

      {form && (
        <BrandFormDialog
          key={form.brand?.id ?? 'new-brand'}
          brand={form.brand}
          isPending={save.isPending}
          isOnline={isOnline}
          onClose={() => setForm(null)}
          onSubmit={saveBrand}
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
                {archiveTarget.archivedAt ? 'Restore brand' : 'Archive brand'}
              </DialogTitle>
              <DialogDescription>
                {archiveTarget.archivedAt
                  ? `Restore ${archiveTarget.name} as an inactive brand.`
                  : `Archive ${archiveTarget.name}? Linked social accounts will be retained.`}
              </DialogDescription>
            </DialogHeader>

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
