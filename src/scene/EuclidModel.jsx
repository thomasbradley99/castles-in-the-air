// Euclid's body: a sculpted, rigged model (Hyper3D Rodin, built for the web by
// tools/build-euclid.mjs) with his sculpted face cut away, and his live face
// (an Anam video) pinned to the head bone inside the hood, so it moves with him.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAnimations, useGLTF } from '@react-three/drei'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import * as THREE from 'three'

const URL = '/models/euclid.glb'
useGLTF.preload(URL)

// The model is 1.9 tall, centred on the origin; our scenes put feet at y = 0.
const LIFT = 0.949

// Where his face was, in model space (see tools/build-euclid.mjs FACE).
const FACE_CENTRE = new THREE.Vector3(0, 0.705, 0.165)
const FACE_H = 0.29

// The part of the Anam video frame holding his face: x, y (from bottom), w, h.
const CROP = new THREE.Vector4(0.35, 0.22, 0.33, 0.7)

export const CLIPS = {
  idle: 'human_000093',
  happy: 'human_000025',
  point: 'human_000041',
  walk: 'human_000088',
  greet: 'human_000015',
  salute: 'human_000052',
  conjure: 'human_000000',
}

const faceVert = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const faceFrag = `
  uniform sampler2D map; uniform sampler2D still; uniform float live; uniform vec4 crop; varying vec2 vUv;
  void main() {
    vec2 st = crop.xy + vUv * crop.zw;
    vec4 c = mix(texture2D(still, st), texture2D(map, st), live);
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p * vec2(1.0, 0.9));
    float a = 1.0 - smoothstep(0.7, 1.0, d);
    float brow = mix(1.0, 0.45, smoothstep(0.55, 0.9, vUv.y));
    gl_FragColor = vec4(c.rgb * brow * mix(1.0, 0.25, smoothstep(0.45, 1.0, d)), a);
    #include <colorspace_fragment>
  }`

// Before the live video has frames (the game, until Anam connects), show a
// still of him from the same kind of frame, then fade to the live face.
const STILL = '/euclid-intro.jpg'

function useFace(videoId) {
  return useMemo(() => {
    const v = document.getElementById(videoId)
    if (!v) return null
    const tex = new THREE.VideoTexture(v)
    tex.colorSpace = THREE.SRGBColorSpace
    const still = new THREE.TextureLoader().load(STILL)
    still.colorSpace = THREE.SRGBColorSpace
    const vw = v.videoWidth || 1152, vh = v.videoHeight || 768
    const aspect = (CROP.z * vw) / (CROP.w * vh)
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, still: { value: still }, live: { value: 0 }, crop: { value: CROP } },
      vertexShader: faceVert,
      fragmentShader: faceFrag,
      transparent: true,
      toneMapped: false,
    })
    return { mat, tex, still, aspect, video: v }
  }, [videoId])
}

// action: one of the CLIPS keys. Changing it cross-fades to that clip.
export default function EuclidModel({ videoId, action = 'idle', height = 2.1, onReady }) {
  const { scene, animations } = useGLTF(URL)
  const body = useMemo(() => cloneSkinned(scene), [scene])
  const group = useRef()
  const { actions } = useAnimations(animations, group)
  const face = useFace(videoId)

  // Pin the face (and a dark hollow behind it) to the head bone, at the spot
  // the sculpted face was in the bind pose.
  useEffect(() => {
    let head = null
    body.traverse(o => {
      if (o.isMesh) {
        o.frustumCulled = false
        o.castShadow = false
        if (o.material) o.material.envMapIntensity = 0.8
      }
      if (o.isBone && o.name === 'Head') head = o
    })
    if (!head || !face) return
    body.traverse(o => o.isSkinnedMesh && o.skeleton.pose())
    body.updateMatrixWorld(true)
    const at = head.worldToLocal(body.localToWorld(FACE_CENTRE.clone()))
    // Face the way the body faces, whatever the bone's own axes are.
    const facing = head.getWorldQuaternion(new THREE.Quaternion()).invert()
      .multiply(body.getWorldQuaternion(new THREE.Quaternion()))
    const hollow = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 24, 16),
      new THREE.MeshBasicMaterial({ color: '#0b0807' }),
    )
    hollow.scale.set(1.05, 1.5, 0.55)
    hollow.quaternion.copy(facing)
    hollow.position.copy(at).add(new THREE.Vector3(0, 0, -0.075).applyQuaternion(facing))
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(FACE_H * face.aspect, FACE_H),
      face.mat,
    )
    plane.quaternion.copy(facing)
    plane.position.copy(at)
    plane.renderOrder = 2
    head.add(hollow, plane)
    onReady?.()
    return () => {
      head.remove(hollow, plane)
      hollow.geometry.dispose()
      plane.geometry.dispose()
    }
  }, [body, face])

  useEffect(() => () => { face?.tex.dispose(); face?.still.dispose() }, [face])

  // Cross-fade between clips.
  useEffect(() => {
    const next = actions[CLIPS[action] || CLIPS.idle]
    if (!next) return
    const once = action === 'greet' || action === 'salute'
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity)
    next.clampWhenFinished = once
    next.reset().fadeIn(0.45).play()
    return () => next.fadeOut(0.45)
  }, [action, actions])

  useFrame((_, dt) => {
    if (!face) return
    const v = face.video
    const has = v.readyState >= 2 && v.videoWidth > 0 && !v.paused ? 1 : 0
    const u = face.mat.uniforms.live
    u.value += (has - u.value) * Math.min(1, dt * 3)
  })

  return (
    <group ref={group} scale={height / 1.9} position={[0, LIFT * (height / 1.9), 0]}>
      <primitive object={body} />
    </group>
  )
}
