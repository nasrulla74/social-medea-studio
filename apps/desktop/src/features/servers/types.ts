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
  list: (workspaceId: string) => Promise<ManagedServer[]>
  chooseKey: (workspaceId: string) => Promise<{ token: string; name: string } | null>
  probe: (workspaceId: string, draft: ServerDraft) => Promise<ServerProbe>
  save: (workspaceId: string, draft: ServerDraft) => Promise<ManagedServer>
  metrics: (workspaceId: string, id: string) => Promise<ServerProbe>
  remove: (workspaceId: string, id: string) => Promise<void>
}
