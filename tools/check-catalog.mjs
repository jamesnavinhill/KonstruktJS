import assert from 'node:assert/strict'
import { readFile,stat } from 'node:fs/promises'
import { buildStructure,kinds,axisLimits } from 'konstruktjs'
import { catalog,example,terrain } from '../demo/catalog.js'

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
    let model
    try {
      model=buildStructure(kind,input.points,input.options,terrain(input.slope,kind))
      assert.ok(model.stats.batches<=5)
      const seen=new Set()
      for(const p of model.plan.parts){
        assert.ok(!seen.has(p.id),'Duplicate member '+p.id)
        seen.add(p.id)
      }
      for(const mesh of model.group.children){
        for(const attribute of Object.values(mesh.geometry.attributes))assert.ok(attribute.array.every(Number.isFinite))
      }
      checks++
    } catch(e) {
      throw new Error(kind+' / '+label+' / '+e.message,{cause:e})
    } finally {model?.dispose()}
  }
  check(exampleInput,'default')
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
