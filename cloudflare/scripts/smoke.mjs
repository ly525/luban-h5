const base = (process.argv[2] || process.env.BASE_URL || 'http://localhost:8787').replace(/\/$/, '')

async function get (path, expectedType) {
  const response = await fetch(`${base}${path}`)
  const type = response.headers.get('content-type') || ''
  if (!response.ok) throw new Error(`${path} returned ${response.status}`)
  if (expectedType && !type.includes(expectedType)) {
    throw new Error(`${path} returned content-type ${type}`)
  }
  return response
}

const checks = []

const count = await get('/works/count', 'application/json').then(response => response.json())
checks.push(['/works/count', typeof count === 'number' && count >= 0])

const works = await get('/works', 'application/json').then(response => response.json())
checks.push(['/works', Array.isArray(works)])

const files = await get('/upload/files/count', 'application/json').then(response => response.json())
checks.push(['/upload/files/count', typeof files === 'number' && files >= 0])

const home = await get('/', 'text/html')
const homeText = await home.text()
checks.push(['/', homeText.includes('<html')])

if (works.length) {
  const preview = await get(`/works/preview/${works[0].id}?view_mode=preview`, 'text/html')
  const previewText = await preview.text()
  checks.push(['/works/preview/:id', previewText.includes('window.__work')])
}

let failed = 0
for (const [name, ok] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`)
  if (!ok) failed++
}
if (failed) process.exit(1)
console.log(`smoke passed: ${base}`)
