import { Fragment, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowUp,
  Box,
  Container,
  Database,
  Network,
  Play,
  RefreshCw,
  RotateCw,
  Square,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/common/IconButton'
import type { DockerAction, DockerDirectory, DockerRequest, DockerRow, ManagedServer } from './types'

const tabs = {
  containers: {
    icon: Container,
    columns: ['Name', 'State', 'Image', 'CPU', 'Memory', 'Status'],
    filter: 'State',
  },
  images: { icon: Box, columns: ['Repository', 'Tag', 'Size', 'Created'], filter: 'Repository' },
  volumes: { icon: Database, columns: ['Name', 'Driver', 'Scope'], filter: 'Driver' },
  networks: { icon: Network, columns: ['Name', 'Driver', 'Scope'], filter: 'Driver' },
}
const field = 'h-7 rounded-md border bg-background px-2 text-xs'
type Target = { workspaceId: string; server: ManagedServer }
function useDockerAction(target: Target) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: ({ op, id, name }: { op: DockerAction | 'removeImage'; id: string; name: string }) =>
      invoke(
        target.workspaceId,
        op === 'removeImage'
          ? { serverId: target.server.id, op, id, name }
          : { serverId: target.server.id, op, id },
      ),
    retry: false,
    onSettled: (result) => {
      if (!result?.canceled) return cache.invalidateQueries({ queryKey: prefix(target) })
    },
  })
}
type Context = Target & { interval: number; action: ReturnType<typeof useDockerAction> }
const prefix = ({ workspaceId, server }: Target) => ['docker', workspaceId, server.id, server.updatedAt]
function invoke(workspaceId: string, request: DockerRequest) {
  if (!window.desktopManagedServers) throw new Error('Desktop bridge unavailable.')
  return window.desktopManagedServers.docker(workspaceId, request)
}
function useDocker(ctx: Context, request: DockerRequest) {
  return useQuery({
    queryKey: [...prefix(ctx), request],
    queryFn: () => invoke(ctx.workspaceId, request),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchInterval: ctx.interval || false,
  })
}

export function DockerPanel(target: Target) {
  const [tab, setTab] = useState<DockerDirectory>('containers')
  const [interval, setIntervalMs] = useState(0)
  const cache = useQueryClient()
  const action = useDockerAction(target)
  const ctx = { ...target, interval, action }
  const query = useDocker(ctx, { op: tab, serverId: target.server.id })
  const data = query.isError ? undefined : query.data
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
        {data?.client && <span>{data.client}</span>}
        {data?.engine && (
          <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-emerald-700 dark:text-emerald-400">
            Daemon online · {data.engine}
          </span>
        )}
        <span className="ml-auto" role="status">
          {query.isFetching
            ? 'Refreshing…'
            : data && 'Updated ' + new Date(query.dataUpdatedAt).toLocaleTimeString()}
        </span>
        <select
          aria-label="Automatic refresh"
          className={field}
          value={interval}
          onChange={(e) => setIntervalMs(Number(e.target.value))}
        >
          <option value={0}>Manual refresh</option>
          {[15, 30, 60, 120].map((n) => (
            <option key={n} value={n * 1000}>
              Every {n}s
            </option>
          ))}
        </select>
        <IconButton
          icon={RefreshCw}
          label="Refresh Docker"
          disabled={query.isFetching}
          onClick={() => void cache.invalidateQueries({ queryKey: prefix(target) })}
        />
      </div>
      <div className="flex flex-wrap gap-1">
        {(Object.keys(tabs) as DockerDirectory[]).map((key) => {
          const Icon = tabs[key].icon
          return (
            <Button
              key={key}
              size="sm"
              variant={tab === key ? 'secondary' : 'ghost'}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
            >
              <Icon />
              {key[0].toUpperCase() + key.slice(1)}
            </Button>
          )
        })}
      </div>
      {action.isPending && (
        <p role="status">
          Waiting for {action.variables.op} on {action.variables.name}…
        </p>
      )}
      {action.isSuccess && (
        <p role="status">
          {action.data.canceled
            ? 'Operation canceled.'
            : action.variables.name +
              ' · ' +
              (action.variables.op === 'removeImage'
                ? 'image deleted'
                : action.variables.op + ' completed.')}
        </p>
      )}
      {action.error && (
        <p role="alert" className="text-destructive">
          {action.error.message} Verify remote state before retrying.
        </p>
      )}
      {query.error && (
        <p role="alert" className="text-destructive">
          {query.error.message}
        </p>
      )}
      {data?.warning && (
        <p role="alert" className="rounded border bg-muted p-2">
          {data.warning}
        </p>
      )}
      {data?.rows && <Directory key={tab} tab={tab} rows={data.rows} ctx={ctx} />}
    </div>
  )
}

function identity(row: DockerRow) {
  return JSON.stringify([row.ID, row.Name, row.Repository, row.Tag])
}
function group(row: DockerRow) {
  return row.Project ? row.Project + ' / ' + (row.Service || 'Other') : 'Standalone'
}
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
function compare(a: string, b: string) {
  const bytes = (text: string) => {
    const match = /^(\d+(?:\.\d+)?)\s*([KMGT]?)i?B\b/i.exec(text)
    return match ? Number(match[1]) * 1024 ** ' KMGT'.indexOf(match[2].toUpperCase() || ' ') : NaN
  }
  if (a.endsWith('%') && b.endsWith('%')) return parseFloat(a) - parseFloat(b)
  return bytes(a) - bytes(b) || collator.compare(a, b)
}

function Directory({ tab, rows, ctx }: { tab: DockerDirectory; rows: DockerRow[]; ctx: Context }) {
  const { columns, filter } = tabs[tab]
  const [search, setSearch] = useState('')
  const [value, setValue] = useState('')
  const [grouped, setGrouped] = useState(tab === 'containers')
  const [sort, setSort] = useState(columns[0])
  const [desc, setDesc] = useState(false)
  const [selected, select] = useState('')
  const visible = rows
    .filter(
      (row) =>
        (!value || row[filter] === value) &&
        Object.values(row).join(' ').toLowerCase().includes(search.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        (grouped && group(a).localeCompare(group(b))) ||
        compare(a[sort] || '', b[sort] || '') * (desc ? -1 : 1),
    )
  const current = visible.find((row) => identity(row) === selected)
  const Arrow = desc ? ArrowDown : ArrowUp
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          className={field}
          placeholder={'Search ' + tab}
          aria-label={'Search ' + tab}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={field + ' max-w-48'}
          aria-label={'Filter by ' + filter}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        >
          <option value="">All · {filter}</option>
          {Array.from(new Set([value, ...rows.map((row) => row[filter])].filter(Boolean)))
            .sort()
            .map((option) => (
              <option key={option}>{option}</option>
            ))}
        </select>
        {tab === 'containers' && (
          <Button
            size="xs"
            variant={grouped ? 'secondary' : 'outline'}
            aria-pressed={grouped}
            onClick={() => setGrouped(!grouped)}
          >
            Group by Compose
          </Button>
        )}
        <span className="ml-auto text-muted-foreground">
          {visible.length} of {rows.length}
        </span>
      </div>
      {tab === 'images' && (
        <p className="text-muted-foreground">
          Keep a recent rollback image. Sizes include shared layers. Only unused, single-tag or untagged
          images can be removed.
        </p>
      )}
      <div className="flex flex-wrap items-start gap-2">
        <div className="max-h-[55vh] min-w-0 flex-[1_1_400px] overflow-auto rounded-md border">
          <table className="w-full whitespace-nowrap text-left tabular-nums">
            <thead className="sticky top-0 bg-muted">
              <tr>
                {columns.map((key) => (
                  <th
                    className="px-2 py-1.5 font-medium"
                    key={key}
                    aria-sort={sort === key ? (desc ? 'descending' : 'ascending') : 'none'}
                  >
                    <button
                      className="flex items-center gap-1"
                      onClick={() => {
                        setDesc(sort === key && !desc)
                        setSort(key)
                      }}
                    >
                      {key}
                      {sort === key && <Arrow size={12} />}
                    </button>
                  </th>
                ))}
                {tab === 'images' && <th className="px-2">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((row, i) => {
                const key = identity(row)
                return (
                  <Fragment key={key}>
                    {grouped && (!i || group(row) !== group(visible[i - 1])) && (
                      <tr className="border-t bg-muted/50">
                        <th colSpan={columns.length} className="px-2 py-1 text-muted-foreground">
                          {group(row)}
                        </th>
                      </tr>
                    )}
                    <tr
                      onClick={() => select(key)}
                      className="cursor-pointer border-t hover:bg-muted/50 aria-selected:bg-accent"
                      aria-selected={selected === key}
                    >
                      {columns.map((col, j) => (
                        <td key={col} title={row[col]} className="max-w-56 truncate px-2 py-2">
                          {j === 0 ? (
                            <button className="font-medium hover:underline" onClick={() => select(key)}>
                              {row[col] || row.ID}
                            </button>
                          ) : (
                            row[col] || '—'
                          )}
                        </td>
                      ))}
                      {tab === 'images' && (
                        <td className="px-2">
                          <IconButton
                            icon={Trash2}
                            label={'Delete image ' + row.Repository + ':' + row.Tag}
                            disabled={
                              ctx.action.isPending ||
                              !/^sha256:[0-9a-f]{64}$/.test(row.ID) ||
                              rows.some((other) => other !== row && other.ID === row.ID)
                            }
                            onClick={() =>
                              ctx.action.mutate({
                                op: 'removeImage',
                                id: row.ID,
                                name: row.Repository + ':' + row.Tag,
                              })
                            }
                          />
                        </td>
                      )}
                    </tr>
                  </Fragment>
                )
              })}
            </tbody>
          </table>
          {!visible.length && <p className="p-4 text-muted-foreground">No matching {tab}.</p>}
        </div>
        {current && (
          <aside key={selected} className="w-80 max-w-full space-y-2 rounded-md border p-3">
            <div className="flex items-center justify-between">
              <strong className="truncate">{current.Name || current.Repository}</strong>
              <IconButton icon={X} label="Close details" onClick={() => select('')} />
            </div>
            {tab === 'containers' ? (
              <ContainerDetail ctx={ctx} row={current} />
            ) : (
              <Fields row={current} />
            )}
          </aside>
        )}
      </div>
    </>
  )
}
function Fields({ row }: { row: DockerRow }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
      {Object.entries(row).map(([name, value]) => (
        <Fragment key={name}>
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="break-all">{value || '—'}</dd>
        </Fragment>
      ))}
    </dl>
  )
}
function ContainerDetail({ ctx, row }: { ctx: Context; row: DockerRow }) {
  const [logs, setLogs] = useState(false)
  const [lines, setLines] = useState(100)
  const target = { serverId: ctx.server.id, id: row.ID }
  const query = useDocker(ctx, logs ? { ...target, op: 'logs', lines } : { ...target, op: 'inspect' })
  const action = ctx.action
  const perform = (op: DockerAction) => action.mutate({ op, id: row.ID, name: row.Name })
  const running = row.State === 'running'
  return (
    <>
      <div className="flex items-center gap-1">
        <Button size="xs" variant={logs ? 'ghost' : 'secondary'} onClick={() => setLogs(false)}>
          Inspect
        </Button>
        <Button size="xs" variant={logs ? 'secondary' : 'ghost'} onClick={() => setLogs(true)}>
          Logs
        </Button>
        <div className="flex-1" />
        <IconButton
          icon={Play}
          label="Start container"
          disabled={action.isPending || !['created', 'exited'].includes(row.State)}
          onClick={() => perform('start')}
        />
        <IconButton
          icon={Square}
          label="Stop container"
          disabled={action.isPending || !running}
          onClick={() => perform('stop')}
        />
        <IconButton
          icon={RotateCw}
          label="Restart container"
          disabled={action.isPending || !running}
          onClick={() => perform('restart')}
        />
      </div>
      {logs && (
        <select
          className={field}
          aria-label="Log line limit"
          value={lines}
          onChange={(e) => setLines(Number(e.target.value))}
        >
          {[50, 100, 250, 500, 1000].map((n) => (
            <option key={n} value={n}>
              Last {n} lines
            </option>
          ))}
        </select>
      )}
      {query.isPending && <p>Loading…</p>}
      {query.error ? (
        <p role="alert" className="text-destructive">
          {query.error.message}
        </p>
      ) : logs ? (
        query.data && (
          <pre className="max-h-96 overflow-auto rounded bg-muted p-2 text-[11px] whitespace-pre-wrap break-all">
            {query.data.logs || 'No log entries.'}
          </pre>
        )
      ) : (
        <Fields row={{ ...row, ...query.data?.details }} />
      )}
    </>
  )
}
