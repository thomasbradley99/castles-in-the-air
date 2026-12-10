// Which Euclid the player has chosen: the original procedural figure, the
// sculpted model with the painted face in its hood, or the living painting.
// Remembered between visits; ?look=<id> overrides it.

import { useSyncExternalStore } from 'react'

export const LOOKS = [
  { id: 'original', label: 'Original' },
  { id: 'sculpted', label: 'Sculpted' },
  { id: 'painting', label: 'Painting' },
]
const KEY = 'castles.euclid-look'
const valid = id => LOOKS.some(l => l.id === id)

let look = (() => {
  const q = new URLSearchParams(location.search).get('look')
  if (valid(q)) return q
  try {
    const saved = localStorage.getItem(KEY)
    if (valid(saved)) return saved
  } catch {}
  return 'original'
})()
const subs = new Set()

export function setLook(id) {
  if (!valid(id) || id === look) return
  look = id
  try { localStorage.setItem(KEY, id) } catch {}
  subs.forEach(f => f())
}

export const useLook = () =>
  useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => look)

// Tap Euclid (or the in-game switch) to cycle through the looks.
export function nextLook() {
  const i = LOOKS.findIndex(l => l.id === look)
  setLook(LOOKS[(i + 1) % LOOKS.length].id)
}
export const lookLabel = id => LOOKS.find(l => l.id === id)?.label
