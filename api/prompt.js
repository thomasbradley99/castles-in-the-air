// The prompt editor's backend: read and change Euclid's live prompt on Anam.
//   GET                     → { systemPrompt, initialMessage, history: [...] }
//   PUT { systemPrompt, initialMessage } → saves it live, keeps the old one
// Every request needs the header x-editor-password: $EDITOR_PASSWORD.

import crypto from 'node:crypto'
import { allow, clientIp, listItems, pushItem } from './_store.js'

const HISTORY = 'prompt-history'
const anam = (path, init = {}) =>
  fetch(`https://api.anam.ai/v1/personas/${process.env.ANAM_PERSONA_ID}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.ANAM_API_KEY}`, 'Content-Type': 'application/json' },
  })

function passwordOk(given) {
  const want = process.env.EDITOR_PASSWORD
  if (!want || !given) return false
  const a = crypto.createHash('sha256').update(String(given)).digest()
  const b = crypto.createHash('sha256').update(want).digest()
  return crypto.timingSafeEqual(a, b)
}

async function current() {
  const r = await anam('')
  if (!r.ok) throw new Error(`Anam ${r.status}`)
  const p = await r.json()
  return { systemPrompt: p.brain?.systemPrompt ?? '', initialMessage: p.initialMessage ?? '', updatedAt: p.updatedAt }
}

export default async function handler(req, res) {
  res.setHeader?.('Cache-Control', 'no-store')
  if (!process.env.EDITOR_PASSWORD) return res.status(500).json({ error: 'The editor is not switched on (EDITOR_PASSWORD is not set).' })
  if (!(await allow('prompt', clientIp(req), 60, 3600))) return res.status(429).json({ error: 'Too many tries. Wait a while.' })
  if (!passwordOk(req.headers['x-editor-password'])) return res.status(401).json({ error: 'Wrong password.' })

  try {
    if (req.method === 'GET') {
      const history = (await listItems(HISTORY, 20)).map(h => ({ at: h.at, initialMessage: h.initialMessage, systemPrompt: h.systemPrompt }))
      return res.status(200).json({ ...(await current()), history })
    }
    if (req.method === 'PUT') {
      const { systemPrompt, initialMessage } = req.body || {}
      if (typeof systemPrompt !== 'string' || systemPrompt.trim().length < 200) {
        return res.status(400).json({ error: 'That prompt looks empty or cut short, so nothing was saved.' })
      }
      if (systemPrompt.length > 60000) return res.status(400).json({ error: 'That prompt is too long (over 60,000 characters).' })
      const before = await current()
      await pushItem(HISTORY, { ...before, at: new Date().toISOString() }, 50)
      const r = await anam('', {
        method: 'PUT',
        body: JSON.stringify({ systemPrompt, initialMessage: String(initialMessage ?? before.initialMessage).slice(0, 1000) }),
      })
      if (!r.ok) return res.status(502).json({ error: `Anam refused it (${r.status}).` })
      return res.status(200).json({ ok: true, ...(await current()) })
    }
    return res.status(405).json({ error: 'Use GET or PUT.' })
  } catch (e) {
    return res.status(500).json({ error: e.message })
  }
}
