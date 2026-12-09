// Reviews and likes for the front page.
//   GET                          → { likes, reviews: [...] }
//   POST { like: true }          → { likes }
//   POST { name, rating, text }  → { review }
//   DELETE ?id=…  (header x-admin-token: $ADMIN_TOKEN) → remove a review

import { allow, clientIp, getCount, incr, listItems, pushItem, removeItem } from './_store.js'

const LIST = 'reviews'
const LIKES = 'likes'
const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const [likes, reviews] = await Promise.all([getCount(LIKES), listItems(LIST, 100)])
      res.setHeader?.('Cache-Control', 'no-store')
      return res.status(200).json({ likes, reviews })
    }

    if (req.method === 'POST') {
      const ip = clientIp(req)
      const b = req.body || {}
      if (b.website) return res.status(200).json({ ok: true }) // honeypot: bots fill every field

      if (b.like) {
        if (!(await allow('like', ip, 3, 86400))) return res.status(200).json({ likes: await getCount(LIKES) })
        return res.status(200).json({ likes: await incr(LIKES) })
      }

      const text = clean(b.text, 1000)
      const name = clean(b.name, 40) || 'Anonymous'
      const rating = Math.max(1, Math.min(5, Math.round(Number(b.rating) || 5)))
      if (text.length < 3) return res.status(400).json({ error: 'Write a few words first.' })
      const same = t => t.toLowerCase().replace(/[^a-z0-9]/g, '')
      const dup = (await listItems(LIST, 50)).find(r => same(r.text) === same(text))
      if (dup) return res.status(200).json({ review: dup }) // a double post: keep the first
      if (!(await allow('review', ip, 3, 3600))) return res.status(429).json({ error: 'Thanks! You have posted a few already; try again later.' })
      const review = { id: crypto.randomUUID(), name, rating, text, at: new Date().toISOString() }
      await pushItem(LIST, review)
      return res.status(200).json({ review })
    }

    if (req.method === 'DELETE') {
      const admin = process.env.ADMIN_TOKEN
      if (!admin || req.headers['x-admin-token'] !== admin) return res.status(403).json({ error: 'No.' })
      const id = new URL(req.url, 'http://x').searchParams.get('id')
      return res.status(200).json({ removed: await removeItem(LIST, id) })
    }

    return res.status(405).json({ error: 'Method not allowed.' })
  } catch (err) {
    console.error('[reviews]', err)
    return res.status(500).json({ error: 'Reviews are unavailable right now.' })
  }
}
