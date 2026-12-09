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
  const [ready, setReady] = useState(false)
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
      <section className="story">
        <p className="kicker">Based on <em>Castles in the Air</em>, a book by Professor John Longley</p>
        <IntroFrame onReady={() => setReady(true)} />
        <div className={`cta ${ready ? 'shown' : ''}`}>
          <button className="big" disabled={busy} onClick={() => begin(true)}>
            Meet Euclid
          </button>
          <div className="cta-row">
            <button className="quiet" disabled={busy} onClick={() => begin(false)}>
              No microphone? Type to him
            </button>
            <a className="quiet" href="#reviews">Leave a review ↓</a>
          </div>
          <p className="hint">About ten minutes · Talk to him out loud · Ask him anything</p>
        </div>
      </section>

      <section id="about" className="about">
        <h2>The book</h2>
        <p>
          <em>Castles in the Air</em> is a phenomenal book by Professor John Longley. It's a fairy tale about
          Emily, who explores an infinite castle and meets the great mathematicians in its rooms.
          One by one, they show her the state of mathematics: what has been proved, how, and why it
          is beautiful. This is a short, playable excerpt from its first chapter.
        </p>
        <h2>A new kind of game</h2>
        <p>
          Euclid is not a cutscene, and he is not a chatbot in a box. He is a live character. He
          hears you, answers you, points things out and changes the world around you as you go.
          We're experimenting with what this can be. If you'd like to see more of the castle,
          tell us below.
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

// ── Euclid's welcome ──────────────────────────────────────────────────────
// The painting in its gilded frame, and Euclid's words beneath it, line by line.
// If /euclid-intro.mp4 exists (rendered from his Anam persona), the painting
// comes alive and speaks them; otherwise the lines appear on their own.

const INTRO = [
  'Ah. There you are.',
  'Welcome to the castle. It goes on for ever: room after room, and in every one, a mathematician waiting to show you something beautiful.',
  'I am Euclid. I am the first you will meet.',
  'This castle is an experiment, a new kind of game: you do not read the story, you talk to it.',
  'So if you are curious, leave us a review below. It tells us whether to build the next room.',
  'Now. Shall we begin?',
]
const lineMs = line => 1400 + line.length * 55

function IntroFrame({ onReady }) {
  const [i, setI] = useState(0)
  const [video, setVideo] = useState(false)
  const [sound, setSound] = useState(false)
  const vid = useRef(null)
  useEffect(() => {
    fetch('/euclid-intro.mp4', { method: 'HEAD' })
      .then(r => setVideo(r.ok && (r.headers.get('content-type') || '').includes('video')))
      .catch(() => {})
  }, [])
  useEffect(() => {
    if (i >= 2) onReady()
    if (i >= INTRO.length - 1 || sound) return
    const t = setTimeout(() => setI(i + 1), lineMs(INTRO[i]))
    return () => clearTimeout(t)
  }, [i, sound])
  // With his voice on, the lines follow the video: each line gets its share of
  // the clip by length.
  function follow(e) {
    const v = e.currentTarget
    if (!sound || !v.duration) return
    const total = INTRO.reduce((n, l) => n + l.length, 0)
    let t = (v.currentTime / v.duration) * total, k = 0
    while (k < INTRO.length - 1 && t > INTRO[k].length) t -= INTRO[k++].length
    if (k !== i) setI(k)
  }
  function unmute() {
    const v = vid.current
    if (!v) return
    v.muted = false
    v.currentTime = 0
    v.play()
    setSound(true)
    setI(0)
  }
  return (
    <div className="intro">
      <div className="gilt big">
        {video ? (
          <video ref={vid} src="/euclid-intro.mp4" autoPlay muted playsInline poster="/euclid-ribera.jpg" onTimeUpdate={follow} />
        ) : (
          <img src="/euclid-ribera.jpg" alt="Euclid, painted by Jusepe de Ribera" />
        )}
        {video && !sound && <button className="sound" onClick={unmute}>🔊 Hear him</button>}
      </div>
      <p className="speaker">Euclid</p>
      <p className="intro-line" key={i}>{INTRO[i]}</p>
      <div className="intro-dots">
        {INTRO.map((_, k) => <span key={k} className={k <= i ? 'on' : ''} onClick={() => setI(k)} />)}
      </div>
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
