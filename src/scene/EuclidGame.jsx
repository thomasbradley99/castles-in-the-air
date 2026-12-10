// Euclid in the room: the sculpted, rigged model (EuclidModel) with his live
// face in the hood. This drives where he stands and which way he faces (as
// the procedural Euclid did), and picks his animation from what he's doing:
// walking to his mark, pointing at what he's talking about, conjuring,
// talking, or waiting.

import { Suspense, useRef, useState, useSyncExternalStore } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html, Sparkles } from '@react-three/drei'
import * as THREE from 'three'
import * as proof from '../game/proof.js'
import { voiceLevel } from '../euclid/anam.js'
import { DOORWAY, MARKS, TARGETS } from './places.js'
import EuclidModel from './EuclidModel.jsx'
import Portrait from './Portrait.jsx'

const useProof = () => useSyncExternalStore(proof.subscribe, proof.getState)
const tmpV = new THREE.Vector3()
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))

export default function EuclidGame({ look = 'sculpted' }) {
  const painting = look === 'painting'
  const s = useProof()
  const root = useRef()
  const body = useRef()
  const spark = useRef()
  const [action, setAction] = useState('idle')
  const st = useRef({ pos: MARKS.door.clone(), path: [], goal: 'door', yaw: 0, pokeAt: -99, level: 0, poked: false, aimYaw: null })

  useFrame(({ camera, clock }, dt) => {
    const t = clock.elapsedTime
    const m = st.current
    dt = Math.min(dt, 0.05)

    // Where should he be?
    if (m.goal !== s.beat) {
      const from = m.pos.z > 0.3
      const to = MARKS[s.beat]
      m.path = from && to.z < 0 ? [...DOORWAY.map(v => v.clone()), to.clone()] : [to.clone()]
      m.goal = s.beat
    }
    // He waits for the door to open before walking through it.
    const blocked = s.beat === 'door' || (!s.done.door && m.pos.z > 0.3)
    let walking = false
    if (m.path.length && !blocked) {
      tmpV.subVectors(m.path[0], m.pos).setY(0)
      const d = tmpV.length()
      const speed = s.beat === 'escape' ? 2.6 : 1.3
      if (d < 0.05) m.path.shift()
      else {
        walking = true
        m.pos.addScaledVector(tmpV.normalize(), Math.min(d, speed * dt))
        m.yaw = Math.atan2(tmpV.x, tmpV.z)
      }
    }

    // What is he pointing at, and which way does he face?
    const h = s.highlight
    const pointing = h && Date.now() - h.at < 4500 ? TARGETS[h.target] : null
    if (!walking) {
      // Face the player; when pointing, turn partly towards the target so the
      // point reads, but keep his face to us.
      tmpV.subVectors(camera.position, m.pos)
      let want = Math.atan2(tmpV.x, tmpV.z)
      if (pointing) {
        tmpV.subVectors(pointing, m.pos)
        const at = Math.atan2(tmpV.x, tmpV.z)
        let d = Math.atan2(Math.sin(at - want), Math.cos(at - want))
        want += THREE.MathUtils.clamp(d, -0.6, 0.6)
      }
      let dy = want - root.current.rotation.y
      dy = Math.atan2(Math.sin(dy), Math.cos(dy))
      m.yaw = root.current.rotation.y + dy * Math.min(1, dt * 2.5)
    }
    let dyaw = m.yaw - root.current.rotation.y
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw))
    root.current.rotation.y += dyaw * Math.min(1, dt * 8)
    root.current.position.copy(m.pos)

    // Voice, conjuring, a poke.
    m.level = damp(m.level, voiceLevel(), 18, dt)
    const talking = m.level > 0.04
    const casting = s.demo && (Date.now() - s.demo.at) / 1000 < 2.6
    if (m.poked) { m.pokeAt = t; m.poked = false }
    const poke = Math.max(0, 1 - (t - m.pokeAt) * 2)
    if (painting) {
      // The painting floats: a slow bob, a lean when it moves or points.
      body.current.position.y = 0.45 + Math.sin(t * 1.3) * 0.05 + poke * 0.12
      body.current.rotation.x = damp(body.current.rotation.x, (walking ? 0.12 : 0) - poke * 0.15, 4, dt)
      body.current.rotation.z = damp(body.current.rotation.z, (pointing ? 0.08 : 0) + Math.sin(t * 0.9) * 0.015 + (talking ? Math.sin(t * 2.2) * 0.01 : 0), 4, dt)
    } else {
      body.current.position.y = poke * 0.12
      body.current.rotation.x = -poke * 0.12
    }
    spark.current.visible = !!casting

    const mood = s.euclid.cueAt && Date.now() - s.euclid.cueAt < 4000 ? s.euclid.cue : 'neutral'
    const next = walking ? 'walk'
      : casting ? 'conjure'
      : pointing ? 'point'
      : talking && (mood === 'happy' || mood === 'laughter' || mood === 'playful') ? 'happy'
      : 'idle'
    if (next !== action) setAction(next)
  })

  return (
    <group ref={root} position={MARKS.door.toArray()}>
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
        {painting ? (
          <group scale={0.68}><Portrait videoId="euclid-video" /></group>
        ) : (
          <Suspense fallback={null}>
            <EuclidModel videoId="euclid-video" action={action} height={2.0} />
          </Suspense>
        )}
        <group ref={spark} position={[0, 2.1, 0.1]} visible={false}>
          <Sparkles count={40} scale={[0.9, 0.5, 0.5]} size={4} speed={2} color="#ffd98a" />
        </group>
        {s.started && s.euclid.line && s.euclid.status === 'live' && (
          <Html position={[0, 2.35, 0]} center zIndexRange={[20, 0]}>
            <div className="bubble"><div className="bubble-text">{s.euclid.line}</div></div>
          </Html>
        )}
      </group>
    </group>
  )
}

