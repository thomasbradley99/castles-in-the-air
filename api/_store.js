// Tiny storage for reviews, likes and rate limits.
//
// Production: Upstash Redis over its REST API (add the Upstash/KV integration
// in Vercel; it sets KV_REST_API_URL and KV_REST_API_TOKEN). Local dev: a JSON
// file in .data/, so the whole thing works with no account.

import fs from 'node:fs/promises'
import path from 'node:path'

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN
export const persistent = Boolean(URL_ && TOKEN)

async function redis(...command) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  })
  if (!r.ok) throw new Error(`Store ${r.status}`)
  return (await r.json()).result
}

// ── local file fallback (dev only) ─────────────────────────────────────────
const FILE = path.join(process.cwd(), '.data', 'store.json')
let mem = null
async function load() {
  if (mem) return mem
  try { mem = JSON.parse(await fs.readFile(FILE, 'utf8')) } catch { mem = { lists: {}, counters: {}, keys: {} } }
  return mem
}
async function save() {
  await fs.mkdir(path.dirname(FILE), { recursive: true })
  await fs.writeFile(FILE, JSON.stringify(mem, null, 2))
}

export async function pushItem(list, item, max = 1000) {
  const s = JSON.stringify(item)
  if (persistent) { await redis('LPUSH', list, s); await redis('LTRIM', list, 0, max - 1); return }
  const m = await load()
  ;(m.lists[list] ||= []).unshift(s)
  m.lists[list] = m.lists[list].slice(0, max)
  await save()
}

export async function listItems(list, count = 100) {
  const raw = persistent ? await redis('LRANGE', list, 0, count - 1) : ((await load()).lists[list] || []).slice(0, count)
  return raw.map(s => { try { return JSON.parse(s) } catch { return null } }).filter(Boolean)
}

export async function removeItem(list, id) {
  const items = await listItems(list, 1000)
  const hit = items.find(i => i.id === id)
  if (!hit) return false
  if (persistent) await redis('LREM', list, 1, JSON.stringify(hit))
  else { const m = await load(); m.lists[list] = m.lists[list].filter(s => JSON.parse(s).id !== id); await save() }
  return true
}

export async function incr(key) {
  if (persistent) return redis('INCR', key)
  const m = await load()
  m.counters[key] = (m.counters[key] || 0) + 1
  await save()
  return m.counters[key]
}

export async function getCount(key) {
  if (persistent) return Number((await redis('GET', key)) || 0)
  return (await load()).counters[key] || 0
}

// True if this visitor may act now; counts the attempt. `limit` per `seconds`.
const windows = new Map()
export async function allow(bucket, ip, limit, seconds) {
  const key = `rl:${bucket}:${ip}`
  if (persistent) {
    const n = await redis('INCR', key)
    if (n === 1) await redis('EXPIRE', key, seconds)
    return n <= limit
  }
  const now = Date.now()
  const w = windows.get(key)
  if (!w || now > w.until) { windows.set(key, { n: 1, until: now + seconds * 1000 }); return true }
  w.n += 1
  return w.n <= limit
}

export const clientIp = req =>
  String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown'
