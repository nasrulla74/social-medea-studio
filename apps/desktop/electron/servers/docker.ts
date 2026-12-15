import { z } from 'zod'
import type { Client } from 'ssh2'
import type {
  DockerDirectory,
  DockerRequest,
  DockerResult,
  DockerRow,
} from '../../src/features/servers/types'

const serverId = z.uuid()
const id = z.string().regex(/^[a-f0-9]{64}$/)
const schema = z.union([
  z.strictObject({
    serverId,
    op: z.literal('removeImage'),
    id: z.string().regex(/^sha256:[0-9a-f]{64}$/),
    name: z
      .string()
      .max(512)
      .regex(/^[a-zA-Z0-9._:/<>[\]-]+$/),
  }),
  z.strictObject({ serverId, op: z.enum(['containers', 'images', 'volumes', 'networks']) }),
  z.strictObject({ serverId, op: z.enum(['inspect', 'start', 'stop', 'restart']), id }),
  z.strictObject({ serverId, op: z.literal('logs'), id, lines: z.number().int().min(1).max(1000) }),
])

export function dockerRequest(input: unknown): DockerRequest {
  const parsed = schema.safeParse(input)
  if (!parsed.success) throw new Error('Invalid Docker request.')
  return parsed.data
}

// Only these Go template fields cross SSH. Never request Config.Env, commands or arbitrary labels.
const directories = {
  containers: [
    'container ls --all --no-trunc',
    {
      Name: '.Names',
      State: '.State',
      Image: '.Image',
      Status: '.Status',
      Ports: '.Ports',
      Project: '.Label "com.docker.compose.project"',
      Service: '.Label "com.docker.compose.service"',
      ID: '.ID',
    },
  ],
  images: [
    'image ls --no-trunc',
    { Repository: '.Repository', Tag: '.Tag', Size: '.Size', Created: '.CreatedAt', ID: '.ID' },
  ],
  volumes: [
    'volume ls',
    { Name: '.Name', Driver: '.Driver', Scope: '.Scope', Mountpoint: '.Mountpoint' },
  ],
  networks: ['network ls --no-trunc', { Name: '.Name', Driver: '.Driver', Scope: '.Scope', ID: '.ID' }],
} as const
const inspection = {
  Name: '.Name',
  Image: '.Config.Image',
  State: '.State.Status',
  Created: '.Created',
  Started: '.State.StartedAt',
  Finished: '.State.FinishedAt',
  Exit: '.State.ExitCode',
  Restarts: '.RestartCount',
  Policy: '.HostConfig.RestartPolicy.Name',
  Network: '.HostConfig.NetworkMode',
  Ports: '.NetworkSettings.Ports',
  ID: '.Id',
}
const usage = { ID: '.ID', CPU: '.CPUPerc', Memory: '.MemUsage' }
type Fields = Record<string, string>

function format(fields: Fields) {
  return (
    " --format '[" +
    Object.values(fields)
      .map((value) => '{{json (' + value + ')}}')
      .join(',') +
    "]'"
  )
}

function parseRows(output: string, fields: Fields): DockerRow[] {
  if (!output.trim()) return []
  const keys = Object.keys(fields)
  try {
    return output
      .trim()
      .split('\n')
      .map((line) => {
        const values: unknown = JSON.parse(line)
        if (!Array.isArray(values) || values.length !== keys.length) throw new Error()
        return Object.fromEntries(
          keys.map((key, i) => {
            const value: unknown = values[i]
            if (key === 'Ports' && value && typeof value === 'object')
              return [key, JSON.stringify(value)]
            if (typeof value !== 'string' && typeof value !== 'number' && value !== null)
              throw new Error()
            return [key, String(value ?? '')]
          }),
        )
      })
  } catch {
    throw new Error('Unexpected Docker response.')
  }
}

// Pin commands to the selected Linux host even if the SSH account has a remote Docker context.
function execute(
  client: Client,
  args: string,
  logs = false,
): Promise<{ code: number; output: string; denied: boolean }> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    const errors: Buffer[] = []
    let size = 0
    let done = false
    function fail(message: string) {
      done = true
      reject(new Error(message))
      client.destroy()
    }
    client.exec(
      'timeout -k 2s 20s docker --host unix:///var/run/docker.sock ' + args,
      (error, stream) => {
        if (error) return fail('Could not open Docker SSH channel.')
        function append(chunk: Buffer, target: Buffer[]) {
          if (done) return
          size += chunk.length
          if (size > 1024 * 1024)
            return fail('Docker output exceeded 1 MiB. Reduce the log limit or directory size.')
          target.push(chunk)
        }
        stream.on('data', (chunk: Buffer) => append(chunk, chunks))
        stream.stderr.on('data', (chunk: Buffer) => append(chunk, logs ? chunks : errors))
        stream.on('error', () => fail('Docker SSH stream failed.'))
        stream.on('close', (code: number) => {
          if (done) return
          if (!Number.isInteger(code) || code === 124 || code === 137)
            return fail('Docker command interrupted or timed out. Check remote state.')
          done = true
          resolve({
            code,
            output: Buffer.concat(chunks).toString('utf8'),
            denied: /permission denied/i.test(Buffer.concat(errors).toString()),
          })
        })
        stream.end()
      },
    )
  })
}

export async function runDocker(
  client: Client,
  input: unknown,
  authorize: () => Promise<void>,
): Promise<DockerResult> {
  const request = dockerRequest(input)
  async function read(args: string, logs = false) {
    const result = await execute(client, args, logs)
    if (result.code)
      throw new Error(
        result.denied
          ? 'Docker socket access denied.'
          : 'Docker command failed. Check permissions and refresh the directory.',
      )
    return result.output
  }
  if ('id' in request) {
    const { op, id } = request
    if (op === 'removeImage') {
      const { rows } = await directory('images', read)
      const matches = rows?.filter((row) => row.ID === id)
      if (matches?.length !== 1 || matches[0].Repository + ':' + matches[0].Tag !== request.name)
        throw new Error('Image changed or has multiple tags. Refresh the image directory.')
      if ((await read('container ls --all --quiet --filter ancestor=' + id)).trim())
        throw new Error('A running or stopped container depends on this image or a descendant.')
      await authorize()
      const result = await execute(client, 'image rm --no-prune ' + id)
      if (result.code)
        throw new Error(
          result.denied
            ? 'Docker socket access denied.'
            : 'Docker refused removal. Check image tags and container dependencies.',
        )
      return { canceled: false }
    }
    if (op === 'logs') return { logs: await read('logs --tail ' + request.lines + ' ' + id, true) }
    if (op === 'inspect') {
      const [details] = parseRows(
        await read('container inspect' + format(inspection) + ' ' + id),
        inspection,
      )
      if (details?.ID !== id) throw new Error('Unexpected container identity.')
      return { details }
    }
    await authorize()
    await read('container ' + op + ' ' + id)
    return { canceled: false }
  }
  const version = await execute(client, '--version')
  if (version.code === 127) return { warning: 'Docker CLI unavailable. Check installation and PATH.' }
  if (version.code || !version.output.trim()) throw new Error('Unable to detect Docker version.')
  const clientVersion = version.output.trim().slice(0, 150)
  const engine = await execute(client, "version --format '{{.Server.Version}}'")
  if (engine.code || !engine.output.trim())
    return {
      client: clientVersion,
      warning: engine.denied
        ? 'Docker socket access denied.'
        : 'Docker daemon unreachable. Check service status and socket access.',
    }
  return {
    client: clientVersion,
    engine: engine.output.trim().slice(0, 100),
    ...(await directory(request.op, read)),
  }
}

async function directory(
  op: DockerDirectory,
  read: (args: string) => Promise<string>,
): Promise<DockerResult> {
  const [args, fields] = directories[op]
  const rows = parseRows(await read(args + format(fields)), fields)
  if (op === 'containers' && rows.some((row) => row.State === 'running')) {
    try {
      const stats = parseRows(await read('stats --no-stream --no-trunc' + format(usage)), usage)
      const byId = new Map(stats.map((row) => [row.ID, row]))
      for (const row of rows) Object.assign(row, byId.get(row.ID))
    } catch {
      return { rows, warning: 'Container usage unavailable. Refresh to retry.' }
    }
  }
  return { rows }
}
