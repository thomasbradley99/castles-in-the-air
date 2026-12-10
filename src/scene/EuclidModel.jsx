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

// Dev: ?closeup=8 frames his head at that field of view, for tuning the face.
const CLOSEUP = +new URLSearchParams(location.search).get('closeup') || 0

// Where his face sits, in model space: just behind where the sculpted face
// was (see tools/build-euclid.mjs FACE), so the hood's rim overlaps its edge.
const FACE_CENTRE = new THREE.Vector3(0, 0.712, 0.11)
const FACE_H = 0.34

// The part of the Anam video frame holding his face (brow to beard): x, y
// (from the bottom), w, h. The Ribera Euclid sits in deep shadow on black,
// which is what the inside of a hood looks like, so the edges fade to black.
const CROP = new THREE.Vector4(0.349, 0.355, 0.274, 0.52)

// The inside of the hood darkens towards the face, like real shadow, in an
// ellipsoid round the face (model units: half-width, half-height, depth).
const SHADE_R = new THREE.Vector3(0.24, 0.32, 0.24)

export const CLIPS = {
  idle: 'human_000093',
  happy: 'human_000025',
  point: 'human_000041',
  walk: 'human_000088',
  greet: 'human_000015',
  salute: 'human_000052',
  conjure: 'human_000000',
}

// A gently curved card, so he isn't flat from the side.
function faceGeometry(w, h) {
  const g = new THREE.PlaneGeometry(w, h, 20, 20)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / (w / 2), y = pos.getY(i) / (h / 2)
    pos.setZ(i, -0.06 * x * x - 0.02 * y * y)
  }
  g.computeVertexNormals()
  return g
}

const faceVert = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const faceFrag = `
  uniform sampler2D map; uniform sampler2D still; uniform float live; uniform vec4 crop; varying vec2 vUv;
  void main() {
    vec2 st = crop.xy + vUv * crop.zw;
    vec3 c = mix(texture2D(still, st), texture2D(map, st), live).rgb;
    // a touch warmer and softer, to sit in the scene's light
    c = pow(c, vec3(1.6)) * vec3(1.08, 1.0, 0.92); // the video arrives washed out: restore the painting's darks
    float keep = smoothstep(0.0, 0.18, vUv.y);              // beard fades into the neck's shadow
    keep *= mix(1.0, 0.08, smoothstep(0.52, 0.92, vUv.y));  // under the brim
    keep *= 0.92 - 0.6 * smoothstep(0.5, 1.0, abs(vUv.x - 0.5) * 2.0); // the hood's sides
    gl_FragColor = vec4(mix(vec3(0.012, 0.009, 0.007), c, keep), smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.88, 1.0, length((vUv - 0.5) * 2.0))));
    #include <colorspace_fragment>
  }`

// Darken the hood's inside round the face (a cheap, convincing occlusion).
function shadeHood(material, uniforms) {
  const m = material.clone()
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHoodW;')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvHoodW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHoodW; uniform mat4 uHoodInv; uniform vec3 uHoodR; uniform vec3 uHoodView;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        vec3 hq = (uHoodInv * vec4(vHoodW, 1.0)).xyz;
        float he = length(hq / uHoodR);
        float faces = dot(normalize(normal), normalize(uHoodView + vViewPosition));
        float inside = (1.0 - smoothstep(0.6, 1.1, he)) * smoothstep(-0.15, 0.35, faces) * smoothstep(-0.55, -0.35, hq.y / uHoodR.y);
        inside = max(inside, 1.0 - smoothstep(0.55, 0.72, he)); // whatever's left of the sculpted head
        gl_FragColor.rgb *= mix(1.0, 0.05, inside);`)
  }
  m.customProgramCacheKey = () => 'hood-shade'
  return m
}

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
      toneMapped: false,
      transparent: true,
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
  const shade = useRef({ plane: null, uniforms: { uHoodInv: { value: new THREE.Matrix4() }, uHoodR: { value: new THREE.Vector3() }, uHoodView: { value: new THREE.Vector3() } } })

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
    const plane = new THREE.Mesh(faceGeometry(FACE_H * face.aspect, FACE_H), face.mat)
    plane.quaternion.copy(facing)
    plane.position.copy(at)
    plane.renderOrder = 2
    head.add(hollow, plane)
    shade.current.plane = plane
    body.traverse(o => { if (o.isSkinnedMesh) o.material = shadeHood(o.material, shade.current.uniforms) })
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
    next.timeScale = action === 'walk' ? 1 : 0.8
    next.reset().fadeIn(0.45).play()
    return () => next.fadeOut(0.45)
  }, [action, actions])

  const tq = useMemo(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1) }), [])
  useFrame(({ camera }, dt) => {
    const sh = shade.current
    if (sh.plane) {
      // The shade's frame: the face's position and facing, without scale.
      sh.plane.matrixWorld.decompose(tq.p, tq.q, tq.s)
      group.current.getWorldScale(tq.s)
      tq.p.add(new THREE.Vector3(0, 0, -0.05 * tq.s.y).applyQuaternion(tq.q))
      sh.uniforms.uHoodInv.value.compose(tq.p, tq.q, tq.one).invert()
      sh.uniforms.uHoodR.value.copy(SHADE_R).multiply(tq.s)
      sh.uniforms.uHoodView.value.copy(tq.p).applyMatrix4(camera.matrixWorldInverse)
    }
    if (CLOSEUP && sh.plane) {
      camera.lookAt(sh.plane.getWorldPosition(tq.p))
      if (camera.fov !== CLOSEUP) { camera.fov = CLOSEUP; camera.updateProjectionMatrix() }
    }
    if (!face) return
    const v = face.video
    const has = v.readyState >= 2 && v.videoWidth > 0 && !v.paused ? 1 : 0
    const u = face.mat.uniforms.live
    u.value += (has - u.value) * Math.min(1, dt * 3)
  })

  return (
    <group ref={group} scale={[height / 1.9 * 0.9, height / 1.9, height / 1.9 * 0.94]} position={[0, LIFT * (height / 1.9), 0]}>
      <primitive object={body} />
    </group>
  )
}
