// The TURN key stays on the server. Never persist Cloudflare's temporary
// credentials in the shared room or include them in another player's reply.
const ttl = 7200
export async function issueTurn(db, input, env, request = fetch) {
  const key = env.TURN_KEY_ID?.trim()
  const secret = env.TURN_KEY_API_TOKEN?.trim()
  if (!key || !secret) return { error: 'unconfigured' }
  const { code, token, session } = input
  if (
    typeof code !== 'string' ||
    !/^[A-Z2-9]{6}$/.test(code) ||
    typeof token !== 'string' ||
    !session
  )
    return { error: 'expired' }
  // The version guard also prevents a parallel poll from losing the cooldown.
  for (let i = 0; i < 4; i++) {
    const row = await db('SELECT version,data FROM rooms WHERE code = ?', code)
    if (!row) return { error: 'expired' }
    const room = JSON.parse(row.data)
    const now = Date.now()
    const live = room.crew.filter(
      (p) => p.voice && now - p.seen < (room.battle ? 15000 : 60000),
    )
    const player = live.find((p) => p.token === token && p.voice === session)
    if (!player || live.length < 2) return { error: 'expired' }
    if (player.turnAfter > now)
      return { error: 'cooldown', retry: player.turnAfter - now }
    player.turnAfter = now + 30000
    const saved = await db(
      'UPDATE rooms SET version=version+1,data=? WHERE code=? AND version=? RETURNING version',
      JSON.stringify(room),
      code,
      row.version,
    )
    if (!saved) continue
    try {
      const response = await request(
        'https://rtc.live.cloudflare.com/v1/turn/keys/' +
          encodeURIComponent(key) +
          '/credentials/generate-ice-servers',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + secret,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ttl }),
          signal: AbortSignal.timeout(5000),
        },
      )
      if (!response.ok) return { error: 'relay' }
      const { iceServers } = await response.json()
      const servers = []
      for (const server of iceServers) {
        const urls = [server.urls]
          .flat()
          .filter(
            (url) =>
              typeof url === 'string' &&
              /^turns?:turn\.cloudflare\.com:(3478|5349|443|80)(\?transport=(udp|tcp))?$/.test(
                url,
              ),
          )
        if (urls.length && server.username && server.credential)
          servers.push({
            urls,
            username: server.username,
            credential: server.credential,
          })
      }
      if (servers.length) return { iceServers: servers, ttl }
    } catch {
      // Provider errors can contain sensitive details. Keep them out of logs.
    }
    return { error: 'relay' }
  }
  return { error: 'busy' }
}
