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
