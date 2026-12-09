import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import * as game from './game/store.js'
import { CHAPTERS } from './game/store.js'
import { fmt, parseWhole } from './game/numbers.js'
import * as brain from './euclid/brain.js'
import { canListen, listen, setMuted, sleepFace, wakeFace } from './euclid/voice.js'
import Portrait from './components/Portrait.jsx'
import Stone from './components/Stone.jsx'

const useGame = () => useSyncExternalStore(game.subscribe, game.getState)

export default function App() {
  const s = useGame()
  if (!s.started) return <Title />
  return (
    <div className="courtyard">
      <EuclidPanel s={s} />
      <main className="play">
        <ChapterCard chapter={s.chapter} />
        {s.bag.length > 0 && <EuclidsBag s={s} />}
        <Table s={s} />
        <Pouch s={s} />
        <Feed feed={s.feed} />
      </main>
      <TalkBar chapter={s.chapter} />
      {s.chapter === 5 && <Ending seal={s.seal} />}
    </div>
  )
}

function Title() {
  return (
    <div className="title">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1 }}>
        <p className="kicker">Castles in the Air · Chapter One</p>
        <h1>A Wager with Euclid</h1>
        <p className="lede">
          An old man in a courtyard claims the primes never run out.
          <br />
          He will bet you the seal of Alexandria that you can’t prove him wrong.
        </p>
        <button
          className="big"
          onClick={() => {
            game.start()
            brain.begin()
          }}
        >
          Enter the courtyard
        </button>
        <p className="hint">Sound on. Talk to him: type, or hold the mic.</p>
      </motion.div>
    </div>
  )
}

function EuclidPanel({ s }) {
  const { line, mood, speaking, thinking, offline } = s.euclid
  const [face, setFace] = useState('off') // off | waking | live | failed
  const [muted, setMutedState] = useState(false)

  async function toggleFace() {
    if (face === 'live' || face === 'waking') {
      await sleepFace()
      setFace('off')
      return
    }
    setFace('waking')
    try {
      await wakeFace('anam-video', st => setFace(st === 'live' ? 'live' : 'off'))
    } catch (err) {
      console.warn(err)
      setFace('failed')
    }
  }

  return (
    <aside className="euclid">
      <div className={`frame ${speaking ? 'speaking' : ''}`}>
        <video id="anam-video" autoPlay playsInline className={face === 'live' ? 'live' : ''} />
        {face !== 'live' && <Portrait mood={mood} speaking={speaking} thinking={thinking} />}
        {thinking && <div className="thinking-dots"><i /><i /><i /></div>}
      </div>
      <div className="nameplate">
        Euclid <span>of Alexandria</span>
      </div>
      <AnimatePresence mode="wait">
        {line && (
          <motion.p
            key={line}
            className="speech"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            {line}
          </motion.p>
        )}
      </AnimatePresence>
      <div className="toggles">
        <button onClick={() => { setMuted(!muted); setMutedState(!muted) }}>{muted ? '🔇 Voice off' : '🔊 Voice on'}</button>
        <button onClick={toggleFace} title="Give Euclid a live face (Anam)">
          {face === 'live' ? 'Live face: on' : face === 'waking' ? 'Waking…' : face === 'failed' ? 'Live face failed' : 'Live face: off'}
        </button>
      </div>
      {offline && <p className="offline">Euclid’s mind is elsewhere. The stones still work.</p>}
    </aside>
  )
}

function ChapterCard({ chapter }) {
  const c = CHAPTERS[chapter]
  return (
    <motion.div key={chapter} className="chapter" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }}>
      <div className="pips">
        {[1, 2, 3, 4].map(i => (
          <span key={i} className={i < chapter ? 'done' : i === chapter ? 'now' : ''} />
        ))}
      </div>
      <h2>{chapter < 5 ? `${chapter}. ` : ''}{c.title}</h2>
      <p>{c.goal}</p>
    </motion.div>
  )
}

function EuclidsBag({ s }) {
  return (
    <div className="bag">
      <span className="label">Euclid’s bag, “every prime there is”:</span>
      <div className="row">
        {s.bag.map(n => (
          <span key={String(n)} className="chip">{fmt(n)}</span>
        ))}
      </div>
      {s.chapter === 3 && !s.challenge && (
        <button onClick={() => game.forge('euclid_bag', 'player')}>⚒ Forge his bag into one stone</button>
      )}
    </div>
  )
}

function Table({ s }) {
  const selected = s.table.find(x => x.id === s.selected)
  return (
    <section className="table-wrap">
      <div className="slab">
        <AnimatePresence>
          {s.table.map(x => (
            <Stone key={x.id} s={x} selected={x.id === s.selected} flash={s.flashes[x.id]} onClick={() => game.select(x.id)} />
          ))}
        </AnimatePresence>
        {!s.table.length && <p className="empty">The table is bare. Ask Euclid for stones.</p>}
      </div>
      <AnimatePresence>{selected && <Hammer key={selected.id} stone={selected} s={s} />}</AnimatePresence>
    </section>
  )
}

function Hammer({ stone, s }) {
  const [val, setVal] = useState('')
  const input = useRef(null)
  useEffect(() => input.current?.focus(), [])

  const strike = d => {
    const n = parseWhole(d)
    if (n === null) return
    game.strike(stone.id, n, 'player')
    setVal('')
  }

  // The primes worth trying on this stone, one tap each.
  const quick =
    s.chapter === 3 && s.bag.length ? s.bag
    : s.pouch.length ? s.pouch.map(p => p.n)
    : [2n, 3n, 5n, 7n]

  return (
    <motion.div className="hammer" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      <div className="hammer-head">
        Stone <b>{fmt(stone.n)}</b>
      </div>
      <form onSubmit={e => { e.preventDefault(); strike(val) }}>
        <input
          ref={input}
          inputMode="numeric"
          placeholder="strike with…"
          value={val}
          onChange={e => setVal(e.target.value)}
        />
        <button type="submit">⚒ Strike</button>
      </form>
      <div className="quick">
        {quick.map(n => (
          <button key={String(n)} onClick={() => strike(String(n))}>÷{fmt(n)}</button>
        ))}
      </div>
      <div className="hammer-actions">
        <button className="pocket" onClick={() => game.pocket(stone.id)}>Pocket it</button>
        {stone.forged && !stone.plusOne && (
          <button className="plus" onClick={() => game.addOne(stone.id, 'player')}>+1 pebble</button>
        )}
      </div>
    </motion.div>
  )
}

function Pouch({ s }) {
  const wagerOpen = s.chapter === 2 && !(s.wager && !s.wager.done)
  return (
    <section className="pouch">
      <span className="label">Your pouch {s.pouch.length ? '' : '(only primes fit)'}</span>
      <div className="row">
        <AnimatePresence>
          {s.pouch.map(p => (
            <Stone key={p.id} s={p} small onClick={() => s.chapter <= 2 && game.unpocket(p.id)} />
          ))}
        </AnimatePresence>
      </div>
      {wagerOpen && (
        <button className="wager" disabled={s.pouch.length < 2} onClick={game.declareWager}>
          🜚 Wager: “These are all the primes there are”
        </button>
      )}
    </section>
  )
}

function Feed({ feed }) {
  return (
    <ul className="feed">
      {feed.slice(-3).map((t, i) => (
        <li key={feed.length - 3 + i}>{t.replace(/\s*\(s\d+\)/g, '').replace(/ [\d,]+ is (not )?prime, [\d,]+ is (not )?prime\./, '')}</li>
      ))}
    </ul>
  )
}

function TalkBar({ chapter }) {
  const [text, setText] = useState('')
  const [hearing, setHearing] = useState(false)

  const send = t => {
    const v = t.trim()
    if (!v) return
    brain.playerSays(v)
    setText('')
  }

  async function mic() {
    if (hearing) return
    setHearing(true)
    try {
      const said = await listen({ onInterim: setText })
      send(said)
    } catch (err) {
      console.warn(err)
    } finally {
      setHearing(false)
    }
  }

  return (
    <form className={`talk ${chapter === 4 ? 'urgent' : ''}`} onSubmit={e => { e.preventDefault(); send(text) }}>
      {canListen && (
        <button type="button" className={`mic ${hearing ? 'on' : ''}`} onClick={mic} title="Speak to Euclid">
          {hearing ? '● listening' : '🎙'}
        </button>
      )}
      <input
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder={chapter === 4 ? 'Tell him why no bag of primes is ever complete…' : 'Say something to Euclid…'}
      />
      <button type="submit">Say</button>
    </form>
  )
}

function Ending({ seal }) {
  return (
    <motion.div className="ending" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 3 }}>
      <div className="seal">Α</div>
      <h2>The Seal of Alexandria</h2>
      {seal && <p className="why">“{seal}”</p>}
      <p>You proved what Euclid proved: however many primes you hold, there is always one more.</p>
      <p className="soon">Chapter Two: coming soon</p>
      <button onClick={() => location.reload()}>Play again</button>
    </motion.div>
  )
}
