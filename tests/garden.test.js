import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { buildGarden } from '../demo/site.js'

test('The main walk crosses a raised span, both rose frames and a controllable gate',()=>{
  const scene=new Scene()
  const site=buildGarden(scene)
  const gate=site.gate
  assert.ok(site.collision(13.14,0))
  assert.ok(site.collision(0,1.1))
  assert.ok(site.collision(-8,1.32))
  assert.ok(!site.collision(-8,.55))
  assert.ok(site.walkingHeight(0,0)>site.walkingHeight(3.1,0)+.64)
  const p={x:15.7,y:1.55,z:.4}
  gate.toggle(p)
  for(let i=0;i<36;i++)gate.update(p,1/30)
  assert.ok(gate.width>2.2&&!gate.moving)
  for(let i=0;i<=600;i++){
    const x=-15+i*.05
    assert.ok(!site.collision(x,0),'Obstruction at '+x+' m')
    assert.ok(Number.isFinite(site.walkingHeight(x,0)))
  }
  // Standing in the swept sector should prevent a close command.
  gate.toggle({x:12.62,y:1.58,z:.56})
  assert.equal(gate.moving,false)
  gate.toggle(p)
  for(let i=0;i<36;i++)gate.update(p,1/30)
  assert.equal(gate.width,0)
  assert.ok(site.collision(13.14,0))
  site.dispose()
  assert.equal(scene.children.length,0)
})
