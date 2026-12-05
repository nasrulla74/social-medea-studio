import type {
  DesktopAuthBridge,
  DesktopServerBridge,
  DesktopBusinessBridge,
} from '@social-medea/shared-types'

declare global {
  interface Window {
    desktopAuth?: DesktopAuthBridge
    desktopServer?: DesktopServerBridge
    desktopBusiness?: DesktopBusinessBridge
  }
}

export {}
