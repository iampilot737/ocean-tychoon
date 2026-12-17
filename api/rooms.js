// Optional Vercel deployment. The ChatGPT Site uses its own D1 binding.
import { serve } from '../server/http.js'
async function query(sql, ...values) {
  const url = process.env.TURSO_DATABASE_URL.replace(
    /^libsql:/,
    'https:',
  ).replace(/\/+$/, '')
  const args = values.map((value) => ({
    type: typeof value === 'number' ? 'integer' : 'text',
    value: String(value),
  }))
  const r = await fetch(url + '/v2/pipeline', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.TURSO_AUTH_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [{ type: 'execute', stmt: { sql, args } }, { type: 'close' }],
    }),
  })
  if (!r.ok) throw Error('Database unavailable')
  const result = (await r.json()).results[0].response?.result
  if (!result) throw Error('Database query failed')
  const row = result.rows[0]
  return (
    row &&
    Object.fromEntries(result.cols.map(({ name }, i) => [name, row[i].value]))
  )
}
export default {
  fetch(request) {
    if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
      return Response.json(
        { error: 'setup' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    return serve(request, query, process.env)
  },
}
