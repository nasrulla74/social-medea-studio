import type { ReactNode } from 'react'

import {
  ClientFormInput,
  ClientFormSelect,
  ClientFormTextarea,
} from '../forms/ClientFormControls'

import { formatServiceLabel } from './service-form.utils'

export function ServiceField({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-xs font-medium">{label}</span>
      {children}
    </label>
  )
}

export function ServiceText({
  label,
  value,
  onChange,
  type = 'text',
  disabled = false,
}: {
  label: string
  value: string | null
  onChange: (value: string) => void
  type?: string
  disabled?: boolean
}) {
  return (
    <ServiceField label={label}>
      <ClientFormInput
        type={type}
        value={value ?? ''}
        disabled={disabled}
        onChange={event => onChange(event.target.value)}
      />
    </ServiceField>
  )
}

export function ServiceSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: {
  label: string
  value: T
  options: readonly T[]
  onChange: (value: T) => void
  disabled?: boolean
}) {
  return (
    <ServiceField label={label}>
      <ClientFormSelect
        value={value}
        disabled={disabled}
        onChange={event => onChange(event.target.value as T)}
      >
        {options.map(option => (
          <option key={option} value={option}>
            {formatServiceLabel(option)}
          </option>
        ))}
      </ClientFormSelect>
    </ServiceField>
  )
}

export function ServiceTextarea({
  label,
  value,
  onChange,
}: {
  label: string
  value: string | null
  onChange: (value: string) => void
}) {
  return (
    <ServiceField label={label}>
      <ClientFormTextarea
        value={value ?? ''}
        onChange={event => onChange(event.target.value)}
      />
    </ServiceField>
  )
}

export function ServiceToggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <input
        type="checkbox"
        checked={checked}
        onChange={event => onChange(event.target.checked)}
      />
      {label}
    </label>
  )
}

export function ServicePriceFields({
  value,
  onChange,
}: {
  value: { amount: string; currencyCode: string }
  onChange: (value: {
    amount: string
    currencyCode: string
  }) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <ServiceText
        label="Price"
        value={value.amount}
        onChange={amount => onChange({ ...value, amount })}
      />
      <ServiceText
        label="Currency"
        value={value.currencyCode}
        onChange={currencyCode =>
          onChange({
            ...value,
            currencyCode: currencyCode.toUpperCase(),
          })
        }
      />
    </div>
  )
}
