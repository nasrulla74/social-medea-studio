import { randomUUID } from 'node:crypto'
import { app, safeStorage } from 'electron'
import {
  readFile,
  writeFile,
  rename,
  rm,
} from 'node:fs/promises'
import path from 'node:path'

function storagePath(): string {
  return path.join(
    app.getPath('userData'),
    'auth-session.enc'
  )
}

export function canPersistSession(): boolean {
  if (!safeStorage.isEncryptionAvailable()) {
    return false
  }

  if (
    process.platform === 'linux' &&
    ![
      'gnome_libsecret',
      'kwallet',
      'kwallet5',
      'kwallet6',
    ].includes(safeStorage.getSelectedStorageBackend())
  ) {
    return false
  }

  return true
}

export async function clearStoredSession(): Promise<void> {
  await rm(storagePath(), { force: true })
  await rm(`${storagePath()}.tmp`, { force: true })
}

export async function storeRefreshToken(
  token: string,
  baseURL: string
): Promise<boolean> {
  if (!canPersistSession()) {
    await clearStoredSession()
    return false
  }

  const encrypted = safeStorage.encryptString(JSON.stringify({ token, baseURL }))
  const temporary = `${storagePath()}.${randomUUID()}.tmp`

  try {
    await writeFile(temporary, encrypted, {
      mode: 0o600, flag: 'wx',
    })

    await rename(temporary, storagePath())
    return true
  } finally {
    await rm(temporary, { force: true })
  }
}

export async function readRefreshToken(baseURL: string):
  Promise<string | null> {
  if (!canPersistSession()) {
    return null
  }

  try {
    const encrypted = await readFile(storagePath())

    const stored = JSON.parse(
      safeStorage.decryptString(encrypted)
    )

    if (stored.baseURL !== baseURL) {
      await clearStoredSession()
      return null
    }

    const token = stored.token

    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{64}$/.test(token)) {
      await clearStoredSession()
      return null
    }

    return token
  } catch (error) {
    if (
      (error as NodeJS.ErrnoException).code === 'ENOENT'
    ) {
      return null
    }

    throw Object.assign(new Error('Unable to unlock the saved session. Unlock your keyring or clear the session.'), { cause: error })
  }
}
