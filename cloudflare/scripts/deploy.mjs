import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '../..')
const configPath = path.join(repoRoot, process.env.WRANGLER_CONFIG || 'wrangler.jsonc')
const token = process.env.CLOUDFLARE_API_TOKEN
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID
const databaseName = process.env.D1_DATABASE_NAME || 'luban-h5'
const bucketName = process.env.R2_BUCKET_NAME || 'luban-h5-uploads'
const seed = process.env.SEED === '1'
const uploadsDir = process.env.UPLOADS_DIR
// SKIP_R2=1 用于未开通 R2 的账号：跳过 R2 创建和存量上传，改走 D1 兜底。
const skipR2 = process.env.SKIP_R2 === '1'

if (!token || !accountId) {
  console.error('CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required')
  process.exit(1)
}

const headers = {
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json'
}

async function api (method, endpoint, body) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  })
  const data = await response.json()
  if (!response.ok || data.success === false) {
    throw new Error(`${method} ${endpoint} failed: ${JSON.stringify(data.errors || data)}`)
  }
  return data.result
}

function run (command, args, extraEnv = {}) {
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv }
  })
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed with code ${result.status}`)
  }
}

async function ensureD1 () {
  const databases = await api('GET', `/accounts/${accountId}/d1/database`)
  const existing = databases.find(database => database.name === databaseName)
  if (existing) return existing.uuid
  const created = await api('POST', `/accounts/${accountId}/d1/database`, { name: databaseName })
  return created.uuid
}

async function ensureR2 () {
  if (skipR2) return
  const result = await api('GET', `/accounts/${accountId}/r2/buckets`)
  const buckets = (result && result.buckets) || []
  if (buckets.some(bucket => bucket.name === bucketName)) return
  await api('POST', `/accounts/${accountId}/r2/buckets`, { name: bucketName })
}

function updateConfig (databaseId) {
  let config = readFileSync(configPath, 'utf8')
  config = config.replace(/"database_id": "[^"]*"/, `"database_id": "${databaseId}"`)
  config = config.replace(/"database_name": "[^"]*"/, `"database_name": "${databaseName}"`)
  config = config.replace(/"bucket_name": "[^"]*"/, `"bucket_name": "${bucketName}"`)
  writeFileSync(configPath, config)
}

function walkFiles (dir, base = dir) {
  const files = []
  for (const name of readdirSync(dir)) {
    const fullPath = path.join(dir, name)
    if (statSync(fullPath).isDirectory()) files.push(...walkFiles(fullPath, base))
    else files.push(path.relative(base, fullPath))
  }
  return files
}

function uploadExistingFiles () {
  if (!uploadsDir || !existsSync(uploadsDir)) return
  console.log(`[cf] uploading existing uploads from ${uploadsDir} to R2...`)
  for (const relative of walkFiles(uploadsDir)) {
    const file = path.join(uploadsDir, relative)
    run('npx', [
      'wrangler', 'r2', 'object', 'put', `${bucketName}/${relative}`,
      `--file=${file}`, '--remote', '--config', configPath
    ])
  }
}

const databaseId = await ensureD1()
console.log(`[cf] D1 ${databaseName}: ${databaseId}`)
if (skipR2) {
  console.log('[cf] R2 skipped; uploads will use D1 fallback')
} else {
  await ensureR2()
  console.log(`[cf] R2 ${bucketName}: ready`)
}
updateConfig(databaseId)

run('npx', ['wrangler', 'd1', 'migrations', 'apply', 'DB', '--remote', '--config', configPath])

if (seed) {
  const seedPath = path.join(repoRoot, 'cloudflare/seed.sql')
  if (!existsSync(seedPath)) {
    throw new Error('SEED=1 but cloudflare/seed.sql does not exist; run scripts/generate-seed.mjs first')
  }
  run('npx', ['wrangler', 'd1', 'execute', 'DB', '--remote', '--file=./cloudflare/seed.sql', '--config', configPath])
}

if (!skipR2) uploadExistingFiles()
run('npx', ['wrangler', 'deploy', '--config', configPath])
console.log('[cf] deploy finished')
