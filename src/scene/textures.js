// Small textures painted on a canvas at load, so the rooms have stone and
// wood without downloading anything.

import * as THREE from 'three'

const cache = new Map()
function paint(key, w, h, draw, repeat = [1, 1]) {
  if (cache.has(key)) return cache.get(key)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(...repeat)
  t.anisotropy = 4
  cache.set(key, t)
  return t
}

// Deterministic noise so the stones are the same every visit.
function rng(seed) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

// Ashlar blocks: courses of rectangular stones with thin mortar.
export function stoneTexture(base = [34, 40, 74], repeat = [3, 3], key = 'stone') {
  return paint(`${key}${base}${repeat}`, 512, 512, (g, w, h) => {
    const r = rng(7)
    g.fillStyle = `rgb(${base.map(v => v * 0.55).join(',')})`
    g.fillRect(0, 0, w, h)
    const rows = 8
    const rh = h / rows
    for (let y = 0; y < rows; y++) {
      let x = y % 2 ? -rh * 0.9 : 0
      while (x < w) {
        const bw = rh * (1.4 + r() * 1.2)
        const k = 0.82 + r() * 0.3
        g.fillStyle = `rgb(${base.map(v => Math.round(v * k)).join(',')})`
        g.fillRect(x + 3, y * rh + 3, bw - 6, rh - 6)
        // a little mottling
        for (let n = 0; n < 14; n++) {
          g.fillStyle = `rgba(255,255,255,${r() * 0.035})`
          g.beginPath()
          g.arc(x + r() * bw, y * rh + r() * rh, 2 + r() * 10, 0, Math.PI * 2)
          g.fill()
        }
        x += bw
      }
    }
  }, repeat)
}

// Square floor tiles with a thin gold line between them.
export function tileTexture(a = [28, 32, 58], b = [36, 41, 72], repeat = [6, 4]) {
  return paint(`tile${a}${b}${repeat}`, 256, 256, (g, w, h) => {
    const n = 2
    const s = w / n
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        g.fillStyle = `rgb(${((i + j) % 2 ? a : b).join(',')})`
        g.fillRect(i * s, j * s, s, s)
      }
    g.strokeStyle = 'rgba(201,162,74,.55)'
    g.lineWidth = 2
    for (let i = 0; i <= n; i++) {
      g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke()
      g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke()
    }
  }, repeat)
}

// Dark oak planks.
export function woodTexture() {
  return paint('wood', 256, 512, (g, w, h) => {
    const r = rng(3)
    const planks = 4
    const pw = w / planks
    for (let p = 0; p < planks; p++) {
      const k = 0.85 + r() * 0.25
      g.fillStyle = `rgb(${[64, 38, 20].map(v => Math.round(v * k)).join(',')})`
      g.fillRect(p * pw, 0, pw, h)
      for (let n = 0; n < 40; n++) {
        g.strokeStyle = `rgba(20,10,4,${0.08 + r() * 0.12})`
        g.lineWidth = 1 + r() * 1.5
        const x = p * pw + r() * pw
        g.beginPath()
        g.moveTo(x, 0)
        g.bezierCurveTo(x + (r() - 0.5) * 8, h * 0.3, x + (r() - 0.5) * 8, h * 0.7, x + (r() - 0.5) * 6, h)
        g.stroke()
      }
      g.fillStyle = 'rgba(0,0,0,.45)'
      g.fillRect(p * pw, 0, 2, h)
    }
  })
}

// Pale veined marble.
export function marbleTexture(repeat = [3, 3]) {
  return paint(`marble${repeat}`, 512, 512, (g, w, h) => {
    const r = rng(11)
    g.fillStyle = '#efe6d4'
    g.fillRect(0, 0, w, h)
    for (let n = 0; n < 26; n++) {
      g.strokeStyle = `rgba(150,130,100,${0.05 + r() * 0.12})`
      g.lineWidth = 0.5 + r() * 2
      g.beginPath()
      let x = r() * w
      let y = 0
      g.moveTo(x, y)
      while (y < h) {
        x += (r() - 0.5) * 40
        y += 10 + r() * 30
        g.lineTo(x, y)
      }
      g.stroke()
    }
  }, repeat)
}

// A radial glow, white in the middle fading to nothing.
export function haloTexture() {
  return paint('halo', 256, 256, (g, w, h) => {
    // alphaMap reads brightness, so paint white fading to black
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    grad.addColorStop(0, '#fff')
    grad.addColorStop(0.3, '#8c8c8c')
    grad.addColorStop(1, '#000')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
  })
}
