import {transfer} from './media-transfer'
import { operation, management, generated, done, sessionList } from '../../src/features/auth/account'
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
let selectedWorkspaceId: string | null = null
let sessionRevision = 0
let onSessionChange: (() => void) | undefined
export function registerSessionReset(callback: () => void) {
  onSessionChange = callback
}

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
  selectedWorkspaceId = null
  sessionRevision += 1
  onSessionChange?.()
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

function validateUserProfile(input: unknown): AuthUser {
  if (!input || typeof input !== 'object') {
    throw new Error('Invalid user profile.')
  }

  const profile = input as AuthUser

  if (
    typeof profile.id !== 'string' ||
    typeof profile.name !== 'string' ||
    typeof profile.email !== 'string' ||
    !Array.isArray(profile.workspaces)
  ) {
    throw new Error('Invalid user profile.')
  }

  const roles = ['owner', 'admin', 'manager', 'member', 'viewer']

  const workspaces = profile.workspaces.map(item => {
    if (
      !item ||
      typeof item.id !== 'string' ||
      typeof item.name !== 'string' ||
      typeof item.slug !== 'string' ||
      typeof item.currencyCode !== 'string' ||
      typeof item.timezone !== 'string' ||
      typeof item.languageCode !== 'string' ||
      !roles.includes(item.role)
    ) {
      throw new Error('Invalid workspace profile.')
    }

    return {
      id: item.id,
      name: item.name,
      slug: item.slug,
      currencyCode: item.currencyCode,
      timezone: item.timezone,
      languageCode: item.languageCode,
      role: item.role,
    }
  })

  return {
    id: profile.id,
    name: profile.name,
    email: profile.email,
    avatarUrl: typeof profile.avatarUrl === 'string'
      ? profile.avatarUrl
      : null,
    workspaces,
  }
}

function initializeWorkspace(): void {
  selectedWorkspaceId =
    user?.workspaces.length === 1
      ? user.workspaces[0].id
      : null

  sessionRevision += 1
  onSessionChange?.()
}

export function selectWorkspace(id: unknown): Promise<void> {
  return serialize(async () => {
    if (
      typeof id !== 'string' ||
      !user ||
      !refreshToken ||
      !user.workspaces.some(item => item.id === id)
    ) {
      throw new Error('Workspace access denied.')
    }

    selectedWorkspaceId = id
    sessionRevision += 1
    onSessionChange?.()
  })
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

      user = validateUserProfile(result.user)
      initializeWorkspace()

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

      user = validateUserProfile(await request<AuthUser>(
        'me',
        'GET',
        undefined,
        token
      ))
      initializeWorkspace()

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


export function accountRequest(input: unknown) {
  const parsed = operation.safeParse(input)
  if (!parsed.success) throw new Error('Check the email, code and password requirements.')
  const action = parsed.data
  return serialize(async () => {
    const token = action.op === 'recover' || action.op === 'join' ? undefined : await refreshAccessToken()
    const data = await request('account', 'POST', action, token)
    if (action.op === 'sessions') return sessionList.parse(data)
    if (action.op === 'recovery') return generated.parse(data)
    return done.parse(data)
  })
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
    Array.from(input.path).some(char => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127)
  ) {
    throw new Error('Invalid business request.')
  }

  if (input.path === '/workflows') {
    const op = (input.body as {op?: unknown} | null)?.op
    const operations = ['list','profile','map','companies','partners','catalogue','save','archive','history','extract','post']
    if (input.method !== 'POST' || typeof op !== 'string' || !operations.includes(op) ||
        JSON.stringify(input.body).length > (['extract','post'].includes(op) ? 15000000 : 64000)) {
      throw new Error('Invalid workflow request or document too large.')
    }
    return
  }

  if (input.path === '/workspace-admin') {
    if ((input.method === 'GET' && input.body === undefined) ||
        (input.method === 'POST' && management.safeParse(input.body).success)) return
    throw new Error('Invalid workspace management request.')
  }

  const pathname = input.path.split('?')[0]

  const id = '[a-zA-Z0-9_-]{1,128}'
  const client = `/clients/${id}`
  const catalogue = '/(?:services|service-packages)'
  const nested = `${client}/(?:contacts|brands|social-accounts|services|subscriptions)`

  const routes: Record<string, string[]> = {
    GET: [
      '/brand-studio',
      '/ai-connections',
      '/ai-agents',
      '/clients',
      '/clients/statistics',
      client,
      `${client}/overview`,
      catalogue,
      `${catalogue}/${id}`,
      nested,
      `${nested}/${id}`,
    ],
    POST: [
      '/analytics/(?:options|report|entries|save)',
      '/billing',
      '/dashboard',
      '/team/(?:count|inbox|read|directory|assign|history)',
      '/campaigns/(?:options|list|detail|save|archive|candidates|change)',
      '/meta/(?:start|pages|link|list|disconnect|enqueue|action)',
      '/calendar/(?:range|schedule|move|cancel|post)',
      '/content/(?:list|save|submit|review|generate|image)',
      '/media/(?:configure|test|list|prepare|finish|access|history|edit)',
      '/brand-studio/knowledge',
      '/brand-studio/knowledge/save',
      '/brand-studio/analyze',
      '/ai-connections',
      '/ai-agents',
      '/ai-connections/models',
      `/ai-connections/${id}/test`,
      '/clients',
      `${client}/restore`,
      catalogue,
      `${catalogue}/${id}/restore`,
      nested,
      `${nested}/${id}/restore`,
    ],
    PATCH: [
      `/ai-connections/${id}`,
      `/ai-agents/${id}`,
      client,
      `${client}/(?:status|archive)`,
      `${catalogue}/${id}`,
      `${catalogue}/${id}/archive`,
      `${nested}/${id}`,
      `${nested}/${id}/archive`,
      `${client}/contacts/${id}/(?:primary|status)`,
    ],
  }

  if (!routes[input.method].some(
    route => new RegExp(`^${route}$`).test(pathname)
  )) {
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
  if(input?.path==='/media/upload'||input?.path==='/media/download'){
    const revision=sessionRevision
    return transfer(input,r=>authenticatedRequest(r,false),()=>revision===sessionRevision && selectedWorkspaceId===input.workspaceId)
  }
  if(/^\/media\/(prepare|finish|access)(?:\?|$)/.test(input?.path)) throw Error('Use media transfer.')
  if (input?.path === '/meta/start') {
    return authenticatedRequest(input,false).then(async response => {
      if (response.status >= 300) return response
      const url = new URL((response.body as {data:string}).data)
      if (url.origin !== 'https://www.facebook.com' || url.username || url.password ||
          !/^\/v\d{2}\.0\/dialog\/oauth$/.test(url.pathname) ||
          url.searchParams.get('redirect_uri') !== (await requireServerURL()) + '/meta/callback')
        throw Error('Check Meta redirect URI and API settings.')
      await (await import('electron')).shell.openExternal(url.href)
      return {status:200,body:{success:true,data:true}}
    })
  }
  return authenticatedRequest(input,false)
}

export function serverVaultRequest(workspaceId:string,body?:{revision:number;ciphertext:string}){
  return authenticatedRequest({workspaceId,method:body?'POST':'GET',path:'/server-vault',body},true)
}

function authenticatedRequest(input: DesktopBusinessRequest, vault:boolean): Promise<DesktopBusinessResponse> {
  const revision = sessionRevision

  return serialize(async () => {
    if (!vault) validateBusinessRequest(input)

    if (revision !== sessionRevision) {
      return {
        status: 409,
        body: {
          code: 'CONFLICT',
          message: 'The workspace session has changed.',
        },
      }
    }

    if (!user || !refreshToken) {
      return {
        status: 401,
        body: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required.',
        },
      }
    }

    if (
      selectedWorkspaceId !== input.workspaceId ||
      !user.workspaces.some(item => item.id === input.workspaceId)
    ) {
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
          signal: AbortSignal.timeout(['/workflows', '/brand-studio/analyze', '/content/generate', '/content/image'].includes(input.path) ? 180000 : (input.path.startsWith('/ai-connections/')||input.path.startsWith('/media/')) ? 50000 : 15000),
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


// Local server access is bound to a live API-authenticated owner/admin and workspace.
// The server URL is part of the scope so two API installations cannot mix records.
export async function getServerManagementScope(workspaceId: unknown): Promise<{key:string;revision:number}> {
  const before = sessionRevision
  const token = await getAccessToken()
  const currentProfile = validateUserProfile(await request<AuthUser>('me','GET',undefined,token))
  if (sessionRevision !== before || typeof workspaceId !== 'string' ||
      !user || currentProfile.id !== user.id || selectedWorkspaceId !== workspaceId) {
    throw new Error('Sign in and select your workspace to manage servers.')
  }
  const access = currentProfile.workspaces.find(item => item.id === workspaceId)
  if (!access || !['owner','admin'].includes(access.role)) {
    throw new Error('Server management requires an owner or administrator.')
  }
  const url = await requireServerURL()
  if (sessionRevision !== before) throw new Error('Session changed.')
  return {key:JSON.stringify([url,user.id,workspaceId]),revision:before}
}
