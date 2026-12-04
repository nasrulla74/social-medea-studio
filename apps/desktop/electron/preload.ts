import {
  contextBridge,
  ipcRenderer,
} from 'electron'

import type {
  DesktopAuthBridge,
  DesktopBusinessBridge,
} from '@social-medea/shared-types'

const auth: DesktopAuthBridge = {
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
