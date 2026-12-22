// The courtyard of the Castle, as in Chapter 1: a sea of gem pebbles framed by
// flagstones, cloisters down both sides, buildings rising to sharp gables with
// latticed windows, and the towers of the Castle beyond.
//
// The same courtyard appears twice. Real: warm afternoon stone. Ghost: the
// pretend world behind Euclid's door, washed out like a line drawing.

import { useMemo, useRef, useSyncExternalStore } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard, MeshReflectorMaterial, Stars, Text } from '@react-three/drei'
import * as THREE from 'three'
import fontUrl from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-700-normal.woff?url'
import * as proof from '../game/proof.js'
import { COURT_GEMS, LINE_SECONDS, SHELF_PRIMES, factorSmall } from '../game/proof.js'
import { GRID, TALLY, gemPos, GEM_Y, GEM_Z } from './places.js'
import { Burst, Dust, GOLD, INK, Jewel, primeColor } from './Gems.jsx'
import { haloTexture, stoneTexture } from './textures.js'

const useProof = () => useSyncExternalStore(proof.subscribe, proof.getState)
const clamp01 = t => Math.min(1, Math.max(0, t))
const ease = t => t * t * (3 - 2 * t)

function rng(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

// ── Materials ─────────────────────────────────────────────────────────────

function useMats(ghost) {
  return useMemo(() => {
    if (ghost) {
      const g = new THREE.MeshStandardMaterial({ color: '#a9b8ff', emissive: '#3a4caa', emissiveIntensity: 0.5, transparent: true, opacity: 0.16, depthWrite: false, roughness: 0.6 })
      const win = new THREE.MeshBasicMaterial({ color: '#cfdcff', transparent: true, opacity: 0.35, depthWrite: false })
      return { stone: g, dark: g, roof: g, win, ghost: true }
    }
    return {
      stone: new THREE.MeshStandardMaterial({ color: '#e7d2a6', roughness: 0.88 }),
      dark: new THREE.MeshStandardMaterial({ color: '#b89766', roughness: 0.92 }),
      roof: new THREE.MeshStandardMaterial({ color: '#b8603a', roughness: 0.6, metalness: 0.1 }),
      win: new THREE.MeshStandardMaterial({ color: '#39405a', roughness: 0.2, metalness: 0.6, emissive: '#1a1d2c' }),
      ghost: false,
    }
  }, [ghost])
}

// A block of masonry; in the ghost world, drawn in outline.
function Block({ m, mat, position, args, rotation }) {
  return (
    <mesh position={position} rotation={rotation} material={mat}>
      <boxGeometry args={args} />
    </mesh>
  )
}

// ── The courtyard ─────────────────────────────────────────────────────────

const Z_NEAR = 10
const Z_FAR = -46
const ARCADE_X = 4.6
const BAY = 2.6

export default function Courtyard({ ghost }) {
  const m = useMats(ghost)
  return (
    <group>
      <Floor ghost={ghost} />
      {!ghost && <PebbleSea />}
      <Side m={m} side={-1} />
      <Side m={m} side={1} />
      <FarEnd m={m} />
      <Towers m={m} />
      {ghost ? (
        <Stars radius={60} depth={30} count={1500} factor={3} saturation={0} fade speed={0.3} />
      ) : (
        <Sky />
      )}
      {!ghost && <Dust count={60} scale={[10, 4, 14]} position={[0, 2, -2]} size={2.4} speed={0.15} color="#fff1c8" opacity={0.7} />}
    </group>
  )
}

function Floor({ ghost }) {
  const flags = useMemo(() => stoneTexture([182, 160, 120], [9, 20], 'flags'), [])
  const len = Z_NEAR - Z_FAR + 4
  const cz = (Z_NEAR + Z_FAR) / 2
  return ghost ? (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, cz]}>
      <planeGeometry args={[16, len]} />
      <MeshReflectorMaterial resolution={512} blur={[300, 80]} mixBlur={1} mixStrength={6} mirror={0.6} roughness={0.85} depthScale={0.6} minDepthThreshold={0.4} maxDepthThreshold={1.3} color="#141a33" metalness={0.4} />
    </mesh>
  ) : (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, cz]}>
      <planeGeometry args={[16, len]} />
      <meshStandardMaterial map={flags} roughness={0.85} />
    </mesh>
  )
}

// Thousands of numbers, like polished pebbles of onyx, beryl, topaz,
// amethyst and lapis lazuli.
const SEA = { x: 2.0, z0: -1.0, z1: -17, n: 1100 }
function PebbleSea({ ghost }) {
  const ref = useRef()
  const geo = useMemo(() => new THREE.IcosahedronGeometry(0.07, 0), [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.1, flatShading: true }), [])
  useMemo(() => {
    mat.transparent = ghost
    mat.opacity = ghost ? 0.3 : 1
    mat.depthWrite = !ghost
    mat.emissive.set(ghost ? '#26306a' : '#000000')
    mat.needsUpdate = true
  }, [ghost, mat])
  useFrame(() => {
    const mesh = ref.current
    if (!mesh || mesh.userData.ready) return
    const r = rng(19)
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    for (let i = 0; i < SEA.n; i++) {
      o.position.set((r() * 2 - 1) * SEA.x, 0.03 + r() * 0.03, SEA.z0 + r() * (SEA.z1 - SEA.z0))
      o.rotation.set(r() * 6, r() * 6, r() * 6)
      o.scale.setScalar(0.6 + r() * 0.9)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
      mesh.setColorAt(i, c.setHSL(r(), 0.55 + r() * 0.3, 0.35 + r() * 0.3))
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor.needsUpdate = true
    mesh.userData.ready = true
  })
  return (
    <group>
      <instancedMesh ref={ref} args={[geo, mat, SEA.n]} />
      {/* a low stone kerb frames the sea */}
      {[-1, 1].map(sx => (
        <mesh key={sx} position={[sx * (SEA.x + 0.12), 0.05, (SEA.z0 + SEA.z1) / 2]}>
          <boxGeometry args={[0.2, 0.1, SEA.z0 - SEA.z1 + 0.4]} />
          <meshStandardMaterial color={ghost ? '#5d6bb0' : '#cdb88c'} transparent={ghost} opacity={ghost ? 0.25 : 1} />
        </mesh>
      ))}
      <mesh position={[0, 0.05, SEA.z0 + 0.1]}>
        <boxGeometry args={[SEA.x * 2 + 0.44, 0.1, 0.2]} />
        <meshStandardMaterial color={ghost ? '#5d6bb0' : '#cdb88c'} transparent={ghost} opacity={ghost ? 0.25 : 1} />
      </mesh>
    </group>
  )
}

// One side of the courtyard: an arcade of columns and arches, the cloister
// walk behind it, and the building above with windows and gables.
function Side({ m, side }) {
  const x = side * ARCADE_X
  const bays = useMemo(() => {
    const out = []
    for (let z = Z_NEAR; z > Z_FAR; z -= BAY) out.push(z)
    return out
  }, [])
  const len = Z_NEAR - Z_FAR
  const cz = (Z_NEAR + Z_FAR) / 2
  const colGeo = useMemo(() => new THREE.CylinderGeometry(0.15, 0.18, 3.1, 14), [])
  const capGeo = useMemo(() => new THREE.BoxGeometry(0.42, 0.14, 0.42), [])
  // the wall over each bay, with an arch cut out of it
  const archGeo = useMemo(() => {
    const r = BAY / 2 - 0.2
    const H = 2.75
    const sh = new THREE.Shape()
    sh.moveTo(-BAY / 2, 0)
    sh.lineTo(-r, 0)
    sh.absarc(0, 0, r, Math.PI, 0, true)
    sh.lineTo(BAY / 2, 0)
    sh.lineTo(BAY / 2, H)
    sh.lineTo(-BAY / 2, H)
    sh.lineTo(-BAY / 2, 0)
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.34, bevelEnabled: false, curveSegments: 18 })
    g.translate(0, 0, -0.17)
    return g
  }, [])
  const winGeo = useMemo(() => new THREE.PlaneGeometry(0.55, 1.0), [])
  const roofGeo = useMemo(() => new THREE.ConeGeometry(BAY * 0.78, 2.4, 4, 1), [])
  return (
    <group>
      {/* columns and arches */}
      {bays.map(z => (
        <group key={z} position={[x, 0, z]}>
          <mesh geometry={colGeo} material={m.stone} position={[0, 1.55, 0]} />
          <mesh geometry={capGeo} material={m.dark} position={[0, 3.15, 0]} />
          <mesh geometry={capGeo} material={m.dark} position={[0, 0.07, 0]} />
          <mesh geometry={archGeo} material={m.stone} position={[0, 3.2, -BAY / 2]} rotation-y={Math.PI / 2} />
          <mesh geometry={capGeo} material={m.dark} position={[0, 5.98, 0]} scale={[1, 0.6, 1]} />
        </group>
      ))}
      {/* the cloister roof and its back wall */}
      <Block m={m} mat={m.dark} position={[x + side * 1.3, 4.0, cz]} args={[2.6, 0.15, len]} />
      <Block m={m} mat={m.dark} position={[x + side * 2.6, 3.0, cz]} args={[0.3, 6, len]} />
      {/* the upper storeys, set back, with latticed windows and gables */}
      <Block m={m} mat={m.stone} position={[x + side * 0.6, 7.9, cz]} args={[0.4, 4.2, len]} />
      {bays.filter((_, k) => k % 1 === 0).map((z, k) => (
        <group key={z}>
          {[6.7, 8.6].map(y => (
            <mesh key={y} geometry={winGeo} material={m.win} position={[x + side * 0.38, y, z - BAY / 2]} rotation-y={-side * Math.PI / 2} />
          ))}
          {k % 2 === 0 && (
            <mesh geometry={roofGeo} material={m.roof} position={[x + side * 0.9, 11.2, z - BAY]} rotation-y={Math.PI / 4} />
          )}
        </group>
      ))}
    </group>
  )
}

// The far end: a great hall across the courtyard with a doorway, and the
// keep rising behind it.
function FarEnd({ m }) {
  const z = Z_FAR
  return (
    <group>
      <Block m={m} mat={m.stone} position={[0, 5, z]} args={[ARCADE_X * 2 + 5.4, 10, 0.6]} />
      <mesh position={[0, 1.6, z + 0.32]} material={m.win}><planeGeometry args={[1.6, 3.2]} /></mesh>
      {[-3, 0, 3].map(x => (
        <mesh key={x} position={[x, 7, z + 0.32]} material={m.win}><planeGeometry args={[0.7, 1.3]} /></mesh>
      ))}
      <mesh position={[0, 12, z]} rotation-y={Math.PI / 4} material={m.roof}><coneGeometry args={[7.6, 4, 4, 1]} /></mesh>
    </group>
  )
}

// The towers of the Castle, rising beyond the courtyard on every side.
function Towers({ m }) {
  const towers = useMemo(() => {
    const r = rng(7)
    const out = [{ x: 0, z: -58, r: 2.6, h: 30, roof: 9 }]
    for (const [x, z] of [[-9, -52], [9, -52], [-14, -36], [14, -38], [-13, -16], [13, -20], [-12, 2], [12, -2], [-5, -62], [5, -64]]) {
      out.push({ x: x + (r() - 0.5) * 2, z, r: 1.1 + r() * 0.9, h: 15 + r() * 9, roof: 4 + r() * 3 })
    }
    return out
  }, [])
  return (
    <group>
      {towers.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]}>
          <mesh position={[0, t.h / 2, 0]} material={m.stone}>
            <cylinderGeometry args={[t.r, t.r * 1.06, t.h, 18]} />
          </mesh>
          <mesh position={[0, t.h + 0.2, 0]} material={m.dark}><cylinderGeometry args={[t.r * 1.14, t.r * 1.14, 0.4, 18]} /></mesh>
          <mesh position={[0, t.h + 0.4 + t.roof / 2, 0]} material={m.roof}>
            <coneGeometry args={[t.r * 1.22, t.roof, 18]} />
          </mesh>
          {[0.6, 2.2, 3.8, 5.3].map((a, k) => (
            <mesh key={k} position={[Math.sin(a) * t.r * 1.01, t.h * (0.55 + 0.1 * (k % 3)), Math.cos(a) * t.r * 1.01]} rotation-y={a} material={m.win}>
              <planeGeometry args={[0.45, 0.9]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

// A warm afternoon sky: blue overhead, gold at the horizon.
function Sky() {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms: { top: { value: new THREE.Color('#5b82c0') }, mid: { value: new THREE.Color('#a9c0dc') }, low: { value: new THREE.Color('#e6bb86') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP; void main(){ float h = clamp(vP.y, 0.0, 1.0); vec3 c = mix(low, mid, smoothstep(0.0, 0.18, h)); c = mix(c, top, smoothstep(0.18, 0.7, h)); gl_FragColor = vec4(c * 0.78, 1.0); }',
  }), [])
  return (
    <mesh material={mat} position={[0, 0, -20]}>
      <sphereGeometry args={[110, 32, 16]} />
    </mesh>
  )
}

// ── The gems Euclid shows you ─────────────────────────────────────────────

// The book's colours for 24 to 28; primes take their shelf colour.
const BOOK_COLOUR = { 24: '#c8142f', 25: '#2c6be0', 26: '#b98d5f', 27: '#f2b62b', 28: '#18a35c' }
const shelfColour = p => primeColor(Math.max(0, SHELF_PRIMES.indexOf(p)))
const HAMMER_T = 0.32 // the head lands this long after the tap

export function CourtGems() {
  const s = useProof()
  return (
    <group>
      <GemTable />
      {COURT_GEMS.map((n, i) => (
        <CourtGem key={n} n={n} i={i} struck={s.struck.includes(n)} at={s.lastStrike?.n === n ? s.lastStrike.at : 0} live={s.beat === 'courtyard'} />
      ))}
      {s.beat === 'courtyard' && !s.struck.length && <Juggle />}
    </group>
  )
}

// A low stone table the gems rest on.
const TABLE_TOP = GEM_Y - 0.2
export function GemTable() {
  const x0 = gemPos(0).x - 0.32, x1 = gemPos(COURT_GEMS.length - 1).x + 0.32
  const cx = (x0 + x1) / 2, w = x1 - x0
  return (
    <group position={[cx, 0, GEM_Z]}>
      <mesh position={[0, TABLE_TOP - 0.05, 0]}><boxGeometry args={[w, 0.1, 0.56]} /><meshStandardMaterial color="#cdb07a" roughness={0.8} /></mesh>
      <mesh position={[0, TABLE_TOP - 0.13, 0]}><boxGeometry args={[w - 0.12, 0.06, 0.48]} /><meshStandardMaterial color="#a88a5c" roughness={0.8} /></mesh>
      {[-0.42, 0, 0.42].map(f => (
        <group key={f} position={[f * w, 0, 0]}>
          <mesh position={[0, (TABLE_TOP - 0.16) / 2, 0]}><cylinderGeometry args={[0.09, 0.12, TABLE_TOP - 0.16, 12]} /><meshStandardMaterial color="#e2cc9c" roughness={0.9} /></mesh>
          <mesh position={[0, 0.04, 0]}><boxGeometry args={[0.3, 0.08, 0.3]} /><meshStandardMaterial color="#b89766" roughness={0.8} /></mesh>
        </group>
      ))}
    </group>
  )
}

function CourtGem({ n, i, struck, at, live }) {
  const pieces = useMemo(() => factorSmall(n), [n])
  const prime = pieces.length === 1
  const base = useMemo(() => gemPos(i), [i])
  const gem = useRef()
  const label = useRef()
  const shards = useRef([])
  const hoverRef = useRef(false)
  const setHover = on => {
    hoverRef.current = on && live && !struck
    document.body.style.cursor = hoverRef.current ? 'pointer' : ''
  }
  const struckAt = useRef(0)
  if (struck && !struckAt.current) struckAt.current = at || Date.now() - 5000
  const spots = useMemo(() => pieces.map((_, k) => {
    // a neat row on the table, in front of where the gem stood
    const off = (k - (pieces.length - 1) / 2) * 0.125
    return new THREE.Vector3(base.x + off, TABLE_TOP + 0.07, base.z + 0.14)
  }), [pieces, base, i])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const since = struckAt.current ? (Date.now() - struckAt.current) / 1000 : -1
    const g = gem.current
    if (!g) return
    const hover = hoverRef.current
    if (prime) {
      // it rings instead of breaking
      const ring = since > HAMMER_T ? Math.exp(-(since - HAMMER_T) * 3) : 0
      g.scale.setScalar(1 + Math.sin(since * 40) * 0.08 * ring + (hover ? 0.08 : 0))
      g.position.set(base.x, base.y + Math.sin(t * 1.4 + i) * 0.02, base.z)
      g.rotation.y = t * 0.4
    } else {
      const gone = since > HAMMER_T
      g.visible = !gone
      g.position.set(base.x + (since > 0 && !gone ? Math.sin(since * 70) * 0.02 : 0), base.y + Math.sin(t * 1.4 + i) * 0.02, base.z)
      g.rotation.y = t * 0.3 + i
      g.scale.setScalar(hover ? 1.1 : 1)
      shards.current.forEach((p, k) => {
        if (!p) return
        const f = ease(clamp01((since - HAMMER_T) / 0.55))
        p.visible = since > HAMMER_T
        p.position.lerpVectors(base, spots[k], f)
        p.position.y = base.y + (spots[k].y - base.y) * f + Math.sin(f * Math.PI) * 0.35
      })
    }
  })
  return (
    <group>
      <group
        ref={gem}
        position={base.toArray()}
        onClick={e => { e.stopPropagation(); proof.strikeGem(n) }}
        onPointerOver={() => setHover(true)}
        onPointerOut={() => setHover(false)}
      >
        {prime ? (
          <Jewel color={shelfColour(n)} radius={0.15} opacity={0.6} />
        ) : (
          <mesh>
            <icosahedronGeometry args={[0.17, 0]} />
            <meshPhysicalMaterial color={BOOK_COLOUR[n]} roughness={0.1} clearcoat={1} transmission={0.25} thickness={0.3} flatShading emissive={BOOK_COLOUR[n]} emissiveIntensity={0.15} />
          </mesh>
        )}
        <mesh visible={false}><sphereGeometry args={[0.28, 8, 8]} /></mesh>
      </group>
      {/* the pieces it breaks into */}
      {!prime && pieces.map((p, k) => (
        <group key={k} ref={el => (shards.current[k] = el)} visible={false}>
          <Jewel color={shelfColour(p)} radius={0.085} opacity={0.6} />
          <Billboard position={[0, 0.16, 0]}>
            <Text font={fontUrl} fontSize={0.09} color="#fffaf0" outlineWidth={0.004} outlineColor={INK}>{String(p)}</Text>
          </Billboard>
        </group>
      ))}
      <Billboard ref={label} position={[base.x, base.y + 0.24, base.z]} visible={live}>
        <Text font={fontUrl} fontSize={0.18} color={GOLD} outlineWidth={0.006} outlineColor={INK} anchorY="bottom">
          {String(n)}
        </Text>
        {struck && !prime && (
          <Text font={fontUrl} position={[0, 0.2, 0]} fontSize={0.125} color="#fff1d0" outlineWidth={0.005} outlineColor={INK} anchorY="bottom">
            {pieces.join('×')}
          </Text>
        )}
        {struck && prime && (
          <Text font={fontUrl} position={[0, 0.2, 0]} fontSize={0.125} color="#bff6ee" outlineWidth={0.005} outlineColor={INK} anchorY="bottom">
            prime!
          </Text>
        )}
      </Billboard>
      {struck && <MiniHammer at={struckAt.current} base={base} bounce={prime} />}
      {struck && <Burst key={struckAt.current} light={false} position={base} color={prime ? '#bff6ee' : BOOK_COLOUR[n]} size={0.35} sparks={prime ? 10 : 18} duration={0.9} delay={HAMMER_T} />}
    </group>
  )
}

// A small hammer swings down on the gem; on a prime it bounces back up.
function MiniHammer({ at, base, bounce }) {
  const pivot = useRef()
  const mat = useRef([])
  useFrame(() => {
    const t = (Date.now() - at) / 1000
    if (!pivot.current) return
    const down = t < HAMMER_T ? ease(t / HAMMER_T) : 1
    const back = bounce && t > HAMMER_T ? Math.sin(Math.min(1, (t - HAMMER_T) / 0.35) * Math.PI) * 0.7 : 0
    pivot.current.rotation.z = -0.9 + down * 1.55 - back
    const fade = 1 - clamp01((t - 0.8) / 0.4)
    pivot.current.visible = fade > 0.01
    mat.current.forEach(m => m && (m.opacity = fade))
  })
  return (
    <group ref={pivot} position={[base.x + 0.55, base.y + 0.05, base.z]}>
      <mesh position={[-0.27, 0, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.018, 0.022, 0.55, 8]} />
        <meshStandardMaterial ref={el => (mat.current[0] = el)} color="#6b4423" roughness={0.6} transparent />
      </mesh>
      <mesh position={[-0.55, 0, 0]}>
        <boxGeometry args={[0.08, 0.16, 0.08]} />
        <meshStandardMaterial ref={el => (mat.current[1] = el)} color="#8f939c" metalness={0.9} roughness={0.3} transparent />
      </mesh>
    </group>
  )
}

// Before you arrive, Euclid is playing with a few primes: they circle his
// hand.
function Juggle() {
  const ref = useRef()
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ref.current.children.forEach((c, k) => {
      const a = t * 1.6 + (k / 3) * Math.PI * 2
      c.position.set(Math.cos(a) * 0.32, Math.sin(a * 2) * 0.08 + Math.sin(a) * 0.12, Math.sin(a) * 0.32)
    })
  })
  return (
    <group ref={ref} position={[-1.7, 1.5, 1.9]}>
      {[2, 3, 5].map(p => <Jewel key={p} color={shelfColour(p)} radius={0.07} opacity={0.6} />)}
    </group>
  )
}

// ── The first hundred numbers ─────────────────────────────────────────────

const SP = 0.3
const isPrime = n => n > 1 && factorSmall(n).length === 1
const APPEAR = 6.5 // seconds for all hundred to appear
const TALLY_AT = 7.2


// A soft-edged smoke panel, so the floating numbers have something dark behind
// them without a hard rectangle.
let softTex
export function softEdge() {
  if (softTex) return softTex
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  g.filter = 'blur(18px)'
  g.fillStyle = '#0a0c1c'
  g.fillRect(30, 30, 196, 196)
  g.fillRect(30, 30, 196, 196)
  softTex = new THREE.CanvasTexture(c)
  softTex.colorSpace = THREE.SRGBColorSpace
  return softTex
}

export function NumberGrid() {
  const s = useProof()
  const group = useRef()
  const cells = useRef([])
  const glow = useRef()
  useFrame(() => {
    const since = (Date.now() - s.beatAt) / 1000
    const fade = s.beat === 'trial' ? 1 - clamp01(since / 1.2) : 1
    const t = s.beat === 'trial' ? 99 : since
    group.current.visible = fade > 0.01
    group.current.scale.setScalar(0.9 + 0.1 * fade)
    cells.current.forEach((c, k) => {
      if (!c) return
      const a = clamp01((t - (k / 100) * APPEAR) / 0.35)
      c.scale.setScalar(ease(a) * fade)
      c.visible = a > 0
    })
    if (glow.current) glow.current.opacity = 0.95 * fade
  })
  return (
    <group ref={group} position={GRID.toArray()}>
      <mesh position={[0, 0, -0.03]}>
        <planeGeometry args={[SP * 10 + 1.2, SP * 10 + 1.4]} />
        <meshBasicMaterial ref={glow} map={softEdge()} toneMapped={false} transparent opacity={0.95} depthWrite={false} />
      </mesh>
      <Text font={fontUrl} position={[0, SP * 5 + 0.08, 0]} fontSize={0.13} color={GOLD} letterSpacing={0.12} outlineWidth={0.003} outlineColor={INK}>
        THE FIRST HUNDRED NUMBERS
      </Text>
      {Array.from({ length: 100 }, (_, k) => {
        const n = k + 1
        const x = ((k % 10) - 4.5) * SP
        const y = (4.5 - Math.floor(k / 10)) * SP - 0.08
        const p = isPrime(n)
        return (
          <group key={n} position={[x, y, 0]} ref={el => (cells.current[k] = el)}>
            {p && (
              <mesh position={[0, 0, -0.01]}>
                <circleGeometry args={[0.125, 24]} />
                <meshBasicMaterial color={primeColor(SHELF_PRIMES.indexOf(n)).multiplyScalar(0.95)} toneMapped={false} />
              </mesh>
            )}
            <Text font={fontUrl} fontSize={p ? 0.135 : 0.115} color={p ? INK : '#9097bd'} anchorX="center" anchorY="middle">
              {String(n)}
            </Text>
          </group>
        )
      })}
      <Tally />
    </group>
  )
}

// Primes per hundred, thinning out as the numbers grow.
const BARS = [
  ['1st hundred', 25],
  ['10th hundred', 14],
  ['near a million', 7],
  ['near a billion', 5],
  ['near a billion billion', 2],
  ['further still…', null],
]
function Tally() {
  const s = useProof()
  const bars = useRef([])
  const q = useRef()
  const all = useRef()
  useFrame(({ clock }) => {
    const since = s.beat === 'trial' ? 99 : (Date.now() - s.beatAt) / 1000
    all.current.visible = since > TALLY_AT
    bars.current.forEach((b, k) => {
      if (!b) return
      const a = ease(clamp01((since - TALLY_AT - k * 0.6) / 0.5))
      b.scale.set(1, Math.max(0.001, a), 1)
      b.visible = a > 0
    })
    if (q.current) q.current.scale.setScalar(since > TALLY_AT + BARS.length * 0.6 ? 1 + Math.sin(clock.elapsedTime * 4) * 0.12 : 0.001)
  })
  const W = 0.42
  const H = 0.075
  return (
    <group ref={all} position={[TALLY.x - GRID.x, TALLY.y - GRID.y, 0]}>
      <mesh position={[(BARS.length * W) / 2 - W / 2, 0.95, -0.03]}>
        <planeGeometry args={[BARS.length * W + 1.1, 3.5]} />
        <meshBasicMaterial map={softEdge()} toneMapped={false} transparent opacity={0.95} depthWrite={false} />
      </mesh>
      <Text font={fontUrl} position={[(BARS.length * W) / 2 - W / 2, 2.15, 0]} fontSize={0.12} color={GOLD} letterSpacing={0.08} outlineWidth={0.003} outlineColor={INK} textAlign="center" maxWidth={2.6}>
        {'PRIMES IN EACH HUNDRED'}
      </Text>
      {BARS.map(([label, v], k) => (
        <group key={label} position={[k * W, 0, 0]}>
          {v != null ? (
            <group ref={el => (bars.current[k] = el)}>
              <mesh position={[0, (v * H) / 2, 0]}>
                <planeGeometry args={[W * 0.62, v * H]} />
                <meshBasicMaterial color={new THREE.Color('#ffc861').multiplyScalar(1.1)} toneMapped={false} />
              </mesh>
              <Text font={fontUrl} position={[0, v * H + 0.1, 0]} fontSize={0.13} color="#fffaf0" outlineWidth={0.004} outlineColor={INK}>{String(v)}</Text>
            </group>
          ) : (
            <group ref={q} position={[0, 0.25, 0]}>
              <Text font={fontUrl} fontSize={0.34} color={GOLD} outlineWidth={0.006} outlineColor={INK}>?</Text>
            </group>
          )}
          <Text font={fontUrl} position={[0, -0.08, 0]} fontSize={0.1} color="#eef0ff" maxWidth={W * 0.98} textAlign="center" anchorY="top" lineHeight={1.05}>
            {label}
          </Text>
        </group>
      ))}
    </group>
  )
}

// ── The way out becomes the key ───────────────────────────────────────────

// Back in the real courtyard, the door you escaped through folds in on itself
// and becomes the key of Contradiction, a black iron cross with a gold
// medallion: Q.E.D.
export function QEDKey({ at, position }) {
  const door = useRef()
  const key = useRef()
  const halo = useRef()
  const haloTex = useMemo(() => haloTexture(), [])
  const FOLD = 1.3
  useFrame(({ clock }) => {
    const t = (Date.now() - at) / 1000
    const T = clock.elapsedTime
    const f = ease(clamp01((t - FOLD) / 0.9))
    door.current.visible = f < 1
    door.current.scale.set(1 - f, 1 - f * 0.6, 1 - f)
    door.current.rotation.y = f * 3
    const k = ease(clamp01((t - FOLD - 0.6) / 0.9))
    key.current.visible = k > 0
    key.current.scale.setScalar(Math.max(0.001, k) * 1.25)
    key.current.position.y = 1.65 + Math.sin(T * 1.2) * 0.04
    key.current.rotation.y = Math.sin(T * 0.6) * 0.35
    halo.current.material.opacity = 0.4 * k
    halo.current.scale.setScalar(1 + Math.sin(T * 1.4) * 0.04)
  })
  const iron = { color: '#1d1e24', metalness: 0.85, roughness: 0.35 }
  const gold = { color: '#ffd36b', metalness: 0.6, roughness: 0.25, emissive: '#b07a1a', emissiveIntensity: 0.45 }
  return (
    <group position={position}>
      {/* the door, glowing, before it folds away */}
      <group ref={door}>
        <mesh position={[0, 1.4, 0]}><planeGeometry args={[1.3, 2.8]} /><meshBasicMaterial color={[2.2, 1.8, 1.1]} toneMapped={false} /></mesh>
        <mesh position={[0, 1.45, -0.02]}><boxGeometry args={[1.55, 3.0, 0.1]} /><meshStandardMaterial color="#d9ae52" metalness={0.8} roughness={0.3} /></mesh>
      </group>
      <mesh ref={halo} position={[0, 1.55, -0.3]}>
        <circleGeometry args={[1.2, 64]} />
        <meshBasicMaterial color="#fff2c8" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} alphaMap={haloTex} />
      </mesh>
      <group ref={key} visible={false}>
        {/* the cross: shaft, arms, and the bit at the bottom */}
        <mesh position={[0, -0.25, 0]}><boxGeometry args={[0.07, 0.95, 0.05]} /><meshStandardMaterial {...iron} /></mesh>
        <mesh position={[0, -0.12, 0]}><boxGeometry args={[0.46, 0.07, 0.05]} /><meshStandardMaterial {...iron} /></mesh>
        <mesh position={[0.08, -0.62, 0]}><boxGeometry args={[0.16, 0.06, 0.05]} /><meshStandardMaterial {...iron} /></mesh>
        <mesh position={[0.06, -0.52, 0]}><boxGeometry args={[0.12, 0.05, 0.05]} /><meshStandardMaterial {...iron} /></mesh>
        {/* the medallion head */}
        <group position={[0, 0.42, 0]}>
          <mesh rotation-x={Math.PI / 2}><cylinderGeometry args={[0.3, 0.3, 0.05, 64]} /><meshPhysicalMaterial {...gold} clearcoat={1} /></mesh>
          <mesh position={[0, 0, 0.028]}><torusGeometry args={[0.26, 0.01, 8, 64]} /><meshStandardMaterial color="#8a5a10" metalness={0.9} roughness={0.3} /></mesh>
          <Text font={fontUrl} position={[0, 0, 0.03]} fontSize={0.13} color="#2e1800" anchorX="center" anchorY="middle" letterSpacing={0.04}>Q.E.D.</Text>
          <mesh position={[0, 0, -0.028]} rotation-y={Math.PI}><circleGeometry args={[0.001, 3]} /></mesh>
        </group>
        <Billboard position={[0, 1.05, 0]}>
          <Text font={fontUrl} fontSize={0.15} color={GOLD} outlineWidth={0.006} outlineColor={INK} textAlign="center" maxWidth={2.6}>
            There are infinitely many prime numbers.
          </Text>
        </Billboard>
        <Dust count={50} scale={[1.6, 1.6, 0.8]} position={[0, 0.2, 0]} size={3} speed={0.4} color="#ffe6a8" />
      </group>
      <Burst position={new THREE.Vector3(0, 1.5, 0)} color="#ffd98a" size={1.2} sparks={36} duration={1.4} delay={FOLD + 0.5} />
    </group>
  )
}
