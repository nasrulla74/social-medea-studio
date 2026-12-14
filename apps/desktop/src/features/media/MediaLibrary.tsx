import { useState, useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Cloud,
  Upload,
  LayoutGrid,
  List,
  FileText,
  Film,
  Image as Picture,
  Star,
  Download,
  X,
  RefreshCw,
  Archive,
  ArchiveRestore,
  Eye,
  Crop,
} from 'lucide-react'
import { mediaLimit, mediaMime, mediaTypes, type Asset } from '@social-medea/shared-types'
import { useAuth } from '@/features/auth/context/auth-context'
import { request } from '@/features/ai/request'
import { clientService } from '@/features/clients/services'
import { IconButton } from '@/components/common/IconButton'
import { Button } from '@/components/ui/button'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Storage, type StorageInfo } from './Storage'
import { thumbnail } from './thumbnail'
import { ImageTools } from './ImageTools'

type Result = {
  storage: StorageInfo | null
  items: Asset[]
  total: number
  usage: number
  count: number
  folders: string[]
}
type EventRow = { action: string; createdAt: string }
const field = 'h-8 max-w-full rounded-md border bg-background px-2 text-xs'
const tags = (s: string) => [
  ...new Set(
    s
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
  ),
]
const size = (n: number) =>
  n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB'
function thumb(a: Asset) {
  const Icon = a.mime.startsWith('image/') ? Picture : a.mime.startsWith('video/') ? Film : FileText
  return a.thumbnail ? (
    <img className="size-full object-contain" alt="" src={'data:image/jpeg;base64,' + a.thumbnail} />
  ) : (
    <Icon className="size-6 text-muted-foreground" />
  )
}
export function MediaLibrary() {
  const auth = useAuth()
  return auth ? (
    <Library workspace={auth.workspace.id} role={auth.workspace.role} key={auth.workspace.id} />
  ) : null
}
function Library({ workspace, role }: { workspace: string; role: string }) {
  const admin = ['admin', 'owner'].includes(role),
    write = admin || role === 'manager'
  const [filters, set] = useState({
    clientId: '',
    brandId: '',
    folder: '',
    kind: '',
    favorite: false,
    archived: false,
    search: '',
    page: 0,
  })
  const [grid, toggle] = useState(true),
    [setup, configure] = useState(false),
    [selected, select] = useState(''),
    [message, notify] = useState(''),
    [busy, job] = useState(''),
    [uploadFolder, setFolder] = useState('Originals'),
    [uploadTags, setTags] = useState('')
  const [preview, show] = useState(''),
    [editor, edit] = useState(false)
  const files = useRef<HTMLInputElement>(null),
    lock = useRef(false)
  const directory = useQuery({
    queryKey: ['brand-studio', workspace],
    queryFn: () => clientService.brandDirectory(),
    retry: false,
  })
  const clients = directory.data ?? []
  const brands = clients.flatMap((c) => c.brands)
  const api = <T,>(op: string, body: unknown) => request<T>(workspace, 'POST', '/media/' + op, body)
  const list = useQuery({
    queryKey: ['media', workspace, filters],
    queryFn: () =>
      api<Result>('list', {
        ...filters,
        clientId: filters.clientId || undefined,
        brandId: filters.brandId || undefined,
      }),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const data = list.data,
    asset = data?.items.find((a) => a.id === selected)
  const history = useQuery({
    queryKey: ['media-events', workspace, selected],
    queryFn: () => api<EventRow[]>('history', { id: selected }),
    enabled: !!asset,
    retry: false,
  })
  const storage = data?.storage
  const canUpload =
    write &&
    !!storage &&
    !!filters.brandId &&
    !filters.archived &&
    brands.some((b) => b.id === filters.brandId && !b.archivedAt)
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )
  function choose(id: string) {
    select(id)
    show('')
    edit(false)
  }
  function change(p: Partial<typeof filters>) {
    set({ ...filters, page: 0, ...p })
    choose('')
  }
  async function work(label: string, fn: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    job(label)
    notify('')
    try {
      await fn()
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Operation failed.')
    } finally {
      job('')
      lock.current = false
    }
  }
  function upload(batch: File[], original?: Asset) {
    if (!batch.length) return
    if (!original && !canUpload) {
      notify('Choose a current brand and configure R2 before uploading.')
      return
    }
    const brandId = original?.brandId ?? filters.brandId
    const folder = original?.folder ?? uploadFolder.trim()
    const labels = original?.tags ?? tags(uploadTags)
    if (!folder || labels.length > 30 || labels.some((t) => t.length > 50)) {
      notify('Check the folder and tags.')
      return
    }
    void work('Uploading…', async () => {
      const failed: string[] = []
      for (const [i, file] of batch.entries()) {
        job('Uploading ' + (i + 1) + ' of ' + batch.length + ' · ' + file.name)
        try {
          const mime = mediaMime(file.name)
          if (!mime || !file.size || file.size > mediaLimit)
            throw Error('Unsupported or empty file, or larger than 100 MB.')
          const image = mime.startsWith('image/')
            ? await thumbnail(new File([file], file.name, { type: mime }))
            : null
          await api('upload', {
            brandId,
            folder,
            tags: labels,
            name: file.name,
            thumbnail: image,
            bytes: await file.arrayBuffer(),
          })
        } catch (e) {
          failed.push(file.name + ' · ' + (e instanceof Error ? e.message : 'Upload failed.'))
        }
      }
      notify(batch.length - failed.length + ' of ' + batch.length + ' uploaded. ' + failed.join(' · '))
      await list.refetch()
      if (batch.length > failed.length)
        change({ brandId, folder, page: 0, favorite: false, archived: false, search: '', kind: '' })
    })
  }
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      if (
        !write ||
        setup ||
        editor ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return
      const pasted = Array.from(e.clipboardData?.files ?? [])
      if (pasted.length) {
        e.preventDefault()
        upload(
          pasted.map((f) =>
            f.name === 'image.png' ? new File([f], 'paste-' + Date.now() + '.png', { type: f.type }) : f,
          ),
        )
      }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  function update(a: Asset, patch: object) {
    void work('Saving…', async () => {
      await api('edit', { id: a.id, ...patch })
      await list.refetch()
      if (selected === a.id) await history.refetch()
      notify('Asset updated.')
    })
  }
  function open(a: Asset, action: 'Preview' | 'Download' | 'Edit image') {
    void work('Loading ' + a.name, async () => {
      const bytes = await api<ArrayBuffer>('download', { id: a.id, action })
      const url = URL.createObjectURL(new Blob([bytes], { type: a.mime }))
      if (action === 'Download') {
        const link = document.createElement('a')
        link.href = url
        link.download = a.name
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 30000)
      } else {
        show(url)
        edit(action === 'Edit image')
      }
      await history.refetch()
    })
  }
  return (
    <PageContainer>
      <PageHeader
        title="Media Library"
        description={
          storage
            ? storage.bucket +
              ' · ' +
              data?.count +
              ' assets · ' +
              size(data?.usage ?? 0) +
              ' including archived'
            : 'Private files for your clients and brands'
        }
        actions={
          <>
            <IconButton
              icon={RefreshCw}
              label="Refresh library"
              disabled={!!busy}
              onClick={() => {
                void list.refetch()
                void directory.refetch()
              }}
            />
            {admin && (
              <Button size="sm" variant="outline" disabled={!!busy} onClick={() => configure(true)}>
                <Cloud />
                R2 settings
              </Button>
            )}
            {write && (
              <Button size="sm" disabled={!canUpload || !!busy} onClick={() => files.current?.click()}>
                <Upload />
                Upload
              </Button>
            )}
          </>
        }
      />
      {setup && (
        <Storage
          storage={storage ?? null}
          workspace={workspace}
          close={(m) => {
            configure(false)
            if (m) {
              notify(m)
              void list.refetch()
            }
          }}
        />
      )}
      {data && !storage && (
        <p className="rounded-md border p-3 text-sm">
          {admin
            ? 'Open R2 settings to connect a private Cloudflare bucket.'
            : 'Ask a workspace administrator to connect R2.'}
        </p>
      )}
      <fieldset disabled={!!busy} className="min-w-0 space-y-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            className={field}
            aria-label="Client"
            value={filters.clientId}
            onChange={(e) => change({ clientId: e.target.value, brandId: '', folder: '' })}
          >
            <option value="">All clients</option>
            {clients.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className={field}
            aria-label="Brand"
            value={filters.brandId}
            onChange={(e) => change({ brandId: e.target.value, folder: '' })}
          >
            <option value="">All brands</option>
            {clients
              .filter((c) => !filters.clientId || filters.clientId === c.id)
              .map((c) => (
                <optgroup label={c.name} key={c.id}>
                  {c.brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                      {b.archivedAt ? ' (archived)' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
          </select>
          <select
            className={field}
            aria-label="Folder"
            value={filters.folder}
            onChange={(e) => {
              change({ folder: e.target.value })
              setFolder(e.target.value || 'Originals')
            }}
          >
            <option value="">All folders</option>
            {data?.folders.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <select
            className={field}
            aria-label="Format"
            value={filters.kind}
            onChange={(e) => change({ kind: e.target.value })}
          >
            <option value="">All files</option>
            <option value="image">Images</option>
            <option value="video">Videos</option>
            <option value="document">Documents</option>
          </select>
          <input
            type="search"
            maxLength={150}
            className={field + ' flex-1'}
            value={filters.search}
            placeholder="Name, folder or exact tag"
            onChange={(e) => change({ search: e.target.value })}
          />
          <label>
            <input
              type="checkbox"
              checked={filters.favorite}
              onChange={(e) => change({ favorite: e.target.checked })}
            />{' '}
            Favorites
          </label>
          <label>
            <input
              type="checkbox"
              checked={filters.archived}
              onChange={(e) => change({ archived: e.target.checked })}
            />{' '}
            Archived
          </label>
          <IconButton
            icon={grid ? List : LayoutGrid}
            label={grid ? 'List view' : 'Grid view'}
            onClick={() => toggle(!grid)}
          />
        </div>
        {write && storage && !filters.archived && (
          <div
            className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-3"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              upload(Array.from(e.dataTransfer.files))
            }}
          >
            <input
              ref={files}
              type="file"
              hidden
              multiple
              accept={Object.keys(mediaTypes)
                .map((ext) => '.' + ext)
                .join(',')}
              onChange={(e) => {
                upload(Array.from(e.target.files ?? []))
                e.target.value = ''
              }}
            />
            <button
              className="flex-1 p-2 text-left"
              onClick={() => files.current?.click()}
              disabled={!canUpload}
            >
              <strong>
                {canUpload ? 'Drop files, paste an image or browse' : 'Select a brand to upload'}
              </strong>
              <span className="block text-muted-foreground">
                Images, videos, PDF, Office and text · 100 MB per file
              </span>
            </button>
            <label>
              Upload folder{' '}
              <input
                className={field}
                list="folders"
                maxLength={80}
                value={uploadFolder}
                onChange={(e) => setFolder(e.target.value)}
              />
            </label>
            <datalist id="folders">
              {['Logos', 'Products', 'Originals', 'Generated', 'Videos', 'Documents', 'Published'].map(
                (v) => (
                  <option key={v}>{v}</option>
                ),
              )}
            </datalist>
            <input
              className={field}
              placeholder="Tags, comma separated"
              value={uploadTags}
              onChange={(e) => setTags(e.target.value)}
            />
          </div>
        )}
        {(busy || message) && (
          <p role="status" className="break-words rounded border p-2">
            {busy || message}
          </p>
        )}
        {(list.error || directory.error) && (
          <p role="alert">{list.error?.message ?? directory.error?.message}</p>
        )}
        <div className="flex flex-col items-start gap-3 lg:flex-row">
          <div className="w-full min-w-0">
            {list.isPending ? (
              <p>Loading files…</p>
            ) : data && !data.items.length ? (
              <p className="rounded-md border p-6 text-center text-muted-foreground">
                No matching files.
              </p>
            ) : null}
            <div
              className={
                grid
                  ? 'grid gap-3 grid-cols-[repeat(auto-fill,minmax(155px,1fr))]'
                  : 'divide-y rounded border'
              }
            >
              {data?.items.map((a) => (
                <div
                  key={a.id}
                  className={
                    'relative bg-card ' +
                    (grid ? 'rounded-lg border ' : '') +
                    (a.id === selected ? 'ring-1 ring-primary' : '')
                  }
                >
                  <button
                    className={
                      'w-full min-w-0 p-2 text-left hover:bg-muted ' +
                      (grid ? 'block' : 'flex gap-3 items-center')
                    }
                    onClick={() => choose(a.id)}
                  >
                    <span
                      className={
                        'flex items-center justify-center rounded bg-muted ' +
                        (grid ? 'h-28 mb-2' : 'size-10 shrink-0')
                      }
                    >
                      {thumb(a)}
                    </span>
                    <span className="block min-w-0 pr-7">
                      <strong className="block truncate">{a.name}</strong>
                      <span className="block truncate text-muted-foreground">
                        {brands.find((b) => b.id === a.brandId)?.name ?? 'Archived client'} · {a.folder}{' '}
                        · {size(a.size)}
                      </span>
                    </span>
                  </button>
                  <div
                    className={
                      'absolute right-1 rounded bg-background/90 ' + (grid ? 'bottom-2' : 'top-2')
                    }
                  >
                    <IconButton
                      icon={Star}
                      label={a.favorite ? 'Remove favorite' : 'Favorite'}
                      className={a.favorite ? 'text-amber-500' : ''}
                      disabled={!write}
                      onClick={() => update(a, { favorite: !a.favorite })}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span>{data?.total ?? 0} files</span>
              <div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!filters.page}
                  onClick={() => change({ page: filters.page - 1 })}
                >
                  Previous
                </Button>
                {filters.page + 1}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={(filters.page + 1) * 36 >= (data?.total ?? 0)}
                  onClick={() => change({ page: filters.page + 1 })}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
          {asset && (
            <aside
              key={asset.id}
              className="w-full shrink-0 space-y-3 rounded-lg border bg-card p-3 lg:w-80"
            >
              <div className="flex items-center justify-between">
                <strong className="truncate">{asset.name}</strong>
                <IconButton icon={X} label="Close details" onClick={() => choose('')} />
              </div>
              {preview ? (
                asset.mime.startsWith('video/') ? (
                  <video className="w-full" src={preview} controls />
                ) : (
                  <img alt={asset.name} className="max-h-72 w-full object-contain" src={preview} />
                )
              ) : (
                <div className="flex h-28 items-center justify-center bg-muted">{thumb(asset)}</div>
              )}
              <div className="flex gap-2">
                {/^(image|video)\//.test(asset.mime) && (
                  <Button size="sm" variant="outline" onClick={() => open(asset, 'Preview')}>
                    <Eye />
                    Preview
                  </Button>
                )}
                <Button size="sm" onClick={() => open(asset, 'Download')}>
                  <Download />
                  Download
                </Button>
                {write && !asset.archived && asset.mime.startsWith('image/') && (
                  <IconButton icon={Crop} label="Edit image" onClick={() => open(asset, 'Edit image')} />
                )}
                {write && (
                  <IconButton
                    icon={asset.archived ? ArchiveRestore : Archive}
                    label={asset.archived ? 'Restore' : 'Archive'}
                    onClick={() => update(asset, { archived: !asset.archived })}
                  />
                )}
              </div>
              <p>
                {size(asset.size)} · {new Date(asset.createdAt).toLocaleDateString()}
              </p>
              <form
                key={asset.name + asset.folder + asset.tags.join(',')}
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const f = new FormData(e.currentTarget)
                  update(asset, {
                    name: f.get('name'),
                    folder: f.get('folder'),
                    tags: tags(String(f.get('tags'))),
                  })
                }}
              >
                <label className="block">
                  Filename
                  <input
                    className={field + ' block w-full'}
                    required
                    maxLength={200}
                    name="name"
                    readOnly={!write}
                    defaultValue={asset.name}
                  />
                </label>
                <label className="block">
                  Folder
                  <input
                    className={field + ' block w-full'}
                    required
                    maxLength={80}
                    name="folder"
                    readOnly={!write}
                    defaultValue={asset.folder}
                  />
                </label>
                <label className="block">
                  Tags
                  <input
                    className={field + ' block w-full'}
                    name="tags"
                    readOnly={!write}
                    defaultValue={asset.tags.join(', ')}
                  />
                </label>
                {write && (
                  <Button type="submit" size="sm" variant="outline">
                    Save details
                  </Button>
                )}
              </form>
              <strong className="block border-t pt-3">Recent activity</strong>
              {history.data?.map((e, i) => (
                <div key={i} className="flex justify-between">
                  <span>{e.action}</span>
                  <span className="text-muted-foreground">{new Date(e.createdAt).toLocaleString()}</span>
                </div>
              ))}
              {editor && preview && (
                <ImageTools
                  url={preview}
                  name={asset.name}
                  close={() => edit(false)}
                  save={(file) => {
                    edit(false)
                    upload([file], asset)
                  }}
                />
              )}
            </aside>
          )}
        </div>
      </fieldset>
    </PageContainer>
  )
}
