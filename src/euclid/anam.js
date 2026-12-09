// Euclid, live. Anam runs his whole character: face, voice, listening, and
// his brain (Claude Sonnet 5.5, configured on the persona). The game gives him
// hands through three client tools, and eyes through [stage] messages.

import { createClient, AnamEvent } from '@anam-ai/js-sdk'
import * as proof from '../game/proof.js'

let client = null
const log = (name, args, result) => (console.info('[tool]', name, JSON.stringify(args), '→', result), result)
let micOn = true

// How loud Euclid is right now, 0..1: drives his jaw and gestures.
let analyser = null
const buf = new Uint8Array(512)
export function voiceLevel() {
  if (!analyser) return 0
  analyser.getByteTimeDomainData(buf)
  let sum = 0
  for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v }
  return Math.min(1, Math.sqrt(sum / buf.length) * 5)
}
function listenTo(stream) {
  try {
    const ctx = new AudioContext()
    analyser = ctx.createAnalyser()
    analyser.fftSize = 512
    ctx.createMediaStreamSource(stream).connect(analyser)
    ctx.resume()
  } catch (err) { console.warn('[voice level]', err) }
}

export async function wake({ mic = true } = {}) {
  proof.setEuclid({ status: 'waking' })
  const r = await fetch('/api/anam-token', { method: 'POST' })
  const body = await r.json().catch(() => ({}))
  if (!r.ok) {
    proof.setEuclid({ status: 'error', line: body.error || `Token ${r.status}` })
    throw new Error(body.error || `Token ${r.status}`)
  }

  client = createClient(body.sessionToken, { disableInputAudio: !mic })
  micOn = mic

  // His hands. Registered before streaming so he can't call a tool we
  // haven't wired.
  client.registerToolCallHandler('advance', {
    onStart: async ({ arguments: a }) => log('advance', a, proof.advance(a?.why)),
  })
  client.registerToolCallHandler('demonstrate', {
    onStart: async ({ arguments: a }) => log('demonstrate', a, proof.demonstrate(a?.primes)),
  })
  client.registerToolCallHandler('highlight', {
    onStart: async ({ arguments: a }) => log('highlight', a, proof.highlight(a?.target)),
  })

  // Subtitles: stream his words, and show what he heard from you.
  client.addListener(AnamEvent.MESSAGE_STREAM_EVENT_RECEIVED, ev => {
    if (ev.role === 'persona') {
      const s = proof.getState().euclid
      const text = s.lineId === ev.id ? s.line + ev.content : ev.content
      const cue = ev.cueTag || [...ev.content.matchAll(/\[(\w+)\]/g)].pop()?.[1]
      proof.setEuclid({ line: text.replace(/\[(\w+)\]\s*/g, ''), lineId: ev.id, ...(cue ? { cue, cueAt: Date.now() } : {}) })
      if (ev.endOfSpeech) console.info('[euclid]', text)
    } else if (ev.role === 'user') {
      const s = proof.getState().euclid
      proof.setEuclid({ you: s.youId === ev.id ? s.you + ev.content : ev.content, youId: ev.id })
    }
  })
  client.addListener(AnamEvent.AUDIO_STREAM_STARTED, listenTo)
  client.addListener(AnamEvent.VIDEO_PLAY_STARTED, () => proof.setEuclid({ status: 'live' }))
  client.addListener(AnamEvent.CONNECTION_CLOSED, () => {
    client = null
    proof.setEuclid({ status: 'closed' })
  })

  proof.onStage(text => {
    console.info('[stage]', text)
    client?.sendUserMessage(`[stage] ${text}`)
  })
  await client.streamToVideoElement('euclid-video')
}

export function say(text) {
  if (!client || !text.trim()) return
  proof.setEuclid({ you: text, youId: null })
  client.sendUserMessage(text)
}

export const micIsOn = () => !!client && micOn

export function toggleMic() {
  if (!client) return micOn
  micOn ? client.muteInputAudio() : client.unmuteInputAudio()
  micOn = !micOn
  return micOn
}

export async function sleep() {
  const c = client
  client = null
  await c?.stopStreaming().catch(() => {})
}
