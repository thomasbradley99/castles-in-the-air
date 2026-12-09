// Mints a short-lived Anam session token for Euclid's face and voice.
// Anam only renders and speaks: his words come from /api/euclid, and the
// browser hands them over with talk(). That is what CUSTOMER_CLIENT_V1 means.

// Stand-ins until a proper Euclid avatar exists: an illustrated bearded man
// and a deep British voice. Override with ANAM_AVATAR_ID / ANAM_VOICE_ID.
const DEFAULT_AVATAR = '0e0af1a3-1475-4f9a-a232-7f1659d54509' // "Owen", illustrated
const DEFAULT_VOICE = 'b61cc47c-59fe-5956-a2cf-a3c51cb5a5eb' // "Daniel", GB

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' })
  if (!process.env.ANAM_API_KEY) return res.status(404).json({ error: 'Anam is not configured.' })

  try {
    const r = await fetch('https://api.anam.ai/v1/auth/session-token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.ANAM_API_KEY}`,
      },
      body: JSON.stringify({
        expiresInSeconds: 300,
        maxSessions: 3,
        personaConfig: {
          name: 'Euclid',
          avatarId: process.env.ANAM_AVATAR_ID || DEFAULT_AVATAR,
          voiceId: process.env.ANAM_VOICE_ID || DEFAULT_VOICE,
          llmId: 'CUSTOMER_CLIENT_V1',
          maxSessionLengthSeconds: 1200,
        },
      }),
    })
    if (!r.ok) {
      const detail = await r.text()
      console.error('[anam]', r.status, detail)
      return res.status(502).json({ error: `Anam refused: ${r.status}` })
    }
    const { sessionToken } = await r.json()
    return res.status(200).json({ sessionToken })
  } catch (err) {
    return res.status(502).json({ error: err?.message ?? 'Anam unreachable.' })
  }
}
