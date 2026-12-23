// The prompt editor: open the game with ?edit, enter the password, and change
// what Euclid knows and says. Saving goes live at once; every save is kept.
import { useState } from 'react'

const KEY = 'castles-editor-password'

export default function Editor() {
  const [pw, setPw] = useState(() => sessionStorage.getItem(KEY) || '')
  const [data, setData] = useState(null)
  const [draft, setDraft] = useState({ systemPrompt: '', initialMessage: '' })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function call(method, body) {
    setBusy(true)
    try {
      const r = await fetch('/api/prompt', {
        method,
        headers: { 'x-editor-password': pw, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || `Error ${r.status}`)
      return d
    } finally {
      setBusy(false)
    }
  }

  async function load() {
    try {
      const d = await call('GET')
      sessionStorage.setItem(KEY, pw)
      setData(d)
      setDraft({ systemPrompt: d.systemPrompt, initialMessage: d.initialMessage })
      setMsg('')
    } catch (e) { setMsg(e.message) }
  }

  async function save(next = draft, note = 'Saved. Euclid uses this from his next conversation.') {
    try {
      await call('PUT', next)
      await load()
      setMsg(note)
    } catch (e) { setMsg(e.message) }
  }

  if (!data) {
    return (
      <div className="editor login">
        <form onSubmit={e => { e.preventDefault(); load() }}>
          <h1>Euclid's prompt</h1>
          <p>Everything Euclid knows and how he behaves. Enter the editor password.</p>
          <input type="password" autoFocus value={pw} onChange={e => setPw(e.target.value)} placeholder="Password" />
          <button disabled={busy || !pw}>{busy ? 'Opening…' : 'Open'}</button>
          {msg && <p className="msg">{msg}</p>}
        </form>
      </div>
    )
  }

  const changed = draft.systemPrompt !== data.systemPrompt || draft.initialMessage !== data.initialMessage
  return (
    <div className="editor">
      <header>
        <h1>Euclid's prompt</h1>
        <span className="when">Live version saved {new Date(data.updatedAt).toLocaleString()}</span>
        <a href="/" target="_blank" rel="noopener">Play the game ↗</a>
      </header>
      <label>What he says first</label>
      <textarea className="first" value={draft.initialMessage} onChange={e => setDraft({ ...draft, initialMessage: e.target.value })} />
      <label>Everything else: who he is, how he teaches, each step of the game</label>
      <textarea className="main" value={draft.systemPrompt} onChange={e => setDraft({ ...draft, systemPrompt: e.target.value })} />
      <div className="bar">
        <button className="save" disabled={busy || !changed} onClick={() => save()}>{busy ? 'Saving…' : 'Save and make it live'}</button>
        {changed && <button disabled={busy} onClick={() => setDraft({ systemPrompt: data.systemPrompt, initialMessage: data.initialMessage })}>Discard my changes</button>}
        {data.history?.[0] && !changed && (
          <button disabled={busy} onClick={() => save(data.history[0], 'Undone: the previous version is live again.')}>
            Undo last save ({new Date(data.history[0].at).toLocaleString()})
          </button>
        )}
        <span className="msg">{msg}</span>
      </div>
      <p className="tip">Tip: open the game in another tab and talk to Euclid after each save. Every saved version is kept, so nothing is lost.</p>
    </div>
  )
}
