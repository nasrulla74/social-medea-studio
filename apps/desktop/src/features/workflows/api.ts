import { useQuery } from '@tanstack/react-query'
import { getWorkspaceRevision, isCurrentWorkspace } from '@/features/auth/context/active-workspace'
import type { Profile, Choice, Catalogue, Workflow, EntryKind } from '@social-medea/shared-types'
export type Inventory = {
  profiles: Profile[]
  workflows: Workflow[]
  providers: { id: string; name: string; provider: string; model: string }[]
}
export const kinds: Record<EntryKind, string> = {
  in_invoice: 'Vendor bill',
  out_invoice: 'Customer invoice',
  in_refund: 'Vendor credit',
  out_refund: 'Customer credit',
}
export const field =
  'block mt-1 rounded-md border border-input bg-background px-2 h-8 w-full min-w-0 text-xs'
export const pair = 'grid grid-cols-2 gap-2 [&>label]:min-w-0'
export const stack = 'flex min-w-0 flex-col gap-3 text-xs'
export const link = (p: Profile) => ({ connectionId: p.id, connectionRevision: p.revision })
export async function request<T>(workspaceId: string, body: Record<string, unknown>): Promise<T> {
  const revision = getWorkspaceRevision()
  if (!window.desktopBusiness) throw Error('Use the desktop app to manage workflows.')
  const response = await window.desktopBusiness.request({
    workspaceId,
    path: '/workflows',
    method: 'POST',
    body,
  })
  if (!isCurrentWorkspace(workspaceId, revision)) throw Error('Workspace changed.')
  if (response.status === 401) window.dispatchEvent(new Event('auth:expired'))
  const result = response.body as {
    success?: boolean
    data: T
    message?: string
    error?: { message?: string }
  }
  if (response.status >= 300 || !result?.success)
    throw Error(
      result?.error?.message ?? result?.message ?? 'Workflow request failed. Check the API version.',
    )
  return result.data
}
export function useDirectory(workspace: string) {
  return useQuery({
    queryKey: ['workflows', workspace],
    queryFn: () => request<Inventory>(workspace, { op: 'list' }),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
}
export function useOptions(workspace: string, p: Profile | undefined, company: number) {
  const key = [workspace, p?.id, p?.revision]
  const companies = useQuery({
    queryKey: ['companies', ...key],
    queryFn: () => request<Choice[]>(workspace, { op: 'companies', ...link(p!) }),
    enabled: !!p,
    retry: false,
    staleTime: 60000,
  })
  const catalogue = useQuery({
    queryKey: ['catalogue', ...key, company],
    queryFn: () => request<Catalogue>(workspace, { op: 'catalogue', ...link(p!), company }),
    enabled: !!p && !!company,
    retry: false,
    staleTime: 60000,
  })
  return {
    companies: companies.data ?? [],
    cat: catalogue.data,
    loading: companies.isFetching || catalogue.isFetching,
    error: companies.error?.message || catalogue.error?.message,
  }
}
export function failure(e: unknown) {
  return e instanceof Error ? e.message : 'Request failed.'
}
