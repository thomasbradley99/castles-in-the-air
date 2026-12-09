// Euclid's loop: perceive → speak → act → perceive the result.
//
// The browser holds the conversation, because his tools run here against the
// game. Each step posts the whole history to /api/euclid. The history is
// append-only and every block goes back exactly as it came, thinking included.

import * as game from '../game/store.js'
import { speak } from './voice.js'

const messages = []
let queue = []
let running = false
let timer = null
let acting = null // while Euclid acts, his own events go into his tool result

const MOODS = new Set(['amused', 'sly', 'impressed', 'stern', 'delighted', 'thinking', 'triumphant'])

const OFFLINE = {
  1: '[amused] Strike my stones. The ones that will not break, keep.',
  2: '[sly] Lay your pouch on the table and swear it holds every prime. I will take that bet.',
  3: '[triumphant] My turn. My bag holds every prime there is. Prove me wrong.',
  4: '[thinking] Now tell me why. Why can no bag ever be complete?',
  5: '[delighted] The seal is yours.',
}

game.onGameEvent(evt => {
  if (acting) return acting.push(evt.text)
  queue.push(evt.text)
  if (evt.notable) schedule(900)
})

export function playerSays(text) {
  queue.push(`The player says aloud: "${text}"`)
  schedule(30)
}

export function begin() {
  queue.push(
    'The player has just walked into your courtyard. The table holds four stones. Greet them, size them up, and start the first game.',
  )
  schedule(30)
}

function schedule(ms) {
  clearTimeout(timer)
  timer = setTimeout(run, ms)
}

async function run() {
  if (running) return
  running = true
  try {
    while (queue.length) {
      const events = queue.splice(0)
      await turn(`[EVENTS]\n- ${events.join('\n- ')}\n\n${game.describe()}`)
      game.direct()
    }
  } finally {
    running = false
  }
}

async function post() {
  const r = await fetch('/api/euclid', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || `Euclid ${r.status}`)
  return data
}

async function turn(text) {
  messages.push({ role: 'user', content: [{ type: 'text', text }] })
  const mark = messages.length - 1

  for (let step = 0; step < 6; step++) {
    game.setEuclid({ thinking: true })
    let data
    try {
      data = await post()
    } catch (err) {
      console.warn('[euclid]', err.message)
      // Drop the unanswered tail so the history stays well-formed, and let
      // the world carry on without him.
      messages.length = step === 0 ? mark : messages.length - 2
      game.setEuclid({ thinking: false, offline: true })
      if (step === 0 && /Chapter \d begins|walked into/.test(text)) await deliver(OFFLINE[game.getState().chapter])
      return
    }
    game.setEuclid({ thinking: false, offline: false })
    messages.push({ role: 'assistant', content: data.content })

    if (data.stop_reason === 'refusal') {
      await deliver('[stern] Hm. Let us keep to the stones.')
      return
    }

    const line = data.content.filter(b => b.type === 'text').map(b => b.text).join(' ')
    const calls = data.content.filter(b => b.type === 'tool_use')
    await deliver(line, calls.length > 0)
    if (!calls.length) return

    const results = []
    for (const call of calls) {
      const out = await act(call)
      results.push({
        type: 'tool_result',
        tool_use_id: call.id,
        content: out.text,
        ...(out.ok ? {} : { is_error: true }),
      })
    }
    messages.push({ role: 'user', content: results })
  }
}

async function deliver(raw, beforeAction = false) {
  if (!raw) return
  let mood = null
  const line = raw
    .replace(/\[(\w+)\]/g, (_, m) => {
      if (MOODS.has(m)) mood ??= m
      return m === 'silent' ? '' : MOODS.has(m) ? '' : `[${m}]`
    })
    .replace(/\s+/g, ' ')
    .trim()
  if (!line) return
  game.setEuclid({ line, ...(mood ? { mood } : {}), speaking: true })
  const spoken = speak(line)
  // Before an action he only needs to get the first words out: "Watch." —
  // then the hammer falls while he finishes.
  await (beforeAction ? Promise.race([spoken, new Promise(r => setTimeout(r, 1400))]) : spoken)
  if (!beforeAction) game.setEuclid({ speaking: false })
  else spoken.then(() => game.setEuclid({ speaking: false }))
}

const pause = ms => new Promise(r => setTimeout(r, ms))

async function act(call) {
  const a = call.input ?? {}
  acting = []
  let out
  try {
    await pause(350)
    switch (call.name) {
      case 'conjure_stone': out = game.conjure(a.value); break
      case 'strike': out = game.strike(a.stone_id, a.divisor, 'euclid'); break
      case 'forge_stone': out = game.forge(a.source, 'euclid'); break
      case 'add_one': out = game.addOne(a.stone_id, 'euclid'); break
      case 'lay_down_bag': out = game.layDownBag(a.primes ?? []); break
      case 'clear_table': out = game.clearTable(); break
      case 'award_seal': out = game.awardSeal(a.reason); break
      default: out = { ok: false, text: `You have no way to ${call.name}.` }
    }
  } catch (err) {
    out = { ok: false, text: `That failed: ${err.message}` }
  }
  const sideEffects = acting.filter(t => t !== out.text)
  acting = null
  await pause(450)
  return { ok: out.ok, text: [out.text, ...sideEffects].join(' ') }
}
