// Optional: regenerate the display garden from a local WeedsJS 0.19.1 checkout.
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { Group, Mesh, MeshStandardMaterial, BufferGeometry, BufferAttribute } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

const { createPlantGeometry } = await import(pathToFileURL(process.argv[2] + '/src/geometry.js'))
const plants = new Group()
const material = new MeshStandardMaterial({vertexColors:true, roughness:0.91})
const trail=process.argv.includes('--trail')
const species=trail?['woodFern','yellowIris','cattail','reeds','ivy','sunflower','nettle','cabbage','tomato','whiteWaterLily','archRose','fieldDaisy']:['lawn','meadow','lavender','oxeyeDaisy','poppy','cornflower','shrubRose','bracken','climbingRose']
for (const name of species) {
  const geo = createPlantGeometry(name==='archRose'?'climbingRose':name==='fieldDaisy'?'oxeyeDaisy':name, {
    lod: ['climbingRose','fieldDaisy','woodFern','yellowIris','sunflower'].includes(name) ? 'mid' : 'far', maturity: name.includes('Rose') ? 0.47 : trail && !['tomato','cabbage'].includes(name) ? 0.51 : 0.84,
    bloom: 'pink', growth:1,
    ...(name==='archRose'?{path:[[-.92,0],[-.92,1.58],[-.86,1.92],[-.67,2.24],[-.37,2.46],[0,2.54],[.38,2.46]],lod:'mid'}:{})
  })
  const geometry = new BufferGeometry()
  for (const key of ['position','normal','color']) {
    const attr = geo.getAttribute(key)
    geometry.setAttribute(key, new BufferAttribute(attr.array,attr.itemSize,attr.normalized))
  }
  geometry.setIndex(new BufferAttribute(geo.index.array,1))
  const mesh = new Mesh(geometry,material)
  mesh.name = name
  plants.add(mesh)
  console.log(name,geo.boundingBox.min.toArray(),geo.boundingBox.max.toArray())
}
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const license = await readFile(new URL('../LICENSE',import.meta.url), 'utf8')
const exporter = new GLTFExporter()
exporter.register(writer=>({afterParse(){
  writer.json.asset.extras = {source:'WeedsJS 0.19.1 · procedural plant geometry',license}
}}))
const data = await exporter.parseAsync(plants, {binary:true})
await writeFile(new URL(trail?'../demo/brook.glb':'../demo/plants.glb',import.meta.url), new Uint8Array(data))
