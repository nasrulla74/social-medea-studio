export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  'http://127.0.0.1:3001/api/v1'

export const CLIENT_DATA_MODE =
  import.meta.env.MODE === 'test'
    ? 'mock'
    : import.meta.env.PROD
      ? 'api'
      : import.meta.env.VITE_CLIENT_DATA_MODE || 'api'

if (!['api', 'mock'].includes(CLIENT_DATA_MODE)) {
  throw new Error('Invalid client data mode.')
}
