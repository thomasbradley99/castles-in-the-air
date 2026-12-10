import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(process.argv[2])
const root = doc.getRoot()
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
  const pos = p.getAttribute('POSITION')
  const n = pos.getCount(), v = [0,0,0]
  let min=[1e9,1e9,1e9], max=[-1e9,-1e9,-1e9]
  for (let i=0;i<n;i++){ pos.getElement(i,v); for(let k=0;k<3;k++){min[k]=Math.min(min[k],v[k]);max[k]=Math.max(max[k],v[k])} }
  console.log(m.getName(), 'verts', n, 'min', min.map(x=>x.toFixed(3)), 'max', max.map(x=>x.toFixed(3)), 'attrs', p.listSemantics().join(','))
  // head slice profile: for y bands near the top, the max z (front) and x range
  const H = max[1]-min[1]
  for (let f=0.78; f<=1.0; f+=0.02) {
    const y0=min[1]+H*f, y1=y0+H*0.02; let zmax=-1e9, xmin=1e9, xmax=-1e9
    for (let i=0;i<n;i++){ pos.getElement(i,v); if(v[1]>=y0&&v[1]<y1){ zmax=Math.max(zmax,v[2]); xmin=Math.min(xmin,v[0]); xmax=Math.max(xmax,v[0]) } }
    console.log(f.toFixed(2), 'y', y0.toFixed(3), 'zmax', zmax.toFixed(3), 'x', xmin.toFixed(3), xmax.toFixed(3))
  }
}
for (const n of root.listNodes()) { const t=n.getTranslation(), s=n.getScale(), r=n.getRotation(); if (n.getMesh()) console.log('node', n.getName(), t, r, s) }
