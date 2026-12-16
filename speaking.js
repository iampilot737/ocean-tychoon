// Tap the audio already playing or being sent. Leave the analyser output
// unconnected so the local player never hears their own microphone.
export function speechMeter(context, source, track) {
  const analyser = context.createAnalyser()
  analyser.fftSize = 1024
  source.connect(analyser)
  const samples = new Float32Array(analyser.fftSize)
  let next = 0
  let until = 0

  return function speaking(enabled = true, now = performance.now()) {
    if (
      !enabled ||
      context.state !== 'running' ||
      track.readyState !== 'live' ||
      !track.enabled ||
      track.muted
    ) {
      next = until = 0
      return false
    }
    if (now >= next) {
      next = now + 50
      analyser.getFloatTimeDomainData(samples)
      let power = 0
      for (let i = 0; i < samples.length; i++) power += samples[i] ** 2
      // Ignore low-level background noise and bridge brief gaps between words.
      if (power / samples.length > 0.01 ** 2) until = now + 300
    }
    return now < until
  }
}
