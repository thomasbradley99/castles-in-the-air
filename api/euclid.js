// Euclid's brain. The browser owns the conversation (it has to: it runs his
// tools against the game), and posts it here for each step. This function
// adds the character and tool definitions and calls Claude, so the key never
// reaches the browser.

import Anthropic from '@anthropic-ai/sdk'
import { EUCLID, TOOLS } from '../server/euclid-prompt.js'

const MODEL = 'claude-opus-5-5'
const MAX_MESSAGES = 600
const MAX_BYTES = 900_000

const client = new Anthropic()

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' })

  const messages = req.body?.messages
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return res.status(400).json({ error: 'Bad conversation.' })
  }
  if (JSON.stringify(messages).length > MAX_BYTES) {
    return res.status(413).json({ error: 'The afternoon has run long. Start a new game.' })
  }
  if (!messages.every(m => m && (m.role === 'user' || m.role === 'assistant'))) {
    return res.status(400).json({ error: 'Bad roles.' })
  }

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      // A character in a live game: quick beats deep. Low effort keeps the
      // gap between your strike and his reaction short.
      output_config: { effort: 'low' },
      system: [{ type: 'text', text: EUCLID, cache_control: { type: 'ephemeral' } }],
      tools: TOOLS,
      messages,
      cache_control: { type: 'ephemeral' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    })
    return res.status(200).json({ content: response.content, stop_reason: response.stop_reason })
  } catch (err) {
    const status =
      err instanceof Anthropic.RateLimitError ? 429
      : err instanceof Anthropic.AuthenticationError ? 401
      : err instanceof Anthropic.APIError ? (err.status ?? 500)
      : 500
    console.error('[euclid]', status, err?.message)
    return res.status(status).json({ error: err?.message ?? 'Euclid is unreachable.' })
  }
}
