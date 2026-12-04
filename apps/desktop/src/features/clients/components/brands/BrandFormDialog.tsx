import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import {
  BRAND_TONES,
  BRAND_TONE_LABELS,
  CLIENT_INDUSTRIES,
  CLIENT_INDUSTRY_LABELS,
  type Brand,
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

import { cn } from '@/lib/utils'

import {
  brandSchema,
  type BrandFormInput,
  type BrandRequest,
} from '../../schemas/brand.schema'

type Props = {
  brand?: Brand
  isPending: boolean
  isOnline: boolean
  onClose: () => void
  onSubmit: (request: BrandRequest) => Promise<void>
}

const tabs = [
  'General',
  'Visual Identity',
  'Strategy',
  'Brand Voice',
] as const

type Tab = (typeof tabs)[number]

const control =
  'w-full min-w-0 rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:ring-1 focus:ring-ring'

function defaults(brand?: Brand): BrandFormInput {
  return {
    name: brand?.name ?? '',
    tagline: brand?.tagline ?? '',
    description: brand?.description ?? '',
    industry: brand?.industry ?? null,
    status: brand?.status === 'archived'
      ? 'inactive'
      : brand?.status ?? 'draft',
    website: brand?.website ?? '',
    mission: brand?.mission ?? '',
    vision: brand?.vision ?? '',
    values: brand?.values ?? [],
    logoUrl: brand?.visualIdentity?.logos.primaryUrl ?? '',
    primaryColor: brand?.visualIdentity?.primaryColor?.hex ?? '',
    secondaryColor: brand?.visualIdentity?.secondaryColor?.hex ?? '',
    headingFont: brand?.visualIdentity?.typography.headingFont ?? '',
    bodyFont: brand?.visualIdentity?.typography.bodyFont ?? '',
    visualStyle: brand?.visualIdentity?.visualStyle ?? '',
    guidelinesUrl: brand?.visualIdentity?.guidelinesUrl ?? '',
    tones: brand?.voice?.tones ?? [],
    writingStyle: brand?.voice?.writingStyle ?? '',
    voiceGuidelines: brand?.voice?.guidelines ?? '',
    contentInstructions:
      brand?.contentGuidelines?.additionalInstructions ?? '',
    isPrimary: brand?.isPrimary ?? false,
    tags: brand?.tags ?? [],
  }
}

type TextField =
  | 'name'
  | 'tagline'
  | 'description'
  | 'website'
  | 'mission'
  | 'vision'
  | 'logoUrl'
  | 'primaryColor'
  | 'secondaryColor'
  | 'headingFont'
  | 'bodyFont'
  | 'visualStyle'
  | 'guidelinesUrl'
  | 'writingStyle'
  | 'voiceGuidelines'
  | 'contentInstructions'

export function BrandFormDialog({
  brand,
  isPending,
  isOnline,
  onClose,
  onSubmit,
}: Props) {
  const [tab, setTab] = useState<Tab>('General')
  const [submitError, setSubmitError] = useState('')

  const [valuesText, setValuesText] = useState(
    brand?.values.join(', ') ?? ''
  )

  const [tagsText, setTagsText] = useState(
    brand?.tags.join(', ') ?? ''
  )

  const {
    register,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<BrandFormInput, unknown, BrandRequest>({
    resolver: zodResolver(brandSchema),
    defaultValues: defaults(brand),
  })

  const busy = isPending || isSubmitting

  function field(
    name: TextField,
    label: string,
    multiline = false,
    fullWidth = false
  ) {
    return (
      <label className={cn(
        'flex min-w-0 flex-col gap-1 text-xs',
        fullWidth && 'sm:col-span-2'
      )}>
        <span className="font-medium">{label}</span>

        {multiline ? (
          <textarea
            {...register(name)}
            rows={3}
            className={control}
          />
        ) : (
          <input
            {...register(name)}
            className={control}
            placeholder={
              name.endsWith('Color') ? '#334155' : undefined
            }
          />
        )}

        {errors[name]?.message && (
          <span className="text-danger">
            {errors[name]?.message}
          </span>
        )}
      </label>
    )
  }

  const parseList = (value: string) =>
    [...new Set(
      value.split(',').map(item => item.trim()).filter(Boolean)
    )]

  const submit = handleSubmit(async request => {
    if (busy || !isOnline) return

    setSubmitError('')

    try {
      await onSubmit(request)
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Unable to save brand.'
      )
    }
  })

  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        className="gap-3 sm:max-w-[680px]"
      >
        <DialogHeader>
          <DialogTitle>
            {brand ? 'Edit brand' : 'Add brand'}
          </DialogTitle>
          <DialogDescription>
            Manage brand identity, strategy and content guidelines.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-1 border-b">
          {tabs.map(item => (
            <button
              key={item}
              type="button"
              disabled={busy}
              onClick={() => setTab(item)}
              className={cn(
                'border-b-2 px-3 py-2 text-xs',
                tab === item
                  ? 'border-foreground font-medium'
                  : 'border-transparent text-muted-foreground'
              )}
            >
              {item}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-4">
          <fieldset
            disabled={busy}
            className="grid min-w-0 gap-3 sm:grid-cols-2"
          >
            {tab === 'General' && (
              <>
                {field('name', 'Brand name *', false, true)}

                <label className="flex flex-col gap-1 text-xs">
                  <span>Industry</span>
                  <select
                    className={control}
                    {...register('industry', {
                      setValueAs: value => value || null,
                    })}
                  >
                    <option value="">Not specified</option>
                    {CLIENT_INDUSTRIES.map(item => (
                      <option key={item} value={item}>
                        {CLIENT_INDUSTRY_LABELS[item]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span>Status</span>
                  <select
                    {...register('status')}
                    className={control}
                  >
                    <option value="draft">Draft</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>

                {field('tagline', 'Tagline', false, true)}
                {field('website', 'Website', false, true)}
                {field('description', 'Description', true, true)}

                <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                  <span>Tags (comma separated)</span>
                  <input
                    className={control}
                    value={tagsText}
                    onChange={event => {
                      setTagsText(event.target.value)
                      setValue('tags', parseList(event.target.value))
                    }}
                  />
                </label>

                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" {...register('isPrimary')} />
                  Primary brand
                </label>
              </>
            )}

            {tab === 'Visual Identity' && (
              <>
                {field('logoUrl', 'Logo URL', false, true)}
                {field('primaryColor', 'Primary color')}
                {field('secondaryColor', 'Secondary color')}
                {field('headingFont', 'Heading font')}
                {field('bodyFont', 'Body font')}
                {field('visualStyle', 'Visual style', true, true)}
                {field('guidelinesUrl', 'Guidelines URL', false, true)}
              </>
            )}

            {tab === 'Strategy' && (
              <>
                {field('mission', 'Mission', true, true)}
                {field('vision', 'Vision', true, true)}

                <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                  <span>Brand values (comma separated)</span>
                  <textarea
                    rows={3}
                    className={control}
                    value={valuesText}
                    onChange={event => {
                      setValuesText(event.target.value)
                      setValue('values', parseList(event.target.value))
                    }}
                  />
                </label>
              </>
            )}

            {tab === 'Brand Voice' && (
              <>
                <div className="space-y-2 sm:col-span-2">
                  <p className="text-xs font-medium">Brand tones</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {BRAND_TONES.map(tone => (
                      <label
                        key={tone}
                        className="flex items-center gap-2 text-xs"
                      >
                        <input
                          type="checkbox"
                          value={tone}
                          {...register('tones')}
                        />
                        {BRAND_TONE_LABELS[tone]}
                      </label>
                    ))}
                  </div>
                </div>

                {field('writingStyle', 'Writing style', true, true)}
                {field('voiceGuidelines', 'Voice guidelines', true, true)}
                {field('contentInstructions', 'AI content instructions', true, true)}
              </>
            )}
          </fieldset>

          {Object.keys(errors).length > 0 && (
            <div role="alert" className="rounded-md border border-danger/30 p-2 text-xs text-danger">
              Please review the invalid fields:
              {' '}{Object.keys(errors).join(', ')}
            </div>
          )}

          {submitError && (
            <p role="alert" className="text-xs text-danger">
              {submitError}
            </p>
          )}

          {!isOnline && (
            <p className="text-xs text-warning">
              Reconnect before saving changes.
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
              {busy ? 'Saving...' : brand ? 'Save changes' : 'Create brand'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
