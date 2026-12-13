import {
  contextBridge,
  ipcRenderer,
} from 'electron'

import type {
  DesktopAuthBridge,
  DesktopServerBridge,
  DesktopBusinessBridge,
} from '@social-medea/shared-types'

const auth: DesktopAuthBridge = {
  account: input => ipcRenderer.invoke('auth:account', input),
  selectWorkspace: id =>
    ipcRenderer.invoke('auth:select-workspace', id),

  login: request =>
    ipcRenderer.invoke('auth:login', request),

  restore: () =>
    ipcRenderer.invoke('auth:restore'),

  logout: () =>
    ipcRenderer.invoke('auth:logout'),

  canRememberDevice: () =>
    ipcRenderer.invoke('auth:can-remember-device'),
}

contextBridge.exposeInMainWorld(
  'desktopAuth',
  Object.freeze(auth)
)


const business: DesktopBusinessBridge = {
  request: input =>
    ipcRenderer.invoke('business:request', input),
}

contextBridge.exposeInMainWorld(
  'desktopBusiness',
  Object.freeze(business)
)


const server: DesktopServerBridge = {
  getURL: () =>
    ipcRenderer.invoke('server:get-url'),

  testConnection: url =>
    ipcRenderer.invoke('server:test', url),

  saveURL: url =>
    ipcRenderer.invoke('server:save', url),
}

contextBridge.exposeInMainWorld(
  'desktopServer',
  Object.freeze(server)
)


import type { DesktopManagedServersBridge } from '../src/features/servers/types'

const managedServers: DesktopManagedServersBridge = {
  vault: (workspaceId, request) => ipcRenderer.invoke('managed-servers:vault', workspaceId, request),
  postgres: (workspaceId, request) => ipcRenderer.invoke('managed-servers:postgres', workspaceId, request),
  odoo: (workspaceId, request) => ipcRenderer.invoke('managed-servers:odoo', workspaceId, request),
  docker: (workspaceId, request) => ipcRenderer.invoke('managed-servers:docker', workspaceId, request),
  list: workspaceId => ipcRenderer.invoke('managed-servers:list', workspaceId),
  chooseKey: workspaceId => ipcRenderer.invoke('managed-servers:choose-key', workspaceId),
  probe: (workspaceId, draft) => ipcRenderer.invoke('managed-servers:probe', workspaceId, draft),
  save: (workspaceId, draft) => ipcRenderer.invoke('managed-servers:save', workspaceId, draft),
  metrics: (workspaceId, id) => ipcRenderer.invoke('managed-servers:metrics', workspaceId, id),
  remove: (workspaceId, id) => ipcRenderer.invoke('managed-servers:remove', workspaceId, id),
}

contextBridge.exposeInMainWorld('desktopManagedServers',Object.freeze(managedServers))
