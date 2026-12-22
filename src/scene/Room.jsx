import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Billboard, MeshReflectorMaterial, Stars, Text, Trail } from '@react-three/drei'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import fontUrl from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-700-normal.woff?url'
import * as proof from '../game/proof.js'
import { SHELF_PRIMES } from '../game/proof.js'
import { EXIT, HAND, SHELF_X, TARGETS, shelfPos } from './places.js'
import EuclidGame from './EuclidGame.jsx'
import EuclidOriginal from './Euclid.jsx'
import { useLook } from '../euclid/look.js'
import { Burst, Dust, GOLD, INK, Jewel, JewelLights, Motes, primeColor } from './Gems.jsx'
import { stoneTexture, woodTexture } from './textures.js'
import Courtyard, { CourtGems, NumberGrid, QEDKey } from './Courtyard.jsx'
import Trial from './Trial.jsx'

const useProof = () => useSyncExternalStore(proof.subscribe, proof.getState)

const ease = t => t * t * (3 - 2 * t)
const SQUARE = w => w * w
// The hammer lands this long after the strike.
const IMPACT = 0.42
const sinceStrike = () => (Date.now() - proof.getState().struckAt) / 1000
const clamp01 = t => Math.min(1, Math.max(0, t))
// Inside the door: the ghostly, pretend copy of the courtyard.
const GHOST_BEATS = ['shelf', 'one', 'test', 'pearl', 'escape']
const isGhost = s => GHOST_BEATS.includes(s.beat)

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
    if (s.beat === 'courtyard' || s.beat === 'line' || s.beat === 'trial') {
      if (aspect < 1) { pos = [0.6, 2.3, 9.6]; at = [0.6, 1.7, -0.4] }
      else { pos = [0.35, 1.85, 6.2]; at = [0.35, 1.35, -0.6] }
    }
    else if (s.beat === 'door' && s.done.door) { pos = [0, 1.62, 0.7]; at = [0, 1.6, -3] }
    else if (s.beat === 'door') { const dx = aspect < 1 ? -0.5 : 0; pos = [dx, 2.0, aspect < 1 ? 8.5 : 7.0]; at = [dx, 2.05, 0] }
    else if (s.beat === 'done') { pos = aspect < 1 ? [0.85, 1.8, -3.4] : [0.85, 1.75, -5.3]; at = [0.85, 1.75, -9] }
    else if (aspect < 1) { pos = [-0.1, 2.0, 1.4]; at = [-0.35, 1.25, -6.5] }
    else { pos = [1.25, 1.95, -0.3]; at = [-0.85, 1.2, -6.5] }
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
    // the hammer blow
    const hit = s.struckAt ? (Date.now() - s.struckAt) / 1000 - IMPACT : -1
    if (hit > 0 && hit < 0.45) {
      const a = 0.06 * (1 - hit / 0.45) ** 2
      camera.position.x += Math.sin(hit * 90) * a
      camera.position.y += Math.cos(hit * 77) * a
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

// ── Euclid's door ─────────────────────────────────────────────────────────

// He conjures it: a free-standing doorway rises out of the flagstones. Through
// it lies the pretend world.
const RISE = 1.8
function Door() {
  const s = useProof()
  const rise = useRef()
  const hinge = useRef()
  const glow = useHighlight('door')
  const plaque = useRef()
  const portal = useRef()
  const wood = useMemo(() => woodTexture(), [])
  useFrame(({ clock }, dt) => {
    const since = (Date.now() - s.beatAt) / 1000
    rise.current.position.y = -3.9 * (1 - ease(clamp01(since / RISE)))
    const target = s.done.door ? -1.9 : 0
    hinge.current.rotation.y += (target - hinge.current.rotation.y) * (1 - Math.exp(-dt * 2.5))
    const waiting = !s.done.door
    plaque.current.emissiveIntensity = 0.55 + glow.current * 0.35 + (waiting ? 0.06 + 0.06 * Math.sin(clock.elapsedTime * 2.5) : 0)
    portal.current.uniforms.t.value = clock.elapsedTime
  })
  const pierMat = <meshStandardMaterial color="#e2cc9c" roughness={0.85} />
  const gold = { color: '#d9ae52', metalness: 0.85, roughness: 0.3, emissive: '#6b4a12', emissiveIntensity: 0.35 }
  return (
    <group>
      <group ref={rise}>
        {/* stone piers and a lintel */}
        {[-1.32, 1.32].map(x => (
          <mesh key={x} position={[x, 2.05, 0]}><boxGeometry args={[0.5, 4.1, 0.5]} />{pierMat}</mesh>
        ))}
        <mesh position={[0, 4.35, 0]}><boxGeometry args={[3.14, 0.5, 0.5]} />{pierMat}</mesh>
        {/* a gold arch and pilasters frame the door */}
        {[-1.02, 1.02].map(x => (
          <group key={x} position={[x, 0, 0.3]}>
            <mesh position={[0, 1.55, 0]}><boxGeometry args={[0.2, 3.1, 0.12]} /><meshStandardMaterial {...gold} /></mesh>
          </group>
        ))}
        <mesh position={[0, 3.12, 0.3]}><torusGeometry args={[1.02, 0.06, 12, 48, Math.PI]} /><meshStandardMaterial {...gold} /></mesh>
        <mesh position={[0, 3.12, 0.02]}><circleGeometry args={[1.1, 48, 0, Math.PI]} /><meshStandardMaterial color="#141933" roughness={0.9} /></mesh>
        <mesh position={[0, 3.12, -0.02]} rotation-y={Math.PI}><circleGeometry args={[1.1, 48, 0, Math.PI]} /><meshStandardMaterial color="#141933" roughness={0.9} /></mesh>
        <Text font={fontUrl} position={[0, 3.5, 0.3]} fontSize={0.085} color={GOLD} letterSpacing={0.2} outlineWidth={0.003} outlineColor={INK}>
          REDUCTIO AD ABSURDUM
        </Text>
        {/* through the doorway: the pretend world, shimmering */}
        <mesh position={[0, 1.55, 0.02]}>
          <planeGeometry args={[1.62, 3.1]} />
          <shaderMaterial ref={portal} toneMapped={false} uniforms={{ t: { value: 0 } }}
            vertexShader="varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }"
            fragmentShader="varying vec2 vUv; uniform float t; void main(){ vec2 p = vUv - 0.5; p.x *= 0.52; float r = length(p); float a = atan(p.y, p.x); float s = sin(a * 5.0 + r * 28.0 - t * 2.5) * 0.5 + 0.5; float core = smoothstep(0.55, 0.0, r); vec3 c = mix(vec3(0.12, 0.16, 0.45), vec3(0.75, 0.85, 1.6), s * core + core * 0.4); gl_FragColor = vec4(c, 1.0); }" />
        </mesh>
        <group ref={hinge} position={[-0.8, 0, 0.12]}>
          <mesh position={[0.8, 1.55, 0]} onClick={proof.openDoor} onPointerOver={() => (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
            <boxGeometry args={[1.6, 3.1, 0.1]} />
            <meshStandardMaterial map={wood} roughness={0.75} />
          </mesh>
          {[0.55, 2.55].map(y => (
            <mesh key={y} position={[0.8, y, 0.06]}><boxGeometry args={[1.6, 0.09, 0.02]} /><meshStandardMaterial color="#1c1d22" metalness={0.8} roughness={0.45} /></mesh>
          ))}
          {[0.55, 2.55].flatMap(y => [0.12, 1.48].map(x => (
            <mesh key={`${x}${y}`} position={[x, y, 0.075]}><sphereGeometry args={[0.03, 10, 10]} /><meshStandardMaterial color="#2a2b30" metalness={0.9} roughness={0.3} /></mesh>
          )))}
          {/* the plaque */}
          <mesh position={[0.8, 1.95, 0.065]}><boxGeometry args={[1.32, 0.5, 0.025]} /><meshStandardMaterial ref={plaque} color="#f6e3b0" metalness={0.1} roughness={0.6} emissive="#f2d896" /></mesh>
          <mesh position={[0.8, 1.95, 0.06]}><boxGeometry args={[1.4, 0.58, 0.02]} /><meshStandardMaterial color="#8a6420" metalness={0.8} roughness={0.35} /></mesh>
          <Text font={fontUrl} position={[0.8, 1.95, 0.08]} fontSize={0.088} color="#0a0500" fontWeight={700} textAlign="center" maxWidth={1.5} lineHeight={1.25} letterSpacing={0} anchorX="center" anchorY="middle">
            {'SUPPOSE THERE ARE ONLY\nFINITELY MANY PRIMES'}
          </Text>
          <mesh position={[1.38, 1.45, 0.09]}><torusGeometry args={[0.07, 0.013, 8, 24]} /><meshStandardMaterial color="#2a2b30" metalness={0.9} roughness={0.3} /></mesh>
        </group>
      </group>
      <Burst position={new THREE.Vector3(0, 0.3, 0.4)} color="#ffd98a" size={1.4} sparks={30} duration={1.6} delay={RISE - 0.2} />
      <Dust count={30} scale={[3, 0.6, 1]} position={[0, 0.3, 0.4]} size={3} speed={0.6} color="#e9d6ae" />
    </group>
  )
}

// A wall torch: an iron bracket, a flickering flame and its light.
function Torch({ position }) {
  const flame = useRef()
  const light = useRef()
  const seed = useMemo(() => Math.random() * 10, [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 9 + seed
    const f = 0.85 + Math.sin(t) * 0.07 + Math.sin(t * 2.7) * 0.05 + Math.sin(t * 5.3) * 0.03
    if (flame.current) { flame.current.scale.set(1, f * 1.1, 1); flame.current.rotation.z = Math.sin(t * 0.7) * 0.08 }
    if (light.current) light.current.intensity = 5.5 * f
  })
  return (
    <group position={position}>
      <mesh position={[0, -0.18, -0.08]} rotation-x={0.35}><cylinderGeometry args={[0.035, 0.025, 0.42, 8]} /><meshStandardMaterial color="#2a2b30" metalness={0.8} roughness={0.4} /></mesh>
      <mesh position={[0, 0.04, 0]}><cylinderGeometry args={[0.09, 0.05, 0.12, 12]} /><meshStandardMaterial color="#2a2b30" metalness={0.8} roughness={0.4} /></mesh>
      <group ref={flame} position={[0, 0.12, 0]}>
        <mesh position={[0, 0.1, 0]}><coneGeometry args={[0.075, 0.26, 12]} /><meshBasicMaterial color={[3, 1.5, 0.4]} toneMapped={false} transparent opacity={0.9} /></mesh>
        <mesh position={[0, 0.06, 0]}><sphereGeometry args={[0.06, 12, 12]} /><meshBasicMaterial color={[3, 2.4, 1.2]} toneMapped={false} /></mesh>
      </group>
      <pointLight ref={light} position={[0, 0.25, 0.25]} color="#ffb062" distance={6} decay={1.6} />
      <Dust count={10} scale={[0.25, 0.8, 0.25]} position={[0, 0.5, 0]} size={2} speed={1.2} color="#ffb062" />
    </group>
  )
}

// ── The ghost room ────────────────────────────────────────────────────────

function GhostRoom() {
  const s = useProof()
  return (
    <group>
      <Shelf />
      <Billboard position={[-2.1, 3.05, -4.2]}>
        <Text font={fontUrl} fontSize={0.21} color={GOLD} letterSpacing={0.04} outlineWidth={0.006} outlineColor={INK}>Primes (All Of Them)</Text>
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
      <Dust count={70} scale={[6, 3, 14]} position={[0, 1.6, -7]} size={2.2} speed={0.2} color="#ffe2a8" opacity={0.6} />
      <Dust count={50} scale={[6, 4, 20]} position={[0, 2, -12]} size={1.6} speed={0.15} color="#9fb4ff" opacity={0.5} />
      {s.done.shelf && <Burst position={HAND} color="#ffb347" size={1} sparks={32} />}
      {s.done.one && <Burst key="one" position={HAND} color="#40f0dc" size={1.1} sparks={34} />}
      {s.done.pearl && <Burst key="pearl" position={HAND} color="#7ff8ea" size={1.15} sparks={40} duration={1.3} delay={IMPACT} />}
      {s.done.pearl && s.beat === 'pearl' && <Hammer />}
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
        <meshStandardMaterial ref={plank} color="#2a1d14" emissive="#ffd27a" roughness={0.5} metalness={0.2} />
      </mesh>
      <mesh position={[SHELF_X + 0.28, 0.86, -20.5]}>
        <boxGeometry args={[0.02, 0.075, 37.5]} />
        <meshBasicMaterial color="#e2b257" toneMapped={false} />
      </mesh>
      {SHELF_PRIMES.map((p, i) => <ShelfPrime key={p} p={p} i={i} glow={glow} />)}
    </group>
  )
}

function ShelfPrime({ p, i, glow }) {
  const s = useProof()
  const ref = useRef()
  const core = useRef()
  const fall = useRef({ v: 0, y: 0, delay: Math.random() * 1.2 })
  const color = useMemo(() => primeColor(i), [i])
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
    const pulse = 0.45 + 0.08 * Math.sin(Date.now() / 700 + i * 1.3) + glow.current * 0.25 + (testable ? 0.1 + 0.08 * Math.sin(Date.now() / 300 + i) : 0)
    core.current.scale.setScalar(pulse)
  })
  return (
    <group ref={ref}>
      <mesh
        onClick={e => { e.stopPropagation(); proof.testPrime(p) }}
        onPointerOver={() => testable && (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <sphereGeometry args={[0.25, 12, 12]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <Jewel color={color} coreRef={core} />
      <Billboard position={[0, 0.4, 0]}>
        <Text font={fontUrl} fontSize={0.18} color={GOLD} outlineWidth={0.005} outlineColor={INK}>{String(p)}</Text>
      </Billboard>
    </group>
  )
}

// Holding the shelf: every prime peels off as a comet in its own colour,
// spirals in and fuses in the hand, and the product counts up as they land.
const N_PRIMES = SHELF_PRIMES.length
const launchOf = i => (i / N_PRIMES) * 0.75
const flightOf = (spin, i) => clamp01((spin - launchOf(i)) / 0.25)

function SpinSwarm() {
  const s = useProof()
  const active = s.beat === 'shelf' && s.spin > 0 && !s.done.shelf
  if (!active) return null
  const landed = SHELF_PRIMES.filter((_, i) => flightOf(s.spin, i) >= 1)
  let product = 1n
  for (const p of landed) product *= BigInt(p)
  const shown = landed.length > 6 ? ['…', ...landed.slice(-4)] : landed
  return (
    <group>
      <Comets />
      <FormingCore fill={landed.length / N_PRIMES} />
      {landed.length > 0 && (
        <Billboard position={[HAND.x, HAND.y + 1.05, HAND.z]}>
          <Text font={fontUrl} fontSize={0.13} color={GOLD} outlineWidth={0.005} outlineColor={INK} anchorY="bottom">
            {landed.length > 6 ? `2 × 3 × 5 × ${shown.join(' × ')}` : shown.join(' × ')}
          </Text>
          <Text font={fontUrl} position={[0, -0.06, 0]} fontSize={0.085} color="#ffe9c0" outlineWidth={0.004} outlineColor={INK} anchorY="top" maxWidth={2.6} textAlign="center" lineHeight={1.15}>
            {`= ${product}`}
          </Text>
        </Billboard>
      )}
    </group>
  )
}

const Comets = memo(() => SHELF_PRIMES.map((p, i) => <Comet key={p} i={i} />))

function Comet({ i }) {
  const ref = useRef()
  const color = useMemo(() => primeColor(i), [i])
  const hot = useMemo(() => color.clone().multiplyScalar(2.4), [color])
  const from = useMemo(() => shelfPos(i), [i])
  useFrame(({ clock }) => {
    const t = flightOf(proof.getState().spin, i)
    const m = ref.current
    if (!m) return
    const e = ease(t)
    // a clean arc up off the shelf and down into the hand
    m.position.copy(from).lerp(HAND, e)
    m.position.y += Math.sin(e * Math.PI) * (0.5 + (i % 5) * 0.12)
    m.position.z += Math.sin(e * Math.PI) * 0.35
    m.scale.setScalar(t <= 0 || t >= 1 ? 0.0001 : 1 - e * 0.5)
  })
  return (
    <Trail width={0.6} length={3} decay={1.6} color={color} attenuation={SQUARE}>
      <mesh ref={ref} position={from}>
        <sphereGeometry args={[0.09, 12, 12]} />
        <meshBasicMaterial color={hot} toneMapped={false} />
      </mesh>
    </Trail>
  )
}

// The orange number gathering itself in the hand as the primes arrive.
function FormingCore({ fill }) {
  const ref = useRef()
  useFrame(({ clock }) => {
    if (!ref.current) return
    ref.current.scale.setScalar(0.04 + fill * 0.13 + Math.sin(clock.elapsedTime * 18) * 0.008 * fill)
    ref.current.rotation.y = clock.elapsedTime * 3
  })
  return (
    <group position={HAND}>
      <mesh ref={ref}>
        <icosahedronGeometry args={[1, 1]} />
        <meshBasicMaterial color={[1.6, 0.6, 0.12]} toneMapped={false} />
      </mesh>
      <pointLight intensity={1 + fill * 5} color="#ffae50" distance={5} />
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
  const cage = useRef()
  const core = useRef()
  const orangeGlow = useHighlight('orange')
  const turqGlow = useHighlight('turquoise')
  const orange = useMemo(() => new THREE.IcosahedronGeometry(0.5, 1), [])
  const turq = useMemo(() => lumpy(0.56, 1, 0.12, 3.1), [])
  const alive = s.done.shelf && s.beat !== 'done'
  const show = alive && !s.done.pearl
  const isTurq = s.done.one
  const whole = useRef()
  const scale = useRef(0)
  const flash = useRef(0)
  const prevTurq = useRef(isTurq)
  useEffect(() => {
    if (isTurq && !prevTurq.current) flash.current = 1
    prevTurq.current = isTurq
  }, [isTurq])
  const strikeable = s.beat === 'pearl' && !s.done.pearl
  useFrame(({ clock }, dt) => {
    const smashed = s.done.pearl && sinceStrike() > IMPACT
    if (whole.current) whole.current.visible = !smashed
    // struck: it shudders under the falling hammer, then is simply gone
    const target = alive && !smashed ? 1 : 0
    scale.current += (target - scale.current) * (1 - Math.exp(-dt * 5))
    if (s.done.pearl && !smashed && whole.current) whole.current.position.x = Math.sin(clock.elapsedTime * 80) * 0.03
    flash.current = Math.max(0, flash.current - dt * 1.5)
    if (!ref.current) return
    const pop = 1 + flash.current * 0.35 + Math.sin(clock.elapsedTime * 1.7) * 0.02
    ref.current.scale.setScalar(scale.current * pop)
    ref.current.rotation.y += dt * (isTurq ? 0.35 : 0.5)
    ref.current.rotation.x += dt * 0.12
    if (cage.current) {
      cage.current.scale.setScalar(scale.current * (1 + flash.current * 0.6))
      cage.current.rotation.y -= dt * 0.25
      cage.current.rotation.z += dt * 0.1
    }
    const g = isTurq ? turqGlow.current : orangeGlow.current
    mat.current.emissiveIntensity = 0.35 + g * 1.2 + flash.current * 3 + (strikeable ? 0.35 + 0.3 * Math.sin(clock.elapsedTime * 6) : 0)
    if (core.current) core.current.scale.setScalar(scale.current * (0.3 + g * 0.08 + Math.sin(clock.elapsedTime * 2.2) * 0.02))
  })
  if (!alive) return null
  const label = isTurq ? '(2 × 3 × 5 × 7 × 11 × … all of them) + 1' : '2 × 3 × 5 × 7 × 11 × … all of them'
  return (
    <group position={HAND} scale={0.72}>
    <group ref={whole}>
      <mesh ref={core}>
        <sphereGeometry args={[1, 24, 24]} />
        <meshBasicMaterial color={isTurq ? [0.5, 2.4, 2.2] : [2.6, 1.4, 0.4]} toneMapped={false} />
      </mesh>
      <mesh
        ref={ref}
        geometry={isTurq ? turq : orange}
        onClick={e => { e.stopPropagation(); proof.strike() }}
        onPointerOver={() => strikeable && (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <meshPhysicalMaterial
          ref={mat}
          color={isTurq ? '#29d9c8' : '#ffad33'}
          emissive={isTurq ? '#0fa89a' : '#ff7a00'}
          flatShading
          roughness={0.08}
          metalness={isTurq ? 0.05 : 0.35}
          clearcoat={1}
          clearcoatRoughness={0.05}
          iridescence={isTurq ? 1 : 0.45}
          iridescenceIOR={1.7}
          envMapIntensity={2}
          transparent
          opacity={0.88}
        />
      </mesh>
      <mesh ref={cage}>
        <icosahedronGeometry args={[0.82, 0]} />
        <meshBasicMaterial color={isTurq ? '#7ff8ea' : '#ffd27a'} wireframe transparent opacity={0.28} toneMapped={false} />
      </mesh>
      <group scale={show ? 1 : 0}>
        <Motes
          count={N_PRIMES}
          extra={isTurq ? <OneMote /> : null}
        />
      </group>
      <Billboard position={[0, 1.2, 0]} visible={show}>
        <Text font={fontUrl} fontSize={0.17} color={isTurq ? '#7ff8ea' : '#ffc46b'} outlineWidth={0.005} outlineColor={INK} textAlign="center" maxWidth={4}>
          {label}
        </Text>
      </Billboard>
      <pointLight intensity={3} color={isTurq ? '#40e0d0' : '#ffa040'} distance={5} />
    </group>
    </group>
  )
}

// The extra 1, a white spark that circles the turquoise number the other way.
function OneMote() {
  const ref = useRef()
  useFrame(({ clock }) => {
    const a = -clock.elapsedTime * 1.3
    ref.current?.position.set(Math.cos(a) * 0.72, Math.sin(a * 0.5) * 0.25, Math.sin(a) * 0.72)
  })
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.055, 12, 12]} />
      <meshBasicMaterial color={[3, 3, 3]} toneMapped={false} />
    </mesh>
  )
}

function BlackOne() {
  const s = useProof()
  const ref = useRef()
  const glow = useHighlight('one')
  const fly = useRef(0)
  const home = useMemo(() => TARGETS.one.clone(), [])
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
        <sphereGeometry args={[0.16, 32, 32]} />
        <meshPhysicalMaterial color="#07080d" roughness={0.05} metalness={0.3} clearcoat={1} envMapIntensity={2.5} />
      </mesh>
      <Billboard>
        <mesh>
          <torusGeometry args={[0.21, 0.01, 8, 48]} />
          <meshBasicMaterial color={[2.2, 1.6, 0.6]} toneMapped={false} />
        </mesh>
        <Text font={fontUrl} position={[0, 0, 0.17]} fontSize={0.2} color="#ffffff" anchorX="center" anchorY="middle">1</Text>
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
  const hot = useMemo(() => primeColor(i).multiplyScalar(2.4), [i])
  const there = useMemo(() => HAND.clone().add(new THREE.Vector3(-0.5, 0.1, 0.25)), [])
  const [hit, setHit] = useState(false)
  useFrame(() => {
    const t = (Date.now() - at) / 1600
    if (!ref.current) return
    const k = t < 0.45 ? ease(t / 0.45) : 1 - ease(clamp01((t - 0.55) / 0.45))
    ref.current.position.copy(shelfPos(i).lerp(there, k))
    ref.current.position.y += Math.sin(k * Math.PI) * 0.35
    ref.current.scale.setScalar(t < 1 ? 1 : 0.0001)
    if (t > 0.45 && !hit) setHit(true)
    if (label.current) {
      label.current.visible = t > 0.4 && t < 1.6
      label.current.position.set(HAND.x, HAND.y + 0.95 + Math.max(0, t - 0.4) * 0.2, HAND.z)
    }
  })
  return (
    <>
      <Trail width={0.9} length={4} decay={1.4} color={primeColor(i)} attenuation={SQUARE}>
        <mesh ref={ref} position={shelfPos(i)}>
          <sphereGeometry args={[0.12, 16, 16]} />
          <meshBasicMaterial color={hot} toneMapped={false} />
        </mesh>
      </Trail>
      {hit && <Burst position={there} color={`#${hot.clone().multiplyScalar(0.42).getHexString()}`} size={0.45} sparks={14} duration={0.8} />}
      <Billboard ref={label}>
        <Text font={fontUrl} fontSize={0.16} color="#7ff8ea" outlineWidth={0.005} outlineColor={INK}>{`÷ ${p}  →  remainder 1`}</Text>
      </Billboard>
    </>
  )
}

function Shatter() {
  const bits = useMemo(
    () =>
      Array.from({ length: 40 }, () => ({
        v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3 + 0.8, (Math.random() - 0.65) * 2.4),
        p: HAND.clone(),
        s: 0.04 + Math.random() * 0.09,
        r: new THREE.Vector3(Math.random() * 6, Math.random() * 6, 0),
        w: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, 0),
      })),
    [],
  )
  const refs = useRef([])
  useFrame((_, dt) => {
    const live = sinceStrike() > IMPACT || proof.getState().beat !== 'pearl'
    bits.forEach((b, k) => {
      const m = refs.current[k]
      if (!m) return
      m.visible = live
      if (!live) return
      if (b.p.y > b.s) {
        b.v.y -= 9.8 * dt
        b.p.addScaledVector(b.v, dt)
        b.r.addScaledVector(b.w, dt)
      } else {
        b.p.y = b.s
        if (b.v.y < -1.5) { b.v.y = -b.v.y * 0.3; b.v.x *= 0.6; b.v.z *= 0.6; b.p.y = b.s + 0.001 }
        else { b.v.set(0, 0, 0); b.w.multiplyScalar(0.9) }
      }
      m.position.copy(b.p)
      m.rotation.set(b.r.x, b.r.y, 0)
    })
  })
  return bits.map((b, k) => (
    <mesh key={k} ref={el => (refs.current[k] = el)} scale={b.s} visible={false}>
      <octahedronGeometry args={[1, 0]} />
      <meshPhysicalMaterial color="#29d9c8" emissive="#14c9b8" emissiveIntensity={1.1} flatShading roughness={0.05} clearcoat={1} iridescence={1} envMapIntensity={2} />
    </mesh>
  ))
}

// The hammer: winds up, swings down onto the turquoise number, rests a beat
// on the wreckage, and fades.
function Hammer() {
  const arm = useRef()
  const pivot = useMemo(() => HAND.clone().add(new THREE.Vector3(0.95, -0.25, 0.35)), [])
  useFrame(() => {
    const t = sinceStrike()
    const a = arm.current
    if (!a) return
    let rot
    if (t < 0.14) rot = -0.15 - 0.45 * ease(t / 0.14)
    else if (t < IMPACT) rot = -0.6 + 1.85 * ((t - 0.14) / (IMPACT - 0.14)) ** 2.2
    else rot = 1.25 - Math.sin(Math.min(1, (t - IMPACT) / 0.25) * Math.PI) * 0.08
    a.rotation.z = rot
    const fade = clamp01((t - 1.0) / 0.4)
    a.scale.setScalar(Math.max(0.0001, 1 - ease(fade)))
    a.visible = fade < 1
  })
  return (
    <group position={pivot}>
      <group ref={arm}>
        <mesh position={[0, 0.5, 0]}>
          <cylinderGeometry args={[0.032, 0.04, 1.0, 12]} />
          <meshStandardMaterial color="#4a2e18" roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.02, 0]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.11, 0.11, 0.42, 20]} />
          <meshStandardMaterial color="#3a3f4c" metalness={0.9} roughness={0.25} />
        </mesh>
        {[-0.16, 0.16].map(x => (
          <mesh key={x} position={[x, 1.02, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.118, 0.118, 0.04, 20]} />
            <meshStandardMaterial color="#d9ae52" metalness={0.9} roughness={0.25} emissive="#6b4a12" emissiveIntensity={0.4} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

// The trap. Could the turquoise number be prime? A ghost of it flies to the
// shelf to find its own place among the primes, glides along the whole row,
// and finds none: in this pretend world every prime is already there, and it
// is bigger than all of them. So in here it is NOT prime.
const TRAP_LINES = [
  [0.0, 'Looking for its place on the shelf…'],
  [2.4, '…every prime is here…'],
  [4.6, '…but it is bigger than all of them.'],
  [6.6, 'No place for it on the shelf.'],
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
  const verdict = line.startsWith('So…')
  return (
    <>
      <mesh ref={ref} geometry={geo}>
        <meshStandardMaterial ref={mat} color="#29d9c8" emissive="#1fe0cf" emissiveIntensity={1.4} transparent opacity={0.55} depthWrite={false} flatShading />
      </mesh>
      <Billboard position={[HAND.x, HAND.y + 1.3, HAND.z]}>
        <Text font={fontUrl} fontSize={verdict ? 0.2 : 0.16} color={verdict ? '#ffd98a' : '#7ff8ea'} outlineWidth={0.005} outlineColor={INK} textAlign="center" maxWidth={3}>{line}</Text>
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
  const pearlMesh = useRef()
  const [word, setWord] = useState('the smallest piece')
  const start = useRef(null)
  const hand = useMemo(() => HAND.clone().add(new THREE.Vector3(0, 0.9, 0.1)), [])
  const shelf = useMemo(() => shelfPos(3).add(new THREE.Vector3(0.3, 0.25, 0.4)), [])
  const floor = useMemo(() => HAND.clone().setY(0.15).add(new THREE.Vector3(-0.2, 0, 0.4)), [])
  useFrame(({ clock }) => {
    if (start.current === null) start.current = clock.elapsedTime + IMPACT + 0.7
    const age = clock.elapsedTime - start.current
    ref.current.visible = age > 0
    pearlMesh.current.visible = age > 0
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
    pearlMesh.current.position.copy(pos)
    mat.current.emissiveIntensity = 0.5 + glow.current * 1.5
    if (w !== word) setWord(w)
  })
  const must = word.includes('MUST')
  return (
    <>
      <Trail width={0.7} length={2.5} decay={2} color={must ? '#ffe08a' : '#ff8a7a'} attenuation={SQUARE}>
        <mesh ref={pearlMesh} position={floor}>
          <sphereGeometry args={[0.14, 48, 48]} />
          <meshPhysicalMaterial ref={mat} color="#fff8ee" emissive="#fff0d8" roughness={0.18} sheen={1} sheenColor="#ffd6f0" iridescence={1} iridescenceIOR={1.9} clearcoat={1} envMapIntensity={2.2} />
        </mesh>
      </Trail>
      <group ref={ref} position={floor}>
      <Billboard position={[0, 0.36, 0]}>
        <Text font={fontUrl} fontSize={0.18} color={word === 'the smallest piece' ? '#f3e6c8' : must ? GOLD : '#ff7a66'} outlineWidth={0.006} outlineColor={INK} textAlign="center" maxWidth={2.6}>{word}</Text>
      </Billboard>
      </group>
    </>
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
  const color = phase === 'appear' ? '#f3e6c8' : '#ff5a44'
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
    mat.current.emissiveIntensity = 0.55 + Math.sin(Date.now() / 180) * 0.2 + glow.current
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
        <meshStandardMaterial ref={mat} color="#3a2a1a" emissive="#ffb648" />
      </mesh>
      {[[0, 2.8, 1.7, 0.1], [-0.8, 1.4, 0.1, 2.9], [0.8, 1.4, 0.1, 2.9]].map(([x, y, w, h], k) => (
        <mesh key={k} position={[x, y, 0.06]}><boxGeometry args={[w, h, 0.12]} /><meshStandardMaterial color="#c9a24a" metalness={0.8} roughness={0.3} emissive="#8a5a10" emissiveIntensity={0.5} /></mesh>
      ))}
      <Dust count={40} scale={[1.6, 2.8, 1]} position={[0, 1.4, 0.4]} size={4} speed={0.6} color="#ffe2a8" />
      <pointLight position={[0, 1.4, 0.6]} intensity={6} color="#ffd27a" distance={6} />
    </group>
  )
}

// ── The whole stage ───────────────────────────────────────────────────────

function Atmosphere() {
  const s = useProof()
  const ghost = isGhost(s)
  const breaking = s.beat === 'escape'
  const red = useRef()
  const amb = useRef()
  useFrame(({ clock }) => {
    if (red.current) red.current.intensity = breaking ? 2 + Math.sin(Date.now() / 90) * 1.5 : 0
    if (amb.current && ghost) {
      const t = clock.elapsedTime
      const dip = Math.max(0, Math.sin(t * 13) * Math.sin(t * 2.3) * Math.sin(t * 0.7))
      amb.current.intensity = 0.55 * (1 - strainOf(s) * 0.35 * dip)
    }
  })
  if (!ghost) {
    // the real courtyard: a warm afternoon
    return (
      <>
        <color attach="background" args={['#d9b07c']} />
        <fog attach="fog" args={['#d6c3a2', 28, 95]} />
        <ambientLight intensity={0.35} color="#fff3dc" />
        <hemisphereLight args={['#cfe0ff', '#a3845a', 1.0]} />
        <directionalLight position={[-8, 12, 7]} intensity={2.3} color="#ffe2b8" />
        <directionalLight position={[6, 4, -10]} intensity={0.5} color="#ffd0a0" />
      </>
    )
  }
  const bg = '#0f1329'
  return (
    <>
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, 6, 34]} />
      <ambientLight ref={amb} intensity={0.55} color="#c9d2ff" />
      <directionalLight position={[2, 6, 4]} intensity={1.1} color="#ffe6c4" />
      <hemisphereLight args={['#7d8cff', '#1a1430', 0.5]} />
      <spotLight position={[2.2, 5, -1.5]} angle={0.6} penumbra={0.9} intensity={30} color="#ffd9a8" distance={12} />
      <pointLight ref={red} position={[0, 3, -4]} color="#ff4422" distance={14} />
    </>
  )
}

export default function Room() {
  const s = useProof()
  const look = useLook()
  const ghost = isGhost(s)
  return (
    <Canvas camera={{ position: [0, 2, 6.7], fov: 55 }} dpr={s.euclid.typing ? 1 : [1, 2]}>
      <Atmosphere />
      <JewelLights />
      <CameraRig />
      <Courtyard ghost={ghost} />
      {(s.beat === 'courtyard' || s.beat === 'line') && <CourtGems />}
      {(s.beat === 'line' || s.beat === 'trial') && <NumberGrid />}
      {s.beat === 'trial' && <Trial />}
      {s.beat === 'door' && <Door />}
      {ghost && <GhostRoom />}
      {s.beat === 'done' && <QEDKey at={s.beatAt} position={EXIT.toArray()} />}
      <Demo />
      {s.started && (look === 'original' ? <EuclidOriginal /> : <EuclidGame look={look} />)}
      <EffectComposer>
        <Bloom luminanceThreshold={0.75} luminanceSmoothing={0.2} intensity={1.1} mipmapBlur />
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
  const pos = s.beat === 'done' ? [-0.6, 2.3, -7.5] : isGhost(s) ? [1.7, 2.45, -4.6] : s.beat === 'trial' ? [3.05, 1.7, 1.5] : [1.6, 2.6, 1.5]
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
