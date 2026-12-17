// One pending audio description per sender/recipient. Only room members
// who opted into the current voice session may exchange descriptions.
export function syncVoice(room, player, packet, now) {
  const session = packet?.session
  const previous = player.voice
  player.voice =
    typeof session === 'string' && /^[a-f0-9-]{36}$/.test(session)
      ? session
      : null
  // Both endpoints observe the same generation. Simultaneous retries count
  // once, and a delayed answer cannot overwrite a newer connection.
  if (!player.voice || previous !== player.voice) {
    delete player.voiceRounds
    for (const other of room.crew) delete other.voiceRounds?.[player.id]
  }
  const retry = packet?.retry
  if (player.voice && retry && room.crew.includes(player)) {
    const other = room.crew.find((p) => p.id === retry.to)
    const round = (player.voiceRounds?.[retry.to] ?? 0) + 1
    if (
      other &&
      other !== player &&
      other.voice &&
      other.voice === retry.session &&
      retry.round === round
    ) {
      player.voiceRounds ??= {}
      other.voiceRounds ??= {}
      player.voiceRounds[other.id] = round
      other.voiceRounds[player.id] = round
    }
  }
  const m = packet?.signal
  const target = room.crew.find((p) => p.id === m?.to)
  if (
    player.voice &&
    target &&
    target !== player &&
    target.voice &&
    target.voice === m.session &&
    (m.round ?? 0) === (player.voiceRounds?.[target.id] ?? 0) &&
    typeof m.sdp === 'string' &&
    m.sdp.length <= 12000 &&
    m.sdp.startsWith('v=0') &&
    m.sdp.split(/\r?\n/).filter((line) => line.startsWith('m=')).length === 1 &&
    m.sdp.includes('\nm=audio ')
  ) {
    target.inbox ??= {}
    target.inbox[player.id] = {
      from: player.id,
      round: m.round ?? 0,
      source: player.voice,
      session: target.voice,
      type: player.id < target.id ? 'offer' : 'answer',
      sdp: m.sdp,
      expires: now + 30000,
    }
  }
  for (const p of room.crew) {
    for (const id of Object.keys(p.voiceRounds || {}))
      if (!room.crew.some((v) => v.id === id && v.voice))
        delete p.voiceRounds[id]
    for (const [id, item] of Object.entries(p.inbox || {})) {
      if (
        item.expires <= now ||
        (item.round ?? 0) !== (p.voiceRounds?.[id] ?? 0) ||
        p.voice !== item.session ||
        !room.crew.some((v) => v.id === id && v.voice === item.source) ||
        (player === p &&
          Array.isArray(packet?.received) &&
          packet.received.includes(id) &&
          (packet.rounds?.[id] ?? 0) === (item.round ?? 0))
      )
        delete p.inbox[id]
    }
  }
}
