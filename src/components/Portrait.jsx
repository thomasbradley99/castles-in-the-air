import { useEffect, useState } from 'react'

// Euclid, drawn. Stands in until his Anam face is awake, and again whenever
// it sleeps. The brows carry his mood; the mouth moves while he speaks.

const BROWS = {
  amused: ['M70 98 Q86 90 100 96', 'M140 96 Q154 90 170 98'],
  sly: ['M70 94 Q86 92 100 100', 'M140 92 Q154 86 170 92'],
  impressed: ['M70 90 Q86 80 100 88', 'M140 88 Q154 80 170 90'],
  stern: ['M70 92 Q86 98 102 102', 'M138 102 Q154 98 170 92'],
  delighted: ['M70 92 Q86 82 100 90', 'M140 90 Q154 82 170 92'],
  thinking: ['M70 96 Q86 94 100 96', 'M140 90 Q154 84 170 90'],
  triumphant: ['M70 90 Q86 84 100 94', 'M140 94 Q154 84 170 90'],
}

export default function Portrait({ mood = 'amused', speaking, thinking }) {
  const [open, setOpen] = useState(0)
  useEffect(() => {
    if (!speaking) { setOpen(0); return }
    const t = setInterval(() => setOpen(Math.random()), 110)
    return () => clearInterval(t)
  }, [speaking])

  const [l, r] = BROWS[mood] ?? BROWS.amused
  const smile = mood === 'stern' ? 'M100 158 Q120 154 140 158' : mood === 'thinking' ? 'M102 158 Q120 158 138 156' : 'M98 154 Q120 166 142 154'
  const mouthH = 2 + open * 12

  return (
    <svg viewBox="0 0 240 300" className="portrait-svg" aria-label={`Euclid, ${mood}`}>
      <defs>
        <radialGradient id="skin" cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#e2b48a" />
          <stop offset="100%" stopColor="#b9825a" />
        </radialGradient>
        <linearGradient id="robe" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#efe6d2" />
          <stop offset="100%" stopColor="#bfae8c" />
        </linearGradient>
      </defs>
      {/* robe */}
      <path d="M20 300 Q30 220 90 205 L150 205 Q210 220 220 300 Z" fill="url(#robe)" />
      <path d="M90 205 Q120 260 150 205" fill="none" stroke="#a8946d" strokeWidth="3" />
      <path d="M150 205 Q190 240 175 300" fill="none" stroke="#9b2c2c" strokeWidth="10" opacity="0.8" />
      {/* head */}
      <ellipse cx="120" cy="115" rx="62" ry="74" fill="url(#skin)" />
      <ellipse cx="57" cy="118" rx="8" ry="14" fill="#c99670" />
      <ellipse cx="183" cy="118" rx="8" ry="14" fill="#c99670" />
      {/* hair & laurel */}
      <path d="M58 100 Q55 50 120 42 Q185 50 182 100 Q170 70 120 66 Q70 70 58 100 Z" fill="#d9d4cb" />
      {[...Array(7)].map((_, i) => (
        <ellipse key={i} cx={72 + i * 16} cy={58 + Math.abs(3 - i) * 4} rx="8" ry="4"
          transform={`rotate(${-35 + i * 12} ${72 + i * 16} ${58 + Math.abs(3 - i) * 4})`} fill="#6f8f3f" />
      ))}
      {/* brows */}
      <path d={l} stroke="#efece6" strokeWidth="6" strokeLinecap="round" fill="none" style={{ transition: 'd .25s' }} />
      <path d={r} stroke="#efece6" strokeWidth="6" strokeLinecap="round" fill="none" style={{ transition: 'd .25s' }} />
      {/* eyes */}
      <g className={thinking ? 'eyes-thinking' : ''}>
        <ellipse cx="86" cy="112" rx="7" ry={mood === 'sly' ? 3 : 5} fill="#2b1d12" />
        <ellipse cx="154" cy="112" rx="7" ry={mood === 'sly' ? 3 : 5} fill="#2b1d12" />
      </g>
      {/* nose */}
      <path d="M120 112 Q114 138 108 142 Q120 148 132 142" fill="none" stroke="#9c6a47" strokeWidth="3" />
      {/* beard */}
      <path d="M62 128 Q64 200 120 236 Q176 200 178 128 Q170 170 140 168 Q120 176 100 168 Q70 170 62 128 Z" fill="#e8e4dc" />
      <path d="M96 150 Q120 140 144 150" stroke="#e8e4dc" strokeWidth="9" fill="none" strokeLinecap="round" />
      {/* mouth */}
      {speaking ? (
        <ellipse cx="120" cy="160" rx="13" ry={mouthH / 2} fill="#4a2618" />
      ) : (
        <path d={smile} stroke="#6b3a24" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      )}
    </svg>
  )
}
