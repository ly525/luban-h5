import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '../..')
const sqlitePath = process.env.SQLITE_PATH || path.join(repoRoot, 'back-end/h5-api/.tmp/data.db')
const outputPath = path.join(__dirname, '..', 'seed.sql')

function query (sql) {
  const output = execFileSync('sqlite3', ['-json', sqlitePath, sql], { encoding: 'utf8' })
  return output.trim() ? JSON.parse(output) : []
}

function sqlValue (value) {
  if (value === undefined || value === null) return 'NULL'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL'
  return `'${String(value).replace(/'/g, "''")}'`
}

function normalizeTimestamp (value) {
  if (value === undefined || value === null || value === '') return new Date().toISOString()
  const numeric = Number(value)
  if (Number.isFinite(numeric) && String(value).length >= 10) {
    const milliseconds = String(value).length === 10 ? numeric * 1000 : numeric
    return new Date(milliseconds).toISOString()
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString()
}

function normalizeJson (value, fallback) {
  if (typeof value !== 'string') return value ?? fallback
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

const works = query('SELECT * FROM works ORDER BY id ASC')
const datasources = query('SELECT * FROM datasources ORDER BY id ASC')
const scripts = query('SELECT * FROM scripts ORDER BY id ASC')
const workforms = query('SELECT * FROM workforms ORDER BY id ASC')
const files = query('SELECT * FROM upload_file ORDER BY id ASC')
const relations = query('SELECT * FROM datasources_works__works_datasources ORDER BY id ASC')

const datasourceById = new Map(datasources.map(item => [item.id, item]))
const datasourcesByWork = new Map()
for (const relation of relations) {
  const datasource = datasourceById.get(relation.datasource_id)
  if (!datasource) continue
  if (!datasourcesByWork.has(relation.work_id)) datasourcesByWork.set(relation.work_id, [])
  datasourcesByWork.get(relation.work_id).push({
    id: datasource.id,
    name: datasource.name,
    desc: datasource.desc,
    type: datasource.type,
    url: datasource.url,
    refreshType: datasource.refreshType,
    refreshInterval: datasource.refreshInterval,
    resHandlerText: datasource.resHandlerText
  })
}

const statements = [
  '-- generated from Strapi SQLite by cloudflare/scripts/generate-seed.mjs',
  'PRAGMA foreign_keys = OFF;'
]

for (const work of works) {
  statements.push(`INSERT OR REPLACE INTO works (
    id, title, description, cover_image_url, pages, is_publish, is_template,
    page_mode, height, width, datasources, created_at, updated_at
  ) VALUES (
    ${sqlValue(work.id)}, ${sqlValue(work.title)}, ${sqlValue(work.description)}, ${sqlValue(work.cover_image_url)},
    ${sqlValue(JSON.stringify(normalizeJson(work.pages, [])))}, ${sqlValue(work.is_publish ? 1 : 0)}, ${sqlValue(work.is_template ? 1 : 0)},
    ${sqlValue(work.page_mode || 'h5_swipper')}, ${sqlValue(work.height || 568)}, ${sqlValue(work.width || 320)},
    ${sqlValue(JSON.stringify(datasourcesByWork.get(work.id) || []))},
    ${sqlValue(normalizeTimestamp(work.created_at))}, ${sqlValue(normalizeTimestamp(work.updated_at))}
  );`)
}

for (const datasource of datasources) {
  statements.push(`INSERT OR REPLACE INTO datasources (
    id, name, desc, type, url, refreshType, refreshInterval, resHandlerText,
    dependencies, relatedDsList, created_at, updated_at
  ) VALUES (
    ${sqlValue(datasource.id)}, ${sqlValue(datasource.name)}, ${sqlValue(datasource.desc)}, ${sqlValue(datasource.type)},
    ${sqlValue(datasource.url)}, ${sqlValue(datasource.refreshType)}, ${sqlValue(datasource.refreshInterval)},
    ${sqlValue(datasource.resHandlerText)}, ${sqlValue(JSON.stringify(normalizeJson(datasource.dependencies, [])))},
    ${sqlValue(JSON.stringify(normalizeJson(datasource.relatedDsList, [])))},
    ${sqlValue(normalizeTimestamp(datasource.created_at))}, ${sqlValue(normalizeTimestamp(datasource.updated_at))}
  );`)
}

for (const script of scripts) {
  statements.push(`INSERT OR REPLACE INTO scripts (
    id, title, content, created_at, updated_at
  ) VALUES (
    ${sqlValue(script.id)}, ${sqlValue(script.title)}, ${sqlValue(script.content)},
    ${sqlValue(normalizeTimestamp(script.created_at))}, ${sqlValue(normalizeTimestamp(script.updated_at))}
  );`)
}

for (const workform of workforms) {
  statements.push(`INSERT OR REPLACE INTO workforms (
    id, form, work_id, created_at, updated_at
  ) VALUES (
    ${sqlValue(workform.id)}, ${sqlValue(JSON.stringify(normalizeJson(workform.form, {})))},
    ${sqlValue(workform.work)}, ${sqlValue(normalizeTimestamp(workform.created_at))}, ${sqlValue(normalizeTimestamp(workform.updated_at))}
  );`)
}

for (const file of files) {
  statements.push(`INSERT OR REPLACE INTO files (
    id, name, alternativeText, caption, width, height, formats, hash, ext, mime, size,
    url, previewUrl, provider, created_at, updated_at
  ) VALUES (
    ${sqlValue(file.id)}, ${sqlValue(file.name)}, ${sqlValue(file.alternativeText)}, ${sqlValue(file.caption)},
    ${sqlValue(file.width)}, ${sqlValue(file.height)}, ${sqlValue(JSON.stringify(normalizeJson(file.formats, {})))},
    ${sqlValue(file.hash)}, ${sqlValue(file.ext)}, ${sqlValue(file.mime)}, ${sqlValue(file.size)},
    ${sqlValue(file.url)}, ${sqlValue(file.previewUrl)}, ${sqlValue('r2')},
    ${sqlValue(normalizeTimestamp(file.created_at))}, ${sqlValue(normalizeTimestamp(file.updated_at))}
  );`)
}

writeFileSync(outputPath, statements.join('\n') + '\n')
console.log(`[cf] generated ${outputPath}`)
console.log(`[cf] works=${works.length} datasources=${datasources.length} scripts=${scripts.length} workforms=${workforms.length} files=${files.length}`)
