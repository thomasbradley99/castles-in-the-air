// Chapter 1 as a sequence of beats. It opens in the real courtyard (what
// primes are, and do they run out?), then goes through Euclid's door into a
// ghostly copy of the courtyard where the proof happens.
//
// Each beat has an action the player performs and a question Euclid asks. The code
// decides when an action is done; Euclid decides when she understands, by
// calling `advance`. He can't skip an action, and she can't skip his question.

// Three minutes, three acts: LEARN the trick with 2, 3 and 5; PROVE it in the
// pretend room where the primes run out; then pass EUCLID'S TEST by explaining
// it back to him. Only the test needs his say-so; everything else flows on.
export const BEATS = ['trial', 'door', 'shelf', 'one', 'pearl', 'escape', 'done']
export const ACTS = ['Learn the trick', 'Break the pretend world', "Pass Euclid's test"]
// Which act she is in: 0, 1, 2, or 3 once she has passed.
export const actOf = s =>
  s.beat === 'trial' ? 0 : s.beat === 'escape' || s.beat === 'done' ? 3 : s.beat === 'pearl' && s.done.pearl ? 2 : 1
export const TEST_QUESTION = 'Why can the primes never run out? Pick the reason, or explain in your own words.'
export const TEST_ANSWERS = [
  'Multiply all the primes and add 1: none of them divides it, so a prime is always missing',
  'Numbers go on for ever, so primes must too',
  'Big numbers are often prime',
]

export const BEAT_INFO = {
  courtyard: { todo: 'Tap the gems by Euclid to strike them with your hammer.', question: 'Some gems refuse to break. What makes them special?' },
  line: { todo: 'Watch Euclid lay out the first hundred numbers.', question: 'How many primes do you think there are?', answers: ['They run out eventually', 'They go on for ever', "I'm not sure"],
    then: { question: 'Could you prove it, beyond any doubt?', answers: ['Yes, I think so', "I don't see how", 'Show me'] } },
  trial: { todo: 'Tap 2, 3 and 5 to spin them together.', question: 'So were 2, 3 and 5 really all the primes?', answers: ['No, one is missing', 'Yes', "I'm not sure"],
},
  door: { todo: 'Tap the door to open it.', question: null },
  shelf: { todo: 'Hold the spin button to multiply every prime on the shelf together.', question: null },
  one: { todo: 'Tap your little black 1 to press it onto the orange number.', question: null },
  test: { todo: 'Tap primes on the shelf to share the turquoise number out among them.', question: 'What is left over, every single time?', answers: ['One', 'Nothing', 'It depends'] },
  pearl: { todo: 'Tap the turquoise number to strike it with your hammer.', question: TEST_QUESTION, answers: TEST_ANSWERS, test: true },
  escape: { todo: 'The room is breaking apart! Tap the far door to turn the iron cross and get out.', question: null },
  done: { todo: '', question: null },
}

export const SHELF_PRIMES = [
  2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97,
  101, 103, 107, 109, 113, 127, 131, 137, 139, 149, 151, 157, 163, 167, 173,
]

// The gems in the courtyard, as in the book: 24 to 29, plus two more primes.
export const COURT_GEMS = [24, 7, 25, 26, 29, 27, 28, 31]
export const COURT_STRIKES = 4
export const factorSmall = n => {
  const out = []
  for (let d = 2; d * d <= n; d++) while (n % d === 0) { out.push(d); n /= d }
  if (n > 1) out.push(n)
  return out
}
// How long the hundred numbers take to lay themselves out.
export const LINE_SECONDS = 11

const SPIN_SECONDS = 3.2

const initial = () => ({
  started: false,
  beat: 'trial',
  beatAt: Date.now(),
  struck: [],
  done: {},
  spin: 0,
  holding: false,
  tests: [],
  trial: { phase: 'list', groups: [], at: 0 },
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
  set({ started: true, beatAt: Date.now() })
}

// Sound cues for the scene and the HUD (see lib/sfx.js).
let sfxSink = () => {}
export const onSfx = fn => { sfxSink = fn }
const sfx = name => sfxSink(name)

// Beats with no question flow on by themselves after a moment.
function flowOn(from, ms) {
  setTimeout(() => state.beat === from && goTo(BEATS[BEATS.indexOf(from) + 1]), ms)
}

function markDone(beat) {
  set(s => ({ done: { ...s.done, [beat]: true } }))
}

// ── The player's actions ──────────────────────────────────────────────────────

export function strikeGem(n) {
  if (!state.started || state.beat !== 'courtyard' || state.struck.includes(n)) return
  const struck = [...state.struck, n]
  set({ struck, lastStrike: { n, at: Date.now() } })
  const pieces = factorSmall(n)
  stage(pieces.length > 1
    ? `The player struck ${n} with her hammer and it split into ${pieces.join(' × ')}.`
    : `The player struck ${n} with her hammer and it would not break: it just rang, smooth and whole. ${n} is prime.`)
  if (struck.length >= COURT_STRIKES && struck.some(k => factorSmall(k).length === 1)) {
    markDone('courtyard')
    stage(`That makes ${struck.length} gems struck. (Now ask your question about the gems that will not break.)`)
  }
}

let lineTimer = null
function layOutLine() {
  clearTimeout(lineTimer)
  lineTimer = setTimeout(() => {
    if (state.beat !== 'line') return
    markDone('line')
    stage('The first hundred numbers now hang in the air, the twenty-five primes glowing among them. Beside them, a tally of primes in each hundred shrinks: 25 in the first hundred, 14 by the tenth, about 7 per hundred near a million, about 5 near a billion, about 2 near a billion billion, and a question mark beyond. (Now ask how many primes they think there are. Do not give the answer.)', { urgent: true })
  }, LINE_SECONDS * 1000)
}

// The warm-up, with small numbers you can count: suppose the only primes are
// 2, 3 and 5. Spin them into 30 beads, add the black 1, then try to share the
// 31 out evenly by 2, by 3, by 5. One bead is always left over.
export const TRIAL_PRIMES = [2, 3, 5]
const setTrial = patch => set(s => ({ trial: { ...s.trial, ...patch, at: Date.now() } }))

export function trialTap(p) {
  if (!state.started || state.beat !== 'trial') return
  const t = state.trial
  if (t.phase === 'list') {
    setTrial({ phase: 'spun' })
    sfx('spin')
    stage('The player spun 2, 3 and 5 together. They blurred into thirty gold beads on the table: 2 × 3 × 5 = 30. (Say what she made in a few words, then tell her to add her black 1.)', { urgent: true })
    return
  }
  if (t.phase === 'plus' && TRIAL_PRIMES.includes(p) && !t.groups.includes(p)) {
    const groups = [...t.groups, p]
    setTrial({ groups, last: p })
    sfx(groups.length < TRIAL_PRIMES.length ? 'leftover' : 'aha')
    const n = 30 / p
    if (groups.length < TRIAL_PRIMES.length) {
      stage(`The player shared the 31 beads into groups of ${p}: ${n} neat groups, and ONE black bead left over on its own.${groups.length === 1 ? ' (React in a few words; she will try the others.)' : ''}`, { droppable: groups.length > 1 })
    } else {
      markDone('trial')
      stage(`The player shared the 31 beads into groups of ${p}: ${n} groups, and once again the one black bead left over. By 2, by 3, by 5: always one left over. (Now the aha, in two sentences: 30 was BUILT from 2, 3 and 5, so it shares out evenly by each of them; the extra 1 never can. So none of them divides 31, and 31 is a prime missing from the list. Then ask whether 2, 3 and 5 were really all the primes. One question; when she says no, call advance.)`, { urgent: true })
    }
  }
}

export function trialOne() {
  if (!state.started || state.beat !== 'trial' || state.trial.phase !== 'spun') return
  setTrial({ phase: 'plus' })
  sfx('snap')
  stage('The player pressed her little black 1 onto the thirty gold beads: now there are 31. (Say so in a few words, then ask her to try sharing the 31 out by 2, by 3 and by 5: tap each prime.)', { urgent: true })
}

export function openDoor() {
  if (!state.started || state.beat !== 'door' || state.done.door) return
  markDone('door')
  sfx('door')
  stage('The player opened the door and stepped through, into a ghostly copy of the courtyard: the same cloisters and castle, washed out and pale, and a long shelf labelled "Primes (All Of Them)". (The game has moved on to the shelf step by itself: do not call advance. First, briefly: "Do not be alarmed by what you see here": this pale courtyard is the pretend world, built from our supposition. Then the map in two short sentences: here every prime sits on the shelf; same trick, multiply them all and add one. Then tell her to spin the shelf.)', { urgent: true })
  // The door has no question: walk straight through, in a flash.
  setTimeout(() => state.beat === 'door' && set({ flashAt: Date.now(), flash: 'ghost' }), 900)
  setTimeout(() => state.beat === 'door' && goTo('shelf'), 1800)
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
      sfx('aha')
      stage('The player spun every prime on the shelf together, faster and faster, until they blurred. Now a huge, heavy, dazzling orange number sits in her hand: EVERY shelf prime divides it. (One sentence. The game moves on by itself to the black 1: do not call advance, do not ask a question.)', { urgent: true })
      flowOn('shelf', 2500)
    }
  }, 30)
}

export function pressOne() {
  if (!state.started || state.beat !== 'one' || state.done.one) return
  markDone('one')
  sfx('snap')
  stage('The player pressed her little black 1 onto the orange number: a lumpy turquoise number, one bigger. Just like the black bead with 2, 3 and 5, every shelf prime leaves exactly one over. A pale copy flies along the shelf and finds no place. (One or two sentences saying that. The game moves on by itself to the hammer: do not call advance, do not ask a question.)', { urgent: true })
  flowOn('one', 4500)
}

export function testPrime(p) {
  if (!state.started || state.beat !== 'test') return
  if (state.tests.includes(p)) return
  const tests = [...state.tests, p]
  set({ tests, lastTest: { p, at: Date.now() } })
  if (tests.length === 1) stage(`The player tried dividing the turquoise number by ${p}. Remainder one.`)
  if (tests.length === 3) {
    markDone('test')
    stage(`The player has now tried ${tests.join(', ')}. Every single one leaves remainder one.`)
  }
}

export function strike() {
  if (!state.started || state.beat !== 'pearl' || state.done.pearl) return
  markDone('pearl')
  set({ struckAt: Date.now() })
  sfx('shatter')
  stage(`The player struck the turquoise number with her hammer. It shattered, and she picked out the smallest piece, a gleaming white pearl: a prime that is NOT on the shelf, because every shelf prime leaves one over. The shelf did not hold every prime! (Say that in one sentence, with delight. Then set YOUR TEST, exactly once: "Now, my test. Tell me in your own words: why can the primes never run out?" Her screen offers three answers and she may type her own. Judge her answer as in the prompt: if she has the idea, multiply the list, add one, none of them divides it, so some prime is missing, call advance. If not, say kindly what is wrong in one sentence and ask her to try again.)`, { urgent: true })
}

export function turnKey() {
  if (!state.started || state.beat !== 'escape' || state.done.escape) return
  markDone('escape')
  sfx('win')
  stage('The player turned the black iron cross in the far door and stepped through, back out into the real, sunlit courtyard. Behind her the door folds in on itself and becomes a key: a black iron cross with a gold medallion, engraved Q.E.D. and There are infinitely many prime numbers. (Say Q.E.D. and tell her the key is hers: proofs like this unlock the rest of the castle.)', { urgent: true })
  set({ flashAt: Date.now(), flash: 'sun' })
  setTimeout(() => goTo('done'), 1000)
}

let lastPoke = 0
export function poke() {
  if (!state.started || Date.now() - lastPoke < 8000) return
  lastPoke = Date.now()
  stage('The player poked Euclid on the arm to get his attention.', { droppable: true })
}

// ── Euclid's tools ───────────────────────────────────────────────────────

function goTo(beat) {
  set({ beat, beatAt: Date.now(), highlight: null })
  if (beat === 'line') layOutLine()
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
  if (next === 'line') {
    return 'Step opened: the first hundred numbers are now laying themselves out in the air, primes glowing. Say one short line while they appear, then wait: you will be told when they are all out.'
  }
  if (next === 'trial') {
    return 'Step opened: three prime gems, 2, 3 and 5, now hang over the table. Tell her, in two short sentences: suppose someone claims these are ALL the primes there are; let us test that claim. Ask her to tap them to spin them together.'
  }
  if (next === 'door') {
    return 'You have conjured a door: it is rising out of the flagstones now, its plaque reading SUPPOSE THERE ARE ONLY FINITELY MANY PRIMES. Tell her: now the same trick, with EVERY prime. Behind this door the primes DO run out, and we will watch that pretending break. Then she opens it.'
  }
  if (next === 'escape') {
    sfx('win')
    return 'She PASSED your test! Say so in a few words. Contradiction reached! The pretend room is juddering and shaking apart, primes rolling off the shelf. Tell her: the supposition was impossible. Hand her the black iron cross (it is now in her hand) and urge her to get out through the far door.'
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
  if (beat === 'trial' && !state.done.trial) {
    if (state.trial.phase === 'list') return trialTap(2)
    if (state.trial.phase === 'spun') return trialOne()
    return trialTap(TRIAL_PRIMES.find(p => !state.trial.groups.includes(p)))
  }
  if (beat === 'door') return openDoor()
  if (!state.done[beat]) {
    if (beat === 'shelf') { markDone('shelf'); set({ spin: 1 }); return flowOn('shelf', 0) }
    if (beat === 'one') return pressOne()
    if (beat === 'pearl') return strike()
    if (beat === 'escape') return turnKey()
    return
  }
  advance('dev skip')
}
