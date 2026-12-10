// Build the web model of Euclid from Hyper3D's rigged export.
//   node tools/build-euclid.mjs public/models/euclid-rig.glb public/models/euclid.glb
// 1. cut the sculpted face out of the hood (his live face goes there)
// 2. keep each vertex's 4 strongest bone weights (all three.js skins use)
// 3. simplify the mesh, 4. shrink and compress textures, 5. meshopt-compress.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { prune, dedup, weld, simplify, textureCompress, meshopt, reorder } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const [inp, out] = process.argv.slice(2)
// Face region, model space (see tools/inspect.mjs): an ellipse in x/y in
// front of the head, below the hood's brim.
const FACE = { y0: 0.555, y1: 0.85, hw: 0.105, zMin: 0.085, brimZ: 0.232 }

await MeshoptEncoder.ready
await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(inp)

for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
  // 1. cut the face
  const pos = p.getAttribute('POSITION'), idx = p.getIndices()
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], keep = []
  let cut = 0
  for (let t = 0; t < idx.getCount(); t += 3) {
    const i = idx.getScalar(t), j = idx.getScalar(t + 1), k = idx.getScalar(t + 2)
    pos.getElement(i, a); pos.getElement(j, b); pos.getElement(k, c)
    const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, z = (a[2] + b[2] + c[2]) / 3
    const ex = x / FACE.hw, ey = (y - (FACE.y0 + FACE.y1) / 2) / ((FACE.y1 - FACE.y0) / 2)
    if (ex * ex + ey * ey < 1 && z > FACE.zMin && z < FACE.brimZ) { cut++; continue }
    keep.push(i, j, k)
  }
  idx.setArray(new Uint32Array(keep))
  console.log('face triangles cut', cut)

  // 2. top-4 bone weights
  const J = [0, 1, 2].map(n => p.getAttribute('JOINTS_' + n)).filter(Boolean)
  const W = [0, 1, 2].map(n => p.getAttribute('WEIGHTS_' + n)).filter(Boolean)
  if (J.length > 1) {
    const n = pos.getCount(), jv = [0, 0, 0, 0], wv = [0, 0, 0, 0]
    const j0 = new Uint16Array(n * 4), w0 = new Float32Array(n * 4)
    for (let v = 0; v < n; v++) {
      const inf = []
      for (let s = 0; s < J.length; s++) {
        J[s].getElement(v, jv); W[s].getElement(v, wv)
        for (let q = 0; q < 4; q++) if (wv[q] > 0) inf.push([jv[q], wv[q]])
      }
      inf.sort((u, w) => w[1] - u[1])
      const top = inf.slice(0, 4), sum = top.reduce((s, e) => s + e[1], 0) || 1
      top.forEach(([jj, ww], q) => { j0[v * 4 + q] = jj; w0[v * 4 + q] = ww / sum })
    }
    J[0].setArray(j0); W[0].setArray(w0)
    for (let s = 1; s < J.length; s++) {
      p.setAttribute('JOINTS_' + s, null); p.setAttribute('WEIGHTS_' + s, null)
      J[s].dispose(); W[s].dispose()
    }
    console.log('bone weights trimmed to 4 per vertex')
  }
}

await doc.transform(
  dedup(),
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: 0.12, error: 0.0008, lockBorder: true }),
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1536, 1536], quality: 82 }),
  reorder({ encoder: MeshoptEncoder }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
)
await io.write(out, doc)
let tris = 0
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += p.getIndices().getCount() / 3
console.log('triangles', tris)
