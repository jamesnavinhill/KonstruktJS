import assert from 'node:assert/strict'
import { readFile,stat } from 'node:fs/promises'
import { buildStructure,createAssemblyRig,kinds,axisLimits } from 'konstruktjs'
import { presets } from '../demo/presets.js'
import { catalog,example,modelOptions,terrain } from '../demo/catalog.js'

// Check the same single-control edits a visitor can make in a fresh studio.
// Combined settings can legitimately conflict. Those have dedicated planner tests.
const readme=await readFile('README.md','utf8')
const types=await readFile('src/index.d.ts','utf8')
assert.equal(new Set(catalog.map(row=>row.kind)).size,kinds.length)
let checks=0
for(const {kind,fields} of catalog) {
  const exampleInput=example(kind)
  assert.ok(readme.includes('?kind='+kind+')'),kind+' is missing from the example table')
  assert.ok(types.includes('  '+(kind.includes('-')?"'"+kind+"'":kind)+':'),kind+' has no options type')
  assert.ok((await stat('docs/media/'+kind+'.webp')).size>1000)
  function check(input,label){
    let model,rig
    try {
      model=buildStructure(kind,input.points,modelOptions(input),terrain(input.slope,kind,input.points))
      assert.ok(model.stats.batches<=5)
      const seen=new Set()
      for(const p of model.plan.parts){
        assert.ok(!seen.has(p.id),'Duplicate member '+p.id)
        seen.add(p.id)
      }
      for(const mesh of model.group.children){
        for(const attribute of Object.values(mesh.geometry.attributes))assert.ok(attribute.array.every(Number.isFinite))
      }
      rig=createAssemblyRig(model,{progress:.53})
      assert.equal(rig.group.children.length,model.stats.batches)
      rig.setProgress(1)
      assert.equal(rig.placed,model.stats.members)
      checks++
    } catch(e) {
      throw new Error(kind+' / '+label+' / '+e.message,{cause:e})
    } finally {rig?.dispose();model?.dispose()}
  }
  function checkControl(field,value,label) {
    const key=kind+' / '+label+' / '+field.key
    if(field.values)assert.ok(field.values.includes(value),key)
    else if(field.min!==undefined) {
      assert.ok(value>=field.min&&value<=field.max,key)
      const ticks=(value-field.min)/field.step
      assert.ok(Math.abs(ticks-Math.round(ticks))<1e-6,key+' rounds on the slider')
    } else assert.equal(typeof value,'boolean',key)
  }
  for(const field of fields)checkControl(field,field.value,'default')
  check(exampleInput,'default')
  for(const [id] of presets[kind]?.slice(1)??[]) {
    const input=example(kind,id)
    for(const [key,value] of Object.entries(input.options)){
      const f=fields.find(field=>field.key===key)
      assert.ok(f,kind+' / '+id+' / unknown '+key)
      checkControl(f,value,id)
    }
    check(input,id)
  }
  for(const field of fields) {
    const values=field.values??(field.min===undefined?[!field.value]:[field.min,field.max])
    for(const v of values){
      const input=structuredClone(exampleInput)
      input.options[field.key]=v
      check(input,field.key+'='+v)
    }
  }
  for(const slope of [-14,18])check({...exampleInput,slope},'slope='+slope)
  for(const length of axisLimits(kind)??[]) {
    const points=[{x:-length/2,z:0},{x:length/2,z:0}]
    check({...exampleInput,points},'length='+length)
  }
}
console.log(kinds.length,'catalog entries and',checks,'control settings passed.')
