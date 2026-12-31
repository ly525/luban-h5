import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type { D1Database } from '@cloudflare/workers-types'
import {
  DatasourceRow,
  Env,
  FileRow,
  WorkRow,
  defaultWorkPayload,
  getDatasourceById,
  getScriptById,
  getWorkById,
  mergeWorkPayload,
  normalizeBody,
  nowIso,
  parseJson,
  toDatasource,
  toFile,
  toScript,
  toWork
} from './db'
import { renderPreview } from './preview'

const app = new Hono<{ Bindings: Env }>()

app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization']
}))

function toId (value: string | undefined): number {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : 0
}

function intParam (value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function boolParam (value: string | undefined): boolean | undefined {
  if (value === undefined || value === '') return undefined
  return value === 'true' || value === '1'
}

function jsonRecord (value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

async function readJson (request: Request): Promise<Record<string, unknown>> {
  try {
    return jsonRecord(await request.json())
  } catch {
    return {}
  }
}

app.get('/works/count', async (c) => {
  const isTemplate = boolParam(c.req.query('is_template'))
  const sql = isTemplate === undefined
    ? 'SELECT COUNT(*) AS count FROM works'
    : 'SELECT COUNT(*) AS count FROM works WHERE is_template = ?'
  const statement = isTemplate === undefined
    ? c.env.DB.prepare(sql)
    : c.env.DB.prepare(sql).bind(isTemplate ? 1 : 0)
  const row = await statement.first<{ count: number }>()
  return c.json(row?.count || 0)
})

app.get('/works/has-forms', async (c) => {
  const rows = await c.env.DB.prepare(`
    SELECT w.id, w.title, COUNT(f.id) AS form_count
    FROM works w
    INNER JOIN workforms f ON f.work_id = w.id
    GROUP BY w.id, w.title
    ORDER BY w.id DESC
  `).all<{ id: number, title: string | null, form_count: number }>()
  return c.json((rows.results || []).map(row => ({
    id: row.id,
    title: row.title || '',
    form_count: row.form_count
  })))
})

app.get('/works/preview/:id', async (c) => {
  const id = toId(c.req.param('id'))
  const row = id ? await getWorkById(c.env.DB, id) : null
  if (!row) return c.json({ error: 'Work not found' }, 404)

  const work = toWork(row)
  const canRender = c.req.query('view_mode') === 'preview' || work.is_publish
  if (!canRender) work.pages = []
  return c.html(renderPreview(work))
})

app.get('/works/editor', (c) => c.redirect('/'))

app.get('/works/cors-proxy', async (c) => {
  const target = c.req.query('url')
  if (!target) return c.json({ error: 'Missing url' }, 400)

  let url: URL
  try {
    url = new URL(target)
  } catch {
    return c.json({ error: 'Invalid url' }, 400)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return c.json({ error: 'Only http/https urls are supported' }, 400)
  }

  const response = await fetch(url.toString(), {
    headers: { 'User-Agent': 'luban-h5-cloudflare/0.1' }
  })
  const headers = new Headers()
  const contentType = response.headers.get('Content-Type')
  if (contentType) headers.set('Content-Type', contentType)
  headers.set('Access-Control-Allow-Origin', '*')
  headers.set('Cache-Control', 'public, max-age=300')
  return new Response(response.body, { status: response.status, headers })
})

app.post('/works/form/submit/:id', async (c) => {
  const id = toId(c.req.param('id'))
  const work = id ? await getWorkById(c.env.DB, id) : null
  if (!work) return c.json({ error: 'Work not found' }, 404)

  const form = await readJson(c.req.raw)
  const timestamp = nowIso()
  await c.env.DB.prepare(`
    INSERT INTO workforms (form, work_id, created_at, updated_at)
    VALUES (?, ?, ?, ?)
  `).bind(JSON.stringify(form), id, timestamp, timestamp).run()
  return c.json({ message: 'success', status: 0 })
})

app.get('/works/form/query/:id', async (c) => {
  const id = toId(c.req.param('id'))
  const workRow = id ? await getWorkById(c.env.DB, id) : null
  if (!workRow) return c.json({ error: 'Work not found' }, 404)

  const work = toWork(workRow)
  const uuidMap2Name: Record<string, string> = {}
  for (const page of (work.pages as Array<Record<string, unknown>>)) {
    for (const element of ((page.elements as Array<Record<string, unknown>>) || [])) {
      const name = String(element.name || '')
      const props = jsonRecord(element.pluginProps)
      if (name === 'lbp-form-input') uuidMap2Name[String(element.uuid)] = String(props.placeholder || '')
      if (name === 'lbp-form-radio-group') uuidMap2Name[String(element.uuid)] = String(props.aliasName || '')
    }
  }

  const rows = await c.env.DB.prepare(`
    SELECT * FROM workforms WHERE work_id = ? ORDER BY id ASC
  `).bind(id).all<{ id: number, form: string | null, work_id: number, created_at: string, updated_at: string }>()

  const formRecords = (rows.results || []).map(row => ({
    id: row.id,
    form: parseJson(row.form, {}),
    work: row.work_id,
    created_at: row.created_at,
    updated_at: row.updated_at
  }))
  return c.json({ uuidMap2Name, formRecords })
})

app.post('/works/set-as-template/:id', async (c) => {
  const id = toId(c.req.param('id'))
  const source = id ? await getWorkById(c.env.DB, id) : null
  if (!source) return c.json({ error: 'Work not found' }, 404)

  const sourceWork = toWork(source)
  const payload = defaultWorkPayload({
    title: sourceWork.title,
    description: sourceWork.description,
    cover_image_url: sourceWork.cover_image_url,
    pages: sourceWork.pages,
    datasources: sourceWork.datasources,
    is_template: true,
    width: sourceWork.width,
    height: sourceWork.height,
    page_mode: sourceWork.page_mode
  })
  return c.json(toWork(await insertWork(c.env.DB, payload)))
})

app.post('/works/use-template/:id', async (c) => {
  const id = toId(c.req.param('id'))
  const source = id ? await getWorkById(c.env.DB, id) : null
  if (!source) return c.json({ error: 'Work not found' }, 404)

  const template = toWork(source)
  const payload = defaultWorkPayload({
    title: template.title,
    description: template.description,
    pages: template.pages,
    datasources: template.datasources,
    is_template: false,
    width: template.width,
    height: template.height,
    page_mode: template.page_mode
  })
  return c.json(toWork(await insertWork(c.env.DB, payload)))
})

app.get('/works/:id', async (c) => {
  const id = toId(c.req.param('id'))
  const row = id ? await getWorkById(c.env.DB, id) : null
  if (!row) return c.json({ error: 'Work not found' }, 404)
  return c.json(toWork(row))
})

app.put('/works/:id', async (c) => {
  const id = toId(c.req.param('id'))
  const existing = id ? await getWorkById(c.env.DB, id) : null
  if (!existing) return c.json({ error: 'Work not found' }, 404)

  const payload = normalizeBody<Record<string, unknown>>(await readJson(c.req.raw))
  const merged = mergeWorkPayload(existing, jsonRecord(payload))
  const timestamp = nowIso()
  await c.env.DB.prepare(`
    UPDATE works SET
      title = ?, description = ?, cover_image_url = ?, pages = ?,
      is_publish = ?, is_template = ?, page_mode = ?, height = ?, width = ?,
      datasources = ?, updated_at = ?
    WHERE id = ?
  `).bind(
    merged.title || '',
    merged.description || '',
    merged.cover_image_url || '',
    JSON.stringify(merged.pages || []),
    merged.is_publish ? 1 : 0,
    merged.is_template ? 1 : 0,
    merged.page_mode || 'h5_swipper',
    Number(merged.height) || 568,
    Number(merged.width) || 320,
    JSON.stringify(merged.datasources || []),
    timestamp,
    id
  ).run()

  const row = await getWorkById(c.env.DB, id)
  return c.json(toWork(row as WorkRow))
})

app.delete('/works/:id', async (c) => {
  const id = toId(c.req.param('id'))
  if (!id) return c.json({ error: 'Work not found' }, 404)
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM workforms WHERE work_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM works WHERE id = ?').bind(id)
  ])
  return c.json({ id })
})

app.get('/works', async (c) => {
  const isTemplate = boolParam(c.req.query('is_template'))
  const limit = Math.min(Math.max(intParam(c.req.query('_limit'), 100), 1), 200)
  const start = Math.max(intParam(c.req.query('_start'), 0), 0)
  const where = isTemplate === undefined ? '' : 'WHERE is_template = ?'
  const statement = c.env.DB.prepare(`
    SELECT * FROM works ${where} ORDER BY id DESC LIMIT ? OFFSET ?
  `)
  const bound = isTemplate === undefined
    ? statement.bind(limit, start)
    : statement.bind(isTemplate ? 1 : 0, limit, start)
  const rows = await bound.all<WorkRow>()
  return c.json((rows.results || []).map(toWork))
})

app.post('/works', async (c) => {
  const payload = normalizeBody<Record<string, unknown>>(await readJson(c.req.raw))
  const work = await insertWork(c.env.DB, defaultWorkPayload(jsonRecord(payload)))
  return c.json(toWork(work))
})

app.get('/upload/files/count', async (c) => {
  const row = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM files').first<{ count: number }>()
  return c.json(row?.count || 0)
})

app.get('/upload/files', async (c) => {
  const limit = Math.min(Math.max(intParam(c.req.query('_limit'), 30), 1), 200)
  const start = Math.max(intParam(c.req.query('_start'), 0), 0)
  const rows = await c.env.DB.prepare(`
    SELECT * FROM files ORDER BY id DESC LIMIT ? OFFSET ?
  `).bind(limit, start).all<FileRow>()
  return c.json((rows.results || []).map(toFile))
})

app.post('/upload', async (c) => {
  const form = await c.req.formData()
  const files = form.getAll('files').filter((item): item is File => item instanceof File)
  if (!files.length) return c.json({ error: 'No files uploaded' }, 400)

  const uploaded = []
  for (const file of files) {
    const extension = (file.name.match(/\.[^.]+$/) || [''])[0]
    const hash = `${Date.now()}_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`
    const key = `${hash}${extension}`
    const buffer = await file.arrayBuffer()
    let storageProvider = 'r2'
    let data: string | null = null

    // 无 R2 时退回 D1：图片转 Base64 存入 files.data。
    // 限制 1.5MB，避免接近 D1 单行约 2MB 的上限。
    if (c.env.BUCKET) {
      await c.env.BUCKET.put(key, buffer, {
        httpMetadata: { contentType: file.type || 'application/octet-stream' }
      })
    } else {
      if (file.size > 1.5 * 1024 * 1024) {
        return c.json({ error: 'R2 is not enabled; files larger than 1.5MB are not supported' }, 413)
      }
      storageProvider = 'd1'
      data = bytesToBase64(new Uint8Array(buffer))
    }

    const timestamp = nowIso()
    const result = await c.env.DB.prepare(`
      INSERT INTO files (
        name, alternativeText, caption, width, height, formats, hash, ext, mime, size,
        url, previewUrl, provider, data, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      file.name,
      null,
      null,
      null,
      null,
      '{}',
      hash,
      extension,
      file.type || 'application/octet-stream',
      Math.round((file.size / 1024) * 100) / 100,
      `/uploads/${key}`,
      null,
      storageProvider,
      data,
      timestamp,
      timestamp
    ).run()

    const row = await c.env.DB.prepare('SELECT * FROM files WHERE id = ?')
      .bind(Number(result.meta.last_row_id))
      .first<FileRow>()
    if (row) uploaded.push(toFile(row))
  }

  return c.json(uploaded)
})

app.get('/uploads/:key', async (c) => {
  const key = c.req.param('key')
  // 优先 R2；没有 BUCKET 绑定时从 D1 Base64 读取；最后回退到静态资源。
  if (c.env.BUCKET) {
    const object = await c.env.BUCKET.get(key)
    if (object) {
      const headers = new Headers()
      headers.set('Content-Type', object.httpMetadata?.contentType || 'application/octet-stream')
      headers.set('Cache-Control', 'public, max-age=31536000, immutable')
      return new Response(object.body as any, { headers }) as any
    }
  } else {
    const row = await c.env.DB.prepare('SELECT mime, data FROM files WHERE url = ?')
      .bind(`/uploads/${key}`)
      .first<{ mime: string, data: string | null }>()
    if (row && row.data) {
      return new Response(base64ToBytes(row.data) as any, {
        headers: {
          'Content-Type': row.mime || 'application/octet-stream',
          'Cache-Control': 'public, max-age=31536000, immutable'
        }
      }) as any
    }
  }
  return c.env.ASSETS.fetch(c.req.raw as any) as any
})

app.get('/datasources', async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM datasources ORDER BY id DESC').all<DatasourceRow>()
  return c.json((rows.results || []).map(toDatasource))
})

app.get('/datasources/:id', async (c) => {
  const id = toId(c.req.param('id'))
  const row = id ? await getDatasourceById(c.env.DB, id) : null
  if (!row) return c.json({ error: 'Datasource not found' }, 404)
  return c.json(toDatasource(row))
})

app.post('/datasources', async (c) => {
  const payload = normalizeBody<Record<string, unknown>>(await readJson(c.req.raw))
  const timestamp = nowIso()
  const result = await c.env.DB.prepare(`
    INSERT INTO datasources (
      name, desc, type, url, refreshType, refreshInterval, resHandlerText,
      dependencies, relatedDsList, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    String(payload.name || ''),
    String(payload.desc || ''),
    String(payload.type || 'httpApi'),
    String(payload.url || ''),
    String(payload.refreshType || 'once'),
    Number(payload.refreshInterval) || 1,
    String(payload.resHandlerText || ''),
    JSON.stringify(payload.dependencies || []),
    JSON.stringify(payload.relatedDsList || []),
    timestamp,
    timestamp
  ).run()
  const row = await getDatasourceById(c.env.DB, Number(result.meta.last_row_id))
  return c.json(toDatasource(row as DatasourceRow))
})

app.put('/datasources/:id', async (c) => {
  const id = toId(c.req.param('id'))
  const existing = id ? await getDatasourceById(c.env.DB, id) : null
  if (!existing) return c.json({ error: 'Datasource not found' }, 404)
  const payload = normalizeBody<Record<string, unknown>>(await readJson(c.req.raw))
  const timestamp = nowIso()
  await c.env.DB.prepare(`
    UPDATE datasources SET
      name = ?, desc = ?, type = ?, url = ?, refreshType = ?, refreshInterval = ?,
      resHandlerText = ?, dependencies = ?, relatedDsList = ?, updated_at = ?
    WHERE id = ?
  `).bind(
    payload.name !== undefined ? String(payload.name) : existing.name,
    payload.desc !== undefined ? String(payload.desc) : existing.desc,
    payload.type !== undefined ? String(payload.type) : existing.type,
    payload.url !== undefined ? String(payload.url) : existing.url,
    payload.refreshType !== undefined ? String(payload.refreshType) : existing.refreshType,
    payload.refreshInterval !== undefined ? Number(payload.refreshInterval) : existing.refreshInterval,
    payload.resHandlerText !== undefined ? String(payload.resHandlerText) : existing.resHandlerText,
    payload.dependencies !== undefined ? JSON.stringify(payload.dependencies) : existing.dependencies,
    payload.relatedDsList !== undefined ? JSON.stringify(payload.relatedDsList) : existing.relatedDsList,
    timestamp,
    id
  ).run()
  const row = await getDatasourceById(c.env.DB, id)
  return c.json(toDatasource(row as DatasourceRow))
})

app.delete('/datasources/:id', async (c) => {
  const id = toId(c.req.param('id'))
  await c.env.DB.prepare('DELETE FROM datasources WHERE id = ?').bind(id).run()
  return c.json({ id })
})

app.get('/scripts', async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM scripts ORDER BY id DESC').all<any>()
  return c.json((rows.results || []).map(toScript))
})

app.get('/scripts/:id', async (c) => {
  const id = toId(c.req.param('id'))
  const row = id ? await getScriptById(c.env.DB, id) : null
  if (!row) return c.json({ error: 'Script not found' }, 404)
  return c.json(toScript(row))
})

app.post('/scripts', async (c) => {
  const payload = normalizeBody<Record<string, unknown>>(await readJson(c.req.raw))
  const timestamp = nowIso()
  const result = await c.env.DB.prepare(`
    INSERT INTO scripts (title, content, created_at, updated_at) VALUES (?, ?, ?, ?)
  `).bind(
    String(payload.title || ''),
    String(payload.content || ''),
    timestamp,
    timestamp
  ).run()
  const row = await getScriptById(c.env.DB, Number(result.meta.last_row_id))
  return c.json(toScript(row as any))
})

app.put('/scripts/:id', async (c) => {
  const id = toId(c.req.param('id'))
  const existing = id ? await getScriptById(c.env.DB, id) : null
  if (!existing) return c.json({ error: 'Script not found' }, 404)
  const payload = normalizeBody<Record<string, unknown>>(await readJson(c.req.raw))
  const timestamp = nowIso()
  await c.env.DB.prepare(`
    UPDATE scripts SET title = ?, content = ?, updated_at = ? WHERE id = ?
  `).bind(
    payload.title !== undefined ? String(payload.title) : existing.title,
    payload.content !== undefined ? String(payload.content) : existing.content,
    timestamp,
    id
  ).run()
  const row = await getScriptById(c.env.DB, id)
  return c.json(toScript(row as any))
})

app.delete('/scripts/:id', async (c) => {
  const id = toId(c.req.param('id'))
  await c.env.DB.prepare('DELETE FROM scripts WHERE id = ?').bind(id).run()
  return c.json({ id })
})

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw as any) as any)


function bytesToBase64 (bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

function base64ToBytes (value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function insertWork (db: D1Database, payload: ReturnType<typeof defaultWorkPayload>) {
  const result = await db.prepare(`
    INSERT INTO works (
      title, description, cover_image_url, pages, is_publish, is_template,
      page_mode, height, width, datasources, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    payload.title,
    payload.description,
    payload.cover_image_url,
    JSON.stringify(payload.pages),
    payload.is_publish,
    payload.is_template,
    payload.page_mode,
    payload.height,
    payload.width,
    JSON.stringify(payload.datasources),
    payload.created_at,
    payload.updated_at
  ).run()
  const row = await getWorkById(db, Number(result.meta.last_row_id))
  return row as WorkRow
}

export default app
