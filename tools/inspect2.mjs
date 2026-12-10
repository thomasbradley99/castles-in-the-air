import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(process.argv[2])
const root = doc.getRoot()
console.log('anims', root.listAnimations().map(a => a.getName() + ':' + a.listChannels().length))
console.log('skins', root.listSkins().map(s => s.listJoints().length))
console.log('joints', root.listSkins()[0]?.listJoints().map(j => j.getName()).join(' '))
for (const n of root.listNodes()) if (n.getMesh()) console.log('meshnode', n.getName(), n.getTranslation(), n.getRotation(), n.getScale(), 'parent?')
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
  const pos = p.getAttribute('POSITION'); const v=[0,0,0]; let min=[1e9,1e9,1e9],max=[-1e9,-1e9,-1e9]
  for (let i=0;i<pos.getCount();i++){pos.getElement(i,v);for(let k=0;k<3;k++){min[k]=Math.min(min[k],v[k]);max[k]=Math.max(max[k],v[k])}}
  console.log(m.getName(), pos.getCount(), min.map(x=>x.toFixed(3)), max.map(x=>x.toFixed(3)), p.listSemantics().join(','))
}
const scenes = root.listScenes(); const walk=(n,d)=>{ if(d<4) console.log(' '.repeat(d*2)+n.getName(), n.getTranslation().map(x=>+x.toFixed(3)), n.getRotation().map(x=>+x.toFixed(3)), n.getScale().map(x=>+x.toFixed(3))); n.listChildren().forEach(c=>walk(c,d+1)) }
scenes[0].listChildren().forEach(n=>walk(n,0))
