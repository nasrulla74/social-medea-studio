// Run on the machine hosting the current local API. No production secrets on the command line.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
process.chdir(root)
const host = '192.99.245.110'
const destination = 'root@' + host
function run(binary, args, options = {}) {
  return execFileSync(binary, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    ...options,
  })?.trim()
}
async function main() {
  const update = process.argv.includes('--update')
  const key = process.env.STUDIO_SSH_KEY || join(homedir(), '.ssh', 'postgresql_192')
  if (!existsSync(key)) throw Error('Set STUDIO_SSH_KEY to the path of your existing SSH private key.')
  const opts = [
    '-i',
    key,
    '-o',
    'IdentitiesOnly=yes',
    '-o',
    'StrictHostKeyChecking=yes',
    '-o',
    'ConnectTimeout=15',
  ]
  const stage = '/root/.studio-upload-' + randomUUID()
  const dir = mkdtempSync(join(tmpdir(), 'studio-transfer-'))
  let staged = false
  try {
    const domain = 'api.appeul.com'
    const source = join(dir, 'source.tar')
    run('git', [
      'archive',
      '--format=tar',
      '--output=' + source,
      'HEAD',
      'apps/api',
      'infrastructure/managed/Dockerfile',
      'packages/database',
      'packages/shared-types',
      '.dockerignore',
      'package.json',
      'pnpm-lock.yaml',
      'pnpm-workspace.yaml',
    ])
    const files = [source, 'infrastructure/managed/install.py', 'infrastructure/managed/compose.yaml']
    run('ssh', [...opts, destination, 'umask 077 && mkdir ' + stage], { stdio: 'inherit' })
    staged = true
    run('scp', [...opts, ...files, destination + ':' + stage + '/'], { stdio: 'inherit' })
    run(
      'ssh',
      [
        ...opts,
        '-t',
        destination,
        'cd ' + stage + ' && python3 -I install.py ' + domain + ' ' + (update ? 'update' : 'install'),
      ],
      { stdio: 'inherit' },
    )
    const base = 'https://' + domain + '/api/v1'
    const health = await fetch(base + '/health', {
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
    })
    if (!health.ok || (await health.json()).database !== 'connected')
      throw Error('Remote health check failed. Check DNS, firewall and TLS.')
    console.log('Production API verified. Use Login > Server settings >', base)
  } finally {
    rmSync(dir, { recursive: true, force: true })
    if (staged)
      run(
        'ssh',
        [
          ...opts,
          destination,
          'rm -f ' + stage + '/{source.tar,install.py,compose.yaml} && rmdir ' + stage,
        ],
        { stdio: 'inherit' },
      )
  }
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
