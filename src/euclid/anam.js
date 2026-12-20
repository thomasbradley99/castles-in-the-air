// Euclid, live. Anam runs his whole character: face, voice, listening, and
// his brain (Claude Sonnet 5.5, configured on the persona). The game gives him
// hands through three client tools, and eyes through [stage] messages.

import { createClient, AnamEvent } from '@anam-ai/js-sdk'
import * as proof from '../game/proof.js'
import { track } from '../lib/analytics.js'

let client = null
const log = (name, args, result) => (console.info('[tool]', name, JSON.stringify(args), '→', result), result)
let micOn = true
let micAllowed = true

let queue = []
let queuedAt = 0
let pump = null
let streaming = false
let lastVoiceAt = 0
let lastUserAt = 0
let typingAt = 0
const typing = () => Date.now() - typingAt < 20000
const busy = () => streaming || typing() || Date.now() - lastVoiceAt < 900 || Date.now() - lastUserAt < 1200

// While you're typing a reply, he waits: queued stage notes hold off until you
// send it (or stop typing for 20 seconds).
export function setTyping(on) {
  typingAt = on ? Date.now() : 0
  if (proof.getState().euclid.typing !== on) proof.setEuclid({ typing: on })
}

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
    track('euclid_failed', { stage: 'token', status: r.status, error: body.error })
    proof.setEuclid({ status: 'error', line: body.error || `Token ${r.status}` })
    throw new Error(body.error || `Token ${r.status}`)
  }

  client = createClient(body.sessionToken, { disableInputAudio: !mic })
  micOn = mic
  micAllowed = mic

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
      streaming = !ev.endOfSpeech && !ev.interrupted
      if (ev.endOfSpeech) console.info('[euclid]', text)
    } else if (ev.role === 'user') {
      lastUserAt = Date.now()
      const s = proof.getState().euclid
      proof.setEuclid({ you: s.youId === ev.id ? s.you + ev.content : ev.content, youId: ev.id })
    }
  })
  client.addListener(AnamEvent.AUDIO_STREAM_STARTED, listenTo)
  client.addListener(AnamEvent.VIDEO_PLAY_STARTED, () => {
    track('euclid_live', { mic })
    proof.setEuclid({ status: 'live' })
    // After his greeting: where she is, and what to do first.
    queue.push('She has arrived in the sunlit courtyard. The Castle rises behind it; at your feet lie gems: 24, 25, 26, 27, 28, 29, 7 and 31. (Go on with step A: the others are inside the Castle, and first you must test her understanding. Then ask her to strike the gems.)')
    queuedAt = Date.now()
    lastVoiceAt = Date.now() + 4000 // let the greeting start first
  })
  client.addListener(AnamEvent.CONNECTION_CLOSED, (reason, details) => {
    client = null
    const wasLive = proof.getState().euclid.status === 'live'
    track(reason === 'CONNECTION_CLOSED_CODE_NORMAL' ? 'euclid_closed' : 'euclid_failed',
      { stage: wasLive ? 'live' : 'connecting', reason, details, mic })
    const why = wasLive && reason !== 'CONNECTION_CLOSED_CODE_NORMAL'
      ? 'the connection to Euclid dropped. Reload the page to bring him back.'
      : closedReason(reason)
    proof.setEuclid(why ? { status: 'error', line: why } : { status: 'closed' })
  })

  // Stage notes wait until he has finished his sentence (and you yours), so
  // the game never cuts him off. Several waiting notes go as one.
  proof.onStage((text, { droppable, urgent } = {}) => {
    if (droppable && busy()) return
    // Something the player just did: cut him off and react to it now, so he
    // never lags behind the game.
    if (urgent && client) {
      if (streaming) client.interruptPersona()
      streaming = false
      const all = [...queue, text].join(' Then: ')
      queue = []
      queuedAt = 0
      console.info('[stage!]', all)
      client.sendUserMessage(`[stage] ${all}`)
      return
    }
    queue.push(text)
    queuedAt ||= Date.now()
  })
  clearInterval(pump)
  pump = setInterval(() => {
    if (voiceLevel() > 0.03) lastVoiceAt = Date.now()
    if (!queue.length || !client) return
    if (busy() && Date.now() - queuedAt < (typing() ? 60000 : 12000)) return
    const text = queue.join(' Then: ')
    queue = []
    queuedAt = 0
    console.info('[stage]', text)
    client.sendUserMessage(`[stage] ${text}`)
  }, 150)
  await client.streamToVideoElement('euclid-video')
  // On a computer, the mic starts muted: hold Space to talk.
  if (mic && PUSH_TO_TALK && client) {
    client.muteInputAudio()
    micOn = false
    notify()
  }
}

// Push to talk: on a keyboard device, hold Space to speak. (On phones the mic
// stays open, as there is no Space bar.)
export const PUSH_TO_TALK = typeof matchMedia !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches
let talking = false
const micSubs = new Set()
const notify = () => micSubs.forEach(fn => fn())
export const onMic = fn => (micSubs.add(fn), () => micSubs.delete(fn))
export const isTalking = () => talking
export const micEnabled = () => !client || micAllowed

export function pushToTalk(on) {
  if (!client || !micAllowed || on === talking) return
  talking = on
  if (on) {
    // You want to speak: he stops and listens.
    if (streaming) client.interruptPersona()
    streaming = false
    client.unmuteInputAudio()
    micOn = true
  } else {
    client.muteInputAudio()
    micOn = false
  }
  notify()
}

export function say(text) {
  if (!client || !text.trim()) return
  proof.setEuclid({ you: text, youId: null })
  if (streaming) client.interruptPersona()
  streaming = false
  client.sendUserMessage(text)
}

export const micIsOn = () => !!client && micOn

export function toggleMic() {
  if (!client || !micAllowed) return micOn
  micOn ? client.muteInputAudio() : client.unmuteInputAudio()
  micOn = !micOn
  notify()
  return micOn
}

export async function sleep() {
  const c = client
  client = null
  await c?.stopStreaming().catch(() => {})
}

// What to tell the player when he can't come, in words they can act on.
function closedReason(code) {
  switch (code) {
    case 'CONNECTION_CLOSED_CODE_MICROPHONE_PERMISSION_DENIED':
      return 'your microphone is blocked. Allow it in the browser, or go back and play by typing.'
    case 'CONNECTION_CLOSED_CODE_WEBRTC_FAILURE':
    case 'CONNECTION_CLOSED_CODE_SIGNALLING_CLIENT_CONNECTION_FAILURE':
      return "this network won't let his voice through. Work and school networks often block live calls; try home wifi or your phone."
    default:
      return null
  }
}
