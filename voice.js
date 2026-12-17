import { speechMeter } from './speaking.js'
import { t } from './language.js'

const direct = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
]
const retryDelays = [1000, 3000, 7000]
function connected(pc) {
  if (['failed', 'disconnected', 'closed'].includes(pc.iceConnectionState))
    return false
  return (
    pc.connectionState === 'connected' ||
    (!pc.connectionState &&
      ['connected', 'completed'].includes(pc.iceConnectionState))
  )
}

export function createVoice(settings, refresh) {
  const bar = document.querySelector('#voiceBar'),
    button = document.querySelector('#micButton'),
    off = document.querySelector('#voiceOff'),
    state = document.querySelector('#voiceState')
  const peers = new Map()
  let session = null,
    context,
    input,
    gain,
    output,
    localMeter,
    muted = true,
    request = 0,
    waiting = false
  let suspended = false
  let relay = [],
    checkAfter = 0,
    loading = null
  let pending = [],
    received = []
  function paint(message = '') {
    const count = [...peers.values()].filter((p) => connected(p.pc)).length
    const retrying =
      suspended ||
      loading ||
      [...peers.values()].some(
        (p) => p.retryTimer || p.retry || (p.tries && !connected(p.pc)),
      )
    const failed = [...peers.values()].some((p) => p.failed)
    button.textContent = waiting
      ? '…'
      : !session
        ? '🎙 ' + t('Join voice')
        : muted
          ? '🔇 ' + t('Unmute')
          : '🎙 ' + t('Mute')
    button.disabled = waiting
    button.classList.toggle('onAir', !!session && !muted)
    off.hidden = !session
    off.textContent = t('Leave voice')
    state.textContent = message
      ? t(message)
      : !session
        ? t('Mic off')
        : failed
          ? t('Voice failed • Rejoin voice')
          : retrying
            ? t('Reconnecting voice…')
            : t('Connected peers') + ' ' + count + '/' + peers.size
  }
  function drop(id) {
    const peer = peers.get(id)
    if (!peer) return
    clearTimeout(peer.timeout)
    clearTimeout(peer.retryTimer)
    clearTimeout(peer.disconnect)
    peer.finishGathering?.()
    peers.delete(id)
    pending = pending.filter((m) => m.to !== id)
    received = received.filter((v) => v !== id)
    peer.source?.disconnect()
    if (peer.audio) peer.audio.srcObject = null
    peer.pc.close()
  }
  function stop() {
    request++
    suspended = false
    loading = null
    waiting = false
    session = null
    muted = true
    for (const id of peers.keys()) drop(id)
    pending = []
    received = []
    for (const stream of [input, output?.stream])
      stream?.getTracks().forEach((track) => track.stop())
    context?.close().catch(() => {})
    localMeter = null
    input = gain = output = context = null
    paint()
  }
  function volume() {
    if (gain) gain.gain.value = settings.microphone / 100
    if (!settings.microphone) localMeter?.(false)
  }
  function mute(value = true) {
    if (waiting && value) {
      stop()
      return
    }
    if (!input) return
    muted = value
    if (muted) localMeter?.(false)
    for (const stream of [input, output.stream])
      stream.getAudioTracks()[0].enabled = !muted && !suspended
    paint()
  }
  async function toggle() {
    if (waiting || bar.hidden) return
    if (session) {
      context.resume().catch(() => {})
      mute(!muted)
      return
    }
    if (
      !navigator.mediaDevices?.getUserMedia ||
      !window.RTCPeerConnection ||
      !window.AudioContext ||
      !crypto.randomUUID
    ) {
      paint('Voice unavailable')
      return
    }
    const token = ++request
    waiting = true
    paint('Allow microphone access')
    try {
      context = new AudioContext()
      await context.resume()
      if (token !== request) return
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
        video: false,
      })
      if (token !== request) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      input = stream
      gain = context.createGain()
      volume()
      output = context.createMediaStreamDestination()
      context.createMediaStreamSource(input).connect(gain).connect(output)
      localMeter = speechMeter(context, gain, input.getAudioTracks()[0])
      input.getAudioTracks()[0].onended = () => {
        if (token === request) {
          stop()
          paint('Microphone disconnected')
          refresh()
        }
      }
      session = crypto.randomUUID()
      waiting = false
      mute(document.hidden)
      refresh()
    } catch {
      if (token === request) {
        stop()
        paint('Check microphone permission')
      }
    }
  }
  function fail(peer) {
    if (
      peers.get(peer.id) !== peer ||
      peer.retryTimer ||
      peer.retry ||
      peer.failed
    )
      return
    clearTimeout(peer.timeout)
    if (peer.tries >= retryDelays.length) {
      peer.failed = true
    } else {
      peer.retryTimer = setTimeout(() => {
        peer.retryTimer = null
        if (peers.get(peer.id) !== peer || connected(peer.pc)) return
        peer.retry = {
          to: peer.id,
          session: peer.session,
          round: peer.round + 1,
        }
        refresh()
      }, retryDelays[peer.tries])
    }
    paint()
  }

  // Free direct calls start immediately. Only a failed link needs the
  // optional TURN endpoint. Keep credentials out of storage and room polls.
  function readyForRetry(load) {
    if (!load || Date.now() < checkAfter) return true
    if (!loading) {
      const task = load()
      loading = task
      task
        .catch(() => ({ error: 'offline' }))
        .then((result) => {
          if (loading !== task) return
          loading = null
          relay = result.iceServers || []
          checkAfter =
            Date.now() +
            (relay.length
              ? (result.ttl - 300) * 1000
              : result.error === 'unconfigured'
                ? 300000
                : result.retry || 30000)
          refresh()
        })
    }
    return false
  }
  async function publish(peer, description) {
    const { pc, id } = peer
    await pc.setLocalDescription(description)
    if (peers.get(id) !== peer) return
    // Bundle candidates so voice needs no extra polling loop.
    if (pc.iceGatheringState !== 'complete')
      await new Promise((resolve) => {
        const finish = () => {
          clearTimeout(timer)
          peer.finishGathering = null
          pc.onicegatheringstatechange = null
          resolve()
        }
        peer.finishGathering = finish
        const timer = setTimeout(finish, 7500)
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') finish()
        }
      })
    if (peers.get(id) !== peer) return
    const sdp = pc.localDescription.sdp
    if (sdp.length > 12000) throw Error('Description too large')
    pending.push({ to: id, session: peer.session, round: peer.round, sdp })
    refresh()
  }
  function add(person, ownId, round, tries) {
    const id = person.id
    const iceServers = round && relay.length ? [...direct, ...relay] : direct
    const pc = new RTCPeerConnection({ iceServers })
    const peer = { id, pc, session: person.voice, round, tries }
    peers.set(id, peer)
    peer.timeout = setTimeout(() => {
      if (!connected(pc)) fail(peer)
    }, 24000)
    pc.oniceconnectionstatechange = pc.onconnectionstatechange = () => {
      if (peers.get(id) !== peer) return
      if ([pc.connectionState, pc.iceConnectionState].includes('failed'))
        return fail(peer)
      if (
        [pc.connectionState, pc.iceConnectionState].includes('disconnected')
      ) {
        // Allow brief Wi-Fi to cellular handovers to heal in place.
        peer.disconnect ??= setTimeout(() => {
          peer.disconnect = null
          if (!connected(pc)) fail(peer)
        }, 3000)
      } else if (connected(pc)) {
        peer.failed = false
        peer.tries = 0
        peer.retry = null
        clearTimeout(peer.timeout)
        clearTimeout(peer.retryTimer)
        clearTimeout(peer.disconnect)
        peer.retryTimer = peer.disconnect = null
      }
      paint()
    }
    pc.ontrack = (e) => {
      if (peers.get(id) !== peer || e.track.kind !== 'audio') return
      const stream = new MediaStream([e.track])
      // Chromium needs a media element to keep remote WebRTC audio flowing.
      peer.audio = new Audio()
      peer.audio.muted = true
      peer.audio.srcObject = stream
      peer.audio.play().catch(() => {})
      peer.source = context.createMediaStreamSource(stream)
      peer.source.connect(context.destination)
      peer.meter = speechMeter(context, peer.source, e.track)
    }
    pc.addTrack(output.stream.getAudioTracks()[0], output.stream)
    if (ownId < id)
      pc.createOffer()
        .then((d) => publish(peer, d))
        .catch(() => fail(peer))
  }
  async function accept(peer, m) {
    await peer.pc.setRemoteDescription({ type: m.type, sdp: m.sdp })
    if (m.type === 'offer') await publish(peer, await peer.pc.createAnswer())
  }
  function sync(data, packet, load) {
    if (suspended || !session || packet?.session !== session) return
    if (packet.signal && pending[0] === packet.signal) pending.shift()
    received = received.filter((id) => !packet.received.includes(id))
    try {
      for (const [id, p] of peers)
        if (!data.crew.some((v) => v.id === id && v.voice === p.session))
          drop(id)
      for (const person of data.crew) {
        if (person.id === data.id || !person.voice) continue
        const round = person.voiceRounds?.[data.id] ?? 0
        const old = peers.get(person.id)
        if (old?.round === round) continue
        if (round && !readyForRetry(load)) continue
        if (old) drop(person.id)
        add(person, data.id, round, old ? old.tries + 1 : 0)
      }
      for (const m of data.signals || []) {
        const peer = peers.get(m.from)
        if (
          !peer ||
          peer.session !== m.source ||
          session !== m.session ||
          (m.round ?? 0) !== peer.round
        )
          continue
        received.push(m.from)
        if (peer.accepted) continue
        peer.accepted = true
        accept(peer, m).catch(() => fail(peer))
      }
      paint()
    } catch {
      stop()
      paint('Voice unavailable')
    }
  }
  button.onclick = toggle
  off.onclick = () => {
    stop()
    refresh()
  }
  window.addEventListener('keydown', (e) => {
    if (
      e.repeat ||
      bar.hidden ||
      e.code !== 'KeyK' ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      document.querySelector('dialog[open]:not(#online)')
    )
      return
    if (e.shiftKey) {
      stop()
      refresh()
    } else toggle()
  })
  return {
    sync,
    speaking(id) {
      if (!session) return false
      if (id === undefined) return localMeter(!muted && settings.microphone > 0)
      const peer = peers.get(id)
      return peer?.meter?.(connected(peer.pc)) ?? false
    },
    volume,
    mute,
    packet() {
      if (!session || suspended) return
      return {
        session,
        signal: pending[0],
        retry: [...peers.values()].find((p) => p.retry)?.retry,
        received: [...received],
        rounds: Object.fromEntries(
          received.map((id) => [id, peers.get(id)?.round]),
        ),
      }
    },
    lobby() {
      relay = []
      checkAfter = 0
      document.querySelector('#crewCount').after(bar)
      bar.hidden = false
      paint()
    },
    play() {
      document.body.append(bar)
      paint()
    },
    suspend() {
      if (waiting) return stop()
      if (!session || suspended) return
      suspended = true
      for (const id of peers.keys()) drop(id)
      mute(muted)
    },
    reconnect() {
      if (session && suspended) {
        suspended = false
        session = crypto.randomUUID()
        mute(muted || document.hidden)
        refresh()
      }
      paint()
    },
    close() {
      stop()
      relay = []
      checkAfter = 0
      bar.hidden = true
    },
  }
}
