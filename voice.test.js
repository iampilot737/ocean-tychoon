import test from 'node:test'
import assert from 'node:assert/strict'
import { createVoice } from './voice.js'

test('retry only the broken link and preserve mute across room recovery', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const els = {},
    calls = []
  const tracks = []
  function stream() {
    const track = {
      enabled: true,
      stop() {
        this.stopped = true
      },
    }
    tracks.push(track)
    return { getTracks: () => [track], getAudioTracks: () => [track] }
  }
  const globals = {
    document: {
      hidden: false,
      querySelector: (key) =>
        (els[key] ??= { classList: { toggle() {} }, after() {} }),
    },
    AudioContext: class {
      async resume() {}
      async close() {}
      createGain() {
        return { gain: {}, connect() {} }
      }
      createAnalyser() {
        return {}
      }
      createMediaStreamDestination() {
        return { stream: stream() }
      }
      createMediaStreamSource() {
        return { connect: (v) => v }
      }
    },
    RTCPeerConnection: class {
      constructor(config) {
        calls.push(this)
        this.config = config
        this.connectionState = 'connected'
      }
      addTrack() {}
      close() {
        this.connectionState = 'closed'
      }
    },
    addEventListener() {},
    window: globalThis,
  }
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name)
    globalThis[name] = value
    t.after(() =>
      previous
        ? Object.defineProperty(globalThis, name, previous)
        : delete globalThis[name],
    )
  }
  navigator.mediaDevices = { getUserMedia: async () => stream() }
  t.after(() => delete navigator.mediaDevices)
  const voice = createVoice({ microphone: 75 }, () => {})
  voice.lobby()
  await els['#micButton'].onclick()
  const session = voice.packet().session
  let requests = 0
  const load = async () => {
    requests++
    return { iceServers: [{ urls: 'turn:example.invalid' }], ttl: 7200 }
  }
  const sync = (round = 0) =>
    voice.sync(
      {
        id: 'z',
        crew: [
          { id: 'a', voice: 'other', voiceRounds: { z: round } },
          { id: 'b', voice: 'third' },
        ],
      },
      voice.packet(),
      load,
    )
  sync()
  assert.equal(requests, 0)
  voice.mute()
  calls[0].connectionState = 'disconnected'
  calls[0].onconnectionstatechange()
  t.mock.timers.tick(2000)
  calls[0].connectionState = 'connected'
  calls[0].onconnectionstatechange()
  t.mock.timers.tick(3000)
  assert.equal(voice.packet().retry, undefined)
  calls[0].connectionState = 'failed'
  calls[0].onconnectionstatechange()
  t.mock.timers.tick(1000)
  assert.deepEqual(voice.packet().retry, {
    to: 'a',
    session: 'other',
    round: 1,
  })
  sync(1)
  await new Promise((resolve) => setImmediate(resolve))
  sync(1)
  assert.equal(requests, 1)
  assert.equal(calls[0].connectionState, 'closed')
  assert.equal(calls[1].connectionState, 'connected')
  assert.equal(calls[2].config.iceServers.at(-1).urls, 'turn:example.invalid')
  voice.suspend()
  assert.equal(voice.packet(), undefined)
  voice.reconnect()
  assert.notEqual(voice.packet().session, session)
  assert.ok(tracks.every((t) => !t.enabled))
  voice.close()
  voice.reconnect()
  assert.equal(voice.packet(), undefined)
  assert.ok(tracks.every((t) => t.stopped))
})
