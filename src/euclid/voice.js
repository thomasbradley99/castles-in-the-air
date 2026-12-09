// Euclid's mouth and the player's ears.
//
// With an Anam session he speaks through the avatar; without one, through the
// browser's own speech. Either way the brain awaits roughly how long the line
// takes, so his actions land after his words.

import { createClient, AnamEvent } from '@anam-ai/js-sdk'

let anam = null
let muted = false

export const isMuted = () => muted
export function setMuted(m) {
  muted = m
  if (m) window.speechSynthesis?.cancel()
}

const estimateMs = text => 500 + text.split(/\s+/).length * 360
const wait = ms => new Promise(r => setTimeout(r, ms))

let chosen
function pickVoice() {
  if (chosen !== undefined) return chosen
  const voices = window.speechSynthesis?.getVoices() ?? []
  chosen =
    voices.find(v => /Daniel/.test(v.name) && /en-GB/.test(v.lang)) ||
    voices.find(v => /en-GB/.test(v.lang) && /male|Arthur|Oliver/i.test(v.name)) ||
    voices.find(v => /en-GB/.test(v.lang)) ||
    voices.find(v => /^en/.test(v.lang)) ||
    null
  if (!voices.length) chosen = undefined // not loaded yet; try again next line
  return chosen
}

export async function speak(text) {
  if (muted || !text) return wait(Math.min(estimateMs(text), 2500))
  if (anam) {
    anam.talk(text).catch(err => console.warn('[anam talk]', err))
    return wait(estimateMs(text) + 600)
  }
  const synth = window.speechSynthesis
  if (!synth) return wait(estimateMs(text))
  return new Promise(resolve => {
    const u = new SpeechSynthesisUtterance(text)
    const v = pickVoice()
    if (v) u.voice = v
    u.rate = 0.96
    u.pitch = 0.8
    let done = false
    const finish = () => { if (!done) { done = true; resolve() } }
    u.onend = finish
    u.onerror = finish
    synth.speak(u)
    setTimeout(finish, estimateMs(text) * 1.6 + 1500)
  })
}

// ── Anam face ──────────────────────────────────────────────────────────────

export async function wakeFace(videoElementId, onState) {
  const r = await fetch('/api/anam-token', { method: 'POST' })
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Anam token ${r.status}`)
  const { sessionToken } = await r.json()
  // The player talks through the browser's speech recognition, so Anam never
  // needs the microphone.
  const client = createClient(sessionToken, { disableInputAudio: true })
  client.addListener(AnamEvent.VIDEO_PLAY_STARTED, () => onState('live'))
  client.addListener(AnamEvent.CONNECTION_CLOSED, () => {
    anam = null
    onState('closed')
  })
  await client.streamToVideoElement(videoElementId)
  anam = client
  return client
}

export async function sleepFace() {
  const c = anam
  anam = null
  await c?.stopStreaming().catch(() => {})
}

// ── Ears ──────────────────────────────────────────────────────────────────

const Recognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
export const canListen = Boolean(Recognition)

export function listen({ onInterim } = {}) {
  return new Promise((resolve, reject) => {
    if (!Recognition) return reject(new Error('No speech recognition in this browser.'))
    window.speechSynthesis?.cancel()
    const rec = new Recognition()
    rec.lang = 'en-GB'
    rec.interimResults = true
    rec.maxAlternatives = 1
    let finalText = ''
    rec.onresult = e => {
      let interim = ''
      for (const r of e.results) {
        if (r.isFinal) finalText = r[0].transcript
        else interim += r[0].transcript
      }
      onInterim?.(finalText || interim)
    }
    rec.onerror = e => reject(new Error(e.error))
    rec.onend = () => resolve(finalText.trim())
    rec.start()
  })
}
