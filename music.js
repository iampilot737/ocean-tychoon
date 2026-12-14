// An original sixteen-bar tune. Render once and let Web Audio handle the loop
// so the rhythm is independent of graphics performance.
export function makeMusic(audio) {
  const rate = 22050,
    beat = 60 / 96
  const buffer = audio.createBuffer(1, rate * beat * 64, rate)
  const samples = buffer.getChannelData(0)
  const tau = 2 * Math.PI
  const chords = [
    [41, 57, 60, 64, 67],
    [43, 55, 59, 62, 69],
    [40, 55, 59, 62, 64],
    [45, 57, 60, 64, 67],
    [38, 53, 57, 60, 64],
    [43, 55, 59, 62, 69],
    [36, 55, 60, 64, 69],
    [36, 55, 59, 62, 64],
  ]
  const melody = [
    [72, 0, 76, 79, 0, 81, 79, 0],
    [0, 74, 0, 71, 0, 67, 69, 71],
    [76, 0, 0, 79, 0, 74, 71, 0],
    [72, 0, 69, 0, 0, 0, 67, 0],
    [69, 0, 72, 74, 0, 76, 0, 72],
    [71, 0, 0, 69, 67, 0, 74, 0],
    [76, 0, 79, 0, 0, 81, 79, 76],
    [74, 0, 0, 72, 0, 0, 0, 0],
    [0, 81, 0, 79, 76, 0, 72, 0],
    [74, 0, 79, 0, 0, 74, 0, 71],
    [67, 0, 71, 74, 0, 76, 79, 0],
    [81, 0, 0, 76, 0, 72, 0, 0],
    [77, 0, 76, 0, 74, 0, 69, 72],
    [0, 71, 74, 0, 79, 0, 0, 76],
    [74, 0, 72, 0, 0, 67, 69, 0],
    [72, 0, 0, 0, 0, 0, 67, 0],
  ]
  function pluck(at, note, length, volume, bright = 0.2) {
    const start = Math.round(at * beat * rate)
    const omega = tau * 440 * 2 ** ((note - 69) / 12)
    for (let i = 0; i < length * rate; i++) {
      const t = i / rate,
        phase = omega * t
      const envelope =
        Math.min(1, t / 0.008) *
        Math.exp((-6 * t) / length) *
        Math.min(1, (length - t) * 100)
      samples[(start + i) % samples.length] +=
        volume *
        envelope *
        (Math.sin(phase) +
          bright *
            Math.exp(-12 * t) *
            (Math.sin(phase * 2.01) + 0.45 * Math.sin(phase * 4.02)))
    }
  }
  melody.forEach((notes, bar) => {
    const start = bar * 4,
      [root, ...chord] = chords[bar % 8]
    pluck(start, root, 1.2, 0.12)
    pluck(start + 2, root + 7, 0.85, 0.09)
    pluck(start + 3.5, root + 12, 0.38, 0.055)
    for (const offbeat of [0.5, 1.5, 2.5, 3.5]) {
      chord.forEach((n, i) =>
        pluck(start + offbeat + i * 0.016, n, 0.36, 0.035, 0.36),
      )
    }
    notes.forEach((n, i) => {
      const at = start + i * 0.5 + (i % 2 ? 0.035 : 0)
      if (n) {
        pluck(at, n, 1.14, 0.115, 0.48)
        pluck(at + 0.75, n, 0.65, 0.023)
      }
      // A quiet shaker on the offbeats.
      let last = 0
      for (let j = 0; j < 1900; j++) {
        const noise = Math.random() - 0.5
        samples[Math.round(at * rate * beat) + j] +=
          (noise - last) * Math.exp(-j / 300) * (i % 2 ? 0.038 : 0.014)
        last = noise
      }
    })
  })
  const source = audio.createBufferSource(),
    volume = audio.createGain()
  source.buffer = buffer
  source.loop = true
  volume.gain.value = 0
  source.connect(volume).connect(audio.destination)
  source.start()
  return (level) =>
    volume.gain.setTargetAtTime(level * 0.475, audio.currentTime, 0.05)
}
