import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import * as proof from './game/proof.js'
import { BEAT_INFO } from './game/proof.js'
import * as euclid from './euclid/anam.js'
import Room from './scene/Room.jsx'

const useProof = () => useSyncExternalStore(proof.subscribe, proof.getState)
const params = new URLSearchParams(location.search)
const DEV = params.has('dev')

export default function App() {
  const s = useProof()
  return (
    <div className="stage">
      <Room />
      {!s.started ? <Title /> : <Hud s={s} />}
      {s.flashAt > 0 && <div className="flash" key={s.flashAt} />}
    </div>
  )
}

function Title() {
  const [busy, setBusy] = useState(false)
  async function begin(mic) {
    setBusy(true)
    proof.start()
    try {
      await euclid.wake({ mic })
    } catch (err) {
      console.warn(err)
    }
  }
  return (
    <div className="landing">
      <section className="hero">
        <p className="kicker">A playable excerpt from <em>Castles in the Air</em> by John Longley</p>
        <h1>The Noble Art of Proof</h1>
        <p className="lede">
          An infinite castle. The great mathematicians, waiting in its rooms.
          <br />
          And the first one you meet is Euclid.
        </p>
        <button className="big" disabled={busy} onClick={() => begin(true)}>
          Meet Euclid
        </button>
        <button className="quiet" disabled={busy} onClick={() => begin(false)}>
          No microphone? Type to him instead
        </button>
        <p className="hint">About ten minutes · Talk to him out loud · Ask him anything</p>
        <a className="more" href="#about">What is this? ↓</a>
      </section>

      <section id="about" className="about">
        <div className="about-grid">
          <figure className="portrait">
            <div className="gilt">
              <img src="/euclid-ribera.jpg" alt="Euclid, painted by Jusepe de Ribera" />
            </div>
            <figcaption>Euclid of Alexandria</figcaption>
          </figure>
          <div>
            <h2>The book</h2>
            <p>
              <em>Castles in the Air</em> is a phenomenal book by John Longley. It's a fairy tale
              about Emily, who explores an infinite castle and meets the great mathematicians in its
              rooms. One by one, they show her the state of mathematics: what has been proved, how,
              and why it is beautiful.
            </p>
            <h2>This excerpt</h2>
            <p>
              This is a short, playable excerpt from the first chapter. You step into Emily's shoes,
              and the first person you meet is Euclid: about 2,300 years old, a little grand, very
              kind, and about to show you why the prime numbers never run out.
            </p>
          </div>
        </div>
        <h2>A new kind of entertainment</h2>
        <p>
          Euclid is not a cutscene, and he is not a chatbot in a box. He is a live character. He
          hears you, answers you, points things out and changes the world around you as you go.
          You don't watch the proof: you walk through it with him, and you can argue with him
          whenever it doesn't make sense.
        </p>
        <p>
          We're experimenting with what this medium can be, and we're learning fast. If it delighted
          you, confused you or made you laugh, please leave a like and a review below. It genuinely
          helps us bring the rest of the castle to life.
        </p>
      </section>

      <Reviews />

      <footer className="credits">
        Based on <em>Castles in the Air</em> by John Longley. Euclid's face comes from Jusepe de
        Ribera's painting <em>Euclid</em> (c. 1630–35), J. Paul Getty Museum.
      </footer>
    </div>
  )
}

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

function Reviews() {
  const [data, setData] = useReviews()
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
  return (
    <>
      <EuclidWindow e={s.euclid} />
      <Steps beat={s.beat} />
      <ActionCard s={s} />
      <TalkBar />
      {s.beat === 'done' && <Finale />}
    </>
  )
}

// Anam still streams his voice through a video element; we only listen.
// The Euclid you see is the 3D one in the room.
function EuclidWindow({ e }) {
  return (
    <>
      <video id="euclid-video" className="voice-only" autoPlay playsInline />
      {e.status !== 'live' && (
        <div className="status">
          {e.status === 'waking' ? 'Euclid is coming…' : e.status === 'error' ? `Euclid could not come: ${e.line}` : e.status === 'closed' ? 'Euclid has gone.' : ''}
        </div>
      )}
      {e.you && <p className="you">You: {e.you}</p>}
    </>
  )
}

const STEP_ORDER = ['door', 'shelf', 'one', 'test', 'pearl', 'escape']

function Steps({ beat }) {
  const at = STEP_ORDER.indexOf(beat)
  return (
    <div className="steps">
      {STEP_ORDER.map((b, i) => (
        <span key={b} className={i < at || beat === 'done' ? 'done' : i === at ? 'now' : ''} />
      ))}
    </div>
  )
}

function ActionCard({ s }) {
  const info = BEAT_INFO[s.beat]
  const acted = s.done[s.beat]
  if (s.beat === 'done') return null
  return (
    <div className="action">
      {!acted ? (
        <>
          <p className="todo">{info.todo}</p>
          <ActionButton s={s} />
        </>
      ) : info.question ? (
        <>
          <p className="asks">Euclid asks</p>
          <p className="question">{info.question}</p>
          <p className="todo small">Answer him out loud, in your own words.</p>
        </>
      ) : null}
      {DEV && <button className="dev" onClick={proof.devSkip}>dev: skip ▸</button>}
    </div>
  )
}

function ActionButton({ s }) {
  switch (s.beat) {
    case 'door':
      return <button onClick={proof.openDoor}>🗝 Open the door</button>
    case 'shelf':
      return (
        <button
          className="hold"
          onPointerDown={() => proof.holdShelf(true)}
          onPointerUp={() => proof.holdShelf(false)}
          onPointerLeave={() => proof.holdShelf(false)}
          style={{ '--p': s.spin }}
        >
          {s.holding ? 'Spinning…' : 'Hold to spin them all together'}
        </button>
      )
    case 'one':
      return <button onClick={proof.pressOne}>● Press your little black 1 onto it</button>
    case 'test':
      return <p className="todo small">Tried: {s.tests.length ? s.tests.join(', ') : 'none yet'} (try at least three)</p>
    case 'pearl':
      return <button onClick={proof.strike}>🔨 Strike it</button>
    case 'escape':
      return <button className="key" onClick={proof.turnKey}>✝ Turn the iron cross</button>
    default:
      return null
  }
}

function TalkBar() {
  const [text, setText] = useState('')
  const [mic, setMic] = useState(euclid.micIsOn)
  const input = useRef(null)
  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Enter' && document.activeElement !== input.current) input.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <form
      className="talk"
      onSubmit={e => {
        e.preventDefault()
        euclid.say(text)
        setText('')
      }}
    >
      <button type="button" className={`mic ${mic ? 'on' : ''}`} onClick={() => setMic(euclid.toggleMic())} title={mic ? 'Mute your microphone' : 'Unmute'}>
        {mic ? '🎙 Listening' : '🎙 Muted'}
      </button>
      <input ref={input} value={text} onChange={e => setText(e.target.value)} placeholder="…or type to Euclid" />
      <button type="submit">Say</button>
    </form>
  )
}

function Finale() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 14000)
    return () => clearTimeout(t)
  }, [])
  if (!show) return null
  return (
    <div className="finale">
      <h2>Q.E.D.</h2>
      <p>There are infinitely many prime numbers. You proved it.</p>
      <p className="ask">This is an experiment in a new kind of entertainment. How was it?</p>
      <ReviewForm />
      <p className="soon">Chapter 2 · Beads and Bracelets · coming soon</p>
      <button className="stay" onClick={() => setShow(false)}>Stay and talk to Euclid</button>
    </div>
  )
}
