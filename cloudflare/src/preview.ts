import previewTemplate from './preview.ejs'

function escapeHtml (value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function renderPreview (work: Record<string, unknown>): string {
  const title = escapeHtml(String(work.title || ''))
  const width = String(Number(work.width) || 320)
  const workJson = JSON.stringify(work).replace(/</g, '\\u003c')

  return previewTemplate
    .replace(/<%=\s*work\.title\s*%>/g, title)
    .replace(/<%=\s*work\.width\s*%>/g, width)
    .replace(/<%-\s*JSON\.stringify\(work\)\s*%>/g, workJson)
}
