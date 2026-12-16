// One pending audio description per sender/recipient. Only room members
// who opted into the current voice session may exchange descriptions.
export function syncVoice(room, player, packet, now) {
  const session = packet?.session
  player.voice =
    typeof session === 'string' && /^[a-f0-9-]{36}$/.test(session)
      ? session
      : null
  const m = packet?.signal
  const target = room.crew.find((p) => p.id === m?.to)
  if (
    player.voice &&
    target &&
    target !== player &&
    target.voice &&
    target.voice === m.session &&
    typeof m.sdp === 'string' &&
    m.sdp.length <= 5500 &&
    m.sdp.startsWith('v=0') &&
    m.sdp.split(/\r?\n/).filter((line) => line.startsWith('m=')).length === 1 &&
    m.sdp.includes('\nm=audio ')
  ) {
    target.inbox ??= {}
    target.inbox[player.id] = {
      from: player.id,
      source: player.voice,
      session: target.voice,
      type: player.id < target.id ? 'offer' : 'answer',
      sdp: m.sdp,
      expires: now + 30000,
    }
  }
  for (const p of room.crew) {
    for (const [id, item] of Object.entries(p.inbox || {})) {
      if (
        item.expires <= now ||
        p.voice !== item.session ||
        !room.crew.some((v) => v.id === id && v.voice === item.source) ||
        (player === p &&
          Array.isArray(packet?.received) &&
          packet.received.includes(id))
      )
        delete p.inbox[id]
    }
  }
}
