import { issueTurn } from './turn.js'
import { handleRoom } from './rooms.js'
export async function serve(request, db, env = {}) {
  const json = (value, status = 200) =>
    Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } })
  if (
    request.method !== 'POST' ||
    !request.headers.get('content-type')?.startsWith('application/json')
  )
    return json({ error: 'invalid' }, 400)
  if (Number(request.headers.get('content-length')) > 16384)
    return json({ error: 'invalid' }, 413)
  let data
  try {
    const text = await request.text()
    if (text.length > 16384) return json({ error: 'invalid' }, 413)
    data = JSON.parse(text)
  } catch {
    return json({ error: 'invalid' }, 400)
  }
  try {
    if (data?.op === 'turn') return json(await issueTurn(db, data, env))
    return json(await handleRoom(db, data))
  } catch (e) {
    console.error('Room service', e.message)
    return json({ error: 'offline' }, 503)
  }
}
