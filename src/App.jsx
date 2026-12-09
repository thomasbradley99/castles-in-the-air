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
    <div className="title">
      <p className="kicker">Castles in the Air · Chapter 1</p>
      <h1>The Noble Art of Proof</h1>
      <p className="lede">
        You asked whether the primes ever run out.
        <br />
        An old man in a grey robe said: <em>No</em>. And now he is going to show you why.
      </p>
      <button className="big" disabled={busy} onClick={() => begin(true)}>
        Follow Euclid
      </button>
      <button className="quiet" disabled={busy} onClick={() => begin(false)}>
        No microphone? Type to him instead
      </button>
      <p className="hint">Talk to him out loud. Ask him anything, whenever you like.</p>
    </div>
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
      <p className="soon">Chapter 2 · Beads and Bracelets · coming soon</p>
      <button onClick={() => setShow(false)}>Stay and talk to Euclid</button>
    </div>
  )
}
