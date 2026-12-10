// Dev-only: /tools/preview.html?m=/models/x.glb&a=0 shows a model lit like the landing.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
const q = new URLSearchParams(location.search)
const r = new THREE.WebGLRenderer({ antialias: true })
r.setSize(innerWidth, innerHeight)
r.setPixelRatio(devicePixelRatio)
r.outputColorSpace = THREE.SRGBColorSpace
document.body.appendChild(r.domElement)
const scene = new THREE.Scene()
scene.add(new THREE.HemisphereLight('#bcd4ff', '#6b5a48', 1.2))
const d = new THREE.DirectionalLight('#ffe3b0', 2.4)
d.position.set(-3, 5, 4)
scene.add(d)
const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.01, 100)
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
loader.load(q.get('m'), g => {
  const m = g.scene
  const box = new THREE.Box3().setFromObject(m)
  const size = box.getSize(new THREE.Vector3())
  const c = box.getCenter(new THREE.Vector3())
  m.position.sub(c)
  scene.add(m)
  const a = +(q.get('a') || 0) * Math.PI / 180
  const dist = size.y * 1.9
  cam.position.set(Math.sin(a) * dist, size.y * 0.05, Math.cos(a) * dist)
  cam.lookAt(0, 0, 0)
  if (q.has('portrait')) {
    // Head and shoulders, 1152 square, as an Anam avatar source image.
    r.setPixelRatio(1); r.setSize(1152, 1152); cam.aspect = 1; cam.fov = 30; cam.updateProjectionMatrix()
    const fy = +(q.get('fy') || 0.66), h = +(q.get('h') || 0.62)
    cam.position.set(0, fy, h / 2 / Math.tan(15 * Math.PI / 180)); cam.lookAt(0, fy - 0.02, 0)
    const fill = new THREE.DirectionalLight('#fff1dc', +(q.get('fill') || 1.1)); fill.position.set(0.6, 1.2, 3); scene.add(fill)
    scene.background = new THREE.Color(q.get('bg') || '#2a2622')
    r.render(scene, cam)
    r.domElement.toBlob(b => fetch('http://localhost:5199', { method: 'POST', body: b }).then(() => (window.saved = true)), 'image/png')
  }
  if (q.get('zoom')) { cam.position.multiplyScalar(0.35); cam.position.y = size.y * 0.38; cam.lookAt(0, size.y * 0.38, 0) }
  let tris = 0
  m.traverse(o => { if (o.isMesh) tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3 })
  document.getElementById('info').textContent = `size ${size.x.toFixed(2)} x ${size.y.toFixed(2)} x ${size.z.toFixed(2)}  tris ${Math.round(tris)}`
  const clip = g.animations.find(a => a.name === q.get('anim'))
  const mixer = new THREE.AnimationMixer(m)
  if (clip) mixer.clipAction(clip).play()
  const clock = new THREE.Clock()
  r.setAnimationLoop(() => { mixer.update(clock.getDelta()); r.render(scene, cam) })
  document.getElementById('info').textContent += '  anims ' + g.animations.map(a => a.name).join(',')
  window.done = true
})
