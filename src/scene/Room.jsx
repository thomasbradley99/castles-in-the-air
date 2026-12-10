import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Billboard, Sparkles, Text } from '@react-three/drei'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import fontUrl from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-700-normal.woff?url'
import * as proof from '../game/proof.js'
import { SHELF_PRIMES } from '../game/proof.js'
import { EXIT, HAND, SHELF_X, shelfPos } from './places.js'
import EuclidGame from './EuclidGame.jsx'
import EuclidOriginal from './Euclid.jsx'
import { useLook } from '../euclid/look.js'

const useProof = () => useSyncExternalStore(proof.subscribe, proof.getState)

const ease = t => t * t * (3 - 2 * t)
const clamp01 = t => Math.min(1, Math.max(0, t))

function useHighlight(target) {
  const h = useProof().highlight
  const ref = useRef(0)
  useFrame(() => {
    const age = h && h.target === target ? (Date.now() - h.at) / 1000 : 99
    ref.current = age < 4.5 ? (0.5 + 0.5 * Math.sin(age * 7)) * (1 - age / 4.5) : 0
  })
  return ref
}

// How hard the pretend world is straining: rises as the proof closes in.
const strainOf = s =>
  s.beat === 'escape' ? 1
  : s.done.pearl ? 0.65
  : s.beat === 'test' ? 0.2 + 0.1 * Math.min(3, s.tests.length)
  : s.done.one ? 0.15
  : 0

// ── Camera ────────────────────────────────────────────────────────────────

function CameraRig() {
  const s = useProof()
  const look = useRef(new THREE.Vector3(0, 1.5, 0))
  const tremor = useRef({ until: 0, next: 4 })
  useFrame(({ camera, clock, size }, dt) => {
    // Keep the same sideways view on a tall phone screen: widen the vertical
    // field of view as the screen narrows (within reason).
    const aspect = size.width / size.height
    const fov = aspect >= 1.2 ? 55 : Math.min(88, (2 * Math.atan(0.72 / aspect) * 180) / Math.PI)
    if (Math.abs(camera.fov - fov) > 0.1) { camera.fov = fov; camera.updateProjectionMatrix() }
    let pos, at
    if (s.beat === 'door') { const dx = aspect < 1 ? -0.75 : 0; pos = [dx, 1.6, 4.4]; at = [dx, 1.55, 0] }
    else if (s.beat === 'done') { pos = [0, 1.55, 1.6]; at = [0, 1.3, -1.6] }
    else if (aspect < 1) { pos = [-0.1, 2.0, 1.4]; at = [-0.35, 1.25, -6.5] }
    else { pos = [1.0, 1.85, -0.4]; at = [-0.6, 1.25, -6.5] }
    const k = 1 - Math.exp(-dt * 1.6)
    camera.position.lerp(new THREE.Vector3(...pos), k)
    look.current.lerp(new THREE.Vector3(...at), k)
    camera.lookAt(look.current)
    const strain = strainOf(s)
    const tm = tremor.current
    const now = clock.elapsedTime
    if (strain > 0 && s.beat !== 'escape' && now > tm.next) {
      tm.until = now + 0.35
      tm.next = now + 3 + Math.random() * 5 * (1.2 - strain)
    }
    if (now < tm.until) {
      const a = 0.012 * strain
      camera.position.x += Math.sin(now * 53) * a
      camera.position.y += Math.sin(now * 47) * a
    }
    if (s.beat === 'escape' && !s.done.escape) {
      const t = clock.elapsedTime
      camera.position.x += Math.sin(t * 41) * 0.035 + Math.sin(t * 17) * 0.03
      camera.position.y += Math.sin(t * 37) * 0.03
      camera.rotation.z += Math.sin(t * 23) * 0.012
    }
  })
  return null
}

// ── The cloister door ─────────────────────────────────────────────────────

function Door() {
  const s = useProof()
  const hinge = useRef()
  const glow = useHighlight('door')
  const mat = useRef()
  useFrame((_, dt) => {
    const target = s.done.door ? -1.9 : 0
    hinge.current.rotation.y += (target - hinge.current.rotation.y) * (1 - Math.exp(-dt * 2.5))
    mat.current.emissiveIntensity = 0.05 + glow.current * 0.6 + (s.beat === 'door' && !s.done.door ? 0.08 : 0)
  })
  const stone = '#8d8577'
  return (
    <group>
      {/* the wall the door sits in */}
      <mesh position={[-3.4, 3, 0]}><boxGeometry args={[5.2, 6, 0.4]} /><meshStandardMaterial color={stone} /></mesh>
      <mesh position={[3.4, 3, 0]}><boxGeometry args={[5.2, 6, 0.4]} /><meshStandardMaterial color={stone} /></mesh>
      <mesh position={[0, 4.4, 0]}><boxGeometry args={[1.6, 3.2, 0.4]} /><meshStandardMaterial color={stone} /></mesh>
      {/* cloister floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 4]}><planeGeometry args={[12, 8]} /><meshStandardMaterial color="#6f675b" /></mesh>
      <group ref={hinge} position={[-0.8, 0, 0.12]}>
        <mesh position={[0.8, 1.4, 0]} onClick={proof.openDoor} onPointerOver={() => (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
          <boxGeometry args={[1.6, 2.8, 0.1]} />
          <meshStandardMaterial ref={mat} color="#5b3a22" emissive="#f2c46d" roughness={0.8} />
        </mesh>
        <mesh position={[0.8, 2.05, 0.06]}><boxGeometry args={[1.25, 0.42, 0.02]} /><meshStandardMaterial color="#c9a24a" metalness={0.8} roughness={0.3} /></mesh>
        <Text font={fontUrl} position={[0.8, 2.05, 0.075]} fontSize={0.085} color="#2b1a0b" textAlign="center" maxWidth={1.15} lineHeight={1.1}>
          {'SUPPOSE THERE ARE ONLY\nFINITELY MANY PRIMES'}
        </Text>
        <mesh position={[1.4, 1.35, 0.08]}><sphereGeometry args={[0.05, 16, 16]} /><meshStandardMaterial color="#c9a24a" metalness={0.9} roughness={0.2} /></mesh>
      </group>
    </group>
  )
}

// ── The ghost room ────────────────────────────────────────────────────────

function GhostRoom() {
  const s = useProof()
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -20]}><planeGeometry args={[6.4, 40]} /><meshStandardMaterial color="#c9ceda" transparent opacity={0.9} /></mesh>
      <mesh position={[-3.2, 2.5, -20]} rotation-y={Math.PI / 2}><planeGeometry args={[40, 5]} /><meshStandardMaterial color="#b9c0cf" side={THREE.DoubleSide} /></mesh>
      <mesh position={[3.2, 2.5, -20]} rotation-y={-Math.PI / 2}><planeGeometry args={[40, 5]} /><meshStandardMaterial color="#b9c0cf" side={THREE.DoubleSide} /></mesh>
      <Shelf />
      <Billboard position={[-1.9, 2.35, -3.6]}>
        <Text font={fontUrl} fontSize={0.2} color="#5d6478">Primes (All Of Them)</Text>
      </Billboard>
      <SpinSwarm />
      <HeldNumber />
      <BlackOne />
      <TestFlights />
      {s.done.pearl && <Shatter />}
      {s.done.one && s.beat === 'one' && <TrapGhost />}
      {s.done.pearl && s.beat === 'pearl' && <Pearl />}
      {s.beat === 'escape' && <ExitDoor />}
      {s.beat === 'escape' && <SuppositionBreaks />}
      <Sparkles count={60} scale={[6, 3, 14]} position={[0, 1.6, -7]} size={2} speed={0.2} color="#e8ecff" opacity={0.5} />
    </group>
  )
}

function Shelf() {
  const glow = useHighlight('shelf')
  const plank = useRef()
  useFrame(() => { plank.current.emissiveIntensity = glow.current * 0.8 })
  return (
    <group>
      <mesh position={[SHELF_X, 0.86, -20.5]}>
        <boxGeometry args={[0.55, 0.07, 37.5]} />
        <meshStandardMaterial ref={plank} color="#9aa1b3" emissive="#ffffff" transparent opacity={0.8} />
      </mesh>
      {SHELF_PRIMES.map((p, i) => <ShelfPrime key={p} p={p} i={i} glow={glow} />)}
    </group>
  )
}

function ShelfPrime({ p, i, glow }) {
  const s = useProof()
  const ref = useRef()
  const mat = useRef()
  const fall = useRef({ v: 0, y: 0, delay: Math.random() * 1.2 })
  const color = useMemo(() => new THREE.Color().setHSL(((i * 47) % 360) / 360, 0.35, 0.68), [i])
  const testable = s.beat === 'test'
  useFrame((_, dt) => {
    const base = shelfPos(i)
    if (s.beat === 'escape') {
      const f = fall.current
      f.delay -= dt
      if (f.delay < 0 && f.y > -base.y + 0.22) { f.v -= 9.8 * dt; f.y += f.v * dt }
      ref.current.position.set(base.x + (f.delay < 0 ? 0.3 : 0), base.y + Math.max(f.y, -base.y + 0.22), base.z)
    } else {
      ref.current.position.set(base.x, base.y + Math.sin(Date.now() / 900 + i) * 0.015, base.z)
    }
    mat.current.emissiveIntensity = 0.15 + glow.current * 0.9 + (testable ? 0.25 + 0.15 * Math.sin(Date.now() / 300 + i) : 0)
  })
  return (
    <group ref={ref}>
      <mesh
        onClick={e => { e.stopPropagation(); proof.testPrime(p) }}
        onPointerOver={() => testable && (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <sphereGeometry args={[0.23, 24, 24]} />
        <meshStandardMaterial ref={mat} color={color} emissive={color} roughness={0.15} metalness={0.1} transparent opacity={0.82} />
      </mesh>
      <Billboard position={[0, 0.38, 0]}>
        <Text font={fontUrl} fontSize={0.17} color="#3d4356">{String(p)}</Text>
      </Billboard>
    </group>
  )
}

// Holding the shelf: every prime peels off, spirals in and fuses in the hand.
function SpinSwarm() {
  const s = useProof()
  if (s.beat !== 'shelf' || s.spin <= 0 || s.spin >= 1) return null
  const N = SHELF_PRIMES.length
  return (
    <group>
      {SHELF_PRIMES.map((p, i) => {
        const t = clamp01((s.spin - (i / N) * 0.75) / 0.25)
        if (t <= 0 || t >= 1) return null
        const e = ease(t) ** 1.6
        const pos = shelfPos(i).lerp(HAND, e)
        const a = t * 9 + i
        const r = (1 - e) * 0.7
        pos.x += Math.cos(a) * r
        pos.y += Math.sin(a) * r
        return (
          <mesh key={p} position={pos} scale={1 - e * 0.8}>
            <sphereGeometry args={[0.2, 16, 16]} />
            <meshStandardMaterial color="#ffb347" emissive="#ff9a2e" emissiveIntensity={2} />
          </mesh>
        )
      })}
      <pointLight position={HAND} intensity={4 * s.spin} color="#ffae50" distance={5} />
    </group>
  )
}

function lumpy(radius, detail, amount, seed) {
  const g = new THREE.IcosahedronGeometry(radius, detail)
  const p = g.attributes.position
  const v = new THREE.Vector3()
  for (let k = 0; k < p.count; k++) {
    v.fromBufferAttribute(p, k)
    // Same position → same bump, so shared corners stay joined.
    const h = Math.sin(v.x * 12.9 + seed) * Math.cos(v.y * 78.2 + seed) * Math.sin(v.z * 37.7)
    v.multiplyScalar(1 + h * amount)
    p.setXYZ(k, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

function HeldNumber() {
  const s = useProof()
  const ref = useRef()
  const mat = useRef()
  const orangeGlow = useHighlight('orange')
  const turqGlow = useHighlight('turquoise')
  const orange = useMemo(() => new THREE.IcosahedronGeometry(0.55, 0), [])
  const turq = useMemo(() => lumpy(0.6, 1, 0.12, 3.1), [])
  const show = s.done.shelf && !s.done.pearl && s.beat !== 'done'
  const isTurq = s.done.one
  const scale = useRef(0)
  const flash = useRef(0)
  const prevTurq = useRef(isTurq)
  useEffect(() => {
    if (isTurq && !prevTurq.current) flash.current = 1
    prevTurq.current = isTurq
  }, [isTurq])
  const strikeable = s.beat === 'pearl' && !s.done.pearl
  useFrame((_, dt) => {
    scale.current += ((show ? 1 : 0) - scale.current) * (1 - Math.exp(-dt * 5))
    flash.current = Math.max(0, flash.current - dt * 1.5)
    if (!ref.current) return
    ref.current.scale.setScalar(scale.current * (1 + flash.current * 0.3))
    ref.current.rotation.y += dt * (isTurq ? 0.4 : 0.7)
    ref.current.rotation.x += dt * 0.15
    const g = isTurq ? turqGlow.current : orangeGlow.current
    mat.current.emissiveIntensity = 0.55 + g * 1.2 + flash.current * 3 + (strikeable ? 0.3 * Math.sin(Date.now() / 200) : 0)
  })
  if (!show && scale.current < 0.01) return null
  return (
    <group position={HAND}>
      <mesh
        ref={ref}
        geometry={isTurq ? turq : orange}
        onClick={e => { e.stopPropagation(); proof.strike() }}
        onPointerOver={() => strikeable && (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <meshStandardMaterial
          ref={mat}
          color={isTurq ? '#2ec4b6' : '#ff8c1a'}
          emissive={isTurq ? '#1fb5a8' : '#ff7a00'}
          flatShading
          roughness={0.25}
          metalness={0.2}
        />
      </mesh>
      <Billboard position={[0, -0.95, 0]} visible={show}>
        <Text font={fontUrl} fontSize={0.12} color={isTurq ? '#127a72' : '#b35400'} textAlign="center" maxWidth={2.4}>
          {isTurq ? '(2 × 3 × 5 × 7 × 11 × … all of them) + 1' : '2 × 3 × 5 × 7 × 11 × … all of them'}
        </Text>
      </Billboard>
      <pointLight intensity={2.5} color={isTurq ? '#40e0d0' : '#ffa040'} distance={4} />
    </group>
  )
}

function BlackOne() {
  const s = useProof()
  const ref = useRef()
  const glow = useHighlight('one')
  const fly = useRef(0)
  const home = useMemo(() => HAND.clone().add(new THREE.Vector3(0.85, -0.55, 0.4)), [])
  const visible = s.beat === 'one' && (!s.done.one || fly.current < 1)
  useFrame((_, dt) => {
    if (!ref.current) return
    if (s.done.one) fly.current = Math.min(1, fly.current + dt * 2.5)
    const p = home.clone().lerp(HAND, ease(fly.current))
    p.y += s.done.one ? 0 : Math.sin(Date.now() / 400) * 0.04
    ref.current.position.copy(p)
    ref.current.scale.setScalar((1 - fly.current * 0.7) * (1 + glow.current * 0.4 + 0.08 * Math.sin(Date.now() / 250)))
  })
  if (!visible) return null
  return (
    <group ref={ref}>
      <mesh
        onClick={e => { e.stopPropagation(); proof.pressOne() }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <sphereGeometry args={[0.16, 24, 24]} />
        <meshStandardMaterial color="#111" roughness={0.2} metalness={0.6} emissive="#333" />
      </mesh>
      <Billboard position={[0, 0, 0.17]}>
        <Text font={fontUrl} fontSize={0.2} color="#fff">1</Text>
      </Billboard>
    </group>
  )
}

// Each tested prime flies to the turquoise number, bounces off, and goes home.
function TestFlights() {
  const s = useProof()
  const [flights, setFlights] = useState([])
  useEffect(() => {
    if (!s.lastTest) return
    const f = s.lastTest
    setFlights(fl => [...fl.filter(x => Date.now() - x.at < 2500), f])
  }, [s.lastTest])
  return flights.map(f => <Flight key={f.at} p={f.p} at={f.at} />)
}

function Flight({ p, at }) {
  const ref = useRef()
  const label = useRef()
  const i = SHELF_PRIMES.indexOf(p)
  useFrame(() => {
    const t = (Date.now() - at) / 1600
    if (!ref.current) return
    const there = HAND.clone().add(new THREE.Vector3(-0.45, 0.1, 0.25))
    const k = t < 0.45 ? ease(t / 0.45) : 1 - ease(clamp01((t - 0.55) / 0.45))
    ref.current.position.copy(shelfPos(i).lerp(there, k))
    ref.current.visible = t < 1
    if (label.current) {
      label.current.visible = t > 0.4 && t < 1.6
      label.current.position.set(HAND.x, HAND.y + 0.85 + Math.max(0, t - 0.4) * 0.2, HAND.z)
    }
  })
  return (
    <>
      <mesh ref={ref}>
        <sphereGeometry args={[0.2, 16, 16]} />
        <meshStandardMaterial color="#f4f1ff" emissive="#d8d0ff" emissiveIntensity={1.2} />
      </mesh>
      <Billboard ref={label}>
        <Text font={fontUrl} fontSize={0.16} color="#0f6d66">{`÷ ${p}  →  remainder 1`}</Text>
      </Billboard>
    </>
  )
}

function Shatter() {
  const bits = useMemo(
    () =>
      Array.from({ length: 28 }, () => ({
        v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3 + 1, (Math.random() - 0.3) * 3),
        p: HAND.clone(),
        s: 0.05 + Math.random() * 0.1,
        r: Math.random() * 6,
      })),
    [],
  )
  const refs = useRef([])
  useFrame((_, dt) => {
    bits.forEach((b, k) => {
      if (b.p.y > b.s) {
        b.v.y -= 9.8 * dt
        b.p.addScaledVector(b.v, dt)
      } else {
        b.p.y = b.s
        b.v.multiplyScalar(0.9)
        b.p.x += b.v.x * dt * 0.2
        b.p.z += b.v.z * dt * 0.2
      }
      const m = refs.current[k]
      if (m) { m.position.copy(b.p); m.rotation.set(b.r, b.r * 2, 0) }
    })
  })
  return bits.map((b, k) => (
    <mesh key={k} ref={el => (refs.current[k] = el)} scale={b.s * 4}>
      <tetrahedronGeometry args={[0.06]} />
      <meshStandardMaterial color="#2ec4b6" emissive="#1fb5a8" emissiveIntensity={0.6} flatShading />
    </mesh>
  ))
}

// The trap. Could the turquoise number be prime? A ghost of it flies to the
// shelf to find its own place among the primes, glides along the whole row,
// and finds none: in this pretend world every prime is already there, and it
// is bigger than all of them. So in here it is NOT prime.
const TRAP_LINES = [
  [0.0, 'Is it prime?'],
  [1.6, 'Then it must be on the shelf…'],
  [4.2, '…but it is bigger than every prime there.'],
  [6.4, 'So in here, it is NOT prime.'],
]
const TRAP_EVERY = 9.5

function TrapGhost() {
  const ref = useRef()
  const mat = useRef()
  const [line, setLine] = useState(TRAP_LINES[0][1])
  const geo = useMemo(() => lumpy(0.6, 1, 0.12, 3.1), [])
  const start = useRef(null)
  const near = useMemo(() => shelfPos(1).add(new THREE.Vector3(0.35, 0.15, 0.3)), [])
  const far = useMemo(() => shelfPos(14).add(new THREE.Vector3(0.35, 0.15, 0.3)), [])
  useFrame(({ clock }) => {
    if (start.current === null) start.current = clock.elapsedTime + 1.2
    const t = clock.elapsedTime - start.current
    const c = ((t % TRAP_EVERY) + TRAP_EVERY) % TRAP_EVERY
    const on = t >= 0
    // fly to the start of the shelf, glide along it into the fog, fade, return
    const pos = HAND.clone()
    let alpha = 0
    if (on && c < 1.4) { pos.lerp(near, ease(c / 1.4)); pos.y += Math.sin(ease(c / 1.4) * Math.PI) * 0.4; alpha = 0.55 }
    else if (on && c < 5.6) { pos.copy(near).lerp(far, ease((c - 1.4) / 4.2)); alpha = 0.55 * (1 - clamp01((c - 4.4) / 1.2)) }
    if (ref.current) {
      ref.current.position.copy(pos)
      ref.current.scale.setScalar(0.42)
      ref.current.rotation.y = clock.elapsedTime * 0.5
      ref.current.visible = alpha > 0.01
    }
    if (mat.current) mat.current.opacity = alpha
    let l = TRAP_LINES[0][1]
    for (const [at, text] of TRAP_LINES) if (on && c >= at) l = text
    if (!on) l = TRAP_LINES[0][1]
    if (l !== line) setLine(l)
  })
  const verdict = line.startsWith('So in here')
  return (
    <>
      <mesh ref={ref} geometry={geo}>
        <meshStandardMaterial ref={mat} color="#2ec4b6" emissive="#1fb5a8" emissiveIntensity={0.9} transparent opacity={0.55} depthWrite={false} flatShading />
      </mesh>
      <Billboard position={[HAND.x, HAND.y + 1.0, HAND.z]}>
        <Text font={fontUrl} fontSize={verdict ? 0.19 : 0.16} color={verdict ? '#a3241a' : '#127a72'} textAlign="center" maxWidth={3}>{line}</Text>
      </Billboard>
    </>
  )
}

// The contradiction, as in the book. The hammer shatters the turquoise number;
// Emily picks out its smallest piece, a gleaming pearl. It flies to the shelf
// (it is the smallest divisor, so it MUST be prime) and darts back (no prime
// divides the turquoise number, so it CAN'T be prime), back and forth, like a
// drunken fly that cannot decide where to land.
const PEARL_TRIP = 2.6

function Pearl() {
  const glow = useHighlight('pearl')
  const ref = useRef()
  const mat = useRef()
  const [word, setWord] = useState('the smallest piece')
  const start = useRef(null)
  const hand = useMemo(() => HAND.clone().add(new THREE.Vector3(0, 0.9, 0.1)), [])
  const shelf = useMemo(() => shelfPos(3).add(new THREE.Vector3(0.3, 0.25, 0.4)), [])
  const floor = useMemo(() => HAND.clone().setY(0.15).add(new THREE.Vector3(-0.2, 0, 0.4)), [])
  useFrame(({ clock }) => {
    if (start.current === null) start.current = clock.elapsedTime
    const age = clock.elapsedTime - start.current
    const pos = new THREE.Vector3()
    let w = 'the smallest piece'
    if (age < 1.6) {
      // picked up from among the fragments on the floor
      pos.copy(floor).lerp(hand, ease(clamp01((age - 0.6) / 1.0)))
    } else {
      const t = (age - 1.6) % (PEARL_TRIP * 2)
      const out = t < PEARL_TRIP
      const k = ease((out ? t : t - PEARL_TRIP) / PEARL_TRIP)
      pos.copy(out ? hand : shelf).lerp(out ? shelf : hand, k)
      pos.y += Math.sin(k * Math.PI) * 0.35
      pos.x += Math.sin(clock.elapsedTime * 9) * 0.06 * Math.sin(k * Math.PI)
      w = out ? 'smallest piece: it MUST be prime!' : 'no prime divides it: it CAN\'T be prime!'
    }
    pos.y += Math.sin(clock.elapsedTime * 2) * 0.03
    ref.current.position.copy(pos)
    mat.current.emissiveIntensity = 1.4 + glow.current * 2
    if (w !== word) setWord(w)
  })
  const must = word.includes('MUST')
  return (
    <group ref={ref}>
      <mesh>
        <sphereGeometry args={[0.14, 32, 32]} />
        <meshStandardMaterial ref={mat} color="#ffffff" emissive="#fff3e0" roughness={0.05} />
      </mesh>
      <Billboard position={[0, 0.34, 0]}>
        <Text font={fontUrl} fontSize={0.18} color={word === 'the smallest piece' ? '#6b5a3a' : must ? '#8a6a12' : '#a3241a'} textAlign="center" maxWidth={2.6}>{word}</Text>
      </Billboard>
    </group>
  )
}

// At the contradiction, the supposition itself appears, strains, and falls apart.
const SUPPOSE = [['SUPPOSE', 'THERE', 'ARE', 'ONLY'], ['FINITELY', 'MANY', 'PRIMES']]
const SUP_FS = 0.3
const wordW = w => w.length * SUP_FS * 0.66

function SuppositionBreaks() {
  const words = useMemo(() => {
    const out = []
    SUPPOSE.forEach((line, row) => {
      const gap = SUP_FS * 0.35
      const total = line.reduce((a, w) => a + wordW(w), 0) + gap * (line.length - 1)
      let x = -total / 2
      line.forEach(w => {
        out.push({
          w,
          x: x + wordW(w) / 2,
          y: row === 0 ? 0.22 : -0.22,
          v: new THREE.Vector3((Math.random() - 0.5) * 1.2, Math.random() * 1.5, Math.random() * 0.8),
          spin: new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 5),
          delay: Math.random() * 0.5,
        })
        x += wordW(w) + gap
      })
    })
    return out
  }, [])
  const refs = useRef([])
  const born = useRef(null)
  const state = useRef(words.map(w => ({ p: new THREE.Vector3(w.x, w.y, 0), r: new THREE.Euler(), v: w.v.clone() })))
  const [phase, setPhase] = useState('appear')
  useFrame(({ clock }, dt) => {
    if (born.current === null) born.current = clock.elapsedTime
    const age = clock.elapsedTime - born.current
    const ph = age < 1.0 ? 'appear' : age < 2.0 ? 'strain' : 'fall'
    if (ph !== phase) setPhase(ph)
    words.forEach((w, k) => {
      const m = refs.current[k]
      const st = state.current[k]
      if (!m) return
      if (ph === 'appear') {
        m.scale.setScalar(ease(clamp01(age / 0.8)))
      } else if (ph === 'strain') {
        m.scale.setScalar(1)
        m.position.set(w.x + (Math.random() - 0.5) * 0.02, w.y + (Math.random() - 0.5) * 0.02, 0)
        return
      } else if (age - 2.0 > w.delay) {
        const floor = -2.5
        if (st.p.y > floor) {
          st.v.y -= 9.8 * dt
          st.p.addScaledVector(st.v, dt)
          st.r.x += w.spin.x * dt; st.r.y += w.spin.y * dt; st.r.z += w.spin.z * dt
        } else {
          st.p.y = floor
          st.r.x = -Math.PI / 2
        }
      }
      m.position.copy(st.p)
      m.rotation.copy(st.r)
    })
  })
  const color = phase === 'appear' ? '#4a4f63' : '#b3261a'
  return (
    <group position={[-0.95, 2.6, -6.6]} rotation={[0, 0.22, 0]}>
      {words.map((w, k) => (
        <group key={k} ref={el => (refs.current[k] = el)} position={[w.x, w.y, 0]}>
          <Text font={fontUrl} fontSize={SUP_FS} color={color} anchorX="center" anchorY="middle">{w.w}</Text>
        </group>
      ))}
      {phase === 'strain' && <pointLight position={[0, 0, 0.6]} intensity={5} color="#ff5533" distance={4} />}
    </group>
  )
}

function ExitDoor() {
  const s = useProof()
  const mat = useRef()
  const glow = useHighlight('key')
  useFrame(() => {
    mat.current.emissiveIntensity = 1.2 + Math.sin(Date.now() / 180) * 0.5 + glow.current
  })
  return (
    <group position={EXIT.toArray()}>
      <mesh
        position={[0, 1.4, 0]}
        onClick={proof.turnKey}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <boxGeometry args={[1.5, 2.7, 0.1]} />
        <meshStandardMaterial ref={mat} color="#3a2a1a" emissive="#ffcf6a" />
      </mesh>
      <pointLight position={[0, 1.4, 0.6]} intensity={6} color="#ffd27a" distance={6} />
    </group>
  )
}

// ── The sunlit room ───────────────────────────────────────────────────────

function SunRoom() {
  const medal = useRef()
  useFrame(({ clock }) => {
    medal.current.rotation.y = Math.sin(clock.elapsedTime * 0.6) * 0.35
    medal.current.position.y = 1.45 + Math.sin(clock.elapsedTime * 1.2) * 0.03
  })
  return (
    <group position={[0, 0, -1.6]}>
      <mesh rotation-x={-Math.PI / 2}><planeGeometry args={[10, 10]} /><meshStandardMaterial color="#8a5a32" /></mesh>
      <mesh position={[0, 2.5, -2.5]}><planeGeometry args={[10, 5]} /><meshStandardMaterial color="#efe2c4" /></mesh>
      <mesh position={[0, 0.45, 0]}><cylinderGeometry args={[0.32, 0.4, 0.9, 24]} /><meshStandardMaterial color="#e9dcc0" /></mesh>
      <mesh position={[0, 0.98, 0]}><boxGeometry args={[0.9, 0.16, 0.9]} /><meshStandardMaterial color="#8e1b2b" roughness={0.9} /></mesh>
      <group ref={medal} position={[0, 1.45, 0]}>
        <mesh rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.42, 0.42, 0.05, 64]} />
          <meshStandardMaterial color="#f0c458" metalness={0.35} roughness={0.3} emissive="#c98a1c" emissiveIntensity={0.55} />
        </mesh>
        <Text font={fontUrl} position={[0, 0, 0.032]} fontSize={0.075} color="#4a2c04" textAlign="center" maxWidth={0.7} lineHeight={1.15}>
          {'There are\ninfinitely many\nprime numbers.'}
        </Text>
      </group>
      <directionalLight position={[3, 5, 3]} intensity={2.5} color="#fff0d0" />
      <Sparkles count={80} scale={[4, 3, 3]} position={[0, 1.6, 0]} size={3} speed={0.3} color="#ffe6a8" />
    </group>
  )
}

// ── The whole stage ───────────────────────────────────────────────────────

function Atmosphere() {
  const s = useProof()
  const sun = s.beat === 'done'
  const breaking = s.beat === 'escape'
  const red = useRef()
  const amb = useRef()
  useFrame(({ clock }) => {
    if (red.current) red.current.intensity = breaking ? 2 + Math.sin(Date.now() / 90) * 1.5 : 0
    if (amb.current && !sun) {
      const t = clock.elapsedTime
      const dip = Math.max(0, Math.sin(t * 13) * Math.sin(t * 2.3) * Math.sin(t * 0.7))
      amb.current.intensity = 1.1 * (1 - strainOf(s) * 0.35 * dip)
    }
  })
  const bg = sun ? '#f6e7c8' : s.beat === 'door' ? '#2b2433' : '#c3c9d6'
  return (
    <>
      <color attach="background" args={[bg]} />
      {!sun && <fog attach="fog" args={[bg, s.beat === 'door' ? 6 : 3, s.beat === 'door' ? 30 : 20]} />}
      <ambientLight ref={amb} intensity={sun ? 0.9 : 1.1} color={sun ? '#fff3dc' : '#e6ebff'} />
      <directionalLight position={[2, 6, 4]} intensity={sun ? 0.8 : 0.6} />
      {s.beat === 'door' && <><hemisphereLight args={['#ffe2b8', '#2a2235', 0.9]} /><pointLight position={[-2.2, 2.6, 2.2]} intensity={9} color="#ffb062" distance={9} /></>}
      <pointLight ref={red} position={[0, 3, -4]} color="#ff4422" distance={14} />
    </>
  )
}

export default function Room() {
  const s = useProof()
  const look = useLook()
  return (
    <Canvas camera={{ position: [0, 1.6, 4.4], fov: 55 }} dpr={[1, 2]}>
      <Atmosphere />
      <CameraRig />
      {s.beat !== 'done' && <Door />}
      {s.beat !== 'done' && s.done.door && <GhostRoom />}
      {s.beat === 'done' && <SunRoom />}
      <Demo />
      {s.started && (look === 'original' ? <EuclidOriginal /> : <EuclidGame look={look} />)}
      <EffectComposer>
        <Bloom luminanceThreshold={0.65} intensity={0.9} mipmapBlur />
        <Vignette darkness={0.45} offset={0.3} />
      </EffectComposer>
    </Canvas>
  )
}

// Euclid's conjured examples hang in the air for a while.
function Demo() {
  const s = useProof()
  const d = s.demo
  const ref = useRef()
  useFrame(() => {
    if (!ref.current || !d) return
    const age = (Date.now() - d.at) / 1000
    const a = age < 0.6 ? ease(age / 0.6) : age > 16 ? Math.max(0, 1 - (age - 16)) : 1
    ref.current.scale.setScalar(a)
    ref.current.visible = a > 0.01
  })
  if (!d) return null
  const pos = s.beat === 'done' ? [1.3, 2.1, -1.8] : s.beat === 'door' ? [1.6, 2.6, 1.5] : [1.7, 2.45, -4.6]
  const lines = [
    `${d.primes.join(' × ')} = ${d.product}`,
    `+ 1 = ${d.n}`,
    d.isPrime ? `${d.n} is prime: not in the list!` : `${d.n} = ${d.pieces.join(' × ')}`,
  ]
  return (
    <Billboard ref={ref} position={pos} key={d.at}>
      <mesh position={[0, 0, -0.02]}>
        <planeGeometry args={[2.3, 0.95]} />
        <meshBasicMaterial color="#1b1530" transparent opacity={0.55} />
      </mesh>
      <Text font={fontUrl} fontSize={0.17} color="#ffd98a" textAlign="center" lineHeight={1.3} maxWidth={2.2}>
        {lines.join('\n')}
      </Text>
    </Billboard>
  )
}
