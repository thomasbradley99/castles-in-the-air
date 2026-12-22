// Euclid, in the flesh. A procedurally built, fully articulated character:
// every joint is driven each frame by what he's doing (walking to his mark,
// pointing at what he's talking about, conjuring), what he's feeling (Anam's
// emotion cues), and how loud his real voice is right now (the jaw).

import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { Dust } from './Gems.jsx'
import * as THREE from 'three'
import * as proof from '../game/proof.js'
import { voiceLevel } from '../euclid/anam.js'
import { DOORWAY, MARKS, TARGETS } from './places.js'

const useProof = () => useSyncExternalStore(proof.subscribe, proof.getState)

const SKIN = '#d6a27a'
const ROBE = '#e4d9c3'
const DRAPE = '#f1e9d8'
const ROPE = '#b08a4a'
const KEY_GOLD = '#d9b15c'
const HAIR = '#ecebe6'

const DOWN = new THREE.Vector3(0, -1, 0)
const FACE_ON = !new URLSearchParams(location.search).has('noface')
const tmpV = new THREE.Vector3()
const tmpQ = new THREE.Quaternion()
const tmpE = new THREE.Euler()
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))

function robeGeometry() {
  const pts = [
    [0.43, 0], [0.41, 0.06], [0.36, 0.32], [0.3, 0.66], [0.25, 0.96], [0.25, 1.16], [0.29, 1.31], [0.25, 1.43], [0.13, 1.51], [0, 1.53],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const g = new THREE.LatheGeometry(pts, 72)
  // Folds: soft vertical pleats, deepest at the hem, gone by the chest.
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const th = Math.atan2(x, z)
    const depth = THREE.MathUtils.smoothstep(1.2 - y, 0, 1.0)
    const k = 1 + 0.018 * Math.sin(th * 26) * (0.4 + depth) + 0.03 * depth * Math.sin(th * 7 + y * 2)
    pos.setXYZ(i, x * k, y, z * k)
  }
  g.computeVertexNormals()
  return g
}

// Cloth: a soft sheen so the light rolls over the folds.
function Cloth({ color, ...rest }) {
  return <meshPhysicalMaterial color={color} roughness={0.85} sheen={0.7} sheenRoughness={0.5} sheenColor="#ffffff" emissive={color} emissiveIntensity={0.12} side={THREE.DoubleSide} {...rest} />
}

// The tunic, the mantle across the chest, the gold-trimmed hem and belt.
const TWIST = 0.85

// The himation: a big wool mantle wrapped round him, over his left shoulder
// and under his right arm, so the chiton shows down his right side.
function cloakGeometry() {
  const pts = [
    [0.1, 1.55], [0.2, 1.5], [0.31, 1.42], [0.36, 1.3], [0.35, 1.1], [0.37, 0.8], [0.41, 0.55], [0.44, 0.34],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const g = new THREE.LatheGeometry(pts, 96, 0.25, Math.PI + 1.1)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const th = Math.atan2(x, z)
    // His right is -x. There the mantle passes under the arm, not over it.
    const right = Math.max(0, -Math.sin(th))
    const top = 1.55 - 0.5 * right
    if (y > top) {
      const r = Math.hypot(x, z)
      const want = 0.27 + 0.06 * right
      x *= want / r
      z *= want / r
      y = top
    }
    const depth = THREE.MathUtils.smoothstep(1.4 - y, 0, 1.0)
    const k = 1 + 0.055 * depth * Math.sin(th * 6 + y * 1.4)
    // Twist, so the open edge sweeps from his left shoulder to his right hip.
    const tw = TWIST * (y - 0.9)
    const c = Math.cos(tw), sn = Math.sin(tw)
    pos.setXYZ(i, (x * c + z * sn) * k, y, (z * c - x * sn) * k)
  }
  g.computeVertexNormals()
  return g
}

// A Greek key (meander) border, drawn once and wrapped round the hems.
let keyTex = null
function greekKey() {
  if (keyTex) return keyTex
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 40
  const g = c.getContext('2d')
  g.fillStyle = '#5c1f16'
  g.fillRect(0, 0, 256, 40)
  g.strokeStyle = KEY_GOLD
  g.lineWidth = 3
  g.lineCap = 'square'
  const u = 4, unit = 8 * u, top = 6, bot = 34
  g.beginPath()
  g.moveTo(0, 2); g.lineTo(256, 2)
  g.moveTo(0, 38); g.lineTo(256, 38)
  for (let x0 = 0; x0 < 256; x0 += unit) {
    g.moveTo(x0, bot)
    g.lineTo(x0 + unit, bot)
    g.moveTo(x0 + u, bot)
    g.lineTo(x0 + u, top)
    g.lineTo(x0 + 7 * u, top)
    g.lineTo(x0 + 7 * u, top + 5 * u)
    g.lineTo(x0 + 3 * u, top + 5 * u)
    g.lineTo(x0 + 3 * u, top + 2.5 * u)
    g.lineTo(x0 + 5 * u, top + 2.5 * u)
  }
  g.stroke()
  keyTex = new THREE.CanvasTexture(c)
  keyTex.colorSpace = THREE.SRGBColorSpace
  keyTex.wrapS = THREE.RepeatWrapping
  keyTex.repeat.set(5, 1)
  keyTex.anisotropy = 4
  return keyTex
}

function KeyBand({ r, y, h = 0.07, phiStart = 0, phiLength = Math.PI * 2, repeat = 5 }) {
  const tex = useMemo(() => {
    const t = greekKey().clone()
    t.repeat.set(repeat, 1)
    t.needsUpdate = true
    return t
  }, [repeat])
  return (
    <mesh position={[0, y, 0]}>
      <cylinderGeometry args={[r, r * 1.01, h, 96, 1, true, phiStart, phiLength]} />
      <meshStandardMaterial map={tex} roughness={0.8} side={THREE.DoubleSide} />
    </mesh>
  )
}

// The robe, a heavy cloak open down the front, and a rope belt.
function Robes({ robe }) {
  const cloak = useMemo(cloakGeometry, [])
  return (
    <group>
      <mesh geometry={robe}>
        <Cloth color={ROBE} />
      </mesh>
      <KeyBand r={0.44} y={0.04} h={0.06} repeat={9} />
      <mesh geometry={cloak}>
        <Cloth color={DRAPE} />
      </mesh>
      <KeyBand r={0.462} y={0.37} h={0.07} phiStart={0.25 + TWIST * (0.37 - 0.9)} phiLength={Math.PI + 1.1} repeat={5} />
      <mesh position={[0, 0.98, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.245, 0.01, 8, 40]} />
        <meshStandardMaterial color={ROPE} roughness={0.7} />
      </mesh>
    </group>
  )
}

// The live Anam face, cut to a soft oval, shown inside his hood.
// CROP is the part of the video frame holding his face: x, y (from bottom), w, h.
const CROP = new THREE.Vector4(0.35, 0.24, 0.33, 0.68)
const FACE_H = 0.42

const faceVert = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const faceFrag = `
  uniform sampler2D map; uniform vec4 crop; varying vec2 vUv;
  void main() {
    vec4 c = texture2D(map, crop.xy + vUv * crop.zw);
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p * vec2(1.0, 0.92));
    float a = 1.0 - smoothstep(0.72, 1.0, d);
    float brow = 0.95 * mix(1.0, 0.35, smoothstep(0.5, 0.82, vUv.y));
    gl_FragColor = vec4(c.rgb * brow * mix(1.0, 0.3, smoothstep(0.5, 1.0, d)), a);
    #include <colorspace_fragment>
  }`

function VideoFace({ id = 'euclid-video' }) {
  const [tex, aspect] = useMemo(() => {
    const v = document.getElementById(id)
    const t = new THREE.VideoTexture(v)
    t.colorSpace = THREE.SRGBColorSpace
    const vw = v.videoWidth || 1152, vh = v.videoHeight || 768
    return [t, (CROP.z * vw) / (CROP.w * vh)]
  }, [])
  const mat = useMemo(
    () => new THREE.ShaderMaterial({ uniforms: { map: { value: tex }, crop: { value: CROP } }, vertexShader: faceVert, fragmentShader: faceFrag, transparent: true, toneMapped: false }),
    [tex],
  )
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[0, 1.7, 0.115]} material={mat}>
      <planeGeometry args={[FACE_H * aspect, FACE_H]} />
    </mesh>
  )
}

// A deep cowl: closed over the crown, its peak brought forward over his
// brow so the top of his face sits in shadow; open below for the face.
const CAP = 0.86
function Hood() {
  return (
    <group position={[0, 1.7, 0]} scale={[1, 1.22, 1.05]}>
      <mesh position={[0, 0, 0.01]} scale={[1.015, 1.005, 1.07]}>
        <sphereGeometry args={[0.215, 48, 20, 0, Math.PI * 2, 0, CAP]} />
        <Cloth color={DRAPE} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.215, 48, 28, Math.PI / 2 + 0.74, Math.PI * 2 - 1.48, CAP - 0.16, Math.PI - CAP + 0.16]} />
        <Cloth color={DRAPE} />
      </mesh>
      <mesh scale={0.94}>
        <sphereGeometry args={[0.215, 24, 16]} />
        <meshBasicMaterial color="#050404" side={THREE.BackSide} />
      </mesh>
    </group>
  )
}

function Arm({ side, armRef, handRef }) {
  return (
    <group ref={armRef} position={[0.25 * side, 1.38, 0]}>
      <mesh position={[0, -0.16, 0]}>
        <cylinderGeometry args={[0.07, 0.09, 0.34, 20]} />
        <Cloth color={side > 0 ? DRAPE : ROBE} />
      </mesh>
      <group position={[0, -0.32, 0]} rotation={[-0.25, 0, 0]}>
        {side > 0 && (
          <mesh position={[0, -0.12, 0]}>
            <cylinderGeometry args={[0.075, 0.12, 0.28, 24, 1, true]} />
            <Cloth color={DRAPE} />
          </mesh>
        )}
        <mesh position={[0, -0.12, 0]}>
          <cylinderGeometry args={[0.032, 0.04, 0.26, 12]} />
          <meshStandardMaterial color={SKIN} />
        </mesh>
        <group ref={handRef} position={[0, -0.29, 0]}>
          <mesh scale={[1, 1.25, 0.7]}>
            <sphereGeometry args={[0.045, 14, 12]} />
            <meshStandardMaterial color={SKIN} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

export default function Euclid() {
  const s = useProof()
  const robe = useMemo(robeGeometry, [])

  const root = useRef()
  const body = useRef()
  const head = useRef()
  const jaw = useRef()
  const mouth = useRef()
  const eyes = useRef()
  const browL = useRef()
  const browR = useRef()
  const armL = useRef()
  const armR = useRef()
  const handL = useRef()
  const handR = useRef()
  const sparkL = useRef()
  const sparkR = useRef()

  const st = useRef({
    pos: MARKS.courtyard.clone(),
    path: [],
    goal: 'courtyard',
    yaw: 0,
    walk: 0,
    blinkAt: 2,
    pokeAt: -99,
    level: 0,
  })

  useFrame(({ camera, clock }, dt) => {
    const t = clock.elapsedTime
    const m = st.current
    dt = Math.min(dt, 0.05)

    // ── Where should he be? ─────────────────────────────────
    if (m.goal !== s.beat) {
      const from = m.pos.z > 0.3
      const to = MARKS[s.beat]
      m.path = from && to.z < 0 ? [...DOORWAY.map(v => v.clone()), to.clone()] : [to.clone()]
      m.goal = s.beat
    }
    // He waits for the door to open before walking through it.
    const blocked = !s.done.door && m.pos.z > 0.3 && MARKS[s.beat].z < 0
    let walking = false
    if (m.path.length && !blocked) {
      const next = m.path[0]
      tmpV.subVectors(next, m.pos).setY(0)
      const d = tmpV.length()
      const speed = s.beat === 'escape' ? 2.6 : 1.5
      if (d < 0.05) m.path.shift()
      else {
        walking = true
        m.pos.addScaledVector(tmpV.normalize(), Math.min(d, speed * dt))
        m.yaw = Math.atan2(tmpV.x, tmpV.z)
      }
    }
    if (walking) m.walk += dt * (s.beat === 'escape' ? 14 : 9)

    // ── Who is he looking at? ───────────────────────────────
    const h = s.highlight
    const pointing = h && Date.now() - h.at < 4500 ? TARGETS[h.target] : null
    const lookAt = pointing ?? camera.position
    if (!walking) {
      tmpV.subVectors(camera.position, m.pos)
      const want = Math.atan2(tmpV.x, tmpV.z)
      let dy = want - root.current.rotation.y
      dy = Math.atan2(Math.sin(dy), Math.cos(dy))
      m.yaw = root.current.rotation.y + dy * Math.min(1, dt * 2.5)
    }
    let dyaw = m.yaw - root.current.rotation.y
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw))
    root.current.rotation.y += dyaw * Math.min(1, dt * 8)
    root.current.position.copy(m.pos)

    // ── Mood, from Anam's cue tags ──────────────────────────
    const e = s.euclid
    const cueAge = e.cueAt ? (Date.now() - e.cueAt) / 1000 : 99
    const mood = cueAge < 4 ? e.cue : 'neutral'
    const laugh = mood === 'laughter' ? 1 : 0
    const surprised = mood === 'surprised' ? 1 : 0
    const curious = mood === 'curious' ? 1 : 0
    const happy = mood === 'happy' || mood === 'warm' || mood === 'playful' ? 1 : 0
    const concerned = mood === 'concerned' || mood === 'supportive' ? 1 : 0
    const breaking = s.beat === 'escape' && !s.done.escape

    // ── Voice ───────────────────────────────────────────────
    m.level = damp(m.level, voiceLevel(), 18, dt)
    const lv = m.level
    const talking = lv > 0.04

    // ── Body ────────────────────────────────────────────────
    if (m.poked) { m.pokeAt = t; m.poked = false }
    const poke = Math.max(0, 1 - (t - m.pokeAt) * 2)
    const bob = walking ? Math.abs(Math.sin(m.walk)) * 0.05 : Math.sin(t * 1.6) * 0.008
    body.current.position.y = bob + poke * 0.12 + laugh * Math.abs(Math.sin(t * 22)) * 0.025
    body.current.rotation.z = damp(body.current.rotation.z, walking ? Math.sin(m.walk) * 0.06 : breaking ? Math.sin(t * 19) * 0.08 : 0, 10, dt)
    body.current.rotation.x = damp(body.current.rotation.x, -surprised * 0.12 - poke * 0.15 + (talking ? 0.04 : 0) + (walking ? 0.08 : 0) - laugh * 0.08, 6, dt)
    body.current.scale.set(1, 1 + Math.sin(t * 1.6) * 0.006, 1)

    // ── Head: track the target, nod with speech ─────────────
    head.current.getWorldPosition(tmpV)
    const toLook = (FACE_ON && s.euclid.status === 'live' ? camera.position : lookAt).clone().sub(tmpV)
    const headYaw = THREE.MathUtils.clamp(Math.atan2(toLook.x, toLook.z) - root.current.rotation.y, -0.9, 0.9)
    const headPitch = THREE.MathUtils.clamp(-Math.atan2(toLook.y, Math.hypot(toLook.x, toLook.z)), -0.5, 0.4)
    const nod = talking ? Math.sin(t * 7.3) * 0.05 * lv * 3 : 0
    head.current.rotation.y = damp(head.current.rotation.y, Number.isFinite(headYaw) ? headYaw : 0, 6, dt)
    head.current.rotation.x = damp(head.current.rotation.x, headPitch + nod - laugh * 0.3 - surprised * 0.1, 8, dt)
    head.current.rotation.z = damp(head.current.rotation.z, curious * 0.22 + (talking ? Math.sin(t * 2.1) * 0.04 : 0), 5, dt)

    // ── Face ────────────────────────────────────────────────
    jaw.current.rotation.x = damp(jaw.current.rotation.x, Math.min(0.4, lv * 0.9) + laugh * 0.25, 25, dt)
    mouth.current.scale.y = 0.15 + Math.min(1, lv * 2.4 + laugh * 0.6)
    if (t > m.blinkAt) m.blinkAt = t + 2 + Math.random() * 3.5
    const blink = m.blinkAt - t > 0.12 ? 1 : 0.1
    eyes.current.scale.y = damp(eyes.current.scale.y, happy ? Math.min(blink, 0.55) : blink, 30, dt)
    const browUp = surprised * 0.03 + curious * 0.015 + (talking ? lv * 0.02 : 0)
    browL.current.position.y = 1.745 + browUp
    browR.current.position.y = 1.745 + browUp + curious * 0.012
    browL.current.rotation.z = concerned * 0.35 - happy * 0.1
    browR.current.rotation.z = -concerned * 0.35 + happy * 0.1

    // ── Arms ────────────────────────────────────────────────
    const demoAge = s.demo ? (Date.now() - s.demo.at) / 1000 : 99
    const casting = demoAge < 2.6
    const swing = walking ? Math.sin(m.walk) * 0.45 : 0
    const aim = (arm, side, rest) => {
      if (pointing && side === 1) {
        arm.updateMatrixWorld()
        arm.parent.worldToLocal(tmpV.copy(pointing))
        tmpV.sub(arm.position).normalize()
        tmpQ.setFromUnitVectors(DOWN, tmpV)
      } else {
        tmpQ.setFromEuler(tmpE.set(...rest))
      }
      arm.quaternion.slerp(tmpQ, 1 - Math.exp(-dt * 7))
    }
    const gesture = talking ? Math.sin(t * 2.3) * 0.25 + lv * 0.6 : 0
    const restR = casting ? [-2.7, 0, -0.35]
      : laugh ? [-0.3, 0, -0.5]
      : breaking ? [-2.4 + Math.sin(t * 9) * 0.4, 0, -0.5]
      : [-0.15 - gesture - swing, 0, -0.12 - gesture * 0.3]
    const restL = casting ? [-2.7, 0, 0.35]
      : laugh ? [-0.3, 0, 0.5]
      : breaking ? [-2.4 + Math.cos(t * 9) * 0.4, 0, 0.5]
      : [-0.1 + swing - gesture * 0.4, 0, 0.12]
    aim(armR.current, 1, restR)
    aim(armL.current, -1, restL)
    sparkR.current.visible = sparkL.current.visible = casting
  })

  const line = s.euclid.line
  const liveFace = s.euclid.status === 'live' && FACE_ON
  const showLine = s.started && line && s.euclid.status === 'live'

  return (
    <group ref={root} position={MARKS.courtyard.toArray()}>
      <group
        ref={body}
        onClick={e => {
          e.stopPropagation()
          st.current.poked = true
          proof.poke()
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <Robes robe={robe} />
        {/* sandals */}
        {[-1, 1].map(side => (
          <mesh key={side} position={[0.1 * side, 0.03, 0.22]} scale={[1, 0.5, 1.8]}>
            <sphereGeometry args={[0.06, 12, 8]} />
            <meshStandardMaterial color="#6b4a2b" />
          </mesh>
        ))}

        <Arm side={1} armRef={armR} handRef={handR} />
        <Arm side={-1} armRef={armL} handRef={handL} />
        <group ref={sparkR} position={[0.25, 2.0, 0]}><Dust count={24} scale={0.5} size={4} speed={2} color="#ffd98a" /></group>
        <group ref={sparkL} position={[-0.25, 2.0, 0]}><Dust count={24} scale={0.5} size={4} speed={2} color="#ffd98a" /></group>

        {/* neck */}
        <mesh position={[0, 1.53, 0]}>
          <cylinderGeometry args={[0.05, 0.06, 0.1, 12]} />
          <meshStandardMaterial color={SKIN} />
        </mesh>

        {/* head pivots at the neck */}
        <group ref={head} position={[0, 1.56, 0]}>
          {liveFace && (
            <group position={[0, -1.56, 0]}>
              <Hood />
              <VideoFace />
            </group>
          )}
          <group visible={!liveFace} position={[0, -1.56 * 1.35, 0]} scale={1.35}>
            <mesh position={[0, 1.67, 0]} scale={[0.95, 1.08, 1]}>
              <sphereGeometry args={[0.12, 28, 24]} />
              <meshStandardMaterial color={SKIN} roughness={0.7} />
            </mesh>
            {/* ears */}
            {[-1, 1].map(side => (
              <mesh key={side} position={[0.118 * side, 1.665, 0]} scale={[0.4, 1, 0.7]}>
                <sphereGeometry args={[0.035, 10, 10]} />
                <meshStandardMaterial color={SKIN} />
              </mesh>
            ))}
            {/* white hair round the back of a bald crown, and tufts over the ears */}
            <mesh position={[0, 1.655, -0.005]} rotation={[-Math.PI / 2 - 0.25, 0, 0]}>
              <torusGeometry args={[0.108, 0.038, 10, 28, Math.PI]} />
              <meshStandardMaterial color={HAIR} roughness={1} />
            </mesh>
            {[-1, 1].map(side => (
              <mesh key={side} position={[0.112 * side, 1.69, -0.02]} scale={[0.7, 1, 1]}>
                <sphereGeometry args={[0.045, 12, 10]} />
                <meshStandardMaterial color={HAIR} roughness={1} />
              </mesh>
            ))}
            {/* nose */}
            <mesh position={[0, 1.655, 0.12]} rotation={[Math.PI / 2 + 0.3, 0, 0]}>
              <coneGeometry args={[0.022, 0.07, 10]} />
              <meshStandardMaterial color="#c98f68" />
            </mesh>
            {/* eyes (they blink by squashing) */}
            <group ref={eyes} position={[0, 1.695, 0.1]}>
              {[-1, 1].map(side => (
                <group key={side} position={[0.043 * side, 0, 0]}>
                  <mesh><sphereGeometry args={[0.019, 14, 12]} /><meshStandardMaterial color="#fbf8f1" /></mesh>
                  <mesh position={[0, 0, 0.013]}><sphereGeometry args={[0.010, 10, 10]} /><meshStandardMaterial color="#2b1d12" /></mesh>
                </group>
              ))}
            </group>
            <mesh ref={browL} position={[-0.045, 1.745, 0.108]}>
              <boxGeometry args={[0.055, 0.016, 0.022]} />
              <meshStandardMaterial color={HAIR} />
            </mesh>
            <mesh ref={browR} position={[0.045, 1.745, 0.108]}>
              <boxGeometry args={[0.055, 0.016, 0.022]} />
              <meshStandardMaterial color={HAIR} />
            </mesh>
            {/* moustache */}
            {[-1, 1].map(side => (
              <mesh key={side} position={[0.032 * side, 1.628, 0.114]} rotation={[0, 0, 0.5 * side]} scale={[1.6, 0.6, 0.6]}>
                <sphereGeometry args={[0.025, 10, 8]} />
                <meshStandardMaterial color={HAIR} roughness={1} />
              </mesh>
            ))}
            {/* mouth (opens with his voice) */}
            <mesh ref={mouth} position={[0, 1.603, 0.108]} scale={[1, 0.2, 0.5]}>
              <sphereGeometry args={[0.028, 12, 10]} />
              <meshStandardMaterial color="#3a1b14" />
            </mesh>
            {/* the jaw carries the great beard */}
            <group ref={jaw} position={[0, 1.6, 0.02]}>
              <mesh position={[0, -0.06, 0.05]} scale={[1.15, 0.65, 0.85]}>
                <sphereGeometry args={[0.1, 18, 14]} />
                <meshStandardMaterial color={HAIR} roughness={1} />
              </mesh>
              <mesh position={[0, -0.2, 0.07]} rotation={[Math.PI + 0.18, 0, 0]}>
                <coneGeometry args={[0.1, 0.3, 18]} />
                <meshStandardMaterial color={HAIR} roughness={1} />
              </mesh>
            </group>
          </group>
        </group>

        {showLine && (
          <Html position={[0, liveFace ? 2.3 : 2.15, 0]} center zIndexRange={[20, 0]}>
            <Bubble line={line} />
          </Html>
        )}
      </group>
    </group>
  )
}

// Euclid as he greets you on the landing: the same body, his rendered welcome
// playing as his face, a hand raised in greeting while he speaks.
export function Figure({ videoId, waving = true }) {
  const robe = useMemo(robeGeometry, [])
  const armR = useRef(), armL = useRef(), handR = useRef(), handL = useRef()
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const target = waving ? 2.55 + Math.sin(t * 5) * 0.22 : 0.12
    armR.current.rotation.z = damp(armR.current.rotation.z, target, 4, dt)
    armL.current.rotation.z = damp(armL.current.rotation.z, -0.12 - Math.sin(t * 0.8) * 0.04, 4, dt)
  })
  return (
    <group>
      <Robes robe={robe} />
      <Arm side={1} armRef={armR} handRef={handR} />
      <Arm side={-1} armRef={armL} handRef={handL} />
      <mesh position={[0, 1.53, 0]}>
        <cylinderGeometry args={[0.05, 0.06, 0.1, 12]} />
        <meshStandardMaterial color={SKIN} />
      </mesh>
      <Hood />
      <VideoFace id={videoId} />
    </group>
  )
}

// His speech bubble, kept on screen: when he stands near an edge it slides
// back inside, and its tail still points at him.
function Bubble({ line }) {
  const ref = useRef()
  useEffect(() => {
    let raf, shift = 0
    const tick = () => {
      const el = ref.current
      if (el) {
        const r = el.getBoundingClientRect()
        const left = r.left - shift, right = r.right - shift
        const m = 12
        const next = left < m ? m - left : right > innerWidth - m ? innerWidth - m - right : 0
        if (Math.abs(next - shift) > 0.5) {
          shift = next
          el.style.transform = `translate(${shift}px, -50%)`
          el.style.setProperty('--tail', `${-shift}px`)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [])
  return <div className="bubble" ref={ref}><div className="bubble-text">{line}</div></div>
}
