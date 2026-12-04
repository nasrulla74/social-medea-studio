import {
  ipcMain,
  type IpcMainInvokeEvent,
} from 'electron'

import type {
  DesktopLoginRequest,
  DesktopBusinessRequest,
} from '@social-medea/shared-types'

import {
  businessRequest,
  login,
  restore,
  logout,
} from './session-manager'

import {
  canPersistSession,
} from './session-storage'

export function registerAuthIPC(
  isTrustedSender: (
    event: IpcMainInvokeEvent
  ) => boolean
): void {
  function authorize(
    event: IpcMainInvokeEvent
  ): void {
    if (!isTrustedSender(event)) {
      throw new Error('Unauthorized IPC sender.')
    }
  }

  ipcMain.handle(
    'auth:login',
    (event, input: DesktopLoginRequest) => {
      authorize(event)
      return login(input)
    }
  )

  ipcMain.handle('auth:restore', event => {
    authorize(event)
    return restore()
  })

  ipcMain.handle('auth:logout', event => {
    authorize(event)
    return logout()
  })

  ipcMain.handle(
    'auth:can-remember-device',
    event => {
      authorize(event)
      return canPersistSession()
    }
  )

  ipcMain.handle(
    'business:request',
    (event, input: DesktopBusinessRequest) => {
      authorize(event)
      return businessRequest(input)
    }
  )
}
