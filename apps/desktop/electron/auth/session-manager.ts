import { hostname } from 'node:os'
import type {
  DesktopBusinessRequest,
  DesktopBusinessResponse,
  AuthLoginResponse,
  AuthTokens,
  AuthUser,
  DesktopLoginRequest,
  DesktopSession,
  DesktopLogoutResult,
} from '@social-medea/shared-types'

import {
  canPersistSession,
  clearStoredSession,
  readRefreshToken,
  storeRefreshToken,
} from './session-storage'

import {
  getServerURL,
  saveServerURL,
  normalizeServerURL,
  testServerConnection,
} from '../config/server-config'

async function requireServerURL(): Promise<string> {
  const baseURL = await getServerURL()

  if (!baseURL) {
    throw new Error('Configure the API server before signing in.')
  }

  return baseURL
}

class AuthRequestError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

let accessToken: string | null = null
let refreshToken: string | null = null
let accessExpiresAt = 0
let persistent = false
let user: AuthUser | null = null

let pending: Promise<unknown> = Promise.resolve()

function serialize<T>(
  operation: () => Promise<T>
): Promise<T> {
  const result = pending.then(operation, operation)

  pending = result.then(
    () => undefined,
    () => undefined
  )

  return result
}

async function request<T>(
  endpoint: string,
  method: 'GET' | 'POST',
  body?: unknown,
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Social-Medea-Client': 'desktop',
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response: Response

  try {
    response = await fetch(
      `${await requireServerURL()}/auth/${endpoint}`,
      {
        method,
        headers,
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
        ...(body !== undefined
          ? { body: JSON.stringify(body) }
          : {}),
      }
    )
  } catch {
    throw new Error(
      'Unable to connect to the authentication server.'
    )
  }

  if (!response.ok) {
    const message =
      response.status === 401
        ? 'Invalid credentials or expired session.'
        : response.status === 429
          ? 'Too many login attempts. Try again later.'
          : 'Authentication request failed.'

    throw new AuthRequestError(
      message,
      response.status
    )
  }

  const result = await response.json() as {
    success: boolean
    data: T
  }

  if (result.success !== true || !('data' in result)) {
    throw new Error(
      'Invalid authentication server response.'
    )
  }

  return result.data
}

function resetMemory(): void {
  accessToken = null
  refreshToken = null
  accessExpiresAt = 0
  persistent = false
  user = null
}

async function clearSession(): Promise<void> {
  resetMemory()
  await clearStoredSession()
}

async function acceptTokens(
  tokens: AuthTokens
): Promise<void> {
  if (
    typeof tokens.accessToken !== 'string' ||
    !tokens.accessToken ||
    typeof tokens.refreshToken !== 'string' ||
    !/^[A-Za-z0-9_-]{64}$/.test(tokens.refreshToken) ||
    tokens.tokenType !== 'Bearer' ||
    !Number.isFinite(tokens.expiresIn) ||
    tokens.expiresIn <= 0
  ) {
    throw new Error('Invalid session tokens.')
  }

  accessToken = tokens.accessToken
  refreshToken = tokens.refreshToken
  accessExpiresAt =
    Date.now() + tokens.expiresIn * 1000

  if (persistent) {
    try {
      persistent = await storeRefreshToken(
        tokens.refreshToken,
        await requireServerURL()
      )
    } catch {
      persistent = false
      await clearStoredSession()
    }
  }
}

function sessionSnapshot(): DesktopSession {
  if (!user) {
    throw new Error('No authenticated user.')
  }

  return { user, persistent }
}

async function refreshAccessToken(): Promise<string> {
  if (
    accessToken &&
    Date.now() < accessExpiresAt - 30000
  ) {
    return accessToken
  }

  if (!refreshToken) {
    throw new Error('Authentication required.')
  }

  try {
    const tokens = await request<AuthTokens>(
      'refresh',
      'POST',
      { refreshToken }
    )

    await acceptTokens(tokens)

    return tokens.accessToken
  } catch (error) {
    if (
      error instanceof AuthRequestError &&
      error.status === 401
    ) {
      await clearSession()
    }

    throw error
  }
}

export function login(
  input: DesktopLoginRequest
): Promise<DesktopSession> {
  return serialize(async () => {
    if (
      !input ||
      typeof input.email !== 'string' ||
      typeof input.password !== 'string' ||
      typeof input.rememberDevice !== 'boolean' ||
      input.email.length > 254 ||
      input.password.length < 1 ||
      input.password.length > 256
    ) {
      throw new Error('Invalid login details.')
    }

    if (refreshToken || accessToken) {
      throw new Error('Sign out before signing in again.')
    }

    await clearSession()

    try {
      const result = await request<AuthLoginResponse>(
        'login',
        'POST',
        {
          email: input.email.trim().toLowerCase(),
          password: input.password,
          deviceName:
            `Social Medea Desktop - ${hostname()}`.slice(0, 150),
        }
      )

      persistent =
        input.rememberDevice && canPersistSession()

      await acceptTokens(result)

      user = result.user

      return sessionSnapshot()
    } catch (error) {
      await clearSession()
      throw error
    }
  })
}

export function restore():
  Promise<DesktopSession | null> {
  return serialize(async () => {
    if (user && refreshToken) {
      await refreshAccessToken()
      return sessionSnapshot()
    }

    try {
      if (!refreshToken) {
        const baseURL = await getServerURL()

        if (!baseURL) return null

        refreshToken = await readRefreshToken(baseURL)
        persistent = Boolean(refreshToken)
      }

      if (!refreshToken) {
        return null
      }

      const token = await refreshAccessToken()

      user = await request<AuthUser>(
        'me',
        'GET',
        undefined,
        token
      )

      return sessionSnapshot()
    } catch (error) {
      if (
        error instanceof AuthRequestError &&
        error.status === 401
      ) {
        await clearSession()
        return null
      }

      throw error
    }
  })
}

export function logout():
  Promise<DesktopLogoutResult> {
  return serialize(async () => {
    let serverRevoked = false

    try {
      if (refreshToken || accessToken) {
        const token = await refreshAccessToken()

        await request(
          'logout',
          'POST',
          undefined,
          token
        )

        serverRevoked = true
      }
    } catch {
      // Local sign-out must remain available offline.
    } finally {
      await clearSession()
    }

    return { serverRevoked }
  })
}

export function getAccessToken(): Promise<string> {
  return serialize(refreshAccessToken)
}


function validateBusinessRequest(
  input: DesktopBusinessRequest
): void {
  if (
    !input ||
    !['GET', 'POST', 'PATCH'].includes(input.method) ||
    typeof input.workspaceId !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(input.workspaceId) ||
    typeof input.path !== 'string' ||
    input.path.length > 4096 ||
    input.path.includes('#') ||
    /[\x00-\x20\x7f]/.test(input.path)
  ) {
    throw new Error('Invalid business request.')
  }

  const pathname = input.path.split('?')[0]

  if (
    !/^\/(clients|services|service-packages)(\/[a-zA-Z0-9_-]+)*$/
      .test(pathname)
  ) {
    throw new Error('Business endpoint is not permitted.')
  }

  if (input.method === 'GET' && input.body !== undefined) {
    throw new Error('GET requests cannot contain a body.')
  }

  if (input.body !== undefined) {
    const serialized = JSON.stringify(input.body)

    if (!serialized || serialized.length > 1048576) {
      throw new Error('Invalid request body.')
    }
  }
}

export function businessRequest(
  input: DesktopBusinessRequest
): Promise<DesktopBusinessResponse> {
  return serialize(async () => {
    validateBusinessRequest(input)

    if (!user || !refreshToken) {
      return {
        status: 401,
        body: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required.',
        },
      }
    }

    if (!user.workspaces.some(item => item.id === input.workspaceId)) {
      return {
        status: 403,
        body: {
          code: 'FORBIDDEN',
          message: 'Workspace access denied.',
        },
      }
    }

    async function send(token: string) {
      const response = await fetch(
        (await requireServerURL()) + input.path,
        {
          method: input.method,
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + token,
            'X-Workspace-Id': input.workspaceId,
            'X-Social-Medea-Client': 'desktop',
          },
          credentials: 'omit',
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.timeout(15000),
          ...(input.method !== 'GET'
            ? { body: JSON.stringify(input.body ?? {}) }
            : {}),
        }
      )

      const contentType = response.headers.get('content-type') ?? ''

      return {
        status: response.status,
        body: response.status === 204
          ? null
          : contentType.includes('application/json')
            ? await response.json()
            : await response.text(),
      }
    }

    try {
      let token = await refreshAccessToken()
      let response = await send(token)

      // Retry only after an explicit authentication rejection.
      if (response.status === 401) {
        accessExpiresAt = 0
        token = await refreshAccessToken()
        response = await send(token)
      }

      if (response.status === 401) {
        await clearSession()
      }

      return response
    } catch (error) {
      if (
        error instanceof AuthRequestError &&
        error.status === 401
      ) {
        await clearSession()

        return {
          status: 401,
          body: {
            code: 'UNAUTHENTICATED',
            message: 'Your session has expired.',
          },
        }
      }

      throw error
    }
  })
}


export function configureServer(
  input: unknown
): Promise<string> {
  return serialize(async () => {
    if (user || accessToken || refreshToken) {
      throw new Error(
        'Sign out before changing the API server.'
      )
    }

    const baseURL = normalizeServerURL(input)
    const result = await testServerConnection(baseURL)

    if (!result.connected) {
      throw new Error(result.message)
    }

    await clearSession()

    return saveServerURL(baseURL)
  })
}
