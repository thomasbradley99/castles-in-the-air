// Mints a short-lived Anam session token for Euclid.
//
// Euclid is a saved persona in Anam (brain, voice, face and tools all live
// there; his prompt is versioned in persona/euclid-prompt.md). This function
// only exchanges the server's API key for a token the browser can use.

import { allow, clientIp } from './_store.js'

// Each session spends Anam minutes, so one visitor gets a few per hour.
const SESSIONS_PER_HOUR = 4

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' })

  const personaId = process.env.ANAM_PERSONA_ID
  if (!personaId) return res.status(500).json({ error: 'ANAM_PERSONA_ID is not set.' })

  // Local dev without an API key: a token minted ahead of time (one hour,
  // bound to Euclid's persona) stands in. Never set this in production.
  if (!process.env.ANAM_API_KEY) {
    if (process.env.ANAM_DEV_SESSION_TOKEN) {
      return res.status(200).json({ sessionToken: process.env.ANAM_DEV_SESSION_TOKEN })
    }
    return res.status(500).json({ error: 'ANAM_API_KEY is not set.' })
  }

  if (!(await allow('euclid', clientIp(req), SESSIONS_PER_HOUR, 3600))) {
    return res.status(429).json({ error: 'Euclid needs a rest. Come back within the hour.' })
  }

  try {
    const r = await fetch('https://api.anam.ai/v1/auth/session-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.ANAM_API_KEY}` },
      body: JSON.stringify({ expiresInSeconds: 300, maxSessions: 3, personaConfig: { personaId } }),
    })
    if (!r.ok) {
      console.error('[anam]', r.status, await r.text())
      return res.status(502).json({ error: `Anam refused: ${r.status}` })
    }
    const { sessionToken } = await r.json()
    return res.status(200).json({ sessionToken })
  } catch (err) {
    return res.status(502).json({ error: err?.message ?? 'Anam unreachable.' })
  }
}
