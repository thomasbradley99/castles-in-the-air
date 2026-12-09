// The courtyard: every rule of the game lives here, and nowhere else.
//
// Both the player (through the UI) and Euclid (through his tools) act on the
// world with the same functions. Every action describes itself in a sentence,
// and those sentences are what Euclid perceives.

import { isPrime, product, fmt } from './numbers.js'

export const CHAPTERS = {
  1: { title: 'Stones', goal: 'Break Euclid’s stones. Pocket three that will not break.' },
  2: {
    title: 'The Wager',
    goal: 'Lay your pouch on the table and swear it holds every prime. Then try to break the stone he forges from it.',
  },
  3: {
    title: 'Turn the Tables',
    goal: 'Euclid swears his bag holds every prime. Forge it, add one, and find a prime he is missing.',
  },
  4: { title: 'Say It', goal: 'Tell Euclid, in your own words, why no bag of primes can ever be complete.' },
  5: { title: 'The Seal of Alexandria', goal: 'You won. Chapter Two is coming soon.' },
}

const EUCLIDS_BAG = [2n, 3n, 5n, 7n, 11n, 13n]
const POUCH_LIMIT = 8
const TABLE_LIMIT = 14

let seq = 0
const stone = (n, extra = {}) => ({ id: `s${++seq}`, n: BigInt(n), ...extra })

const initial = () => ({
  started: false,
  chapter: 1,
  table: [12, 7, 35, 15].map(n => stone(n)),
  pouch: [],
  bag: [],
  selected: null,
  flashes: {},
  wager: null, // { values, stoneId, tried, done }
  challenge: null, // { stoneId, tried }
  wagersLost: 0,
  foundMissing: null,
  seal: null,
  euclid: { line: '', mood: 'amused', speaking: false, thinking: false, offline: false },
  feed: [],
})

let state = initial()
const subscribers = new Set()

export const getState = () => state
export const subscribe = fn => {
  subscribers.add(fn)
  return () => subscribers.delete(fn)
}
function set(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  subscribers.forEach(fn => fn())
}

// Euclid's brain listens here.
let sink = () => {}
export const onGameEvent = fn => { sink = fn }
function emit(text, notable = true) {
  set(s => ({ feed: [...s.feed.slice(-30), text] }))
  sink({ text, notable })
}

function flash(id, text, kind) {
  const at = Date.now()
  set(s => ({ flashes: { ...s.flashes, [id]: { text, kind, at } } }))
  setTimeout(() => {
    if (state.flashes[id]?.at !== at) return
    const { [id]: _gone, ...rest } = state.flashes
    set({ flashes: rest })
  }, 2200)
}

const list = values => values.map(fmt).join(', ')
const has = (values, n) => values.some(v => v === n)
const who = actor => (actor === 'euclid' ? 'Euclid' : 'You')
const find = id => state.table.find(s => s.id === id)

export function setEuclid(patch) {
  set(s => ({ euclid: { ...s.euclid, ...patch } }))
}
export function select(id) {
  set({ selected: state.selected === id ? null : id })
}
export function start() {
  set({ started: true })
}

// ── Actions: shared by the player and Euclid ──────────────────────────────

export function strike(stoneId, divisor, actor = 'player') {
  const s = find(stoneId)
  if (!s) return { ok: false, text: `There is no stone ${stoneId} on the table.` }
  const d = BigInt(divisor)
  const n = s.n
  const by = who(actor)

  if (d < 2n) {
    flash(s.id, 'nothing', 'hold')
    return { ok: true, text: `${by} struck ${fmt(n)} with ${fmt(d)}. Nothing happens; ${fmt(d)} splits nothing.` }
  }
  if (d === n) {
    flash(s.id, `${fmt(n)} × 1`, 'hold')
    const text = `${by} struck ${fmt(n)} with itself. It only gives back itself and 1, so it holds.`
    emit(text, false)
    return { ok: true, text }
  }

  if (n % d === 0n) {
    const a = stone(d, { origin: s.origin })
    const b = stone(n / d, { origin: s.origin })
    set(st => ({
      table: st.table.flatMap(x => (x.id === s.id ? [a, b] : [x])),
      selected: null,
    }))
    flash(a.id, 'split!', 'split')
    flash(b.id, 'split!', 'split')
    const primeNote = [a, b].map(x => `${fmt(x.n)} is ${isPrime(x.n) ? 'prime' : 'not prime'}`).join(', ')
    let text = `${by} struck ${fmt(n)} with ${fmt(d)}: it split into ${fmt(a.n)} (${a.id}) and ${fmt(b.n)} (${b.id}). ${primeNote}.`

    if (state.wager && state.wager.stoneId === s.id && !state.wager.done) {
      text += ` The forged stone broke, but not by any prime in the pouch (${list(state.wager.values)}).`
      emit(text, true)
      loseWager('it broke into primes the pouch never held')
      return { ok: true, text }
    }
    if (state.challenge && state.challenge.stoneId === s.id) {
      const missing = [a.n, b.n].filter(v => !has(state.bag, v))
      text += ` Euclid's bag (${list(state.bag)}) holds neither piece` + (missing.length ? '.' : '?')
    }
    emit(text, true)
    return { ok: true, text }
  }

  const r = n % d
  flash(s.id, `remainder ${fmt(r)}`, 'hold')
  let text = `${by} struck ${fmt(n)} with ${fmt(d)}: it held. Remainder ${fmt(r)}.`
  let notable = false

  const w = state.wager
  if (w && w.stoneId === s.id && !w.done) {
    notable = true
    if (has(w.values, d) && !has(w.tried, d)) {
      const tried = [...w.tried, d]
      set({ wager: { ...w, tried } })
      const left = w.values.filter(v => !has(tried, v))
      text += left.length ? ` Primes from the pouch not yet tried: ${list(left)}.` : ''
      emit(text, true)
      if (!left.length) loseWager('every prime in the pouch left remainder 1')
      return { ok: true, text }
    }
  }
  const c = state.challenge
  if (c && c.stoneId === s.id) {
    notable = true
    if (has(state.bag, d) && !has(c.tried, d)) {
      const tried = [...c.tried, d]
      set({ challenge: { ...c, tried } })
      const left = state.bag.filter(v => !has(tried, v))
      text += left.length
        ? ` Euclid's primes not yet tried: ${list(left)}.`
        : ` Every prime in Euclid's bag has failed to break it.`
    }
  }
  emit(text, notable)
  return { ok: true, text }
}

function loseWager(why) {
  set(s => ({ wager: { ...s.wager, done: true }, wagersLost: s.wagersLost + 1 }))
  emit(`The wager is lost: ${why}. So the pouch was never complete.`, true)
  progress()
}

export function pocket(stoneId) {
  const s = find(stoneId)
  if (!s) return { ok: false, text: 'No such stone.' }
  if (!isPrime(s.n)) {
    flash(s.id, 'cracked inside', 'reject')
    const text = `You tried to pocket ${fmt(s.n)}, but it is not prime: something can still break it.`
    emit(text, true)
    return { ok: false, text }
  }
  if (state.pouch.some(p => p.n === s.n)) {
    flash(s.id, 'you have one', 'reject')
    return { ok: false, text: `You already carry a ${fmt(s.n)}.` }
  }
  if (state.pouch.length >= POUCH_LIMIT) {
    flash(s.id, 'pouch full', 'reject')
    return { ok: false, text: 'Your pouch is full.' }
  }
  set(st => ({
    table: st.table.filter(x => x.id !== s.id),
    pouch: [...st.pouch, s],
    selected: null,
  }))
  if (state.chapter === 3 && s.origin === 'challenge' && !has(state.bag, s.n)) {
    set({ foundMissing: s.n })
    emit(
      `You pocketed ${fmt(s.n)}, a prime that came out of the forged stone, and it is NOT in Euclid's bag (${list(state.bag)}).`,
      true,
    )
  } else {
    emit(`You pocketed the prime ${fmt(s.n)}. Pouch: ${list(state.pouch.map(p => p.n))}.`, state.chapter === 1)
  }
  progress()
  return { ok: true, text: `Pocketed ${fmt(s.n)}.` }
}

export function unpocket(stoneId) {
  const s = state.pouch.find(p => p.id === stoneId)
  if (!s) return
  set(st => ({ pouch: st.pouch.filter(p => p.id !== s.id), table: [...st.table, { ...s, origin: undefined }] }))
  emit(`You put ${fmt(s.n)} back on the table.`, false)
}

export function declareWager() {
  if (state.chapter !== 2) return
  if (state.wager && !state.wager.done) return
  if (state.pouch.length < 2) return
  const values = state.pouch.map(p => p.n)
  set({ wager: { values, stoneId: null, tried: [], done: false } })
  emit(`You laid your pouch on the table (${list(values)}) and swore it holds every prime there is.`, true)
}

export function forge(source, actor = 'player') {
  const values = source === 'euclid_bag' ? state.bag : state.pouch.map(p => p.n)
  if (values.length < 1) return { ok: false, text: 'That bag is empty.' }
  const s = stone(product(values), { forged: { source, values } })
  set(st => ({ table: [...st.table, s], selected: s.id }))
  flash(s.id, 'forged', 'forge')
  const text = `${who(actor)} forged ${values.map(fmt).join(' × ')} into one stone: ${fmt(s.n)} (${s.id}).`
  emit(text, actor === 'player')
  return { ok: true, text }
}

export function addOne(stoneId, actor = 'player') {
  const s = find(stoneId)
  if (!s) return { ok: false, text: `There is no stone ${stoneId} on the table.` }
  const next = { ...s, n: s.n + 1n, plusOne: true }
  const w = state.wager
  const sameAs = (vals, other) => vals.length === other.length && vals.every(v => has(other, v))
  let patch = {}
  if (w && !w.done && !w.stoneId && s.forged?.source === 'player_pouch' && sameAs(s.forged.values, w.values)) {
    next.origin = 'wager'
    patch.wager = { ...w, stoneId: s.id }
  }
  if (state.chapter === 3 && s.forged?.source === 'euclid_bag' && !s.plusOne) {
    next.origin = 'challenge'
    patch.challenge = { stoneId: s.id, tried: [] }
  }
  set(st => ({ ...patch, table: st.table.map(x => (x.id === s.id ? next : x)) }))
  flash(s.id, '+1', 'forge')
  let text = `${who(actor)} pressed one more pebble into ${fmt(s.n)}: it is now ${fmt(next.n)} (${s.id}).`
  if (patch.wager) text += ' This is the stone the wager rides on.'
  if (patch.challenge) text += ' This is the stone that must beat Euclid’s bag.'
  emit(text, actor === 'player')
  return { ok: true, text }
}

export function conjure(value) {
  const n = BigInt(value)
  if (n < 2n || n > 1_000_000n) return { ok: false, text: 'Stones run from 2 to a million.' }
  const keep = new Set([state.wager?.stoneId, state.challenge?.stoneId])
  let table = [...state.table]
  while (table.length >= TABLE_LIMIT) {
    const i = table.findIndex(x => !keep.has(x.id))
    if (i < 0) break
    table.splice(i, 1)
  }
  const s = stone(n)
  set({ table: [...table, s] })
  flash(s.id, 'conjured', 'forge')
  return { ok: true, text: `A stone of ${fmt(n)} rises onto the table (${s.id}).` }
}

export function layDownBag(primes) {
  if (state.chapter !== 3) return { ok: false, text: 'Your bag waits for chapter 3.' }
  const values = [...new Set(primes.map(p => BigInt(p)))]
  if (!values.length || values.length > 10) return { ok: false, text: 'A bag holds one to ten primes.' }
  const bad = values.filter(v => !isPrime(v))
  if (bad.length) return { ok: false, text: `${list(bad)} would break: a bag holds only primes.` }
  set({ bag: values, challenge: null })
  emit(`Euclid laid down his bag (${list(values)}) and swore it holds every prime there is.`, false)
  return { ok: true, text: `Your bag is down: ${list(values)}.` }
}

export function clearTable() {
  const keep = new Set([state.wager?.stoneId, state.challenge?.stoneId])
  set(s => ({ table: s.table.filter(x => keep.has(x.id)), selected: null }))
  return { ok: true, text: 'The table is swept clean.' }
}

export function awardSeal(reason) {
  if (state.chapter !== 4) return { ok: false, text: 'The seal is only for chapter 4.' }
  set({ seal: reason || 'They understood.' })
  progress()
  return { ok: true, text: 'The seal is theirs.' }
}

// ── Chapters ──────────────────────────────────────────────────────────────

function enter(chapter) {
  set({ chapter })
  const c = CHAPTERS[chapter]
  emit(`[Chapter ${chapter} begins: ${c.title}] Objective: ${c.goal}`, true)
}

function progress() {
  const s = state
  if (s.chapter === 1 && s.pouch.length >= 3) enter(2)
  else if (s.chapter === 2 && s.wagersLost >= 1) enter(3)
  else if (s.chapter === 3 && s.foundMissing) enter(4)
  else if (s.chapter === 4 && s.seal) enter(5)
}

// If Euclid misses his cue (or is offline), the world still moves. Called
// after each of his turns.
const SPARE_STONES = [91, 13, 51, 29, 221, 17, 97, 49, 143, 31]

export function direct() {
  if (state.chapter === 1 && state.table.length < 3) {
    for (const n of SPARE_STONES.splice(0, 3)) conjure(n)
  }
  const w = state.wager
  if (w && !w.done && !w.stoneId) {
    const f = forge('player_pouch', 'euclid')
    const id = state.table.at(-1).id
    if (f.ok) addOne(id, 'euclid')
  }
  if (state.chapter === 3 && !state.bag.length) layDownBag(EUCLIDS_BAG)
}

// What Euclid sees each turn.
export function describe() {
  const s = state
  const c = CHAPTERS[s.chapter]
  const tag = x =>
    x.origin === 'wager' ? ' [the wager stone]'
    : x.origin === 'challenge' ? ' [from the challenge stone]'
    : x.forged ? ' [forged]'
    : ''
  const lines = [
    '[STATE]',
    `Chapter ${s.chapter}: ${c.title}. Objective: ${c.goal}`,
    `Table: ${s.table.map(x => `${x.id}=${fmt(x.n)}${tag(x)}`).join(', ') || 'empty'}`,
    `Player's pouch: ${s.pouch.length ? list(s.pouch.map(p => p.n)) : 'empty'}`,
    `Your bag: ${s.bag.length ? list(s.bag) : 'not laid down'}`,
  ]
  if (s.wager && !s.wager.done) lines.push(`Wager on: pouch ${list(s.wager.values)}; tried so far ${list(s.wager.tried) || 'none'}`)
  if (s.wagersLost) lines.push(`Wagers the player has lost: ${s.wagersLost}`)
  if (s.challenge) lines.push(`Challenge stone ${s.challenge.stoneId}; your primes tried on it: ${list(s.challenge.tried) || 'none'}`)
  return lines.join('\n')
}
