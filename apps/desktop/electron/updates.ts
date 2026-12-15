import { app, dialog } from 'electron'
import { createRequire } from 'node:module'
import { APP_DISPLAY_NAME } from '../src/config/branding'

export function checkForDesktopUpdates() {
  if (!app.isPackaged) return
  const supported =
    (process.platform === 'win32' && !process.env.PORTABLE_EXECUTABLE_DIR) ||
    (process.platform === 'linux' && process.env.APPIMAGE)
  if (!supported) return
  try {
    const { autoUpdater } = createRequire(import.meta.url)(
      'electron-updater',
    ) as typeof import('electron-updater')
    autoUpdater.allowPrerelease = false
    autoUpdater.autoInstallOnAppQuit = false
    autoUpdater.on('error', () => console.warn('Desktop update unavailable.'))
    let downloaded = false
    autoUpdater.on('update-downloaded', (info) => {
      if (downloaded) return
      downloaded = true
      void dialog
        .showMessageBox({
          type: 'info',
          title: APP_DISPLAY_NAME,
          message: 'Version ' + info.version + ' is ready.',
          detail: 'Wait for active transfers to finish before restarting.',
          buttons: ['Later', 'Restart and install'],
          cancelId: 0,
          defaultId: 0,
        })
        .then(({ response }) => {
          if (response === 1) autoUpdater.quitAndInstall()
          else autoUpdater.autoInstallOnAppQuit = true
        })
    })
    const check = () => {
      if (!downloaded)
        void autoUpdater.checkForUpdates().catch(() => console.warn('Unable to check for updates.'))
    }
    check()
    setInterval(check, 6 * 60 * 60 * 1000).unref()
  } catch {
    console.warn('Desktop updater is unavailable.')
  }
}
