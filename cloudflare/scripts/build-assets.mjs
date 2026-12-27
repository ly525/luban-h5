import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '../..')
const frontendDir = path.join(repoRoot, 'front-end/h5')
const outputDir = path.join(__dirname, '..', 'public')
const buildEditorDir = path.join(repoRoot, 'back-end/h5-api/build-editor')
const engineAssetsDir = path.join(repoRoot, 'back-end/h5-api/public/engine-assets')
const uploadsDir = process.env.UPLOADS_DIR || path.join(repoRoot, 'back-end/h5-api/public/uploads')

function run (command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_OPTIONS: process.version.startsWith('v16')
        ? ''
        : '--openssl-legacy-provider'
    }
  })
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed with code ${result.status}`)
  }
}

console.log('[cf] building editor...')
run('npm', ['run', 'build:editor'], frontendDir)

console.log('[cf] building preview engine...')
run('npm', ['run', 'build:engine'], frontendDir)

rmSync(outputDir, { recursive: true, force: true })
mkdirSync(outputDir, { recursive: true })

console.log('[cf] copying editor assets...')
cpSync(buildEditorDir, outputDir, { recursive: true })

console.log('[cf] copying engine assets...')
cpSync(engineAssetsDir, path.join(outputDir, 'engine-assets'), { recursive: true })

if (existsSync(uploadsDir)) {
  console.log('[cf] copying existing uploads as static fallback...')
  cpSync(uploadsDir, path.join(outputDir, 'uploads'), { recursive: true })
}

console.log(`[cf] assets ready: ${outputDir}`)
