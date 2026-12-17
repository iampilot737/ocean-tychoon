import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { serve } from './http.js'
export function localRooms(server) {
  const db = new DatabaseSync(':memory:')
  db.exec(
    readFileSync(new URL('../drizzle/0000_rooms.sql', import.meta.url), 'utf8'),
  )
  server.middlewares.use('/api/rooms', async (req, res) => {
    const request = new Request('http://localhost/api/rooms', {
      method: req.method,
      headers: req.headers,
      ...(req.method === 'POST' ? { body: req, duplex: 'half' } : {}),
    })
    const response = await serve(
      request,
      (sql, ...args) => db.prepare(sql).get(...args),
      process.env,
    )
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(await response.text())
  })
}
