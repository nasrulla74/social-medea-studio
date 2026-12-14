import { getWorkspaceRevision, isCurrentWorkspace } from '@/features/auth/context/active-workspace'
export async function request<T>(
  workspaceId: string,
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  body?: unknown,
): Promise<T> {
  const revision = getWorkspaceRevision()
  if (!window.desktopBusiness) throw new Error('Desktop API unavailable.')
  const response = await window.desktopBusiness.request({
    workspaceId,
    method,
    path,
    ...(method === 'GET' ? {} : { body: body ?? {} }),
  })
  if (!isCurrentWorkspace(workspaceId, revision)) throw new Error('Workspace changed.')
  if (response.status === 401) window.dispatchEvent(new Event('auth:expired'))
  const result = response.body as {
    success?: boolean
    data?: T
    message?: string
    error?: { message?: string }
  } | null
  if (response.status >= 300 || !result?.success)
    throw new Error(result?.error?.message ?? result?.message ?? `Request failed (${response.status})`)
  return result.data as T
}
