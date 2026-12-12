import type {
  DesktopAuthBridge,
  DesktopServerBridge,
  DesktopBusinessBridge,
} from '@social-medea/shared-types'

import type { DesktopManagedServersBridge } from './features/servers/types'

declare global {
  interface Window {
    desktopAuth?: DesktopAuthBridge
    desktopServer?: DesktopServerBridge
    desktopBusiness?: DesktopBusinessBridge
    desktopManagedServers?: DesktopManagedServersBridge
  }
}

export {}
