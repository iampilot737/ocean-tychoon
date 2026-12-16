import test from 'node:test'
import assert from 'node:assert/strict'
import { speechMeter } from './speaking.js'

function mic() {
  const track = { readyState: 'live', enabled: true, muted: false }
  const analyser = {
    level: 0.002,
    reads: 0,
    getFloatTimeDomainData(data) {
      this.reads++
      data.fill(this.level)
    },
  }
  const context = { state: 'running', createAnalyser: () => analyser }
  const source = { connect: (node) => assert.equal(node, analyser) }
  return {
    analyser,
    track,
    context,
    active: speechMeter(context, source, track),
  }
}

test('speaker indicators are independent and bridge short gaps without flickering', () => {
  const a = mic(),
    b = mic()
  a.analyser.level = 0.05
  assert.equal(a.active(true, 0), true)
  assert.equal(b.active(true, 0), false)
  b.analyser.level = 0.04
  assert.equal(a.active(true, 25), true)
  assert.equal(a.analyser.reads, 1)
  a.analyser.level = 0
  assert.equal(a.active(true, 55), true)
  assert.equal(b.active(true, 55), true)
  assert.equal(a.active(true, 301), false)
  assert.equal(b.active(true, 301), true)
})

test('mute, disconnect, suspension and ended tracks clear the badge immediately', () => {
  for (const interrupt of [
    (m) => {
      m.track.enabled = false
    },
    (m) => {
      m.track.muted = true
    },
    (m) => {
      m.track.readyState = 'ended'
    },
    (m) => {
      m.context.state = 'suspended'
    },
  ]) {
    const m = mic()
    m.analyser.level = 0.1
    assert.ok(m.active(true, 100))
    interrupt(m)
    assert.equal(m.active(true, 110), false)
  }
  const m = mic()
  m.analyser.level = 0.1
  assert.ok(m.active(true, 100))
  assert.equal(m.active(false, 110), false)
  m.analyser.level = 0
  assert.equal(m.active(true, 115), false)
})
