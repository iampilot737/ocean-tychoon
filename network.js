export async function send(payload, leaving = false) {
  const r = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: leaving,
    signal: AbortSignal.timeout(9000),
  })
  if (r.status === 503) {
    const failure = await r.json().catch(() => null)
    return { error: failure?.error === 'setup' ? 'setup' : 'offline' }
  }
  if (!r.ok) throw Error('offline')
  return r.json()
}

export function connect(initial, pose, onSnapshot, onStatus, voice) {
  const auth = { token: initial.token, code: initial.world.code }
  let timer,
    closed = false,
    busy = false,
    last = Date.now(),
    seq = 0
  const queue = []
  function schedule(ms) {
    clearTimeout(timer)
    if (!closed && !busy) timer = setTimeout(sync, ms)
  }
  async function sync() {
    if (closed || busy) return
    busy = true
    const first = queue[0],
      start = Date.now()
    let delay = 1000
    try {
      const s = pose()
      const packet = voice?.packet()
      const reply = await send({
        op: 'sync',
        ...auth,
        pose: s,
        voice: packet,
        command: first?.command,
      })
      if (closed) return
      if (reply.error) {
        if (['expired', 'missing'].includes(reply.error)) {
          closed = true
          onStatus('expired')
          return
        }
        throw Error(reply.error)
      }
      last = Date.now()
      voice?.sync(reply, packet, () =>
        send({ op: 'turn', ...auth, session: packet.session }),
      )
      onStatus('ok')
      onSnapshot(reply)
      if (first && reply.ack === first.command.seq) {
        queue.shift()
        first.done(reply.result)
      }
      delay = queue.length
        ? 0
        : Math.max(
            30,
            (s.away
              ? 950
              : reply.crew.length === 1 &&
                  !s.swimming &&
                  !reply.world.raids?.foes.length
                ? 740
                : 230) -
              (Date.now() - start),
          )
    } catch (e) {
      if (closed) return
      if (Date.now() - last > 4500) onStatus('reconnecting')
      if (Date.now() - last > 65000) {
        closed = true
        onStatus('expired')
      }
    } finally {
      busy = false
      schedule(delay)
    }
  }
  schedule(0)
  return {
    action(data, done) {
      if (closed || queue.length >= 10) return done(false)
      queue.push({ command: { ...data, seq: ++seq }, done })
      schedule(0)
    },
    refresh() {
      schedule(0)
    },
    // Wait for outstanding builds to commit before releasing the seat.
    async flush() {
      const end = Date.now() + 9000
      while (queue.length && !closed && Date.now() < end) {
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      return !queue.length || closed
    },
    leave() {
      voice?.close()
      if (closed) return Promise.resolve()
      closed = true
      clearTimeout(timer)
      return send({ op: 'leave', ...auth }, true).catch(() => {})
    },
  }
}
