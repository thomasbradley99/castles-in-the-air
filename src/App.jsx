import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import * as proof from './game/proof.js'
import { BEAT_INFO } from './game/proof.js'
import * as euclid from './euclid/anam.js'
import Room from './scene/Room.jsx'
import SkyCastle from './scene/SkyCastle.jsx'
import { track } from './lib/analytics.js'
import { LOOKS, lookLabel, nextLook, setLook, useLook } from './euclid/look.js'

const useProof = () => useSyncExternalStore(proof.subscribe, proof.getState)
const params = new URLSearchParams(location.search)
const DEV = params.has('dev')
// Where tips go (a Stripe Payment Link, Ko-fi or Buy Me a Coffee page). No
// link, no tip button.
const TIP_URL = import.meta.env.VITE_TIP_URL || ''

export default function App() {
  const s = useProof()
  return (
    <div className="stage">
      <Room />
      {!s.started ? <Title /> : <Hud s={s} />}
      {s.flashAt > 0 && <div className={`flash ${s.flash || ''}`} key={s.flashAt} />}
      <TipThanks />
    </div>
  )
}

// Stripe sends tippers back to ?tipped=1: thank them, count it, tidy the URL.
function TipThanks() {
  const [show, setShow] = useState(() => params.has('tipped'))
  useEffect(() => {
    if (!show) return
    track('tip_completed')
    params.delete('tipped')
    history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : '') + location.hash)
    const t = setTimeout(() => setShow(false), 9000)
    return () => clearTimeout(t)
  }, [show])
  if (!show) return null
  return (
    <div className="tip-thanks" role="status" onClick={() => setShow(false)}>
      Thank you for the tip! It goes straight into building the next room.
    </div>
  )
}

function Title() {
  const [busy, setBusy] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [data, setData] = useReviews()
  const [line, setLine] = useState(0)
  const [sound, setSound] = useState(false)
  const [waveAt, setWaveAt] = useState(0)
  const vid = useRef(null)
  async function begin(mic) {
    setBusy(true)
    vid.current?.pause()
    proof.start()
    try {
      await euclid.wake({ mic })
    } catch (err) {
      console.warn(err)
      track('euclid_failed', { stage: 'wake', mic, error: String(err?.message || err) })
    }
  }
  function listen() {
    const v = vid.current
    if (sound) {
      v.muted = true
      v.loop = true
      setSound(false)
      return
    }
    v.muted = false
    v.loop = false
    v.currentTime = 0
    v.play()
    setSound(true)
    setWaveAt(performance.now())
  }
  function tick(e) {
    const t = e.currentTarget.currentTime
    let k = 0
    while (k < CUES.length - 1 && t >= CUES[k + 1][0]) k++
    if (k !== line) setLine(k)
  }
  useEffect(() => {
    const close = e => e.key === 'Escape' && setDrawer(false)
    addEventListener('keydown', close)
    return () => removeEventListener('keydown', close)
  }, [])
  const n = data.reviews.length
  return (
    <div className="lp">
      <video
        id="intro-video"
        ref={vid}
        className="intro-src"
        src="/euclid-intro.mp4"
        autoPlay
        muted
        loop
        playsInline
        crossOrigin="anonymous"
        onTimeUpdate={tick}
        onEnded={() => {
          const v = vid.current
          v.muted = true
          v.loop = true
          v.play()
          setSound(false)
        }}
      />
      <SkyCastle videoId="intro-video" waveAt={waveAt} />
      <div className="lp-frame" />

      <header className="lp-head">
        <span className="tag">Castles in the Air</span>
        <h1 className="lp-title">The Noble Art of Proof</h1>
        <span className="sub">
          Based on the book by John Longley (University of Edinburgh) ·{' '}
          <a href="https://castlesbook.org" target="_blank" rel="noopener">castlesbook.org</a>
        </span>
        <p className="lp-premise">The great mathematicians live in this Castle, and each guards a door. Pass their test, and they let you through. First door: Euclid. About three minutes.</p>
      </header>

      <div className="lp-bottom">
        <p className="lp-cap" key={line}>
          <span className="who">Euclid</span>
          {CUES[line][1]}
        </p>
        <div className="ctas">
          <button className="cta-btn ghost" onClick={listen}>
            <span className="ico">{sound ? '■' : '▶'}</span>
            {sound ? 'Stop' : 'Listen to Euclid'}
          </button>
          <button className="cta-btn primary" disabled={busy} onClick={() => begin(true)}>
            Play the game <span className="ico">→</span>
          </button>
          <button className="cta-btn ghost" onClick={() => setDrawer(true)}>
            <span className="ico">★</span>
            Leave a review{n ? ` (${n})` : ''}
          </button>
          {TIP_URL && (
            <a className="cta-btn ghost" href={TIP_URL} target="_blank" rel="noopener"
              onClick={() => track('tip_clicked', { from: 'landing' })}>
              <span className="ico">☕</span>
              Tip the makers
            </a>
          )}
        </div>
        <button className="lp-link" disabled={busy} onClick={() => begin(false)}>
          No microphone? Play by typing instead
        </button>
        <p className="lp-disclaimer">
          Euclid is played by an AI. He can get things wrong, and what he says is
          not necessarily John Longley's view. For the real thing,{' '}
          <a href="https://castlesbook.org" target="_blank" rel="noopener">read the book</a>.
        </p>
      </div>

      <footer className="lp-foot">
        <LookPicker />
        <Roster />
        <span className="lp-foot-right">
          <LikeButton likes={data.likes} onLiked={k => setData(d => ({ ...d, likes: k }))} />
        </span>
      </footer>

      {drawer && (
        <div className="drawer-back" onClick={() => setDrawer(false)}>
          <aside className="drawer" onClick={e => e.stopPropagation()}>
            <button className="drawer-x" onClick={() => setDrawer(false)}>×</button>
            <Reviews data={data} setData={setData} />
          </aside>
        </div>
      )}
    </div>
  )
}

// Who lives in the Castle, in the order you meet them. Euclid is Chapter 1,
// Fermat Chapter 2; the rest are named in the book's preface.
const ROSTER = ['Euclid', 'Fermat', 'Cantor', 'Russell', 'Hilbert', 'Brouwer', 'Gödel', 'Turing']

function Roster({ won = false }) {
  return (
    <ol className="roster" aria-label="The mathematicians of the Castle">
      {ROSTER.map((n, i) => (
        <li key={n} className={i === 0 ? (won ? 'won' : 'now') : i === 1 && won ? 'next' : 'locked'}>
          <span className="seal">{i === 0 ? (won ? '✓' : '1') : '🔒'}</span>{n}
        </li>
      ))}
    </ol>
  )
}

// Always on screen in the game: who you are trying to convince, and of what.
function Quest({ beat }) {
  const won = beat === 'done'
  return (
    <div className="quest">
      <span className="q-door">Door 1 · Euclid's test</span>
      <span className="q-who">Why do the primes never run out?</span>
      <span className="q-goal">{won ? 'Passed. The Castle is open to you.' : 'Explain it to Euclid and he will let you through.'}</span>
    </div>
  )
}

// In the game: one button that cycles which Euclid you see.
function LookToggle() {
  const look = useLook()
  return (
    <button className="look-toggle" onClick={() => { nextLook(); track('euclid_look', { from: 'game' }) }}
      title="Change how Euclid looks">
      {lookLabel(look)} <span aria-hidden>⟳</span>
    </button>
  )
}

// Choose which Euclid you meet: carries into the game.
function LookPicker() {
  const look = useLook()
  return (
    <div className="look-pick" role="radiogroup" aria-label="Choose your Euclid">
      <span className="look-label">Your Euclid</span>
      {LOOKS.map(l => (
        <button
          key={l.id}
          role="radio"
          aria-checked={look === l.id}
          className={look === l.id ? 'on' : ''}
          onClick={() => { setLook(l.id); track('euclid_look', { look: l.id }) }}
        >
          {l.label}
        </button>
      ))}
    </div>
  )
}

// Euclid's welcome: a clip rendered from his Anam persona (face and voice),
// worn as his face on the landing. Cue times were measured from its pauses.
const CUES = [
  [0, 'Ah, there you are.'],
  [2.6, 'This is an experiment, a new kind of game.'],
  [6.4, "We are bringing John Longley's fairy tale, Castles in the Air, to life."],
  [10.7, 'You will explore an infinite mathematical castle, and in its first room, you meet me.'],
  [16.2, 'If you enjoy it, leave us a review.'],
  [18.45, 'Now, shall we begin?'],
]

// ── Likes and reviews ─────────────────────────────────────────────────────

const LIKED_KEY = 'castles-liked'

function useReviews() {
  const [data, setData] = useState({ likes: 0, reviews: [], loaded: false })
  useEffect(() => {
    fetch('/api/reviews')
      .then(r => r.json())
      .then(d => setData({ likes: d.likes ?? 0, reviews: d.reviews ?? [], loaded: true }))
      .catch(() => setData(d => ({ ...d, loaded: true })))
  }, [])
  return [data, setData]
}

function LikeButton({ likes, onLiked }) {
  const [liked, setLiked] = useState(() => localStorage.getItem(LIKED_KEY) === '1')
  async function like() {
    if (liked) return
    setLiked(true)
    localStorage.setItem(LIKED_KEY, '1')
    const r = await fetch('/api/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ like: true }) })
    const d = await r.json().catch(() => ({}))
    if (d.likes != null) onLiked(d.likes)
  }
  return (
    <button className={`like ${liked ? 'on' : ''}`} onClick={like} disabled={liked}>
      {liked ? '♥ Liked' : '♡ Like'} <span>{likes}</span>
    </button>
  )
}

function Stars({ value, onChange }) {
  return (
    <span className="stars">
      {[1, 2, 3, 4, 5].map(n => (
        <button type="button" key={n} className={n <= value ? 'on' : ''} onClick={() => onChange?.(n)} disabled={!onChange} aria-label={`${n} stars`}>
          ★
        </button>
      ))}
    </span>
  )
}

export function ReviewForm({ onPosted }) {
  const [rating, setRating] = useState(5)
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [website, setWebsite] = useState('')
  const [status, setStatus] = useState('')
  async function submit(e) {
    e.preventDefault()
    setStatus('sending')
    const r = await fetch('/api/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating, name, text, website }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) return setStatus(d.error || 'Something went wrong.')
    setStatus('thanks')
    setText('')
    if (d.review) onPosted?.(d.review)
  }
  if (status === 'thanks') return <p className="thanks">Thank you! Your review is on the front page.</p>
  return (
    <form className="review-form" onSubmit={submit}>
      <Stars value={rating} onChange={setRating} />
      <textarea value={text} onChange={e => setText(e.target.value)} placeholder="What did you think? What surprised you, what confused you?" maxLength={1000} rows={3} />
      <div className="row">
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name (optional)" maxLength={40} />
        <input className="hp" tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} placeholder="Website" />
        <button type="submit" disabled={status === 'sending' || text.trim().length < 3}>Post review</button>
      </div>
      {status && status !== 'sending' && <p className="err">{status}</p>}
    </form>
  )
}

function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return d < 30 ? `${d} d ago` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function Reviews({ data, setData }) {
  const { likes, reviews, loaded } = data
  const avg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0
  return (
    <section className="reviews" id="reviews">
      <div className="reviews-head">
        <h2>What players say</h2>
        <LikeButton likes={likes} onLiked={n => setData(d => ({ ...d, likes: n }))} />
      </div>
      {reviews.length > 0 && (
        <p className="summary">
          <Stars value={Math.round(avg)} /> {avg.toFixed(1)} from {reviews.length} review{reviews.length === 1 ? '' : 's'}
        </p>
      )}
      <ReviewForm onPosted={r => setData(d => ({ ...d, reviews: [r, ...d.reviews] }))} />
      {loaded && reviews.length === 0 && <p className="empty">No reviews yet. Meet Euclid, then be the first.</p>}
      <ul className="review-list">
        {reviews.map(r => (
          <li key={r.id}>
            <div className="meta">
              <Stars value={r.rating} /> <strong>{r.name}</strong> <span>{ago(r.at)}</span>
            </div>
            <p>{r.text}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Hud({ s }) {
  const [finale, setFinale] = useState(false)
  useEffect(() => {
    if (s.beat !== 'done') return setFinale(false)
    const t = setTimeout(() => setFinale(true), 10000)
    return () => clearTimeout(t)
  }, [s.beat])
  return (
    <>
      <Arrival />
      <EuclidWindow e={s.euclid} quiet={finale} />
      <Quest beat={s.beat} />
      <Steps s={s} />
      <ActionCard s={s} />
      {!finale && <TalkBar />}
      <LookToggle />
      {finale && <Finale onClose={() => setFinale(false)} />}
    </>
  )
}

// Subtitles show only the end of what he's saying: the last sentence or two.
function tail(text, max = 190) {
  if (text.length <= max) return text
  const cut = text.slice(-max)
  const m = cut.match(/[.!?…]["”’)]?\s+(?=\S)/)
  return m ? cut.slice(m.index + m[0].length) : '…' + cut.slice(cut.indexOf(' ') + 1)
}

// Anam still streams his voice through a video element; we only listen.
// The Euclid you see is the 3D one in the room.
function EuclidWindow({ e, quiet }) {
  return (
    <>
      <video id="euclid-video" className="voice-only" autoPlay playsInline />
      {e.status !== 'live' && (
        <div className="status">
          {e.status === 'waking' ? 'Euclid is coming…' : e.status === 'error' ? `Euclid could not come: ${e.line}` : e.status === 'closed' ? 'Euclid has gone.' : ''}
        </div>
      )}
      {!quiet && <div className="scrim" />}
      {!quiet && <div className="subs">
        {e.status === 'live' && e.line && <p className="said" key={e.line.slice(0, 24)}>{tail(e.line)}</p>}
        {e.you && <p className="you">you: {tail(e.you, 120)}</p>}
      </div>}
    </>
  )
}

// The opening card: where you are, and whose world this is.
function Arrival() {
  const [on, setOn] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setOn(false), 12000)
    return () => clearTimeout(t)
  }, [])
  if (!on) return null
  return (
    <div className="arrival" onClick={() => setOn(false)}>
      <span className="tag">Castles in the Air · by John Longley</span>
      <h2>Euclid's Test</h2>
      <p>Euclid guards the first door. To pass, explain to him why there are infinitely many primes. Don't know? He'll show you the trick first.</p>
      <ol className="acts-intro">{proof.ACTS.map((a, i) => <li key={a}><b>{i + 1}</b>{a}</li>)}</ol>
      <span className="go">Tap to begin · about 3 minutes</span>
    </div>
  )
}

// The three acts, always on screen: where you are on the way to the test.
function Steps({ s }) {
  const at = proof.actOf(s)
  return (
    <div className="steps">
      {proof.ACTS.map((a, i) => (
        <span key={a} className={i < at ? 'done' : i === at ? 'now' : ''}>
          <i>{i < at ? '✓' : i + 1}</i>{a}
        </span>
      ))}
    </div>
  )
}

function ActionCard({ s }) {
  const acted = s.done[s.beat]
  // Once she answers the first question, the card moves on to the next one.
  const you = s.euclid?.you || ''
  const seen = useRef({ beat: null, you: '' })
  if (seen.current.beat !== s.beat || !acted) seen.current = { beat: s.beat, you }
  const base = BEAT_INFO[s.beat]
  const info = base.then && acted && you !== seen.current.you ? base.then : base
  const exam = acted && info.test
  if (s.beat === 'done') return null
  const todo = s.beat === 'trial' ? TRIAL_TODO[s.trial.phase] : info.todo
  return (
    <div className={`action ${acted && info.question ? 'asking' : ''} ${exam ? 'exam' : ''}`}>
      {!acted ? (
        <>
          <p className="todo">{todo}</p>
          <ActionButton s={s} />
        </>
      ) : info.question ? (
        <>
          {exam && <p className="exam-tag">Euclid's test</p>}
          <p className="question" key={info.question}>{info.question}</p>
          {info.answers ? (
            <div className="answers">
              {(exam ? [info.answers[1], info.answers[0], info.answers[2]] : info.answers).map(a => <button key={a} onClick={() => euclid.say(a)}>{a}</button>)}
            </div>
          ) : <p className="hint">{euclid.micEnabled() ? 'answer him out loud, or type below' : 'type your answer below'}</p>}
        </>
      ) : null}
      {DEV && <button className="dev" onClick={proof.devSkip}>dev: skip ▸</button>}
    </div>
  )
}

// Hold to spin; or tap (or Enter/Space) and it spins all the way on its own,
// for anyone who can't press and hold.
function SpinButton({ s }) {
  const down = useRef(0)
  const latched = useRef(false)
  const release = () => {
    if (!down.current) return
    const tap = performance.now() - down.current < 350
    down.current = 0
    if (tap) latched.current = true
    else if (!latched.current) proof.holdShelf(false)
  }
  return (
    <button
      className="hold"
      onPointerDown={() => { down.current = performance.now(); proof.holdShelf(true) }}
      onPointerUp={release}
      onPointerLeave={release}
      onClick={e => { if (e.detail === 0) { latched.current = true; proof.holdShelf(true) } }}
      style={{ '--p': s.spin }}
    >
      {s.holding ? 'Spinning…' : 'Hold to spin'}
    </button>
  )
}

// You act on the picture itself. Only if you haven't found the thing after a
// while does a small fallback appear.
function Fallback({ at, onClick, label }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    setShow(false)
    const t = setTimeout(() => setShow(true), Math.max(0, 9000 - (Date.now() - at)))
    return () => clearTimeout(t)
  }, [at])
  if (!show) return null
  return <button className="fallback" onClick={onClick}>Can't find it? {label} here</button>
}

const TRIAL_TODO = {
  list: 'Suppose 2, 3 and 5 were all the primes. Tap them to spin them together.',
  spun: 'Tap your little black 1 to add it.',
  plus: 'Share the 31 out evenly: tap 2, then 3, then 5.',
}

function ActionButton({ s }) {
  switch (s.beat) {
    case 'trial': {
      const t = s.trial
      if (t.phase === 'list') return <Fallback at={s.beatAt} onClick={() => proof.trialTap(2)} label="Spin them" />
      if (t.phase === 'spun') return <Fallback at={t.at} onClick={proof.trialOne} label="Add the 1" />
      const left = proof.TRIAL_PRIMES.filter(p => !t.groups.includes(p))
      return <Fallback at={t.at} onClick={() => proof.trialTap(left[0])} label={`Share by ${left[0]}`} />
    }
    case 'door':
      return <Fallback at={s.beatAt} onClick={proof.openDoor} label="Open the door" />
    case 'shelf':
      return <SpinButton s={s} />
    case 'one':
      return <Fallback at={s.beatAt} onClick={proof.pressOne} label="Press the 1 on" />
    case 'pearl':
      return <Fallback at={s.beatAt} onClick={proof.strike} label="Strike it" />
    case 'escape':
      return <Fallback at={s.beatAt} onClick={proof.turnKey} label="Turn the iron cross" />
    default:
      return null
  }
}

function TalkBar() {
  const [mic, setMic] = useState(euclid.micIsOn)
  const [talking, setTalking] = useState(false)
  const input = useRef(null)
  useEffect(() => euclid.onMic(() => { setMic(euclid.micIsOn()); setTalking(euclid.isTalking()) }), [])
  useEffect(() => {
    const typing = e => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
    const down = e => {
      if (e.key === 'Enter' && document.activeElement !== input.current) input.current?.focus()
      // Hold Space to talk (unless you're typing).
      if (e.code === 'Space' && euclid.PUSH_TO_TALK && !typing(e)) {
        e.preventDefault()
        if (!e.repeat) euclid.pushToTalk(true)
      }
    }
    const up = e => {
      if (e.code === 'Space' && euclid.PUSH_TO_TALK && !typing(e)) {
        e.preventDefault()
        euclid.pushToTalk(false)
      }
    }
    const blur = () => euclid.pushToTalk(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])
  const label = !euclid.micEnabled() ? 'Typing' : talking ? 'Listening…' : euclid.PUSH_TO_TALK ? (mic ? 'Mic open' : 'Hold Space to talk') : mic ? 'Listening' : 'Muted'
  return (
    <form
      className="talk"
      onSubmit={e => {
        e.preventDefault()
        euclid.say(input.current.value)
        input.current.value = ''
        euclid.setTyping(false)
        input.current?.blur()
      }}
    >
      <button
        type="button"
        className={`mic ${mic ? 'on' : ''} ${talking ? 'talking' : ''}`}
        onClick={() => !talking && setMic(euclid.toggleMic())}
        title={euclid.PUSH_TO_TALK ? 'Hold Space to talk, or click to leave the mic open' : mic ? 'Mute your microphone' : 'Unmute'}
      >
        <i className="dot" />{label}
      </button>
      <input ref={input} defaultValue="" onInput={e => euclid.setTyping(!!e.target.value.trim())} onBlur={e => !e.target.value.trim() && euclid.setTyping(false)} placeholder="or type to Euclid…" />
      <button type="submit">Say</button>
    </form>
  )
}

function Finale({ onClose }) {
  return (
    <div className="finale">
      <h2>Q.E.D.</h2>
      <p>There are infinitely many prime numbers. You passed Euclid's test, and his key opens the Castle.</p>
      <Roster won />
      <p className="ask">This is an experiment in a new kind of entertainment. How was it?</p>
      <ReviewForm />
      {TIP_URL && (
        <p className="tip-ask">
          Want the next room built sooner?{' '}
          <a className="tip" href={TIP_URL} target="_blank" rel="noopener" onClick={() => track('tip_clicked', { from: 'finale' })}>☕ Tip the makers</a>
        </p>
      )}
      <p className="soon">Next door: Fermat · Chapter 2 · Beads and Bracelets · coming soon</p>
      <button className="stay" onClick={onClose}>Stay and talk to Euclid</button>
    </div>
  )
}
