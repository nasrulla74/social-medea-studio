export type WorkspaceRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'member'
  | 'viewer'

export interface AuthWorkspace {
  id: string
  name: string
  slug: string
  currencyCode: string
  timezone: string
  languageCode: string
  role: WorkspaceRole
}

export interface AuthUser {
  id: string
  name: string
  email: string
  avatarUrl: string | null
  workspaces: AuthWorkspace[]
}

export interface AuthLoginRequest {
  email: string
  password: string
  deviceName?: string
}

export interface AuthTokens {
  accessToken: string
  refreshToken: string
  tokenType: 'Bearer'
  expiresIn: number
}

export interface AuthLoginResponse extends AuthTokens {
  user: AuthUser
}

export interface DesktopLoginRequest {
  email: string
  password: string
  rememberDevice: boolean
}

export interface DesktopSession {
  user: AuthUser
  persistent: boolean
}

export interface DesktopLogoutResult {
  serverRevoked: boolean
}

export interface DesktopAuthBridge {
  account?(input: unknown): Promise<unknown>
  selectWorkspace(id: string): Promise<void>
  login(request: DesktopLoginRequest): Promise<DesktopSession>
  restore(): Promise<DesktopSession | null>
  logout(): Promise<DesktopLogoutResult>
  canRememberDevice(): Promise<boolean>
}

export interface DesktopBusinessRequest {
  method: 'GET' | 'POST' | 'PATCH'
  path: string
  workspaceId: string
  body?: unknown
}

export interface DesktopBusinessResponse {
  status: number
  body: unknown
}

export interface DesktopBusinessBridge {
  request(
    input: DesktopBusinessRequest
  ): Promise<DesktopBusinessResponse>
}

export interface ServerConnectionResult {
  connected: boolean
  baseURL: string
  latencyMs: number | null
  version: string | null
  message: string
}

export interface DesktopServerBridge {
  getURL(): Promise<string>
  testConnection(url: string): Promise<ServerConnectionResult>
  saveURL(url: string): Promise<string>
}
