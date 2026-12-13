import { randomUUID } from 'node:crypto'
import { app } from 'electron'
import {
  readFile,
  writeFile,
  rename,
  rm,
} from 'node:fs/promises'
import path from 'node:path'

const DEFAULT_URL = 'http://127.0.0.1:3001/api/v1'

function configPath(): string {
  return path.join(
    app.getPath('userData'),
    'server-config.json'
  )
}

export function normalizeServerURL(input: unknown): string {
  if (
    typeof input !== 'string' ||
    !input.trim() ||
    input.length > 2048
  ) {
    throw new Error('Enter a valid API server URL.')
  }

  let url: URL

  try {
    url = new URL(input.trim())
  } catch {
    throw new Error('Invalid API server URL.')
  }

  const isLocal = [
    'localhost',
    '127.0.0.1',
    '[::1]',
  ].includes(url.hostname)

  if (
    url.protocol !== 'https:' &&
    !(url.protocol === 'http:' && isLocal && !app.isPackaged)
  ) {
    throw new Error(
      'HTTPS is required for remote and packaged applications.'
    )
  }

  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'Server URL cannot contain credentials, query parameters or fragments.'
    )
  }

  const pathname = url.pathname.replace(/\/+$/, '')

  if (pathname !== '' && pathname !== '/api/v1') {
    throw new Error('Server URL must end with /api/v1.')
  }

  url.pathname = '/api/v1'

  return url.href
}

export async function getServerURL(): Promise<string> {
  try {
    const raw = await readFile(configPath(), 'utf8')
    const config = JSON.parse(raw)

    return normalizeServerURL(config.baseURL)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return app.isPackaged ? 'https://api.appeul.com/api/v1' : DEFAULT_URL
    }

    throw Object.assign(new Error('Invalid server configuration. Configure the server again.'), { cause: error })
  }
}

export async function saveServerURL(
  input: unknown
): Promise<string> {
  const baseURL = normalizeServerURL(input)
  const temporary = `${configPath()}.${randomUUID()}.tmp`

  try {
    await writeFile(
      temporary,
      JSON.stringify({ baseURL }, null, 2),
      { mode: 0o600, flag: 'wx' }
    )

    await rename(temporary, configPath())

    return baseURL
  } finally {
    await rm(temporary, { force: true })
  }
}

export async function testServerConnection(
  input: unknown
) {
  const baseURL = normalizeServerURL(input)
  const startedAt = Date.now()

  try {
    const response = await fetch(`${baseURL}/health`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    })

    if (!response.ok) {
      throw new Error('Health check failed.')
    }

    const result = await response.json()

    if (
      result.status !== 'ok' ||
      result.service !== 'social-medea-api' ||
      result.database !== 'connected'
    ) {
      throw new Error('Unexpected server response.')
    }

    return {
      connected: true,
      baseURL,
      latencyMs: Date.now() - startedAt,
      version: String(result.version ?? 'Unknown'),
      message: 'Server and database are available.',
    }
  } catch {
    return {
      connected: false,
      baseURL,
      latencyMs: null,
      version: null,
      message: 'Unable to connect to the Social Medea API.',
    }
  }
}
