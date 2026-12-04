import { useState } from 'react'

import {
  Plus,
  Pencil,
  Archive,
  ArchiveRestore,
  RefreshCw,
  Search,
  X,
  BriefcaseBusiness,
  Package,
  CreditCard,
} from 'lucide-react'

import type {
  EntityId,
  Service,
  ServicePackage,
  ClientService,
  ClientSubscription,
} from '@social-medea/shared-types'

import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'
import { cn } from '@/lib/utils'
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
  useServiceCatalogue,
  useServicePackages,
  useClientServices,
  useClientSubscriptions,
  useSaveCatalogueService,
  useSaveServicePackage,
  useSaveClientService,
  useSaveClientSubscription,
  useCatalogueLifecycle,
  useClientServiceLifecycle,
} from '../../hooks/use-service-management'

import {
  calculateServiceFinancials,
} from '../../utils/service-financial.utils'

import {
  formatServiceLabel,
  formatServiceMoney,
} from './service-form.utils'

import { ServiceManagementDialog } from './ServiceManagementDialog'

import type {
  ServiceFormTarget,
  ServiceFormValue,
} from './ServiceManagementDialog'

type Tab = 'assignment' | 'subscription' | 'catalogue' | 'package'

type RecordItem =
  | Service
  | ServicePackage
  | ClientService
  | ClientSubscription

const tabs: { id: Tab; label: string; addLabel: string }[] = [
  {
    id: 'assignment',
    label: 'Assigned services',
    addLabel: 'Assign service',
  },
  {
    id: 'subscription',
    label: 'Subscriptions',
    addLabel: 'Add subscription',
  },
  {
    id: 'catalogue',
    label: 'Catalogue',
    addLabel: 'Add service',
  },
  {
    id: 'package',
    label: 'Packages',
    addLabel: 'Add package',
  },
]

function recordPrice(record: RecordItem) {
  return 'defaultPrice' in record
    ? record.defaultPrice
    : record.price
}

function recordCycle(record: RecordItem) {
  return 'defaultBillingCycle' in record
    ? record.defaultBillingCycle
    : record.billingCycle
}

function recordStatus(record: RecordItem) {
  if (record.archivedAt) return 'archived'

  return 'status' in record
    ? record.status
    : record.isActive ? 'active' : 'inactive'
}

function isSubscriptionService(record: RecordItem) {
  return 'subscriptionId' in record && Boolean(record.subscriptionId)
}

function SummaryCard({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value: string | number
  icon: typeof BriefcaseBusiness
}) {
  return (
    <div className="min-w-0 rounded-md border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{label}</span>
        <Icon className="size-4 shrink-0 text-muted-foreground" />
      </div>
      <div className="mt-2 break-words text-lg font-semibold tabular-nums">
        {value}
      </div>
    </div>
  )
}

function DetailField({
  label,
  value,
}: {
  label: string
  value: string | number | null
}) {
  return (
    <div className="space-y-1">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="break-words text-xs">{value ?? '—'}</div>
    </div>
  )
}

export function ClientServices({
  clientId,
  readOnly = false,
  disabled = false,
}: {
  clientId: EntityId
  readOnly?: boolean
  disabled?: boolean
}) {
  const [tab, setTab] = useState<Tab>('assignment')
  const [search, setSearch] = useState('')
  const [includeArchived, setIncludeArchived] = useState(false)
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedId, setSelectedId] = useState<EntityId | null>(null)
  const [form, setForm] = useState<ServiceFormTarget | null>(null)
  const [lifecycleTarget, setLifecycleTarget] =
    useState<RecordItem | null>(null)

  const [error, setError] = useState<string | null>(null)

  const isOnline = useOnlineStatus()

  const catalogue = useServiceCatalogue(true)
  const packages = useServicePackages(true)
  const assignments = useClientServices(clientId, true)
  const subscriptions = useClientSubscriptions(clientId, true)

  const saveCatalogue = useSaveCatalogueService()
  const savePackage = useSaveServicePackage()
  const saveAssignment = useSaveClientService(clientId)
  const saveSubscription = useSaveClientSubscription(clientId)
  const catalogueLifecycle = useCatalogueLifecycle()
  const clientLifecycle = useClientServiceLifecycle(clientId)

  const busy = disabled ||
    saveCatalogue.isPending ||
    savePackage.isPending ||
    saveAssignment.isPending ||
    saveSubscription.isPending ||
    catalogueLifecycle.isPending ||
    clientLifecycle.isPending

  const canEdit = !readOnly && !busy && isOnline

  const financials = calculateServiceFinancials(
    assignments.data ?? [],
    subscriptions.data ?? []
  )

  const queries = {
    assignment: assignments,
    subscription: subscriptions,
    catalogue,
    package: packages,
  }

  const query = queries[tab]

  const records: RecordItem[] = query.data ?? []

  const filtered = records.filter(record =>
    (includeArchived || !record.archivedAt) &&
    (!statusFilter || recordStatus(record) === statusFilter) &&
    (
      !search.trim() ||
      `${record.name} ${record.description ?? ''}`
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
  )

  const selected = filtered.find(item => item.id === selectedId)

  const currentTab = tabs.find(item => item.id === tab)!

  const statuses = [...new Set(records.map(recordStatus))].sort()

  function changeTab(value: Tab) {
    setTab(value)
    setSelectedId(null)
    setSearch('')
    setStatusFilter('')
    setError(null)
  }

  function openEdit(record: RecordItem) {
    if (!canEdit || record.archivedAt || isSubscriptionService(record)) {
      return
    }

    switch (tab) {
      case 'catalogue':
        setForm({ kind: tab, record: record as Service })
        break
      case 'package':
        setForm({ kind: tab, record: record as ServicePackage })
        break
      case 'assignment':
        setForm({ kind: tab, record: record as ClientService })
        break
      case 'subscription':
        setForm({ kind: tab, record: record as ClientSubscription })
        break
    }
  }

  async function save(value: ServiceFormValue) {
    if (!isOnline || readOnly) {
      throw new Error('This operation is currently unavailable.')
    }

    const id = form?.record?.id

    switch (value.kind) {
      case 'catalogue':
        await saveCatalogue.mutateAsync({ request: value.request, id })
        break
      case 'package':
        await savePackage.mutateAsync({ request: value.request, id })
        break
      case 'assignment':
        await saveAssignment.mutateAsync({ request: value.request, id })
        break
      case 'subscription':
        await saveSubscription.mutateAsync({ request: value.request, id })
        break
    }
  }

  async function confirmLifecycle() {
    if (!lifecycleTarget || !canEdit) return

    setError(null)

    const payload = {
      id: lifecycleTarget.id,
      archived: !lifecycleTarget.archivedAt,
    }

    try {
      if (tab === 'catalogue' || tab === 'package') {
        await catalogueLifecycle.mutateAsync({
          ...payload,
          kind: tab === 'catalogue' ? 'service' : 'package',
        })
      } else {
        await clientLifecycle.mutateAsync({
          ...payload,
          kind: tab === 'assignment' ? 'service' : 'subscription',
        })
      }

      setLifecycleTarget(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.')
    }
  }

  function actions(record: RecordItem) {
    const locked = !canEdit || isSubscriptionService(record)

    return (
      <div
        className="flex items-center justify-end gap-0.5"
        onClick={event => event.stopPropagation()}
      >
        {!record.archivedAt && (
          <IconButton
            icon={Pencil}
            label="Edit record"
            disabled={locked}
            onClick={() => openEdit(record)}
          />
        )}

        <IconButton
          icon={record.archivedAt ? ArchiveRestore : Archive}
          label={record.archivedAt ? 'Restore record' : 'Archive record'}
          disabled={locked}
          onClick={() => {
            setError(null)
            setLifecycleTarget(record)
          }}
        />
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <SummaryCard
          label="Active services"
          value={financials.activeServiceCount}
          icon={BriefcaseBusiness}
        />
        <SummaryCard
          label="Active subscriptions"
          value={financials.activeSubscriptionCount}
          icon={Package}
        />
        <SummaryCard
          label="Est. monthly revenue"
          value={financials.monthlyRecurringRevenue
            .map(formatServiceMoney).join(' / ') || '—'}
          icon={CreditCard}
        />
        <SummaryCard
          label="One-time service value"
          value={financials.oneTimeServiceValue
            .map(formatServiceMoney).join(' / ') || '—'}
          icon={CreditCard}
        />
      </div>

      <div className="min-w-0 rounded-md border bg-card">
        <div className="flex flex-wrap items-center gap-1 border-b px-2">
          {tabs.map(item => (
            <button
              key={item.id}
              type="button"
              disabled={busy}
              onClick={() => changeTab(item.id)}
              className={cn(
                'border-b-2 px-3 py-3 text-xs font-medium',
                tab === item.id
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b p-2">
          <div className="flex min-w-40 flex-1 items-center gap-2 rounded-md border px-2">
            <Search className="size-4 text-muted-foreground" />
            <input
              aria-label="Search services"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search..."
              className="h-8 w-full bg-transparent text-xs outline-none"
            />
          </div>

          <select
            aria-label="Filter service status"
            value={statusFilter}
            onChange={event => setStatusFilter(event.target.value)}
            className="h-8 rounded-md border bg-background px-2 text-xs"
          >
            <option value="">All statuses</option>
            {statuses.map(status => (
              <option key={status} value={status}>
                {formatServiceLabel(status)}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-1.5 px-1 text-xs">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={event =>
                setIncludeArchived(event.target.checked)
              }
            />
            Archived
          </label>

          <IconButton
            icon={RefreshCw}
            label="Refresh services"
            disabled={busy || query.isFetching}
            onClick={() => {
              void Promise.all([
                catalogue.refetch(),
                packages.refetch(),
                assignments.refetch(),
                subscriptions.refetch(),
              ])
            }}
          />

          <Button
            size="sm"
            disabled={!canEdit}
            onClick={() => setForm({ kind: tab })}
          >
            <Plus className="size-4" />
            {currentTab.addLabel}
          </Button>
        </div>

        {!isOnline && (
          <div className="border-b p-2 text-xs text-muted-foreground">
            Offline — editing is unavailable.
          </div>
        )}

        <div className="flex min-w-0 flex-col xl:flex-row">
          <div className="min-w-0 flex-1 overflow-x-auto">
            {query.isPending ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                Loading records...
              </div>
            ) : query.isError ? (
              <div role="alert" className="p-4 text-xs text-danger">
                {query.error.message}
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center gap-2 p-10 text-center">
                <BriefcaseBusiness className="size-8 text-muted-foreground" />
                <div className="text-sm font-medium">No records found</div>
                <div className="text-xs text-muted-foreground">
                  Add a record or change your filters.
                </div>
              </div>
            ) : (
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead className="border-b bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Name</th>
                    <th className="px-3 py-2 font-medium">Price</th>
                    <th className="px-3 py-2 font-medium">Billing</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {filtered.map(record => (
                    <tr
                      key={record.id}
                      className={cn(
                        'border-b last:border-0 hover:bg-muted/50',
                        selectedId === record.id && 'bg-muted'
                      )}
                    >
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => setSelectedId(record.id)}
                          className="text-left font-medium hover:underline"
                        >
                          {record.name}
                        </button>
                        {'code' in record && (
                          <div className="text-[11px] text-muted-foreground">
                            {record.code}
                          </div>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                        {formatServiceMoney(recordPrice(record))}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2">
                        {formatServiceLabel(recordCycle(record))}
                      </td>

                      <td className="px-3 py-2">
                        <span className={cn(
                          'inline-flex items-center gap-1.5',
                          recordStatus(record) === 'active'
                            ? 'text-success'
                            : 'text-muted-foreground'
                        )}>
                          <span className="size-1.5 rounded-full bg-current" />
                          {formatServiceLabel(recordStatus(record))}
                        </span>
                      </td>

                      <td className="px-2 py-1">
                        {actions(record)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {selected && (
            <aside className="w-full shrink-0 border-t p-3 xl:w-72 xl:border-l xl:border-t-0">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-xs font-medium">Record details</div>
                <IconButton
                  icon={X}
                  label="Close details"
                  onClick={() => setSelectedId(null)}
                />
              </div>

              <div className="space-y-4">
                <div className="text-sm font-semibold">{selected.name}</div>

                <DetailField
                  label="Status"
                  value={formatServiceLabel(recordStatus(selected))}
                />
                <DetailField
                  label="Price"
                  value={formatServiceMoney(recordPrice(selected))}
                />
                <DetailField
                  label="Billing cycle"
                  value={formatServiceLabel(recordCycle(selected))}
                />
                <DetailField
                  label="Description"
                  value={selected.description}
                />

                {'startDate' in selected && (
                  <>
                    <DetailField
                      label="Start date"
                      value={selected.startDate}
                    />
                    <DetailField
                      label="End date"
                      value={selected.endDate}
                    />
                    <DetailField
                      label="Auto renewal"
                      value={selected.autoRenew ? 'Enabled' : 'Disabled'}
                    />
                    <DetailField label="Notes" value={selected.notes} />
                  </>
                )}

                {'nextBillingDate' in selected && (
                  <DetailField
                    label="Next billing date"
                    value={selected.nextBillingDate}
                  />
                )}

                {'deliverables' in selected && (
                  <div className="space-y-2">
                    <div className="text-[11px] text-muted-foreground">
                      Deliverables
                    </div>
                    {selected.deliverables.length === 0 && (
                      <div className="text-xs">None configured</div>
                    )}
                    {selected.deliverables.map((item, index) => (
                      <div
                        key={index}
                        className="rounded border p-2 text-xs"
                      >
                        {item.name}
                        <div className="text-muted-foreground">
                          {item.quantity} · {formatServiceLabel(item.period)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {'items' in selected && (
                  <div className="space-y-2">
                    <div className="text-[11px] text-muted-foreground">
                      Included services
                    </div>
                    {selected.items.map(item => (
                      <div
                        key={item.serviceId}
                        className="rounded border p-2 text-xs"
                      >
                        {catalogue.data?.find(
                          service => service.id === item.serviceId
                        )?.name ?? item.serviceId}
                        <div className="text-muted-foreground">
                          Quantity: {item.quantity}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t pt-2">
                  {actions(selected)}
                </div>
              </div>
            </aside>
          )}
        </div>

        <div className="border-t px-3 py-2 text-[11px] text-muted-foreground">
          {filtered.length} records
        </div>
      </div>

      {form && (
        <ServiceManagementDialog
          target={form}
          catalogue={catalogue.data ?? []}
          packages={packages.data ?? []}
          onClose={() => setForm(null)}
          onSave={save}
        />
      )}

      {lifecycleTarget && (
        <Dialog
          open
          onOpenChange={open => {
            if (!open && !busy) setLifecycleTarget(null)
          }}
        >
          <DialogContent
            showCloseButton={!busy}
            className="sm:max-w-[420px]"
          >
            <DialogHeader>
              <DialogTitle>
                {lifecycleTarget.archivedAt ? 'Restore' : 'Archive'} record
              </DialogTitle>
              <DialogDescription>
                {lifecycleTarget.name}
              </DialogDescription>
            </DialogHeader>

            <p className="text-xs text-muted-foreground">
              {lifecycleTarget.archivedAt
                ? 'Restoring will not automatically reactivate this record.'
                : 'The record will be archived. Existing history will be retained.'}
            </p>

            {error && (
              <div role="alert" className="text-xs text-danger">
                {error}
              </div>
            )}

            <DialogFooter>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setLifecycleTarget(null)}
              >
                Cancel
              </Button>
              <Button disabled={!canEdit} onClick={confirmLifecycle}>
                {busy
                  ? 'Processing...'
                  : lifecycleTarget.archivedAt ? 'Restore' : 'Archive'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
