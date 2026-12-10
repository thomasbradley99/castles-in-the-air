// Euclid as a living painting: the Ribera portrait (his live Anam video) in a
// gilded frame. Its bottom edge sits at y = 0; it's about 1.7 tall.

import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// The part of the 1152x768 video frame to show: x, y (from the bottom), w, h.
const CROP = new THREE.Vector4(0.2, 0.0, 0.6, 1.0)
const STILL = '/euclid-intro.jpg'
const H = 1.45
const W = H * (CROP.z * 1152) / (CROP.w * 768)
const BAR = 0.09
// ?gamma= for tuning how deep the painting's darks are.
const GAMMA = (+new URLSearchParams(location.search).get('gamma') || 1.6).toFixed(2)

const frag = `
  #define GAMMA ${GAMMA}
  uniform sampler2D map; uniform sampler2D still; uniform float live; uniform vec4 crop; varying vec2 vUv;
  void main() {
    vec2 st = crop.xy + vUv * crop.zw;
    vec3 c = mix(texture2D(still, st), texture2D(map, st), live).rgb;
    c = pow(c, vec3(GAMMA));
    vec2 p = (vUv - 0.5) * 2.0;
    c *= 1.0 - 0.25 * smoothstep(0.6, 1.4, length(p)); // old varnish, darker at the edges
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`
const vert = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

const GOLD = { color: '#d9ae52', metalness: 0.25, roughness: 0.35, emissive: '#6b4a12', emissiveIntensity: 0.35 }

export default function Portrait({ videoId }) {
  const face = useMemo(() => {
    const v = document.getElementById(videoId)
    if (!v) return null
    const tex = new THREE.VideoTexture(v)
    tex.colorSpace = THREE.SRGBColorSpace
    const still = new THREE.TextureLoader().load(STILL)
    still.colorSpace = THREE.SRGBColorSpace
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, still: { value: still }, live: { value: 0 }, crop: { value: CROP } },
      vertexShader: vert,
      fragmentShader: frag,
      toneMapped: false,
    })
    return { tex, still, mat, video: v }
  }, [videoId])
  useEffect(() => () => { face?.tex.dispose(); face?.still.dispose(); face?.mat.dispose() }, [face])

  useFrame((_, dt) => {
    if (!face) return
    const v = face.video
    const has = v.readyState >= 2 && v.videoWidth > 0 && !v.paused ? 1 : 0
    const u = face.mat.uniforms.live
    u.value += (has - u.value) * Math.min(1, dt * 3)
  })

  const y = H / 2 + BAR
  return (
    <group position={[0, y, 0]}>
      {face && (
        <mesh material={face.mat}>
          <planeGeometry args={[W, H]} />
        </mesh>
      )}
      {/* the gilded frame: four mitred-looking bars, an inner lip and a backing board */}
      {[
        [0, H / 2 + BAR / 2, W + BAR * 2, BAR],
        [0, -H / 2 - BAR / 2, W + BAR * 2, BAR],
        [-W / 2 - BAR / 2, 0, BAR, H],
        [W / 2 + BAR / 2, 0, BAR, H],
      ].map(([x, yy, w, h], i) => (
        <mesh key={i} position={[x, yy, 0.03]}>
          <boxGeometry args={[w, h, 0.08]} />
          <meshStandardMaterial {...GOLD} />
        </mesh>
      ))}
      {[
        [0, H / 2 - 0.012, W, 0.024],
        [0, -H / 2 + 0.012, W, 0.024],
        [-W / 2 + 0.012, 0, 0.024, H],
        [W / 2 - 0.012, 0, 0.024, H],
      ].map(([x, yy, w, h], i) => (
        <mesh key={'lip' + i} position={[x, yy, 0.012]}>
          <boxGeometry args={[w, h, 0.025]} />
          <meshStandardMaterial color="#9a7832" metalness={0.2} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 0, -0.03]}>
        <boxGeometry args={[W + BAR * 2, H + BAR * 2, 0.03]} />
        <meshStandardMaterial color="#2a1d10" />
      </mesh>
      {/* a small brass plaque */}
      <mesh position={[0, -H / 2 - BAR / 2, 0.075]}>
        <boxGeometry args={[0.34, 0.06, 0.01]} />
        <meshStandardMaterial color="#ecd28c" metalness={0.2} roughness={0.3} emissive="#5a4410" emissiveIntensity={0.3} />
      </mesh>
    </group>
  )
}
