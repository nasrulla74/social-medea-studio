import { Search, X, ListFilter, ArrowDownUp } from 'lucide-react'

import type {
  ClientListQuery,
} from '@social-medea/shared-types'

import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { IconButton } from '@/components/common/IconButton'

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  PopoverTitle,
} from '@/components/ui/popover'

import {
  CLIENT_STATUS_OPTIONS,
  CLIENT_TYPE_OPTIONS,
  CLIENT_INDUSTRY_OPTIONS,
  CLIENT_SORT_OPTIONS,
  type SelectOption,
} from '../../constants/client-options'

import {
  MOCK_ACCOUNT_MANAGERS,
} from '../../mocks/mock-config'

interface ControlsProps {
  query: ClientListQuery
  onChange: (filters: Partial<ClientListQuery>) => void
  disabled?: boolean
}

interface SearchProps {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

const selectClass =
  'h-8 w-full min-w-0 rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-ring'

const sortLabels: Record<string, string> = {
  name: 'Client name',
  code: 'Client code',
  status: 'Status',
  createdAt: 'Date created',
  updatedAt: 'Last updated',
}

const managerOptions = MOCK_ACCOUNT_MANAGERS.map((manager) => ({
  value: manager.id,
  label: manager.name,
}))

function toggleValue<T extends string>(
  values: readonly T[],
  value: T
): T[] {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value]
}

function FilterGroup<T extends string>({
  label,
  options,
  values,
  onChange,
  disabled,
}: {
  label: string
  options: SelectOption<T>[]
  values: T[]
  onChange: (values: T[]) => void
  disabled?: boolean
}) {
  return (
    <fieldset className="min-w-0 space-y-1">
      <legend className="mb-1 text-xs font-medium">
        {label}
      </legend>

      <div className="max-h-36 space-y-0.5 overflow-y-auto">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-7 cursor-pointer items-center gap-2 rounded-sm px-1.5 hover:bg-muted"
          >
            <Checkbox
              checked={values.includes(option.value)}
              disabled={disabled}
              onCheckedChange={() => {
                onChange(toggleValue(values, option.value))
              }}
            />

            <span className="text-xs">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function ClientSearch({
  value,
  onChange,
  disabled,
}: SearchProps) {
  return (
    <div className="relative w-56 max-w-full min-w-0">
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />

      <Input
        value={value}
        disabled={disabled}
        maxLength={200}
        placeholder="Search clients..."
        aria-label="Search clients"
        onChange={(event) => onChange(event.target.value)}
        className="h-8 rounded-md pl-8 pr-8 text-xs"
      />

      {value && (
        <IconButton
          icon={X}
          label="Clear search"
          disabled={disabled}
          onClick={() => onChange('')}
          className="absolute right-0.5 top-1/2 size-7 -translate-y-1/2"
        />
      )}
    </div>
  )
}

export function ClientFilterMenu({
  query,
  onChange,
  disabled,
}: ControlsProps) {
  const count =
    (query.statuses?.length ?? 0) +
    (query.types?.length ?? 0) +
    (query.industries?.length ?? 0) +
    Number(!!query.accountManagerId) +
    Number(!!query.includeArchived)

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            aria-label="Filter clients"
            className="h-8 gap-1.5"
          />
        }
      >
        <ListFilter className="size-3.5" />
        Filters
        {count > 0 && (
          <span className="rounded-sm bg-muted px-1 text-xs">
            {count}
          </span>
        )}
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className="w-72 max-w-[calc(100vw-2rem)] gap-3 rounded-md border border-border bg-card text-card-foreground"
      >
        <PopoverTitle className="text-sm font-semibold">
          Filter clients
        </PopoverTitle>

        <div className="max-h-[55dvh] space-y-3 overflow-y-auto p-1">
          <FilterGroup
            label="Status"
            options={CLIENT_STATUS_OPTIONS}
            values={query.statuses ?? []}
            disabled={disabled}
            onChange={(statuses) => onChange({
              statuses: statuses.length ? statuses : undefined,
              includeArchived:
                statuses.includes('archived') ||
                !!query.includeArchived,
            })}
          />

          <FilterGroup
            label="Client type"
            options={CLIENT_TYPE_OPTIONS}
            values={query.types ?? []}
            disabled={disabled}
            onChange={(types) => onChange({
              types: types.length ? types : undefined,
            })}
          />

          <FilterGroup
            label="Industry"
            options={CLIENT_INDUSTRY_OPTIONS}
            values={query.industries ?? []}
            disabled={disabled}
            onChange={(industries) => onChange({
              industries: industries.length
                ? industries
                : undefined,
            })}
          />

          <label className="block space-y-1">
            <span className="text-xs font-medium">
              Account manager
            </span>

            <select
              className={selectClass}
              disabled={disabled}
              value={query.accountManagerId ?? ''}
              onChange={(event) => onChange({
                accountManagerId:
                  event.target.value || undefined,
              })}
            >
              <option value="">All managers</option>

              {managerOptions.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                >
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2">
            <Checkbox
              checked={!!query.includeArchived}
              disabled={disabled}
              onCheckedChange={(checked) => {
                const statuses = checked
                  ? query.statuses
                  : query.statuses?.filter(
                      (status) => status !== 'archived'
                    )

                onChange({
                  includeArchived: checked,
                  statuses: statuses?.length
                    ? statuses
                    : undefined,
                })
              }}
            />

            <span className="text-xs">
              Include archived clients
            </span>
          </label>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => onChange({
            statuses: undefined,
            types: undefined,
            industries: undefined,
            accountManagerId: undefined,
            includeArchived: false,
          })}
        >
          Clear filters
        </Button>
      </PopoverContent>
    </Popover>
  )
}

export function ClientSortMenu({
  query,
  onChange,
  disabled,
}: ControlsProps) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            aria-label="Sort clients"
            className="h-8 gap-1.5"
          />
        }
      >
        <ArrowDownUp className="size-3.5" />
        Sort
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className="w-48 gap-3 rounded-md border border-border bg-card text-card-foreground"
      >
        <PopoverTitle className="text-sm font-semibold">
          Sort clients
        </PopoverTitle>

        <label className="space-y-1">
          <span className="text-xs">Sort by</span>

          <select
            className={selectClass}
            disabled={disabled}
            value={query.sortBy ?? 'name'}
            onChange={(event) => {
              const sortBy = CLIENT_SORT_OPTIONS.find(
                (field) => field === event.target.value
              )

              if (sortBy) onChange({ sortBy })
            }}
          >
            {CLIENT_SORT_OPTIONS.map((field) => (
              <option key={field} value={field}>
                {sortLabels[field] ?? field}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-xs">Direction</span>

          <select
            className={selectClass}
            disabled={disabled}
            value={query.sortDirection ?? 'asc'}
            onChange={(event) => onChange({
              sortDirection:
                event.target.value === 'desc' ? 'desc' : 'asc',
            })}
          >
            <option value="asc">Ascending</option>
            <option value="desc">Descending</option>
          </select>
        </label>
      </PopoverContent>
    </Popover>
  )
}

export function ClientActiveFilters({
  query,
  onChange,
  disabled,
}: ControlsProps) {
  const chips: {
    key: string
    label: string
    remove: () => void
  }[] = []

  for (const value of query.statuses ?? []) {
    chips.push({
      key: `status-${value}`,
      label: CLIENT_STATUS_OPTIONS.find(
        (option) => option.value === value
      )?.label ?? value,
      remove: () => onChange({
        statuses: query.statuses?.filter(
          (item) => item !== value
        ),
      }),
    })
  }

  for (const value of query.types ?? []) {
    chips.push({
      key: `type-${value}`,
      label: CLIENT_TYPE_OPTIONS.find(
        (option) => option.value === value
      )?.label ?? value,
      remove: () => onChange({
        types: query.types?.filter(
          (item) => item !== value
        ),
      }),
    })
  }

  for (const value of query.industries ?? []) {
    chips.push({
      key: `industry-${value}`,
      label: CLIENT_INDUSTRY_OPTIONS.find(
        (option) => option.value === value
      )?.label ?? value,
      remove: () => onChange({
        industries: query.industries?.filter(
          (item) => item !== value
        ),
      }),
    })
  }

  if (query.accountManagerId) {
    chips.push({
      key: 'manager',
      label: managerOptions.find(
        (option) => option.value === query.accountManagerId
      )?.label ?? query.accountManagerId,
      remove: () => onChange({
        accountManagerId: undefined,
      }),
    })
  }

  if (query.includeArchived) {
    chips.push({
      key: 'include-archived',
      label: 'Include archived',
      remove: () => onChange({
        includeArchived: false,
        statuses: query.statuses?.filter(
          (status) => status !== 'archived'
        ),
      }),
    })
  }

  if (!chips.length) return null

  return (
    <div
      role="group"
      aria-label="Active client filters"
      className="flex shrink-0 flex-wrap items-center gap-1 border-b border-border px-3 py-1.5"
    >
      <span className="mr-1 text-[11px] text-muted-foreground">
        Filters:
      </span>

      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          disabled={disabled}
          onClick={chip.remove}
          aria-label={`Remove filter ${chip.label}`}
          className="inline-flex items-center gap-1 rounded-sm bg-muted px-2 py-1 text-[11px] hover:bg-accent disabled:opacity-50"
        >
          {chip.label}
          <X className="size-3" aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}
