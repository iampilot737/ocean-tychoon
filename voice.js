import { speechMeter } from './speaking.js'
import { t } from './language.js'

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
  let pending = [],
    received = []
  function paint(message = '') {
    const connected = [...peers.values()].filter(
      (p) => p.pc.connectionState === 'connected',
    ).length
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
          : t('Connected peers') + ' ' + connected + '/' + peers.size
  }
  function drop(id) {
    const peer = peers.get(id)
    if (!peer) return
    clearTimeout(peer.timeout)
    peers.delete(id)
    pending = pending.filter((m) => m.to !== id)
    received = received.filter((v) => v !== id)
    peer.source?.disconnect()
    if (peer.audio) peer.audio.srcObject = null
    peer.pc.close()
  }
  function stop() {
    request++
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
      stream.getAudioTracks()[0].enabled = !muted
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
    if (peers.get(peer.id) !== peer) return
    peer.failed = true
    paint()
  }
  async function publish(peer, description) {
    const { pc, id } = peer
    await pc.setLocalDescription(description)
    // Bundle candidates so voice needs no extra polling loop.
    if (pc.iceGatheringState !== 'complete')
      await new Promise((resolve) => {
        const finish = () => {
          clearTimeout(timer)
          pc.onicegatheringstatechange = null
          resolve()
        }
        const timer = setTimeout(finish, 4000)
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') finish()
        }
      })
    if (peers.get(id) !== peer) return
    const sdp = pc.localDescription.sdp
    if (sdp.length > 5500) throw Error('Description too large')
    pending.push({ to: id, session: peer.session, sdp })
    refresh()
  }
  function add(person, ownId) {
    const id = person.id
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    })
    const peer = { id, pc, session: person.voice }
    peers.set(id, peer)
    peer.timeout = setTimeout(() => {
      if (pc.connectionState !== 'connected') fail(peer)
    }, 20000)
    pc.onconnectionstatechange = () => {
      if (peers.get(id) !== peer) return
      if (pc.connectionState === 'connected') {
        peer.failed = false
        clearTimeout(peer.timeout)
      }
      if (pc.connectionState === 'failed') fail(peer)
      else paint()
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
  function sync(data, packet) {
    if (!session || packet?.session !== session) return
    if (packet.signal && pending[0] === packet.signal) pending.shift()
    received = received.filter((id) => !packet.received.includes(id))
    try {
      for (const [id, p] of peers)
        if (!data.crew.some((v) => v.id === id && v.voice === p.session))
          drop(id)
      for (const person of data.crew)
        if (person.id !== data.id && person.voice && !peers.has(person.id))
          add(person, data.id)
      for (const m of data.signals || []) {
        const peer = peers.get(m.from)
        if (!peer || peer.session !== m.source || session !== m.session)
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
      return peer?.meter?.(peer.pc.connectionState === 'connected') ?? false
    },
    volume,
    mute,
    packet: () =>
      session
        ? { session, signal: pending[0], received: [...received] }
        : undefined,
    lobby() {
      document.querySelector('#crewCount').after(bar)
      bar.hidden = false
      paint()
    },
    play() {
      document.body.append(bar)
      paint()
    },
    reconnect() {
      bar.hidden = false
      paint()
    },
    close() {
      stop()
      bar.hidden = true
    },
  }
}
