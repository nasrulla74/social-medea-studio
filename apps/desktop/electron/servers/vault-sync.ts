import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual as equal } from 'node:util'
import type { StoredServer } from './server-storage'
import { validateServer } from './server-validation'

type Connection = Omit<StoredServer, 'id' | 'scope' | 'createdAt' | 'updatedAt'>
function canonical(s: Connection): Connection {
  return {
    ...validateServer(s),
    fingerprint: s.fingerprint,
    secret: JSON.parse(JSON.stringify(s.secret)),
  }
}
function index<T extends Connection>(rows: T[]) {
  const map = new Map(rows.map((s) => [JSON.stringify([s.host, s.port, s.username]), s]))
  if (map.size !== rows.length) throw Error('Resolve duplicate SSH connections before syncing.')
  return map
}
// A missing record after a successful sync requires explicit manual reconciliation.
export function mergeVault(
  scope: string,
  local: StoredServer[],
  remote: Connection[],
  previous: Connection[],
) {
  const left = index(local),
    right = index(remote),
    base = index(previous)
  const rows: StoredServer[] = [],
    incoming: Connection[] = []
  let upload = false
  for (const key of new Set([...left.keys(), ...right.keys(), ...base.keys()])) {
    const l = left.get(key),
      r = right.get(key),
      old = base.get(key)
    if (old && (!l || !r))
      throw Error('Connection removed. Review both lists and save the intended list to your account.')
    const current = l && canonical(l)
    if (l && r && !equal(current, r)) {
      if (l.fingerprint !== r.fingerprint || (!equal(current, old) && !equal(r, old)))
        throw Error(
          'Conflicting credentials or host pins. Verify both devices before manually reconciling the vault.',
        )
    }
    if (r && (!l || (!equal(current, r) && equal(current, old)))) {
      const now = new Date().toISOString()
      incoming.push(r)
      rows.push({
        ...r,
        scope,
        id: l?.id ?? randomUUID(),
        createdAt: l?.createdAt ?? now,
        updatedAt: now,
      })
    } else if (l) {
      rows.push(l)
      if (!equal(current, r)) upload = true
    }
  }
  return { rows, upload, incoming, baseline: rows.map(canonical) }
}
