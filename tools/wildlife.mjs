// Optional rebuild from an animaJS 0.3.0 source checkout. Only original models.
import { readFile,writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

if(!process.argv[2])throw new Error('Provide the path to an animaJS checkout.')
const root=resolve(process.argv[2])
const {animalSpecies}=await import(pathToFileURL(resolve(root,'src/animals.js')))
const birds={robin:animalSpecies.robin,blackbird:animalSpecies.blackbird}
const header='/*! animaJS 0.3.0 | Copyright (c) 2026 maxliebscher | MIT, see ../LICENSE */'
await build({
  stdin:{contents:[
    "export { makeSurface, makeInsectView } from './src/frame.js'",
    "export { makeBird } from './src/birds.js'",
    "export { localFlight } from './src/field-flight.js'",
    "export { makeAnimalGroup } from './src/batching.js'",
    "export { insectLibrary, disposeInsectLibrary } from './src/catalog.js'"
  ].join('\n'),resolveDir:root},
  bundle:true,format:'esm',external:['three','three/*'],minify:true,legalComments:'inline',
  banner:{js:header},outfile:'demo/animajs.js',plugins:[{
    name:'species',setup(b){
      b.onLoad({filter:/[\\/]animals\.js$/},()=>({contents:'export const animalSpecies='+JSON.stringify(birds)}))
    }
  }]
})

// Copy authored scene nodes and local pivots without re-quantising the source meshes.
// Repack the buffer views referenced by those nodes, keeping the embedded MIT notice.
const out={scenes:[],scene:0,nodes:[],meshes:[],materials:[],buffers:[],bufferViews:[],accessors:[]}
const bytes=[]
let cursor=0
for(const [pack,keys] of [['animals-hedges',['robin']],['animals-hedges-far',['blackbird']],
  ['insects-butterflies',['peacock']],['insects-butterflies-far',['brimstone']]]) {
  const b=await readFile(resolve(root,'assets/'+pack+'.glb'))
  const end=20+b.readUInt32LE(12),source=JSON.parse(b.toString('utf8',20,end))
  out.asset??=source.asset
  const base=out.materials.length
  out.materials.push(...source.materials)
  function accessor(id){
    const src=source.accessors[id], view=source.bufferViews[src.bufferView]
    const offset=end+8+(view.byteOffset??0),length=view.byteLength
    bytes.push(b.subarray(offset,offset+length))
    const index=out.bufferViews.push({...view,byteOffset:cursor})-1
    cursor+=length
    if(cursor%4){bytes.push(Buffer.alloc(4-cursor%4));cursor+=4-cursor%4}
    return out.accessors.push({...src,bufferView:index})-1
  }
  for(const key of keys){
    const s=source.scenes.find(item=>item.extras.key===key)
    const nodes=s.nodes.map(i=>{
      const node=source.nodes[i], m=source.meshes[node.mesh]
      const primitives=m.primitives.map(p=>({...p,material:base+p.material,indices:accessor(p.indices),
        attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,accessor(v)]))}))
      const mesh=out.meshes.push({...m,primitives})-1
      return out.nodes.push({...node,mesh})-1
    })
    out.scenes.push({...s,nodes})
  }
}
out.buffers.push({byteLength:cursor})
const json=Buffer.from(JSON.stringify(out))
const size=Math.ceil(json.length/4)*4
const prefix=Buffer.alloc(20,0),chunk=Buffer.alloc(8,0)
prefix.write('glTF');prefix.writeUInt32LE(2,4);prefix.writeUInt32LE(28+size+cursor,8)
prefix.writeUInt32LE(size,12);prefix.write('JSON',16)
chunk.writeUInt32LE(cursor,0);chunk.write('BIN',4)
await writeFile('demo/wildlife.glb',Buffer.concat([prefix,json,Buffer.alloc(size-json.length,32),chunk,...bytes]))
console.log(out.scenes.map(s=>s.extras.key).join(', '),'in',28+size+cursor,'bytes')
