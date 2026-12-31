import type { D1Database, R2Bucket, Fetcher } from '@cloudflare/workers-types'

export interface Env {
  DB: D1Database
  // R2 为可选绑定：未开通 R2 时上传接口会使用 D1 Base64 兜底。
  BUCKET?: R2Bucket
  ASSETS: Fetcher
  PUBLIC_APP_NAME?: string
}

export interface WorkRow {
  id: number
  title: string | null
  description: string | null
  cover_image_url: string | null
  pages: string | null
  is_publish: number | null
  is_template: number | null
  page_mode: string | null
  height: number | null
  width: number | null
  datasources: string | null
  created_at: string | null
  updated_at: string | null
}

export interface FileRow {
  id: number
  name: string
  alternativeText: string | null
  caption: string | null
  width: number | null
  height: number | null
  formats: string | null
  hash: string
  ext: string | null
  mime: string
  size: number
  url: string
  previewUrl: string | null
  provider: string
  data?: string | null
  created_at: string | null
  updated_at: string | null
}

export interface DatasourceRow {
  id: number
  name: string | null
  desc: string | null
  type: string | null
  url: string | null
  refreshType: string | null
  refreshInterval: number | null
  resHandlerText: string | null
  dependencies: string | null
  relatedDsList: string | null
  created_at: string | null
  updated_at: string | null
}

export interface ScriptRow {
  id: number
  title: string | null
  content: string | null
  created_at: string | null
  updated_at: string | null
}

export interface WorkFormRow {
  id: number
  form: string | null
  work_id: number | null
  created_at: string | null
  updated_at: string | null
}

export function nowIso (): string {
  return new Date().toISOString()
}

export function parseJson<T> (value: string | null | undefined, fallback: T): T {
  if (!value) return fallback
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

export function normalizeBody<T> (body: unknown): T {
  if (body && typeof body === 'object' && 'data' in (body as Record<string, unknown>)) {
    return (body as { data: T }).data
  }
  return body as T
}

export function toWork (row: WorkRow) {
  return {
    id: row.id,
    title: row.title || '',
    description: row.description || '',
    cover_image_url: row.cover_image_url || '',
    pages: parseJson(row.pages, []),
    datasources: parseJson(row.datasources, []),
    is_publish: !!row.is_publish,
    is_template: !!row.is_template,
    page_mode: row.page_mode || 'h5_swipper',
    height: row.height || 568,
    width: row.width || 320,
    created_at: row.created_at,
    updated_at: row.updated_at
  }
}

export function toFile (row: FileRow) {
  return {
    id: row.id,
    name: row.name,
    alternativeText: row.alternativeText,
    caption: row.caption,
    width: row.width,
    height: row.height,
    formats: parseJson(row.formats, {}),
    hash: row.hash,
    ext: row.ext,
    mime: row.mime,
    size: row.size,
    url: row.url,
    previewUrl: row.previewUrl,
    provider: row.provider,
    data: row.data || undefined,
    created_at: row.created_at,
    updated_at: row.updated_at
  }
}

export function toDatasource (row: DatasourceRow) {
  return {
    id: row.id,
    name: row.name || '',
    desc: row.desc || '',
    type: row.type || 'httpApi',
    url: row.url || '',
    refreshType: row.refreshType || 'once',
    refreshInterval: row.refreshInterval || 1,
    resHandlerText: row.resHandlerText || '',
    dependencies: parseJson(row.dependencies, []),
    relatedDsList: parseJson(row.relatedDsList, []),
    created_at: row.created_at,
    updated_at: row.updated_at
  }
}

export function toScript (row: ScriptRow) {
  return {
    id: row.id,
    title: row.title || '',
    content: row.content || '',
    created_at: row.created_at,
    updated_at: row.updated_at
  }
}

export function serializeJson (value: unknown, fallback: string): string {
  if (value === undefined) return fallback
  if (typeof value === 'string') return value
  return JSON.stringify(value)
}

export function defaultWorkPayload (payload: Record<string, unknown> = {}) {
  const timestamp = nowIso()
  return {
    title: typeof payload.title === 'string' ? payload.title : '标题',
    description: typeof payload.description === 'string' ? payload.description : '描述',
    cover_image_url: typeof payload.cover_image_url === 'string' ? payload.cover_image_url : '',
    pages: Array.isArray(payload.pages) ? payload.pages : [],
    datasources: Array.isArray(payload.datasources) ? payload.datasources : [],
    is_publish: payload.is_publish ? 1 : 0,
    is_template: payload.is_template ? 1 : 0,
    page_mode: typeof payload.page_mode === 'string' ? payload.page_mode : 'h5_swipper',
    height: Number(payload.height) || 568,
    width: Number(payload.width) || 320,
    created_at: typeof payload.created_at === 'string' ? payload.created_at : timestamp,
    updated_at: typeof payload.updated_at === 'string' ? payload.updated_at : timestamp
  }
}

export function mergeWorkPayload (existing: WorkRow, payload: Record<string, unknown>) {
  const merged = {
    title: payload.title !== undefined ? payload.title : existing.title,
    description: payload.description !== undefined ? payload.description : existing.description,
    cover_image_url: payload.cover_image_url !== undefined ? payload.cover_image_url : existing.cover_image_url,
    pages: payload.pages !== undefined ? payload.pages : parseJson(existing.pages, []),
    datasources: payload.datasources !== undefined ? payload.datasources : parseJson(existing.datasources, []),
    is_publish: payload.is_publish !== undefined ? (payload.is_publish ? 1 : 0) : existing.is_publish,
    is_template: payload.is_template !== undefined ? (payload.is_template ? 1 : 0) : existing.is_template,
    page_mode: payload.page_mode !== undefined ? payload.page_mode : existing.page_mode,
    height: payload.height !== undefined ? Number(payload.height) || 568 : existing.height,
    width: payload.width !== undefined ? Number(payload.width) || 320 : existing.width,
    created_at: existing.created_at,
    updated_at: nowIso()
  }
  return merged
}

export async function getWorkById (db: D1Database, id: number): Promise<WorkRow | null> {
  return db.prepare('SELECT * FROM works WHERE id = ?').bind(id).first<WorkRow>()
}

export async function getDatasourceById (db: D1Database, id: number): Promise<DatasourceRow | null> {
  return db.prepare('SELECT * FROM datasources WHERE id = ?').bind(id).first<DatasourceRow>()
}

export async function getScriptById (db: D1Database, id: number): Promise<ScriptRow | null> {
  return db.prepare('SELECT * FROM scripts WHERE id = ?').bind(id).first<ScriptRow>()
}
