import type {
  DesktopAuthBridge,
  DesktopBusinessBridge,
} from '@social-medea/shared-types'

declare global {
  interface Window {
    desktopAuth?: DesktopAuthBridge
    desktopBusiness?: DesktopBusinessBridge
  }
}

export {}
