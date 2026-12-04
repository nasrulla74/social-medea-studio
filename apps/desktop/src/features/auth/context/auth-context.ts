import { createContext, useContext } from 'react'

import type {
  AuthUser,
  AuthWorkspace,
} from '@social-medea/shared-types'

export interface AuthContextValue {
  user: AuthUser
  workspace: AuthWorkspace
  persistent: boolean
  selectWorkspace: (id: string) => Promise<void>
  logout: () => Promise<void>
}

export const AuthContext =
  createContext<AuthContextValue | null>(null)

export function useAuth() {
  return useContext(AuthContext)
}
