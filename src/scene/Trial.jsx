// The warm-up, in the real courtyard: "suppose 2, 3 and 5 are all the primes".
// Spin them into 30 gold beads, press on the black 1, then share the 31 beads
// out by 2, by 3, by 5. The beads snap into neat groups and the black one is
// always left over on its own: that bead is the whole proof.

import { useMemo, useRef, useSyncExternalStore } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard, Text } from '@react-three/drei'
import * as THREE from 'three'
import fontUrl from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-700-normal.woff?url'
import * as proof from '../game/proof.js'
import { SHELF_PRIMES, TRIAL_PRIMES } from '../game/proof.js'
import { GEM_Y, GEM_Z } from './places.js'
import { Burst, GOLD, INK, Jewel, primeColor } from './Gems.jsx'
import { GemTable, softEdge } from './Courtyard.jsx'

const useProof = () => useSyncExternalStore(proof.subscribe, proof.getState)
const clamp01 = t => Math.min(1, Math.max(0, t))
const ease = t => t * t * (3 - 2 * t)

const CX = 0.41 // the middle of the table
const BEAD = 0.075
const COL = 0.25
const ROW = 0.19
const BASE_Y = GEM_Y - 0.05
const Z = GEM_Z
const SPIN_T = 1.3 // seconds the three primes whirl before the beads appear
const ONE_HOME = new THREE.Vector3(-1.35, GEM_Y + 0.05, Z + 0.05)
const jewelPos = k => new THREE.Vector3(CX - 0.75 + k * 0.75, 2.05, Z - 0.1)
const colour = p => primeColor(SHELF_PRIMES.indexOf(p))

// Where each of the 30 beads (and the black one, index 30) sits.
function layout(phase, group) {
  const out = []
  if (!group) {
    // a loose heap: 3 rows of 10, a little jumbled
    const rnd = i => Math.sin(i * 91.7) * 0.5
    for (let i = 0; i < 30; i++) {
      const r = Math.floor(i / 10), c = i % 10
      out.push(new THREE.Vector3(CX - 1.15 + c * 0.24 + r * 0.08 + rnd(i) * 0.06, BASE_Y + r * 0.16 + rnd(i + 7) * 0.03, Z + rnd(i + 3) * 0.08))
    }
    out.push(phase === 'spun' ? ONE_HOME.clone() : new THREE.Vector3(CX + 1.35, BASE_Y + 0.05, Z))
    return out
  }
  const cols = 30 / group
  const width = cols * COL + 0.25
  const x0 = CX - width / 2
  for (let i = 0; i < 30; i++) {
    const c = Math.floor(i / group), r = i % group
    out.push(new THREE.Vector3(x0 + c * COL, BASE_Y + r * ROW, Z))
  }
  out.push(new THREE.Vector3(x0 + cols * COL + 0.25, BASE_Y, Z))
  return out
}

export default function Trial() {
  const s = useProof()
  const t = s.trial
  const group = t.phase === 'plus' && t.groups.length ? t.groups[t.groups.length - 1] : null
  const targets = useMemo(() => layout(t.phase, group), [t.phase, group])
  const cols = group ? 30 / group : 0
  const left = targets[30]
  const caption =
    t.phase === 'list' ? 'Suppose 2, 3 and 5 are ALL the primes'
    : t.phase === 'spun' ? '2 × 3 × 5 = 30'
    : !group ? '30 + 1 = 31'
    : `${cols} groups of ${group}, and 1 left over`
  return (
    <group>
      <GemTable />
      {/* dark velvet behind the beads, so the gold reads against the pebbles */}
      <mesh position={[CX + 0.1, BASE_Y + 0.42, Z - 0.22]}>
        <planeGeometry args={[5.2, 1.75]} />
        <meshBasicMaterial map={softEdge()} transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <Beads targets={targets} phase={t.phase} at={t.at} />
      {TRIAL_PRIMES.map((p, k) => <PrimeGem key={p} p={p} k={k} t={t} />)}
      <BlackOne t={t} />
      {group && <GroupPlates key={group} group={group} />}
      {group && <Leftover key={`l${group}`} at={left} />}
      <Billboard position={[CX, 2.55, Z - 0.1]}>
        <Text key={caption} font={fontUrl} fontSize={0.2} color={GOLD} outlineWidth={0.006} outlineColor={INK} textAlign="center" maxWidth={4}>
          {caption}
        </Text>
      </Billboard>
    </group>
  )
}

const beadGeo = new THREE.SphereGeometry(BEAD, 20, 14)
const goldMat = new THREE.MeshStandardMaterial({ color: '#ffcf6a', emissive: '#a86a10', emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.25 })
const blackMat = new THREE.MeshStandardMaterial({ color: '#15121c', emissive: '#3a2a6a', emissiveIntensity: 0.5, metalness: 0.3, roughness: 0.2 })

function Beads({ targets, phase, at }) {
  const refs = useRef([])
  useFrame((_, dt) => {
    const age = (Date.now() - at) / 1000
    refs.current.forEach((m, i) => {
      if (!m) return
      const black = i === 30
      const shown = black ? phase !== 'list' : phase !== 'list' && (phase !== 'spun' || age > SPIN_T)
      m.visible = shown
      if (!shown) {
        // the beads are born at the heart of the whirl
        m.position.set(CX, 2.05, Z - 0.1)
        m.scale.setScalar(0.01)
        return
      }
      // stagger, so they pour and regroup one by one rather than all at once
      const delay = black ? 0 : i * 0.018
      if (age < delay + (phase === 'spun' ? SPIN_T : 0)) return
      const k = 1 - Math.exp(-dt * 7)
      m.position.lerp(targets[i], k)
      m.scale.setScalar(THREE.MathUtils.lerp(m.scale.x, 1, k))
    })
  })
  return (
    <group>
      {Array.from({ length: 31 }, (_, i) => (
        <mesh key={i} ref={el => (refs.current[i] = el)} geometry={beadGeo} material={i === 30 ? blackMat : goldMat}
          scale={0.01} position={i === 30 ? ONE_HOME.toArray() : [CX, 2.05, Z - 0.1]} />
      ))}
    </group>
  )
}

// One of the three supposed primes. First tap: they all whirl into 30 beads.
// Later: tap one to share the beads out by it.
function PrimeGem({ p, k, t }) {
  const g = useRef()
  const home = useMemo(() => jewelPos(k), [k])
  const tappable = t.phase === 'list' || (t.phase === 'plus' && !t.groups.includes(p))
  const tried = t.groups.includes(p)
  useFrame(({ clock }) => {
    const age = (Date.now() - t.at) / 1000
    const whirl = t.phase === 'spun' && age < SPIN_T
    if (whirl) {
      const a = age * 9 + (k / 3) * Math.PI * 2
      const r = 0.45 * (1 - ease(clamp01(age / SPIN_T)))
      g.current.position.set(CX + Math.cos(a) * r, 2.05 + Math.sin(a * 0.5) * 0.05, Z - 0.1 + Math.sin(a) * r)
      g.current.scale.setScalar(1 - 0.6 * clamp01(age / SPIN_T))
    } else {
      const bob = tappable ? Math.sin(clock.elapsedTime * 2.4 + k) * 0.04 : 0
      g.current.position.lerp(home.clone().setY(home.y + bob), 0.12)
      g.current.scale.setScalar(THREE.MathUtils.lerp(g.current.scale.x, tappable ? 1.08 + 0.05 * Math.sin(clock.elapsedTime * 4 + k) : 0.85, 0.15))
    }
  })
  const hover = on => (document.body.style.cursor = on && tappable ? 'pointer' : '')
  return (
    <group ref={g} position={home.toArray()}
      onClick={e => { e.stopPropagation(); if (tappable) { hover(false); proof.trialTap(p) } }}
      onPointerOver={() => hover(true)} onPointerOut={() => hover(false)}>
      <Jewel color={colour(p)} radius={0.17} opacity={tried ? 0.25 : 0.5} />
      <Billboard>
        <Text font={fontUrl} position={[0, 0.3, 0]} fontSize={0.24} color="#fffaf0" outlineWidth={0.01} outlineColor={INK}>{String(p)}</Text>
        {tried && <Text font={fontUrl} position={[0, -0.3, 0]} fontSize={0.12} color="#bff6ee" outlineWidth={0.005} outlineColor={INK}>1 left over</Text>}
      </Billboard>
    </group>
  )
}

// Her little black 1, waiting at the end of the table until the beads exist.
function BlackOne({ t }) {
  const g = useRef()
  const tappable = t.phase === 'spun' && (Date.now() - t.at) / 1000 > SPIN_T
  useFrame(({ clock }) => {
    const ready = t.phase === 'spun' && (Date.now() - t.at) / 1000 > SPIN_T
    g.current.visible = t.phase === 'list' || t.phase === 'spun'
    g.current.scale.setScalar(ready ? 1.15 + 0.12 * Math.sin(clock.elapsedTime * 5) : 1)
  })
  const hover = on => (document.body.style.cursor = on && tappable ? 'pointer' : '')
  return (
    <group ref={g} position={ONE_HOME.toArray()}
      onClick={e => { e.stopPropagation(); hover(false); proof.trialOne() }}
      onPointerOver={() => hover(true)} onPointerOut={() => hover(false)}>
      {/* a generous invisible target, so the small bead is easy to hit */}
      <mesh visible={false}><sphereGeometry args={[0.28, 8, 8]} /></mesh>
      <mesh geometry={beadGeo} material={blackMat} scale={1.6} />
      <Billboard position={[0, 0.26, 0]}>
        <Text font={fontUrl} fontSize={0.17} color="#fffaf0" outlineWidth={0.007} outlineColor={INK}>1</Text>
      </Billboard>
    </group>
  )
}

// Soft panels behind each group, so "groups of 3" reads at a glance.
function GroupPlates({ group }) {
  const born = useRef(Date.now())
  const cols = 30 / group
  const width = cols * COL + 0.25
  const x0 = CX - width / 2
  const h = group * ROW + 0.04
  const geo = useMemo(() => new THREE.PlaneGeometry(COL - 0.05, h), [h])
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fff1c8', transparent: true, opacity: 0, depthWrite: false }), [])
  useFrame(() => { mat.opacity = 0.3 * clamp01(((Date.now() - born.current) / 1000 - 0.7) / 0.5) })
  return (
    <group>
      {Array.from({ length: cols }, (_, c) => (
        <mesh key={c} geometry={geo} material={mat} position={[x0 + c * COL, BASE_Y - BEAD + h / 2 - 0.02, Z - 0.09]} />
      ))}
    </group>
  )
}

// The black bead, on its own: it rings, glows, and says so.
function Leftover({ at }) {
  const ring = useRef()
  const born = useRef(Date.now())
  useFrame(({ clock }) => {
    const age = (Date.now() - born.current) / 1000
    const a = clamp01((age - 0.9) / 0.4)
    ring.current.scale.setScalar(a * (1 + 0.08 * Math.sin(clock.elapsedTime * 5)))
  })
  return (
    <group position={at.toArray()}>
      <group ref={ring} scale={0}>
        <mesh>
          <ringGeometry args={[0.13, 0.16, 40]} />
          <meshBasicMaterial color="#9ff0ff" toneMapped={false} transparent opacity={0.9} />
        </mesh>
        <Billboard position={[0, 0.36, 0]}>
          <Text font={fontUrl} fontSize={0.15} color="#bff6ee" outlineWidth={0.006} outlineColor={INK}>left over</Text>
        </Billboard>
      </group>
      <Burst color="#9ff0ff" size={0.4} sparks={14} duration={0.9} delay={0.9} light={false} />
    </group>
  )
}
