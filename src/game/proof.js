// The ghost room: Chapter 1's proof as a sequence of beats.
//
// Each beat has an action Emily performs and a question Euclid asks. The code
// decides when an action is done; Euclid decides when she understands, by
// calling `advance`. He can't skip an action, and she can't skip his question.

export const BEATS = ['door', 'shelf', 'one', 'test', 'pearl', 'escape', 'done']

export const BEAT_INFO = {
  door: { todo: 'Open the door.', question: null },
  shelf: { todo: 'Hold the shelf to spin every prime together.', question: 'What numbers divide the orange number?' },
  one: { todo: 'Press your little black 1 onto it.', question: 'In our pretend world, could the turquoise number be prime?' },
  test: { todo: 'Tap primes on the shelf to try dividing the turquoise number.', question: 'Will any prime on the shelf ever divide it?' },
  pearl: { todo: 'Strike the turquoise number with your hammer.', question: 'Its smallest piece must be prime, and yet it can\'t be. So what does that tell us?' },
  escape: { todo: 'The room is breaking apart. Use the iron cross to get out!', question: null },
  done: { todo: '', question: null },
}

export const SHELF_PRIMES = [
  2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97,
  101, 103, 107, 109, 113, 127, 131, 137, 139, 149, 151, 157, 163, 167, 173,
]

const SPIN_SECONDS = 3.2

const initial = () => ({
  started: false,
  beat: 'door',
  done: {},
  spin: 0,
  holding: false,
  tests: [],
  lastTest: null,
  highlight: null,
  demo: null,
  flashAt: 0,
  struckAt: 0,
  euclid: { status: 'off', line: '', lineId: null, you: '' },
})

let state = initial()
const subs = new Set()
export const getState = () => state
export const subscribe = fn => (subs.add(fn), () => subs.delete(fn))
function set(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  subs.forEach(fn => fn())
}
export const setEuclid = patch => set(s => ({ euclid: { ...s.euclid, ...patch } }))

// Stage directions: what Euclid perceives. Wired to Anam in main.
let stageSink = () => {}
export const onStage = fn => { stageSink = fn }
const stage = (text, opts) => stageSink(text, opts)

export function start() {
  set({ started: true })
}

function markDone(beat) {
  set(s => ({ done: { ...s.done, [beat]: true } }))
}

// ── Emily's actions ──────────────────────────────────────────────────────

export function openDoor() {
  if (!state.started || state.beat !== 'door' || state.done.door) return
  markDone('door')
  stage('Emily turned the key and opened the door. Inside: a long, ghostly room, and a shelf labelled "Primes (All Of Them)". (The room has moved on to the shelf step by itself: do not call advance. Now give her the plan of the whole proof in two or three sentences, then ask her to spin the shelf.)', { urgent: true })
  // The door has no question: walk straight in.
  setTimeout(() => state.beat === 'door' && goTo('shelf'), 1200)
}

let spinTimer = null
export function holdShelf(on) {
  if (!state.started || state.beat !== 'shelf' || state.done.shelf) return
  set({ holding: on })
  if (!on) return clearInterval(spinTimer)
  clearInterval(spinTimer)
  let last = performance.now()
  spinTimer = setInterval(() => {
    const now = performance.now()
    const spin = Math.min(1, state.spin + (now - last) / 1000 / SPIN_SECONDS)
    last = now
    set({ spin })
    if (spin >= 1) {
      clearInterval(spinTimer)
      set({ holding: false })
      markDone('shelf')
      stage('Emily spun every prime on the shelf together, faster and faster, until they blurred. Now a huge, heavy, dazzling orange number sits in her hand.', { urgent: true })
    }
  }, 30)
}

export function pressOne() {
  if (!state.started || state.beat !== 'one' || state.done.one) return
  markDone('one')
  stage('Emily pressed her little black 1 onto the orange number. They snapped together into a slightly lumpy turquoise number, exactly one bigger. Now a ghost of it keeps flying to the shelf to look for its own place among the primes, gliding along the whole row and finding none, with the words: "Is it prime? Then it must be on the shelf… but it is bigger than every prime there. So… could it be prime?" The caption asks; it never gives the answer, so let her work it out.', { urgent: true })
}

export function testPrime(p) {
  if (!state.started || state.beat !== 'test') return
  if (state.tests.includes(p)) return
  const tests = [...state.tests, p]
  set({ tests, lastTest: { p, at: Date.now() } })
  if (tests.length === 1) stage(`Emily tried dividing the turquoise number by ${p}. Remainder one.`)
  if (tests.length === 3) {
    markDone('test')
    stage(`Emily has now tried ${tests.join(', ')}. Every single one leaves remainder one.`)
  }
}

export function strike() {
  if (!state.started || state.beat !== 'pearl' || state.done.pearl) return
  markDone('pearl')
  set({ struckAt: Date.now() })
  stage('Emily struck the turquoise number with her hammer. It shattered into fragments across the floor, and she picked out the smallest one, a gleaming white pearl: its smallest divisor. Now the pearl will not stay still: it flies towards the shelf ("smallest piece: it MUST be prime!") and darts back to her hand ("no prime divides it: it CAN\'T be prime!"), back and forth, like a drunken fly that cannot decide where to land.', { urgent: true })
}

export function turnKey() {
  if (!state.started || state.beat !== 'escape' || state.done.escape) return
  markDone('escape')
  stage('Emily turned the black iron cross in the far door and stepped through into a small sunlit room. On a velvet cushion lies a gold medallion engraved: There are infinitely many prime numbers.', { urgent: true })
  set({ flashAt: Date.now() })
  setTimeout(() => goTo('done'), 1000)
}

let lastPoke = 0
export function poke() {
  if (!state.started || Date.now() - lastPoke < 8000) return
  lastPoke = Date.now()
  stage('Emily poked Euclid on the arm to get his attention.', { droppable: true })
}

// ── Euclid's tools ───────────────────────────────────────────────────────

function goTo(beat) {
  set({ beat, highlight: null })
}

export function advance(why) {
  const { beat } = state
  if (beat === 'escape' || beat === 'done') return 'There is nothing left to open: she is free. Say Q.E.D. and your farewell.'
  if (!state.done[beat]) {
    return `Not yet: she still has to do this step's action (${BEAT_INFO[beat].todo}). Encourage her to do it.`
  }
  const next = BEATS[BEATS.indexOf(beat) + 1]
  goTo(next)
  console.info('[advance]', beat, '→', next, why)
  const info = BEAT_INFO[next]
  if (next === 'escape') {
    return 'Contradiction reached! The ghost room is juddering and shaking apart, primes rolling off the shelf. Tell her: the supposition was impossible. Hand her the black iron cross (it is now in her hand) and urge her to get out through the far door.'
  }
  return `Step opened. Now she can: ${info.todo} When she has, ask: "${info.question}"`
}

function factor(n) {
  const out = []
  let m = n
  for (let d = 2n; d * d <= m; d += d === 2n ? 1n : 2n) {
    while (m % d === 0n) { out.push(d); m /= d }
  }
  if (m > 1n) out.push(m)
  return out
}

const isSmallPrime = p => Number.isInteger(p) && p > 1 && p < 1000 && factor(BigInt(p)).length === 1

export function demonstrate(primes) {
  const list = [...new Set((primes ?? []).map(Number))].filter(isSmallPrime).slice(0, 8)
  if (list.length < 1) return 'Give me between one and eight small primes, like 2, 3 and 5.'
  const product = list.reduce((a, p) => a * BigInt(p), 1n)
  const n = product + 1n
  const pieces = factor(n)
  const isPrime = pieces.length === 1
  set({ demo: { primes: list, product, n, pieces, isPrime, at: Date.now() } })
  const fresh = pieces.filter(p => !list.includes(Number(p)))
  return (
    `${list.join(' × ')} = ${product}. Add one: ${n}. ` +
    (isPrime
      ? `${n} is prime, and it is not in the list.`
      : `${n} is not prime: it breaks into ${pieces.join(' × ')}. ${fresh.length === pieces.length ? 'None of those pieces are in the list.' : ''}`)
  )
}

export function highlight(target) {
  set({ highlight: { target, at: Date.now() } })
  return 'Glowing.'
}

// For testing the ending without talking the whole way.
export function devSkip() {
  const { beat } = state
  if (beat === 'door') return openDoor()
  if (!state.done[beat]) {
    if (beat === 'shelf') { markDone('shelf'); set({ spin: 1 }) }
    if (beat === 'one') markDone('one')
    if (beat === 'test') { set({ tests: [2, 3, 5] }); markDone('test') }
    if (beat === 'pearl') markDone('pearl')
    if (beat === 'escape') return turnKey()
    return
  }
  advance('dev skip')
}
