import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { buildStructure } from 'konstruktjs';
import { assembler } from '../src/stonecraft/solid.js';
import { crownSpans, parapet } from '../src/stonecraft/balustrade.js';

const arc=Array.from({length:61},(_,i)=>{
  const t=i/30-1;
  return {x:t*3.7,z:.65*t*t+.008*Math.sin(2.1*i)};
});
const slope=(x,z)=>.106*x+.034*z+.018*Math.sin(1.7*z+x);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' differs from '+b);
const byRole=(plan,role)=>plan.parts.filter(p=>p.role===role);

// Inspect the emitted floats, including the square-to-round shoulders,
// sphere poles and tablet reveals. Each member must close independently.
function inspect({plan,group}) {
  assert.equal(group.children.length,1);
  const {position,normal}=group.children[0].geometry.attributes;
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),n=new Vector3();
  for(const p of plan.parts) {
    const ids=new Map(),edges=new Set();
    function id(v) {
      const key=v.toArray().join('/');
      if(!ids.has(key))ids.set(key,ids.size);
      return ids.get(key);
    }
    function edge(i,j) {
      assert.ok(!edges.has(i*4096+j),p.id);
      edges.add(i*4096+j);
    }
    let volume=0;
    for(let i=p.triangleStart*3;i<3*(p.triangleStart+p.triangleCount);i+=3) {
      a.fromBufferAttribute(position,i);
      b.fromBufferAttribute(position,i+1);
      c.fromBufferAttribute(position,i+2);
      const x=id(a),y=id(b),z=id(c);
      edge(x,y);edge(y,z);edge(z,x);
      const area=b.sub(a).cross(c.sub(a));
      volume+=area.dot(a);
      for(let j=0;j<3;j++)assert.ok(area.dot(n.fromBufferAttribute(normal,i+j))>1e-15,p.id);
    }
    assert.ok(volume>0,p.id);
    for(const k of edges)assert.ok(edges.has((k%4096)*4096+Math.floor(k/4096)),p.id);
  }
}

test('Both faces and every bearing close on a stepped, hand-drawn curve',()=>{
  for(const style of ['turned','panel']) {
    const full=buildStructure('balustrade',arc,{style},slope);
    const low=buildStructure('balustrade',arc,{style,detail:'low'},slope);
    assert.deepEqual(full.plan.balustrade,low.plan.balustrade);
    assert.deepEqual(full.plan.parts.map(p=>p.id),low.plan.parts.map(p=>p.id));
    assert.ok(full.stats.triangles>low.stats.triangles);
    for(const model of [full,low]) {
      inspect(model);
      const {plan}=model;
      assert.ok(plan.anchors.length<arc.length/2);
      const piers=byRole(plan,'pilaster');
      assert.equal(piers.length,plan.balustrade.bays.length+1);
      assert.equal(byRole(plan,'finial').length,piers.length);
      for(const [i,p] of plan.footings.entries()) {
        close(p.position.y,slope(p.position.x,p.position.z));
        close(p.position.y-p.embed,piers[Math.floor(i/6)].bottomY);
      }
      for(const [i,bay] of plan.balustrade.bays.entries()) {
        const rail=byRole(plan,'handrail')[i],plinth=byRole(plan,'plinth')[i];
        close(bay.from.y,bay.to.y);
        close(rail.topY,bay.from.y+plan.height);
        const fill=byRole(plan,style==='turned'?'baluster':'recessed-panel').filter(p=>p.bay===i);
        assert.equal(fill.length,bay.count);
        for(const piece of fill) {
          close(piece.bounds.min.y,plinth.bounds.max.y);
          close(piece.bounds.max.y,rail.bounds.min.y);
        }
      }
      model.dispose();
    }
  }
});

test('Plinth bearing cuts meet the pier arrises without changing bay records',()=>{
  const points=[{x:-4.275,z:0},{x:4.275,z:0}];
  const model=buildStructure('balustrade',points,{detail:'low'},slope);
  const {plan}=model,mesh=model.group.children[0],position=mesh.geometry.attributes.position;
  model.group.updateMatrixWorld(true);
  const direction=plan.balustrade.bays.map(b=>new Vector3(b.to.x-b.from.x,0,b.to.z-b.from.z).normalize());
  function stationRange(part,bay,axis) {
    let min=Infinity,max=-Infinity;
    for(let i=part.triangleStart*3;i<(part.triangleStart+part.triangleCount)*3;i++) {
      const p=new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      const s=p.sub(new Vector3(bay.from.x,bay.from.y,bay.from.z)).dot(axis);
      min=Math.min(min,s);max=Math.max(max,s);
    }
    return [min,max];
  }
  const piers=byRole(plan,'pilaster');
  for(const [i,bay] of plan.balustrade.bays.entries()) {
    const plinth=byRole(plan,'plinth')[i],axis=direction[i],length=new Vector3(
      bay.to.x-bay.from.x,0,bay.to.z-bay.from.z).length();
    const [plinthStart,plinthEnd]=stationRange(plinth,bay,axis);
    const [,leftPierEnd]=stationRange(piers.find(p=>p.pier===i),bay,axis);
    const [rightPierStart]=stationRange(piers.find(p=>p.pier===i+1),bay,axis);
    close(plinthStart,leftPierEnd,1e-5);
    close(plinthEnd,rightPierStart,1e-5);
    assert.deepEqual(plinth.from,bay.from);
    assert.deepEqual(plinth.to,bay.to);
    assert.ok(plinthStart>0&&plinthEnd<length);
  }
  model.dispose();
});

test('Loop seam shares a pilaster and invalid turns fail before meshing',()=>{
  const points=Array.from({length:49},(_,i)=>({x:3*Math.cos(i*Math.PI/24),z:3*Math.sin(i*Math.PI/24)}));
  const m=buildStructure('balustrade',points,{spheres:false,detail:'low'});
  assert.equal(m.plan.closed,true);
  assert.equal(byRole(m.plan,'pilaster').length,m.plan.balustrade.bays.length);
  assert.equal(byRole(m.plan,'finial').length,0);
  assert.deepEqual(m.plan.balustrade.bays.at(-1).to,m.plan.balustrade.bays[0].from);
  inspect(m);
  m.dispose();
  assert.throws(()=>buildStructure('balustrade',[{x:0,z:0},{x:4,z:0},{x:.1,z:.04}]),/fold|turn|bend/);
  for(const o of [{spheres:1},{stone:'oak'},{style:'wrong'}])assert.throws(()=>buildStructure('balustrade',arc,o));
});

test('A mounted railing preserves the wall survey and seats both sides of each height change',()=>{
  const crowns=Array.from({length:12},(_,i)=>{
    const y=i<6?1.5:1.75;
    return {from:{x:i*.5,y,z:0},to:{x:(i+1)*.5,y,z:0},width:.5};
  });
  const spans=crownSpans(crowns,2.4,.34);
  assert.equal(spans.length,2);
  assert.equal(spans[0].to.y,1.5);
  assert.equal(spans[1].from.y,1.75);
  const plan={kind:'vineyardWall',width:.41,height:1.5,seed:4,length:6,detail:'full',closed:false,parts:[],crowns};
  const {member,finish}=assembler(plan,new Vector3());
  parapet({plan,member,ground(){throw new Error('Unwanted terrain sample');}},{spheres:false},crowns);
  const result=finish();
  inspect(result);
  assert.equal(plan.width,.41);
  assert.equal(plan.height,1.5);
  assert.deepEqual(byRole(plan,'plinth').map(p=>p.bounds.min.y),[1.5,1.75]);
  const [shim]=byRole(plan,'pier-step');
  close(shim.bounds.min.y,1.498);
  close(shim.bounds.max.y,1.752);
  close(shim.bearingEmbed,.002);
  close(shim.bounds.max.x,3);
  assert.throws(()=>crownSpans(crowns,2.4,.6),/wide/);
  assert.throws(()=>crownSpans(crowns.filter((_,i)=>i!==4),2.4),/consecutive/);
  result.group.children.forEach(m=>{m.geometry.dispose();m.material.dispose();});
});

test('Segmented wall caps under both infills stay on their original level',()=>{
  for(const parapet of ['turned','panel']) {
    const m=buildStructure('vineyardWall',arc,{parapet,detail:'low'},slope);
    const {plan}=m;
    for(const p of byRole(plan,'plinth')) {
      const bay=plan.balustrade.bays[p.bay];
      close(p.bottomY,bay.from.y);
      assert.ok(plan.crowns.some(s=>s.from.y===p.bottomY));
    }
    m.dispose();
  }
});
