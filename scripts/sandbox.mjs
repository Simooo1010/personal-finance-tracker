#!/usr/bin/env node
// Disposable local backend: Postgres, Auth and REST with the repository's own
// migrations and two synthetic users. It never contacts a hosted project.
//
//   npm run sandbox          start (or update) it and print the test logins
//   npm run sandbox:reset    rebuild it from scratch
//   npm run sandbox:down     delete it
//   npm run sandbox:dev      run the app against it, whatever .env.local says
import { execFileSync, spawn } from 'node:child_process'
import { createHmac, randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const composeFile = path.join(root, 'supabase/sandbox/compose.yml')
const migrationsDir = path.join(root, 'supabase/migrations')

const API_URL = 'http://127.0.0.1:54321'
const PASSWORD = 'sandbox-password'
const USERS = ['anna@sandbox.test', 'bruno@sandbox.test']
// Public throwaway secret: it only ever signs tokens for the loopback stack.
const JWT_SECRET = 'sandbox-only-secret-with-at-least-32-characters'

const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url')
function apiKey(role) {
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role, iss: 'sandbox', iat: 1767225600, exp: 2082758400 })}`
  return `${body}.${createHmac('sha256', JWT_SECRET).update(body).digest('base64url')}`
}
const ANON_KEY = apiKey('anon')
const SERVICE_KEY = apiKey('service_role')

const appEnv = {
  NEXT_PUBLIC_SUPABASE_URL: API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
  MCP_ALLOWED_EMAILS: USERS.join(','),
}

function compose(args, options = {}) {
  return execFileSync('docker', ['compose', '-f', composeFile, ...args], {
    env: { ...process.env, SANDBOX_JWT_SECRET: JWT_SECRET },
    stdio: ['pipe', 'pipe', 'inherit'],
    encoding: 'utf8',
    ...options,
  })
}

const psql = (sql, args = []) =>
  compose(['exec', '-T', '-e', 'PGPASSWORD=postgres', 'db', 'psql', '-h', '127.0.0.1', '-U', 'postgres', '-d', 'postgres',
    '-v', 'ON_ERROR_STOP=1', '-qAt', ...args], { input: sql })

async function waitFor(name, check) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await check().catch(() => false)) return
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  throw new Error(`${name} did not become ready. Inspect it with: docker compose -f supabase/sandbox/compose.yml logs`)
}

function migrate() {
  psql(`CREATE SCHEMA IF NOT EXISTS supabase_migrations;
    CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (version text PRIMARY KEY, name text);`)
  const applied = new Set(psql('SELECT version FROM supabase_migrations.schema_migrations').split('\n'))
  for (const file of readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort()) {
    const [, version, name] = file.match(/^(\d{14})_(.+)\.sql$/) ?? []
    if (!version) throw new Error(`Migration file name must be <14 digits>_<name>.sql: ${file}`)
    if (applied.has(version)) continue
    console.log(`Applying ${file}`)
    psql(`${readFileSync(path.join(migrationsDir, file), 'utf8')}
      ;INSERT INTO supabase_migrations.schema_migrations VALUES ('${version}', '${name}');
      NOTIFY pgrst, 'reload schema';`, ['--single-transaction'])
  }
}

async function call(route, { token = ANON_KEY, body } = {}) {
  const response = await fetch(`${API_URL}${route}`, {
    method: body ? 'POST' : 'GET',
    headers: { apikey: ANON_KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`${route} answered ${response.status}: ${text}`)
  return text ? JSON.parse(text) : null
}

// Synthetic data, written through the same functions the app uses.
async function seed() {
  if (Number(psql('SELECT count(*) FROM auth.users').trim()) > 0) return
  const day = n => new Date(Date.now() - n * 86_400_000).toISOString()
  for (const email of USERS) {
    const { access_token: token, user } = await call('/auth/v1/signup', { body: { email, password: PASSWORD } })
    const wallets = email === USERS[0]
      ? [['generale', '💰 Generale'], ['busta', '✉️ Busta'], ['postepay', '💳 Postepay']]
      : [['generale', '💰 Generale']]
    await call('/rest/v1/wallets', {
      token, body: wallets.map(([slug, name], position) => ({ user_id: user.id, slug, name, position })),
    })
    const write = (p_type, p_label, p_after) =>
      call('/rest/v1/rpc/ledger_write', { token, body: { p_request_id: randomUUID(), p_type, p_label, p_after } })
    await write('add_transaction', 'Aggiunta transazione "Stipendio"',
      [{ title: 'Stipendio [generale]', amount: 1500, type: 'income', created_at: day(20) }])
    await write('add_transaction', 'Aggiunta transazione "Spesa"',
      [{ title: 'Spesa [generale]', amount: 42.5, type: 'expense', created_at: day(12) }])
    if (wallets.length === 1) continue
    await write('add_debt', 'Aggiunto debito "Cena" (Carla)',
      [{ title: '[DEBT:{"type":"to_me","person":"Carla","desc":"Cena","status":"active"}] [generale]', amount: 30, type: 'expense', created_at: day(8) }])
    const title = 'Spostamento 💰 Generale ➔ ✉️ Busta'
    await write('add_transfer', 'Eseguito spostamento 💰 Generale ➔ ✉️ Busta (€200.00)', [
      { title: `${title} [generale-transfer]`, amount: 200, type: 'expense', created_at: day(5) },
      { title: `${title} [busta-transfer]`, amount: 200, type: 'income', created_at: day(5) },
    ])
  }
}

async function up() {
  compose(['up', '-d', '--quiet-pull'], { stdio: 'inherit' })
  await waitFor('Auth', () => call('/auth/v1/health'))
  migrate()
  // PostgREST picks new functions up asynchronously after the reload signal.
  await waitFor('REST', async () => {
    const { paths } = await call('/rest/v1/', { token: SERVICE_KEY })
    return Boolean(paths['/transactions'])
  })
  await waitFor('Ledger functions', async () => {
    const response = await fetch(`${API_URL}/rest/v1/rpc/ledger_restore_to`, {
      method: 'POST', headers: { apikey: ANON_KEY, 'content-type': 'application/json' }, body: '{"p_action_id":null}',
    })
    return response.status !== 404 && response.status < 500
  })
  await seed()
  console.log(`\nSandbox ready at ${API_URL}\nLogins: ${USERS.join(', ')} (password: ${PASSWORD})\nRun the app against it: npm run sandbox:dev`)
}

const [command = 'up', ...rest] = process.argv.slice(2)
switch (command) {
  case 'up':
    await up()
    break
  case 'reset':
    compose(['down', '--volumes'], { stdio: 'inherit' })
    await up()
    break
  case 'down':
    compose(['down', '--volumes'], { stdio: 'inherit' })
    break
  case 'run': {
    // Real environment variables win over .env files, so a .env.local that
    // points at production is ignored here.
    if (rest.length === 0) throw new Error('Usage: node scripts/sandbox.mjs run <command> [args]')
    const child = spawn(rest[0], rest.slice(1), {
      cwd: root, stdio: 'inherit', shell: process.platform === 'win32',
      env: { ...process.env, ...appEnv, GROQ_API_KEY: '' },
    })
    child.on('exit', code => process.exit(code ?? 1))
    break
  }
  default:
    console.error(`Unknown command "${command}". Use up, reset, down or run.`)
    process.exit(1)
}
