import type { ReactNode } from 'react'
import { Pencil, X } from 'lucide-react'

import {
  BRAND_STATUS_LABELS,
  BRAND_TONE_LABELS,
  CLIENT_INDUSTRY_LABELS,
  type Brand,
} from '@social-medea/shared-types'

import { IconButton } from '@/components/common/IconButton'

type Props = {
  brand: Brand
  disabled?: boolean
  onClose: () => void
  onEdit: () => void
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="break-words whitespace-pre-wrap text-sm">{children || '—'}</div>
    </div>
  )
}

export function BrandDetailsPanel({ brand, disabled, onClose, onEdit }: Props) {
  return (
    <aside className="w-full shrink-0 rounded-lg border bg-card xl:w-[300px]">
      <div className="flex items-center justify-between border-b px-3 py-1.5">
        <span className="text-sm font-medium">Brand details</span>

        <div className="flex">
          {!brand.archivedAt && (
            <IconButton icon={Pencil} label="Edit brand" disabled={disabled} onClick={onEdit} />
          )}

          <IconButton icon={X} label="Close details" onClick={onClose} />
        </div>
      </div>

      <div className="space-y-4 p-3">
        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-md border bg-muted font-semibold">
            {brand.name.slice(0, 2).toUpperCase()}
          </div>

          <div className="min-w-0">
            <p className="break-words font-semibold">{brand.name}</p>
            <p className="text-xs text-muted-foreground">{brand.code}</p>
            {brand.isPrimary && !brand.archivedAt && (
              <p className="text-xs font-medium">Primary brand</p>
            )}
          </div>
        </div>

        <Field label="Status">{BRAND_STATUS_LABELS[brand.status]}</Field>

        <Field label="Industry">{brand.industry ? CLIENT_INDUSTRY_LABELS[brand.industry] : null}</Field>

        <Field label="Tagline">{brand.tagline}</Field>
        <Field label="Website">{brand.website}</Field>
        <Field label="Description">{brand.description}</Field>

        <div className="space-y-3 border-t pt-3">
          <p className="text-xs font-semibold">Visual identity</p>

          <div className="flex flex-wrap gap-3">
            {[brand.visualIdentity?.primaryColor, brand.visualIdentity?.secondaryColor]
              .filter((color) => color != null)
              .map((color, index) => (
                <div key={index} className="space-y-1">
                  <div className="h-9 w-20 rounded-md border" style={{ backgroundColor: color.hex }} />
                  <p className="text-xs">{color.hex}</p>
                </div>
              ))}
          </div>

          <Field label="Logo URL">{brand.visualIdentity?.logos.primaryUrl}</Field>

          <Field label="Typography">
            {[brand.visualIdentity?.typography.headingFont, brand.visualIdentity?.typography.bodyFont]
              .filter(Boolean)
              .join(' / ')}
          </Field>

          <Field label="Visual style">{brand.visualIdentity?.visualStyle}</Field>

          <Field label="Guidelines">{brand.visualIdentity?.guidelinesUrl}</Field>
        </div>

        <div className="space-y-3 border-t pt-3">
          <p className="text-xs font-semibold">Brand strategy</p>
          <Field label="Mission">{brand.mission}</Field>
          <Field label="Vision">{brand.vision}</Field>
          <Field label="Values">{brand.values.join(', ')}</Field>
        </div>

        <div className="space-y-3 border-t pt-3">
          <p className="text-xs font-semibold">Brand voice</p>

          <Field label="Tones">
            {brand.voice?.tones.map((tone) => BRAND_TONE_LABELS[tone]).join(', ')}
          </Field>

          <Field label="Writing style">{brand.voice?.writingStyle}</Field>

          <Field label="Voice guidelines">{brand.voice?.guidelines}</Field>

          <Field label="AI content instructions">
            {brand.contentGuidelines?.additionalInstructions}
          </Field>
        </div>

        <Field label="Preferred topics">{brand.contentGuidelines?.preferredTopics?.join(', ')}</Field>
        <Field label="Topics to avoid">{brand.contentGuidelines?.prohibitedTopics?.join(', ')}</Field>
        <Field label="Content pillars">{brand.contentGuidelines?.contentPillars.join(', ')}</Field>
        <Field label="Keywords">{brand.contentGuidelines?.keywords?.join(', ')}</Field>
        <Field label="Hashtags">{brand.contentGuidelines?.hashtags?.join(', ')}</Field>
        <Field label="Languages">{brand.contentGuidelines?.contentLanguages?.join(', ')}</Field>
        {brand.audiences.map((a, i) => (
          <Field key={i} label={a.name}>
            {[
              a.description,
              a.minimumAge != null || a.maximumAge != null
                ? `Ages ${a.minimumAge ?? 0}–${a.maximumAge ?? '+'}`
                : '',
              ...a.locations,
              ...a.countries,
              ...a.languages,
              ...a.demographics,
              ...a.interests,
              ...a.goals,
              ...a.painPoints,
            ]
              .filter(Boolean)
              .join(' · ') || 'Audience'}
          </Field>
        ))}
        <Field label="Tags">{brand.tags.join(', ')}</Field>

        <div className="space-y-2 border-t pt-3">
          <Field label="Created">{new Date(brand.createdAt).toLocaleString()}</Field>

          <Field label="Last updated">{new Date(brand.updatedAt).toLocaleString()}</Field>
        </div>
      </div>
    </aside>
  )
}
