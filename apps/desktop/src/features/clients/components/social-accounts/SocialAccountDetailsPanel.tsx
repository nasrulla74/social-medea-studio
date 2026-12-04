import type { ReactNode } from 'react'
import { Pencil, X, Check, Minus } from 'lucide-react'

import {
  SOCIAL_PLATFORM_LABELS,
  SOCIAL_ACCOUNT_TYPE_LABELS,
  SOCIAL_PROVIDER_LABELS,
  SOCIAL_CONNECTION_STATUS_LABELS,
  type SocialAccount,
  type Brand,
} from '@social-medea/shared-types'

import { IconButton } from '@/components/common/IconButton'

type Props = {
  account: SocialAccount
  brand?: Brand
  disabled?: boolean
  onClose: () => void
  onEdit: () => void
}

function Field({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="text-[11px] text-muted-foreground">
        {label}
      </div>
      <div className="whitespace-pre-wrap break-words text-xs">
        {children ?? '—'}
      </div>
    </div>
  )
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : '—'
}

export function SocialAccountDetailsPanel({
  account,
  brand,
  disabled,
  onClose,
  onEdit,
}: Props) {
  const capabilities = [
    ['Publish content', account.capabilities.canPublish],
    ['Schedule content', account.capabilities.canSchedule],
    ['Edit posts', account.capabilities.canEditPosts],
    ['Delete posts', account.capabilities.canDeletePosts],
    ['Read analytics', account.capabilities.canReadAnalytics],
    ['Read comments', account.capabilities.canReadComments],
    ['Reply to comments', account.capabilities.canReplyToComments],
    ['Read messages', account.capabilities.canReadMessages],
    ['Send messages', account.capabilities.canSendMessages],
    ['Manage ads', account.capabilities.canManageAds],
  ] as const

  return (
    <aside className="w-full shrink-0 rounded-lg border bg-card xl:w-[300px]">
      <div className="flex items-center justify-between border-b px-3 py-1.5">
        <span className="text-sm font-medium">Account details</span>

        <div className="flex">
          {!account.archivedAt && (
            <IconButton
              icon={Pencil}
              label="Edit account"
              disabled={disabled}
              onClick={onEdit}
            />
          )}

          <IconButton
            icon={X}
            label="Close details"
            onClick={onClose}
          />
        </div>
      </div>

      <div className="space-y-4 p-3">
        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-md border bg-muted font-semibold">
            {account.displayName.slice(0, 2).toUpperCase()}
          </div>

          <div className="min-w-0">
            <p className="break-words font-semibold">
              {account.displayName}
            </p>

            <p className="text-xs text-muted-foreground">
              {SOCIAL_PLATFORM_LABELS[account.platform]}
            </p>
          </div>
        </div>

        <Field label="Brand">{brand?.name}</Field>
        <Field label="Username">{account.username}</Field>

        <Field label="Account type">
          {SOCIAL_ACCOUNT_TYPE_LABELS[account.accountType]}
        </Field>

        <Field label="Profile URL">{account.profileUrl}</Field>
        <Field label="Avatar URL">{account.avatarUrl}</Field>

        <Field label="Platform account ID">
          {account.platformAccountId}
        </Field>

        <Field label="Management status">
          {account.archivedAt
            ? 'Archived'
            : account.isActive ? 'Active' : 'Inactive'}
        </Field>

        <div className="space-y-3 border-t pt-3">
          <p className="text-xs font-semibold">Connection</p>

          <Field label="Provider">
            {SOCIAL_PROVIDER_LABELS[account.connection.provider]}
          </Field>

          <Field label="Connection status">
            {SOCIAL_CONNECTION_STATUS_LABELS[account.connection.status]}
          </Field>

          <Field label="Connected at">
            {formatDate(account.connection.connectedAt)}
          </Field>

          <Field label="Authorization expires">
            {formatDate(account.connection.authorizationExpiresAt)}
          </Field>

          <Field label="Last verified">
            {formatDate(account.connection.lastVerifiedAt)}
          </Field>

          <Field label="Last successful sync">
            {formatDate(account.connection.lastSuccessfulSyncAt)}
          </Field>

          <Field label="Reauthorization required">
            {account.connection.requiresReauthorization ? 'Yes' : 'No'}
          </Field>

          {account.connection.lastErrorCode && (
            <Field label="Last error code">
              {account.connection.lastErrorCode}
            </Field>
          )}
        </div>

        <div className="space-y-3 border-t pt-3">
          <p className="text-xs font-semibold">Publishing preferences</p>

          <Field label="Timezone">{account.timezone}</Field>

          <Field label="Publishing enabled">
            {account.publishingEnabled ? 'Yes' : 'No'}
          </Field>

          <Field label="Content approval required">
            {account.requiresApproval ? 'Yes' : 'No'}
          </Field>
        </div>

        <div className="space-y-2 border-t pt-3">
          <p className="text-xs font-semibold">Verified capabilities</p>

          {capabilities.map(([label, enabled]) => (
            <div
              key={label}
              className="flex items-center justify-between text-xs"
            >
              <span>{label}</span>
              {enabled
                ? <Check className="size-3.5 text-success" />
                : <Minus className="size-3.5 text-muted-foreground" />}
            </div>
          ))}

          <Field label="Supported content types">
            {account.capabilities.supportedContentTypes.join(', ') || 'None verified'}
          </Field>
        </div>

        <div className="space-y-3 border-t pt-3">
          <p className="text-xs font-semibold">Latest statistics</p>

          {account.stats ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Followers">
                {account.stats.followerCount}
              </Field>
              <Field label="Following">
                {account.stats.followingCount}
              </Field>
              <Field label="Subscribers">
                {account.stats.subscriberCount}
              </Field>
              <Field label="Posts">
                {account.stats.postCount}
              </Field>
              <Field label="Last synchronized">
                {formatDate(account.stats.lastSyncedAt)}
              </Field>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No synchronized statistics available.
            </p>
          )}
        </div>

        <Field label="Tags">{account.tags.join(', ') || '—'}</Field>
        <Field label="Notes">{account.notes}</Field>

        <div className="space-y-2 border-t pt-3">
          <Field label="Created">{formatDate(account.createdAt)}</Field>
          <Field label="Updated">{formatDate(account.updatedAt)}</Field>
        </div>
      </div>
    </aside>
  )
}
