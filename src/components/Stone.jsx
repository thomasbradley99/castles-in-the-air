import { motion } from 'framer-motion'
import { fmt } from '../game/numbers.js'

// A number you can hold. Bigger numbers make bigger stones; marked stones
// (the wager, the challenge) glow so you always know what is at stake.

function seeded(id) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0
  return () => ((h = (h * 1103515245 + 12345) | 0) >>> 0) / 4294967296
}

function shape(id) {
  const rand = seeded(id)
  const r = [...Array(8)].map(() => 42 + rand() * 12)
  return `${r[0]}% ${r[1]}% ${r[2]}% ${r[3]}% / ${r[4]}% ${r[5]}% ${r[6]}% ${r[7]}%`
}

export default function Stone({ s, selected, flash, onClick, small }) {
  const digits = fmt(s.n).length
  const size = small ? 58 : Math.min(170, 86 + Math.log10(Number(s.n) + 1) * 16)
  const font = Math.max(13, Math.min(34, (size * 1.5) / Math.max(digits, 2)))
  const cls = ['stone', s.origin && `stone-${s.origin}`, s.forged && 'stone-forged', selected && 'selected', flash && `flash-${flash.kind}`]
    .filter(Boolean)
    .join(' ')

  return (
    <motion.button
      layout
      layoutId={s.id}
      initial={{ scale: 0.3, opacity: 0, y: -20 }}
      animate={
        flash?.kind === 'reject' || flash?.kind === 'hold'
          ? { scale: 1, opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }
          : { scale: 1, opacity: 1, y: 0, x: 0 }
      }
      exit={{ scale: 0.2, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 24 }}
      className={cls}
      style={{ width: size, height: size * 0.82, borderRadius: shape(s.id), fontSize: font }}
      onClick={onClick}
      title={`${fmt(s.n)} (${s.id})`}
    >
      <span>{fmt(s.n)}</span>
      {flash && <em className={`flash-tag tag-${flash.kind}`}>{flash.text}</em>}
    </motion.button>
  )
}
