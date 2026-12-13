import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { field, link, request } from './api'
import type { Choice, Profile } from '@social-medea/shared-types'
export function Pick({
  label,
  items,
  value,
  onChange,
  required = false,
}: {
  label: string
  items: Choice[]
  value?: number | null
  onChange: (v: number) => void
  required?: boolean
}) {
  return (
    <label>
      {label}
      <select
        className={field}
        value={value || ''}
        required={required}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        <option value="">{required ? 'Choose…' : 'None'}</option>
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Partner({
  workspace,
  p,
  company,
  selected,
  onChange,
  hint = '',
  required = false,
}: {
  workspace: string
  p: Profile
  company: number
  selected: Choice | null
  onChange: (v: Choice | null) => void
  hint?: string
  required?: boolean
}) {
  const [query, setQuery] = useState('')
  const [term, setTerm] = useState('')
  const results = useQuery({
    queryKey: ['partners', workspace, p.id, p.revision, company, term],
    queryFn: () => request<Choice[]>(workspace, { op: 'partners', ...link(p), company, query: term }),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const items = results.data ?? []
  return (
    <div className="space-y-1">
      <div className="flex gap-2 items-end">
        <input
          aria-label="Partner search"
          className={field}
          placeholder={hint || 'Search Odoo partners'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              setTerm(query || hint)
            }
          }}
        />
        <button type="button" className="h-8 rounded border px-2" onClick={() => setTerm(query || hint)}>
          Search
        </button>
      </div>
      {results.error && <p role="alert">{results.error.message}</p>}
      <Pick
        label={
          results.isFetching
            ? 'Finding partners…'
            : required
              ? 'Confirm Odoo partner'
              : 'Default Odoo partner'
        }
        required={required}
        items={selected && !items.some((r) => r.id === selected.id) ? [selected, ...items] : items}
        value={selected?.id}
        onChange={(id) => onChange(items.find((item) => item.id === id) ?? null)}
      />
      {term && !items.length && !results.isFetching && <p>No matching partner. Try another name.</p>}
    </div>
  )
}
