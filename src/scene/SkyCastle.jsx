// The landing backdrop: a golden castle floating on clouds in a starry blue
// sky, in the spirit of the book's world. Everything is procedural.

import { Suspense, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import EuclidModel from './EuclidModel.jsx'
import { Figure } from './Euclid.jsx'
import Portrait from './Portrait.jsx'
import { LOOKS, setLook, useLook } from '../euclid/look.js'
import { Html } from '@react-three/drei'

const STONE = '#ead6a6'
const STONE_DARK = '#c9ad78'
const ROOF = '#d8913a'
const GLOW = '#ffd27a'

// A seeded random, so the castle is the same on every visit.
function rng(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

function Tower({ x, z, r, h, roof = 1.6 }) {
  const windows = useMemo(() => {
    const out = []
    const rows = Math.max(1, Math.floor(h / 0.55))
    for (let i = 0; i < rows; i++)
      for (const a of [0.2, 1.4, 2.6, 3.9, 5.1])
        if ((i + a * 3) % 2 < 1.2) out.push([a + i * 0.4, 0.35 + i * 0.5])
    return out
  }, [h])
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]}>
        <cylinderGeometry args={[r, r * 1.06, h, 14]} />
        <meshStandardMaterial color={STONE} roughness={0.85} />
      </mesh>
      <mesh position={[0, h + 0.04, 0]}>
        <cylinderGeometry args={[r * 1.12, r * 1.12, 0.08, 14]} />
        <meshStandardMaterial color={STONE_DARK} roughness={0.9} />
      </mesh>
      <mesh position={[0, h + (r * roof) / 2 + 0.08, 0]}>
        <coneGeometry args={[r * 1.18, r * roof, 14]} />
        <meshStandardMaterial color={ROOF} roughness={0.55} metalness={0.15} />
      </mesh>
      {windows.map(([a, y], i) => (
        <mesh key={i} position={[Math.sin(a) * r * 1.001, Math.min(y, h - 0.2), Math.cos(a) * r * 1.001]} rotation={[0, a, 0]}>
          <planeGeometry args={[0.07, 0.13]} />
          <meshBasicMaterial color={GLOW} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

function Castle() {
  const towers = useMemo(() => {
    const rand = rng(7)
    const out = [{ x: 0, z: 0, r: 0.34, h: 3.3, roof: 2.4 }]
    for (let ring = 1; ring <= 3; ring++) {
      const n = 4 + ring * 2
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring * 0.7
        const d = ring * 0.5 + rand() * 0.15
        out.push({
          x: Math.cos(a) * d,
          z: Math.sin(a) * d,
          r: 0.13 + rand() * 0.1 - ring * 0.012,
          h: 2.5 - ring * 0.55 + rand() * 0.6,
          roof: 1.7 + rand() * 0.8,
        })
      }
    }
    return out
  }, [])
  return (
    <group>
      {/* walls ringing the keep */}
      {[0.75, 1.35].map((rad, i) => (
        <mesh key={i} position={[0, 0.25 - i * 0.05, 0]}>
          <cylinderGeometry args={[rad, rad + 0.05, 0.5 - i * 0.1, 28, 1, true]} />
          <meshStandardMaterial color={STONE_DARK} roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {towers.map((t, i) => (
        <Tower key={i} {...t} />
      ))}
    </group>
  )
}

function Island() {
  return (
    <group>
      <mesh position={[0, -1.25, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[1.9, 2.5, 9, 3]} />
        <meshStandardMaterial color="#8a6a4a" roughness={1} flatShading />
      </mesh>
      <mesh position={[0, -0.02, 0]}>
        <cylinderGeometry args={[1.92, 1.9, 0.08, 18]} />
        <meshStandardMaterial color="#b89a6a" roughness={1} />
      </mesh>
    </group>
  )
}

// Soft fairy-tale clouds: clusters of white spheres.
function Cloud({ position, scale = 1, seed = 1 }) {
  const puffs = useMemo(() => {
    const rand = rng(seed)
    return Array.from({ length: 9 }, () => [(rand() - 0.5) * 2.4, rand() * 0.3, (rand() - 0.5) * 0.8, 0.28 + rand() * 0.3])
  }, [seed])
  return (
    <group position={position} scale={scale}>
      {puffs.map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]}>
          <sphereGeometry args={[r, 20, 14]} />
          <meshLambertMaterial color="#ffffff" emissive="#c6d8ff" emissiveIntensity={0.5} />
        </mesh>
      ))}
    </group>
  )
}

function Stars() {
  const ref = useRef()
  const geo = useMemo(() => {
    const rand = rng(3)
    const pts = []
    for (let i = 0; i < 260; i++) pts.push((rand() - 0.5) * 40, rand() * 14 + 1, -12 - rand() * 6)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return g
  }, [])
  useFrame(({ clock }) => {
    ref.current.material.opacity = 0.75 + Math.sin(clock.elapsedTime * 1.3) * 0.15
  })
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial color="#fff6dc" size={0.07} transparent sizeAttenuation />
    </points>
  )
}

function Floating() {
  const ref = useRef()
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ref.current.position.y = Math.sin(t * 0.5) * 0.12
    ref.current.rotation.y = t * 0.05
  })
  return (
    <group ref={ref}>
      <Castle />
      <Island />
    </group>
  )
}

function Drift({ children, speed = 0.08, span = 22 }) {
  const ref = useRef()
  useFrame((_, dt) => {
    ref.current.position.x += dt * speed
    if (ref.current.position.x > span / 2) ref.current.position.x = -span / 2
  })
  return <group ref={ref}>{children}</group>
}

// The castle sits back in the sky; Euclid rises from it on his own cloud
// and comes to the front to greet you.
function Placed({ children }) {
  const portrait = useThree(st => st.size.width < st.size.height)
  return portrait ? (
    <group position={[1.7, 2.9, -8]} scale={0.5}>{children}</group>
  ) : (
    <group position={[3.6, 0.9, -5]} scale={0.55}>{children}</group>
  )
}

const ease = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3)

// All three Euclids stand in the sky: the chosen one big in the middle (he
// flies in from the castle to greet you), the other two smaller on clouds to
// either side. Click one to bring him to the middle.
const SIZE = { original: 0.68, sculpted: 0.66, painting: 0.85 } // landscape; ×0.9 on phones
const DROP = { original: 0, sculpted: 0, painting: 0.05 }

function Greeter({ videoId, waveAt }) {
  const portrait = useThree(st => st.size.width < st.size.height)
  const look = useLook()
  const [wave, setWave] = useState(false)
  const slots = useRef({})
  const t0 = useRef(null)
  const others = LOOKS.map(l => l.id).filter(id => id !== look)
  const from = portrait ? new THREE.Vector3(1.7, 2.6, -8) : new THREE.Vector3(3.6, 0.6, -5)
  const tmp = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    if (t0.current === null) t0.current = t
    const k = ease((t - t0.current - 0.4) / 3.2) // the intro flight
    const side = ease((t - t0.current - 3.0) / 1.2) // the other two appear
    for (const l of LOOKS) {
      const g = slots.current[l.id]
      if (!g) continue
      const i = others.indexOf(l.id) // -1 for the chosen one
      const size = SIZE[l.id] * (portrait ? 0.9 : 1)
      let x = 0, y = (portrait ? -0.1 : -0.2) - DROP[l.id], z = portrait ? 0.6 : 2.0, sc = size
      if (i >= 0) {
        x = (i === 0 ? -1 : 1) * (portrait ? 1.05 : 2.3)
        y = portrait ? 0.05 : -0.05
        z = portrait ? -0.4 : 0.6
        sc = size * (portrait ? 0.42 : 0.5) * side
      }
      tmp.set(x, y + Math.sin(t * 0.9 + x) * 0.05, z)
      if (k < 1 && i < 0) {
        // the first flight in from the castle
        g.position.lerpVectors(from, tmp, k)
        g.position.y += Math.sin(k * Math.PI) * 0.9
        g.scale.setScalar(0.22 + k * (sc - 0.22))
        g.rotation.y = (1 - k) * -0.5
      } else {
        const a = 1 - Math.exp(-dt * 4)
        g.position.lerp(tmp, a)
        g.scale.setScalar(g.scale.x + (Math.max(sc, 0.0001) - g.scale.x) * a)
        g.rotation.y += ((i < 0 ? 0 : i === 0 ? 0.35 : -0.35) + Math.sin(t * 0.5 + x) * 0.04 - g.rotation.y) * a
      }
    }
    const since = (performance.now() - waveAt) / 1000
    const w = (k > 0.85 && t - t0.current < 7.5) || since < 3
    if (w !== wave) setWave(w)
  })

  const pick = id => e => { e.stopPropagation(); setLook(id) }
  const hover = on => () => (document.body.style.cursor = on ? 'pointer' : '')
  return (
    <>
      {LOOKS.map(l => (
        <group
          key={l.id}
          ref={g => (slots.current[l.id] = g)}
          scale={0.0001}
          onClick={pick(l.id)}
          onPointerOver={hover(true)}
          onPointerOut={hover(false)}
        >
          {l.id === 'original' && <Figure videoId={videoId} waving={look === 'original' && wave} />}
          {l.id === 'sculpted' && (
            <Suspense fallback={null}>
              <EuclidModel videoId={videoId} action="idle" />
            </Suspense>
          )}
          {l.id === 'painting' && (
            <group position={[0, 0.15, 0]}>
              <Portrait videoId={videoId} />
            </group>
          )}
          <group position={[0, -0.05, 0]} scale={0.42}>
            <Cloud position={[0, -0.25, 0]} seed={77} />
          </group>
          {l.id !== look && (
            <Html position={[0, -0.55, 0]} center zIndexRange={[5, 0]}>
              <button className="look-tag" onClick={() => setLook(l.id)}>{l.label}</button>
            </Html>
          )}
        </group>
      ))}
    </>
  )
}

export default function SkyCastle({ videoId, waveAt = 0 }) {
  return (
    <Canvas className="sky" camera={{ position: [0, 1.4, 9], fov: 40 }} dpr={[1, 2]} gl={{ alpha: true }}>
      <hemisphereLight args={['#bcd4ff', '#6b5a48', 0.9]} />
      <directionalLight position={[-5, 6, 4]} intensity={2.2} color="#ffe3b0" />
      <Stars />
      <Greeter videoId={videoId} waveAt={waveAt} />
      <Placed>
        <Floating />
        <Cloud position={[-1.5, -0.35, 1.3]} scale={0.9} seed={11} />
        <Cloud position={[1.6, -0.5, 1.0]} scale={0.8} seed={23} />
        <Cloud position={[0.1, -0.9, 1.7]} scale={1.0} seed={5} />
        <Cloud position={[0.4, -2.6, 0.4]} scale={0.7} seed={9} />
      </Placed>
      <Drift speed={0.1}>
        <Cloud position={[-7, -3.4, -5]} scale={1.1} seed={31} />
        <Cloud position={[4, -3.8, -6]} scale={1.4} seed={41} />
      </Drift>
      <Drift speed={0.04}>
        <Cloud position={[-1, 3.6, -9]} scale={0.9} seed={51} />
        <Cloud position={[9, 2.6, -10]} scale={0.8} seed={61} />
      </Drift>
    </Canvas>
  )
}
