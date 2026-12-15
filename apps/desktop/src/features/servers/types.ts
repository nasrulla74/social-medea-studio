export type ServerAuthType = 'password' | 'key'

export interface ManagedServer {
  id: string
  name: string
  host: string
  port: number
  username: string
  authType: ServerAuthType
  fingerprint: string
  createdAt: string
  updatedAt: string
}

export interface ServerDraft {
  id?: string
  name: string
  host: string
  port: number
  username: string
  authType: ServerAuthType
  password?: string
  keyToken?: string
  passphrase?: string
  fingerprint?: string
}

export interface ServerMetrics {
  hostname: string
  os: string
  cpuPercent: number
  cores: number
  memoryTotal: number
  memoryUsed: number
  diskTotal: number
  diskUsed: number
  uptimeSeconds: number
}

export interface ServerProbe {
  trusted: boolean
  fingerprint: string
  metrics?: ServerMetrics
}

export interface DesktopManagedServersBridge {
  vault: (workspaceId: string, request: { action: 'export'|'import'|'publish'|'restore'|'sync'|'stop'|'status'; passphrase: string }) => Promise<string>
  postgres: (workspaceId: string, request: import('./postgres').PgRequest) => Promise<import('./postgres').PgResult>
  odoo: (workspaceId: string, request: import('./odoo').OdooRequest) => Promise<import('./odoo').OdooResult>
  docker: (workspaceId: string, request: DockerRequest) => Promise<DockerResult>
  list: (workspaceId: string) => Promise<ManagedServer[]>
  chooseKey: (workspaceId: string) => Promise<{ token: string; name: string } | null>
  probe: (workspaceId: string, draft: ServerDraft) => Promise<ServerProbe>
  save: (workspaceId: string, draft: ServerDraft) => Promise<ManagedServer>
  metrics: (workspaceId: string, id: string) => Promise<ServerProbe>
  remove: (workspaceId: string, id: string) => Promise<void>
}

export type DockerDirectory = 'containers' | 'images' | 'volumes' | 'networks'
export type DockerAction = 'start' | 'stop' | 'restart'
export type DockerRequest = { serverId: string } & (
  | { op: DockerDirectory }
  | { op: 'inspect' | DockerAction; id: string }
  | { op: 'removeImage'; id: string; name: string }
  | { op: 'logs'; id: string; lines: number }
)

export type DockerRow = Record<string, string>
export type DockerResult = {
  rows?: DockerRow[]
  client?: string
  engine?: string
  warning?: string
  details?: DockerRow
  logs?: string
  canceled?: boolean
}
