// Small synthesised sounds for the big moments. No files: WebAudio only.
let ctx = null
const ac = () => {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)()
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function tone(freq, { at = 0, dur = 0.4, type = 'sine', gain = 0.18, slide = 0 } = {}) {
  const c = ac(), t = c.currentTime + at
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination)
  o.start(t)
  o.stop(t + dur + 0.05)
}

function noise({ at = 0, dur = 0.5, gain = 0.25, freq = 1800 } = {}) {
  const c = ac(), t = c.currentTime + at
  const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  src.buffer = buf
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.7
  g.gain.value = gain
  src.connect(f).connect(g).connect(c.destination)
  src.start(t)
}

const SOUNDS = {
  spin: () => { for (let i = 0; i < 8; i++) tone(500 + i * 90, { at: i * 0.06, dur: 0.12, type: 'triangle', gain: 0.07 }) },
  snap: () => { tone(220, { dur: 0.18, type: 'square', gain: 0.08, slide: 0.5 }); noise({ dur: 0.08, gain: 0.2, freq: 3000 }) },
  leftover: () => { tone(880, { dur: 0.6, gain: 0.12 }); tone(1320, { at: 0.08, dur: 0.6, gain: 0.07 }) },
  aha: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.09, dur: 0.9, type: 'triangle', gain: 0.1 })),
  door: () => { tone(70, { dur: 1.4, type: 'sawtooth', gain: 0.08, slide: 1.6 }); noise({ dur: 1.2, gain: 0.08, freq: 400 }) },
  shatter: () => { noise({ dur: 0.9, gain: 0.35, freq: 2500 }); tone(1568, { at: 0.25, dur: 1.4, gain: 0.1 }); tone(2093, { at: 0.35, dur: 1.4, gain: 0.06 }) },
  win: () => {
    noise({ dur: 1.5, gain: 0.15, freq: 300 })
    ;[392, 523, 659, 784, 1047].forEach((f, i) => tone(f, { at: 0.2 + i * 0.12, dur: 1.6, type: 'triangle', gain: 0.1 }))
  },
}

export function play(name) {
  try { SOUNDS[name]?.() } catch { /* audio is a nicety */ }
}
