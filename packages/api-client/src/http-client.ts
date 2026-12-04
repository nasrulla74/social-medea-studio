export type HttpClientOptions = {
  baseUrl: string
  timeoutMs?: number
  getAccessToken?: () =>
    string | null | Promise<string | null>
}

export class HttpClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown
  ) {
    super(message)
    this.name = 'HttpClientError'
  }
}

export class HttpClient {
  private readonly baseUrl: string
  private readonly timeoutMs: number

  constructor(
    private readonly options: HttpClientOptions
  ) {
    const url = new URL(options.baseUrl)

    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error('Invalid API base URL.')
    }

    this.baseUrl = url.href.replace(/\/+$/, '')
    this.timeoutMs = options.timeoutMs ?? 15000
  }

  async request<T>(
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    if (
      !path.startsWith('/') ||
      path.startsWith('//') ||
      path.includes('\\') ||
      path.split('/').some(
        part => part === '..' || part === '.'
      )
    ) {
      throw new Error('Invalid API request path.')
    }

    const headers = new Headers(init.headers)
    headers.set('Accept', 'application/json')

    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }

    const token = await this.options.getAccessToken?.()

    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
    }

    const controller = new AbortController()

    const abort = () => controller.abort()

    if (init.signal?.aborted) {
      abort()
    } else {
      init.signal?.addEventListener('abort', abort, {
        once: true,
      })
    }

    const timeout = setTimeout(
      () => controller.abort(),
      this.timeoutMs
    )

    try {
      const response = await fetch(
        `${this.baseUrl}${path}`,
        {
          ...init,
          headers,
          signal: controller.signal,
          redirect: 'error',
        }
      )

      const contentType =
        response.headers.get('content-type') ?? ''

      const body: unknown =
        response.status === 204
          ? undefined
          : contentType.includes('application/json')
            ? await response.json()
            : await response.text()

      if (!response.ok) {
        throw new HttpClientError(
          `API request failed (${response.status})`,
          response.status,
          body
        )
      }

      return body as T
    } finally {
      clearTimeout(timeout)
      init.signal?.removeEventListener('abort', abort)
    }
  }

  get<T>(path: string, signal?: AbortSignal) {
    return this.request<T>(path, {
      method: 'GET',
      signal,
    })
  }

  post<T>(path: string, data: unknown) {
    return this.request<T>(path, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  patch<T>(path: string, data: unknown) {
    return this.request<T>(path, {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  }

  delete<T>(path: string) {
    return this.request<T>(path, {
      method: 'DELETE',
    })
  }
}
