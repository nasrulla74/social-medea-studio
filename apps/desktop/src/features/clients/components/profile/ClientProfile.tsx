import { useState } from 'react'
import type { ReactNode } from 'react'

import {
  ArrowLeft,
  Archive,
  ArchiveRestore,
  Pencil,
  Building2,
  Users,
  Palette,
  Share2,
  BriefcaseBusiness,
  RefreshCw,
} from 'lucide-react'

import {
  CLIENT_STATUS_LABELS,
  CLIENT_TYPE_LABELS,
  CLIENT_INDUSTRY_LABELS,
} from '@social-medea/shared-types'

import type {
  ClientDirectoryItem,
  EntityId,
} from '@social-medea/shared-types'

import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'
import { LoadingState } from '@/components/common/LoadingState'
import { ErrorState } from '@/components/common/ErrorState'
import { cn } from '@/lib/utils'

import { useClientOverview } from '../../hooks/use-client-queries'
import { MOCK_ACCOUNT_MANAGERS } from '../../mocks/mock-config'

const tabs = [
  'Overview',
  'Contacts',
  'Brands',
  'Social Accounts',
  'Services',
  'Activity',
  'Notes',
] as const

type ProfileTab = (typeof tabs)[number]

interface ClientProfileProps {
  clientId: EntityId
  onBack: () => void
  onEdit: (client: ClientDirectoryItem) => void
  onArchive: (client: ClientDirectoryItem) => void
  onRestore: (client: ClientDirectoryItem) => void
  disabled?: boolean
}

function ProfileSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="min-w-0 rounded-lg border border-border bg-card">
      <div className="border-b border-border px-3 py-2.5">
        <h3 className="text-xs font-semibold">{title}</h3>
      </div>

      <div className="p-3">
        {children}
      </div>
    </section>
  )
}

function ProfileField({
  label,
  value,
}: {
  label: string
  value?: ReactNode
}) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="text-[11px] text-muted-foreground">
        {label}
      </div>

      <div className="wrap-anywhere text-xs font-medium">
        {value || '—'}
      </div>
    </div>
  )
}

function ProfileFields({
  children,
}: {
  children: ReactNode
}) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
      {children}
    </div>
  )
}

function ProfileMessage({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className="rounded-lg border border-dashed border-border px-4 py-10 text-center">
      <Building2 className="mx-auto mb-3 size-6 text-muted-foreground" />

      <h3 className="text-sm font-medium">
        {title}
      </h3>

      <p className="mt-1 text-xs text-muted-foreground">
        {description}
      </p>
    </div>
  )
}

export function ClientProfile({
  clientId,
  onBack,
  onEdit,
  onArchive,
  onRestore,
  disabled = false,
}: ClientProfileProps) {
  const [activeTab, setActiveTab] =
    useState<ProfileTab>('Overview')

  const overview = useClientOverview(clientId)

  const backButton = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={disabled}
      onClick={onBack}
      className="w-fit"
    >
      <ArrowLeft className="size-3.5" />
      Back to clients
    </Button>
  )

  if (overview.isPending) {
    return (
      <div className="flex flex-col gap-3">
        {backButton}

        <LoadingState
          title="Loading client profile..."
        />
      </div>
    )
  }

  if (overview.isError || !overview.data) {
    return (
      <div className="flex flex-col gap-3">
        {backButton}

        <ErrorState
          title="Unable to load client profile"
          description={overview.error?.message}
          onRetry={() => {
            void overview.refetch()
          }}
        />
      </div>
    )
  }

  const data = overview.data
  const { client, counts } = data

  const directoryItem: ClientDirectoryItem = {
    ...client,
    brandCount: counts.brands,
    contactCount: counts.contacts,
    socialAccountCount: counts.socialAccounts,
    activeServiceCount: counts.activeServices,
  }

  const isArchived = client.status === 'archived'

  const actionsDisabled =
    disabled || overview.isFetching

  const initials = client.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')

  const manager = MOCK_ACCOUNT_MANAGERS.find(
    (item) => item.id === client.accountManagerId
  )

  const address = client.address
    ? [
        client.address.addressLine1,
        client.address.addressLine2,
        client.address.city,
        client.address.state,
        client.address.postalCode,
        client.address.countryCode,
      ].filter(Boolean).join(', ')
    : null

  const statistics = [
    {
      label: 'Brands',
      value: counts.brands,
      icon: Palette,
      tab: 'Brands',
    },
    {
      label: 'Contacts',
      value: counts.contacts,
      icon: Users,
      tab: 'Contacts',
    },
    {
      label: 'Social accounts',
      value: counts.socialAccounts,
      icon: Share2,
      tab: 'Social Accounts',
    },
    {
      label: 'Active services',
      value: counts.activeServices,
      icon: BriefcaseBusiness,
      tab: 'Services',
    },
  ] as const

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {backButton}

      <header className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-base font-semibold">
          {initials}
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="wrap-anywhere text-lg font-semibold">
            {client.name}
          </h1>

          <p className="text-xs text-muted-foreground">
            {client.code}
            {' · '}
            {CLIENT_TYPE_LABELS[client.type]}
            {client.industry
              ? ` · ${CLIENT_INDUSTRY_LABELS[client.industry]}`
              : ''}
          </p>

          <div className="mt-1.5 flex items-center gap-1.5 text-xs">
            <span
              className={cn(
                'size-1.5 rounded-full',
                client.status === 'active'
                  ? 'bg-success'
                  : client.status === 'onboarding' ||
                    client.status === 'on_hold'
                    ? 'bg-warning'
                    : 'bg-muted-foreground'
              )}
            />

            {CLIENT_STATUS_LABELS[client.status]}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <IconButton
            icon={RefreshCw}
            label="Refresh profile"
            disabled={actionsDisabled}
            onClick={() => {
              void overview.refetch()
            }}
          />

          {!isArchived && (
            <>
              <IconButton
                icon={Pencil}
                label="Edit client"
                disabled={actionsDisabled}
                onClick={() => onEdit(directoryItem)}
              />

              <IconButton
                icon={Archive}
                label="Archive client"
                disabled={actionsDisabled}
                onClick={() => onArchive(directoryItem)}
              />
            </>
          )}

          {isArchived && (
            <IconButton
              icon={ArchiveRestore}
              label="Restore client"
              disabled={actionsDisabled}
              onClick={() => onRestore(directoryItem)}
            />
          )}
        </div>
      </header>

      {isArchived && (
        <div className="rounded-md border border-border bg-muted p-3 text-xs text-muted-foreground">
          This client is archived. Restore the client before editing.
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {statistics.map((item) => (
          <button
            key={item.label}
            type="button"
            disabled={disabled}
            onClick={() => setActiveTab(item.tab)}
            className={cn(
              'flex min-w-0 flex-col gap-2 rounded-lg',
              'border border-border bg-card p-3 text-left',
              'transition-colors hover:bg-muted/50',
              'disabled:opacity-50',
              activeTab === item.tab && 'border-ring'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {item.label}
              </span>

              <item.icon className="size-4 shrink-0 text-muted-foreground" />
            </div>

            <span className="text-xl font-semibold tabular-nums">
              {item.value}
            </span>
          </button>
        ))}
      </div>

      <nav
        aria-label="Client profile sections"
        className="flex min-w-0 gap-1 overflow-x-auto border-b border-border"
      >
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            disabled={disabled}
            aria-current={
              activeTab === tab ? 'page' : undefined
            }
            onClick={() => setActiveTab(tab)}
            className={cn(
              'shrink-0 border-b-2 px-3 py-2 text-xs font-medium',
              'transition-colors hover:text-foreground',
              activeTab === tab
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground'
            )}
          >
            {tab}
          </button>
        ))}
      </nav>

      {activeTab === 'Overview' && (
        <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-2">
          <ProfileSection title="Business information">
            <ProfileFields>
              <ProfileField label="Client code" value={client.code} />
              <ProfileField label="Legal name" value={client.legalName} />
              <ProfileField label="Client type" value={CLIENT_TYPE_LABELS[client.type]} />

              <ProfileField
                label="Industry"
                value={
                  client.industry
                    ? CLIENT_INDUSTRY_LABELS[client.industry]
                    : null
                }
              />

              <ProfileField label="Registration number" value={client.registrationNumber} />
              <ProfileField label="Tax number" value={client.taxNumber} />
              <ProfileField label="Account manager" value={manager?.name ?? client.accountManagerId} />
              <ProfileField label="Onboarding date" value={client.onboardingDate} />
            </ProfileFields>
          </ProfileSection>

          <ProfileSection title="Contact information">
            <ProfileFields>
              <ProfileField label="Email" value={client.email} />
              <ProfileField label="Phone" value={client.phone} />
              <ProfileField label="Website" value={client.website} />
              <ProfileField label="Address" value={address} />
            </ProfileFields>
          </ProfileSection>

          <ProfileSection title="Regional settings">
            <ProfileFields>
              <ProfileField label="Currency" value={client.currencyCode} />
              <ProfileField label="Timezone" value={client.timezone} />
              <ProfileField label="Language" value={client.languageCode} />
              <ProfileField label="Country code" value={client.address?.countryCode} />
            </ProfileFields>
          </ProfileSection>

          <ProfileSection title="Primary contact">
            {data.primaryContact ? (
              <ProfileFields>
                <ProfileField
                  label="Name"
                  value={[
                    data.primaryContact.firstName,
                    data.primaryContact.lastName,
                  ].filter(Boolean).join(' ')}
                />

                <ProfileField label="Job title" value={data.primaryContact.jobTitle} />
                <ProfileField label="Email" value={data.primaryContact.email} />
                <ProfileField label="Phone" value={data.primaryContact.phone} />
              </ProfileFields>
            ) : (
              <p className="text-xs text-muted-foreground">
                No primary contact assigned.
              </p>
            )}
          </ProfileSection>

          <ProfileSection title="Tags">
            <div className="flex flex-wrap gap-1.5">
              {client.tags.length > 0 ? (
                client.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-border bg-muted px-2 py-1 text-[11px]"
                  >
                    {tag}
                  </span>
                ))
              ) : (
                <span className="text-xs text-muted-foreground">
                  No tags assigned.
                </span>
              )}
            </div>
          </ProfileSection>

          <ProfileSection title="Record information">
            <ProfileFields>
              <ProfileField
                label="Created"
                value={new Date(client.createdAt).toLocaleString()}
              />

              <ProfileField
                label="Last updated"
                value={new Date(client.updatedAt).toLocaleString()}
              />
            </ProfileFields>
          </ProfileSection>

          <div className="xl:col-span-2">
            <ProfileSection title="Description">
              <p className="whitespace-pre-wrap wrap-anywhere text-xs">
                {client.description || 'No description provided.'}
              </p>
            </ProfileSection>
          </div>
        </div>
      )}

      {activeTab === 'Contacts' && (
        <ProfileSection title={`Contacts (${counts.contacts})`}>
          {data.primaryContact && (
            <div className="mb-3 rounded-md border border-border p-3">
              <ProfileFields>
                <ProfileField
                  label="Primary contact"
                  value={[
                    data.primaryContact.firstName,
                    data.primaryContact.lastName,
                  ].filter(Boolean).join(' ')}
                />
                <ProfileField label="Email" value={data.primaryContact.email} />
                <ProfileField label="Phone" value={data.primaryContact.phone} />
                <ProfileField label="Job title" value={data.primaryContact.jobTitle} />
              </ProfileFields>
            </div>
          )}

          <ProfileMessage
            title="Contact management"
            description="The full contact directory and contact actions will be connected in Step 6.8."
          />
        </ProfileSection>
      )}

      {activeTab === 'Brands' && (
        <ProfileSection title={`Brands (${counts.brands})`}>
          <ProfileMessage
            title="Brand workspace"
            description={`${counts.brands} linked brand records. Brand management will be connected to this workspace.`}
          />
        </ProfileSection>
      )}

      {activeTab === 'Social Accounts' && (
        <ProfileSection title={`Social accounts (${counts.socialAccounts})`}>
          <ProfileMessage
            title="Social account management"
            description="Account management and platform connections will be implemented in Step 6.10."
          />
        </ProfileSection>
      )}

      {activeTab === 'Services' && (
        <ProfileSection title="Services and subscriptions">
          <div className="mb-3">
            <ProfileFields>
              <ProfileField label="Active services" value={String(counts.activeServices)} />
              <ProfileField label="Active subscriptions" value={String(counts.activeSubscriptions)} />
            </ProfileFields>
          </div>

          <div className="flex flex-col gap-2">
            {data.activeServices.map((service) => (
              <div
                key={service.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
              >
                <div>
                  <p className="text-xs font-medium">
                    {service.name}
                  </p>

                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {service.billingCycle.replace(/_/g, ' ')}
                  </p>
                </div>

                <span className="text-xs font-medium tabular-nums">
                  {service.price.currencyCode} {service.price.amount}
                </span>
              </div>
            ))}
          </div>

          {data.activeServices.length === 0 && (
            <ProfileMessage
              title="No active services"
              description="Service and subscription management will be connected in Step 6.9."
            />
          )}
        </ProfileSection>
      )}

      {activeTab === 'Activity' && (
        <ProfileSection title="Record activity">
          <ProfileFields>
            <ProfileField
              label="Created"
              value={new Date(client.createdAt).toLocaleString()}
            />

            <ProfileField
              label="Last updated"
              value={new Date(client.updatedAt).toLocaleString()}
            />

            <ProfileField
              label="Archived"
              value={
                client.archivedAt
                  ? new Date(client.archivedAt).toLocaleString()
                  : null
              }
            />
          </ProfileFields>
        </ProfileSection>
      )}

      {activeTab === 'Notes' && (
        <ProfileSection title="Client description">
          <p className="whitespace-pre-wrap wrap-anywhere text-xs">
            {client.description || 'No description provided.'}
          </p>

          {!isArchived && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={actionsDisabled}
              onClick={() => onEdit(directoryItem)}
            >
              <Pencil className="size-3.5" />
              Edit description
            </Button>
          )}
        </ProfileSection>
      )}
    </div>
  )
}
