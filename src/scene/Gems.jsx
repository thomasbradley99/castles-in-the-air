// The look of the numbers: primes as glass jewels with a glowing heart, the
// orange product as a faceted gold gem wrapped in its own primes, and the
// bursts of light when numbers are born.

import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'

// Each prime gets its own jewel colour, spread round the colour wheel by the
// golden angle so neighbours never look alike.
export const primeColor = i => new THREE.Color().setHSL((i * 0.618034 + 0.08) % 1, 0.72, 0.6)

export const GOLD = '#ffd98a'
export const INK = '#0b0e1c'

// Soft studio lights for the glass to reflect. Built in the scene, so nothing
// is downloaded.
export function JewelLights() {
  return (
    <Environment resolution={128} frames={1}>
      <Lightformer form="rect" intensity={2.2} color="#ffe2b0" position={[0, 5, -6]} scale={[10, 2, 1]} rotation-x={Math.PI / 2} />
      <Lightformer form="rect" intensity={1.4} color="#8fa8ff" position={[-5, 2, -8]} scale={[2, 6, 1]} rotation-y={Math.PI / 2} />
      <Lightformer form="rect" intensity={1.4} color="#ffb6e0" position={[5, 2, -8]} scale={[2, 6, 1]} rotation-y={-Math.PI / 2} />
      <Lightformer form="ring" intensity={3} color="#ffffff" position={[2, 3, 2]} scale={1.5} />
    </Environment>
  )
}

// Glass shell + glowing core. `core` is a ref-able multiplier for the glow.
export function Jewel({ color, radius = 0.23, coreRef, shellRef, opacity = 0.42, ...props }) {
  const c = useMemo(() => new THREE.Color(color), [color])
  const hot = useMemo(() => c.clone().multiplyScalar(2.2), [c])
  return (
    <group {...props}>
      <mesh>
        <sphereGeometry args={[radius, 32, 32]} />
        <meshPhysicalMaterial
          ref={shellRef}
          color={c}
          roughness={0.04}
          metalness={0}
          clearcoat={1}
          clearcoatRoughness={0.03}
          iridescence={0.7}
          iridescenceIOR={1.5}
          envMapIntensity={1.6}
          emissive={c}
          emissiveIntensity={0.08}
          transparent
          opacity={opacity}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={coreRef} scale={0.45}>
        <sphereGeometry args={[radius, 16, 16]} />
        <meshBasicMaterial color={hot} toneMapped={false} />
      </mesh>
    </group>
  )
}

// Tiny orbiting lights: the primes that make up a number, circling it.
export function Motes({ count, radius = 0.95, size = 0.035, extra = null }) {
  const group = useRef()
  const motes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        c: primeColor(i).multiplyScalar(2),
        ring: i % 3,
        phase: (i / count) * Math.PI * 2 * 3,
        speed: 0.5 + (i % 5) * 0.07,
        r: radius * (0.92 + ((i * 7) % 10) / 60),
      })),
    [count, radius],
  )
  const tilts = useMemo(() => [new THREE.Euler(0.5, 0, 0.2), new THREE.Euler(-0.6, 0.4, -0.3), new THREE.Euler(1.3, -0.2, 0.6)], [])
  const refs = useRef([])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    motes.forEach((m, k) => {
      const el = refs.current[k]
      if (!el) return
      const a = m.phase + t * m.speed
      tmp.set(Math.cos(a) * m.r, 0, Math.sin(a) * m.r).applyEuler(tilts[m.ring])
      el.position.copy(tmp)
    })
  })
  return (
    <group ref={group}>
      {motes.map((m, k) => (
        <mesh key={k} ref={el => (refs.current[k] = el)}>
          <sphereGeometry args={[size, 8, 8]} />
          <meshBasicMaterial color={m.c} toneMapped={false} />
        </mesh>
      ))}
      {extra}
    </group>
  )
}

// A flash when a number is born: an expanding ring and a spray of sparks.
export function Burst({ position, color = '#ffd27a', size = 1, sparks = 28, duration = 1.4, delay = 0, light: withLight = true }) {
  const ring = useRef()
  const ringMat = useRef()
  const bits = useRef([])
  const light = useRef()
  const born = useRef(null)
  const dirs = useMemo(
    () =>
      Array.from({ length: sparks }, () =>
        new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(1.2 + Math.random() * 1.6),
      ),
    [sparks],
  )
  const hot = useMemo(() => new THREE.Color(color).multiplyScalar(3), [color])
  useFrame(({ clock, camera }) => {
    if (born.current === null) born.current = clock.elapsedTime + delay
    const t = (clock.elapsedTime - born.current) / duration
    const done = t >= 1 || t < 0
    if (ring.current) {
      ring.current.visible = !done
      ring.current.scale.setScalar(size * (0.2 + 2.2 * (1 - (1 - Math.min(t, 1)) ** 3)))
      ring.current.quaternion.copy(camera.quaternion)
      ringMat.current.opacity = Math.max(0, 1 - t) ** 1.5
    }
    bits.current.forEach((b, k) => {
      if (!b) return
      b.visible = !done
      const e = 1 - (1 - Math.min(t, 1)) ** 2
      b.position.copy(dirs[k]).multiplyScalar(e * size)
      b.position.y -= t * t * 0.6 * size
      b.scale.setScalar(Math.max(0, 1 - t))
    })
    if (light.current) light.current.intensity = done ? 0 : 14 * (1 - t) ** 2
  })
  return (
    <group position={position}>
      <mesh ref={ring}>
        <torusGeometry args={[0.5, 0.025, 8, 64]} />
        <meshBasicMaterial ref={ringMat} color={hot} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      {dirs.map((_, k) => (
        <mesh key={k} ref={el => (bits.current[k] = el)}>
          <octahedronGeometry args={[0.035 * size]} />
          <meshBasicMaterial color={hot} toneMapped={false} />
        </mesh>
      ))}
      {withLight && <pointLight ref={light} color={color} distance={6} />}
    </group>
  )
}

// Floating motes of light. (drei's Sparkles draws a dark square round each
// mote: its alpha goes negative at the corners. This one clamps it.)
export function Dust({ count = 50, scale = 1, size = 2, speed = 0.3, color = '#ffe2a8', opacity = 1, ...props }) {
  const [sx, sy, sz] = Array.isArray(scale) ? scale : [scale, scale, scale]
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count * 2)
    for (let k = 0; k < count; k++) {
      pos.set([(Math.random() - 0.5) * sx, (Math.random() - 0.5) * sy, (Math.random() - 0.5) * sz], k * 3)
      seed.set([Math.random() * 100, 0.5 + Math.random()], k * 2)
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 2))
    return g
  }, [count, sx, sy, sz])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          time: { value: 0 },
          size: { value: size },
          speed: { value: speed },
          color: { value: new THREE.Color(color) },
          opacity: { value: opacity },
          ratio: { value: Math.min(window.devicePixelRatio, 2) },
        },
        vertexShader: `
          uniform float time, size, speed, ratio;
          attribute vec2 seed;
          varying float vTwinkle;
          void main() {
            vec3 p = position;
            float t = time * speed * seed.y + seed.x;
            p.x += sin(t * 0.7) * 0.12;
            p.y += sin(t * 0.9 + 1.3) * 0.15;
            p.z += cos(t * 0.6) * 0.12;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            vTwinkle = 0.55 + 0.45 * sin(t * 2.3);
            gl_PointSize = size * 22.0 * ratio * seed.y / -mv.z;
          }`,
        fragmentShader: `
          uniform vec3 color;
          uniform float opacity;
          varying float vTwinkle;
          void main() {
            float d = distance(gl_PointCoord, vec2(0.5));
            float a = clamp(0.05 / d - 0.1, 0.0, 1.0) * opacity * vTwinkle;
            if (a <= 0.001) discard;
            gl_FragColor = vec4(color * a, a);
          }`,
      }),
    [size, speed, color, opacity],
  )
  useFrame((_, dt) => { mat.uniforms.time.value += dt })
  // Decoration only: points would otherwise catch clicks a whole unit around them.
  return <points geometry={geo} material={mat} raycast={() => null} {...props} />
}
