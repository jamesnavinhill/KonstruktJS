import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Raycaster, Vector3 } from 'three';
import { buildStructure, prepareStructure } from 'konstruktjs';

const path=[{x:2,z:-1},{x:5,z:3}];
const ground=(x,z)=>.074*x-.035*z+.06*Math.sin(1.7*z);
const vec=p=>new Vector3(p.x,p.y,p.z);
const close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' differs from '+b);
const roles=(plan,role)=>plan.parts.filter(p=>p.role===role);

test('The entrance and all opposing bays clear the actual shaft, capital and base',()=>{
  for(const columns of [6,8,10]) for(const radius of [1.65,2.25,4.5]) {
    const m=buildStructure('rotunda',path,{radius,columns,height:3.8,roof:'none',detail:'low'});
    const {plan}=m, {center,entrance}=plan.rotunda;
    assert.equal(plan.columns.length,columns);
    assert.equal(plan.connectors.length,columns);
    assert.equal(roles(plan,'dome').length,0);
    assert.equal(roles(plan,'cornice').length,1);
    assert.equal(plan.connectors[0].id,'entrance');
    close(vec(entrance).distanceTo(new Vector3(.6,0,.8)),0);
    const ray=new Raycaster(), mesh=m.group.getObjectByName('stone');
    for(const [i,door] of plan.connectors.entries()) {
      const along=vec(door.direction), left=new Vector3(-along.z,0,along.x);
      const a=plan.columns[(i+columns-1)%columns], b=plan.columns[i];
      const mid=vec(a.position).lerp(vec(b.position),.5);
      close(mid.distanceTo(vec(door.position)),0);
      close(vec(a.position).distanceTo(vec(center)),radius);
      close(door.width,vec(a.position).distanceTo(vec(b.position))-a.radius-b.radius);
      assert.ok(door.width>=.68-1e-8);
      for(const h of [.07,1.3,3.755])for(const fraction of [-.49,0,.49]){
        const eye=vec(center).addScaledVector(along,radius+1).addScaledVector(left,door.width*fraction);
        eye.y+=h;
        ray.set(eye,along.clone().negate());
        assert.equal(ray.intersectObject(mesh).length,0);
      }
    }
    // Probe the ring between axes as well as over them.
    const top=plan.deckY+3.8;
    for(let i=0;i<columns*13;i++){
      const a=2*Math.PI*(i+.315)/(columns*13);
      ray.set(new Vector3(center.x+radius*Math.cos(a),top-.01,center.z+radius*Math.sin(a)),new Vector3(0,1,0));
      const hit=ray.intersectObject(mesh)[0];
      assert.ok(hit);
      close(hit.point.y,top,2e-6);
    }
    m.dispose();
  }
});

test('The surveyed steps, deck and three shaft contacts survive a change of detail',()=>{
  for(const [i,roof] of ['none','verdigris','slate'].entries()) {
    const options={steps:i+1,roof,stone:'sandstone',columns:6+i*2};
    const full=buildStructure('rotunda',path,options,ground);
    const low=buildStructure('rotunda',path,{...options,detail:'low'},ground);
    for(const key of ['rotunda','deckY','stepHeights','surfaces','columns','guides','connectors','footings']) {
      assert.deepEqual(full.plan[key],low.plan[key],key);
    }
    assert.ok(full.stats.triangles>low.stats.triangles);
    for(const m of [full,low]){
      const {plan}=m, {stepRadii,center,entrance}=plan.rotunda;
      const stone=m.group.getObjectByName('stone');
      const floors=plan.surfaces.filter(s=>s.role==='deck');
      assert.equal(floors.length,1);
      assert.equal(plan.stepHeights.length,options.steps);
      assert.equal(plan.stepHeights.at(-1),plan.deckY);
      assert.equal(plan.guides.length,options.columns);
      for(const [i,level] of plan.stepHeights.entries()) {
        const d=(stepRadii[i]+(stepRadii[i+1]??0))/2;
        const eye=vec(center).addScaledVector(vec(entrance),d);
        eye.y+=.8;
        const hit=new Raycaster(eye,new Vector3(0,-1,0)).intersectObject(stone)[0];
        close(hit.point.y,level,2e-6);
        if(i) close(level-plan.stepHeights[i-1],.165);
      }
      for(const {position:p,embed} of plan.footings) {
        close(p.y,ground(p.x,p.z));
        close(p.y-embed,m.bounds.min.y,2e-6);
      }
      const pos=stone.geometry.attributes.position, v=new Vector3();
      for(const guide of plan.guides){
        const shaft=roles(plan,'shaft').find(s=>s.columnId===guide.id);
        assert.equal(guide.points.length,3);
        for(const point of guide.points) {
          const contact=vec(point).sub(stone.position);
          let distance=Infinity;
          for(let j=shaft.triangleStart*3;j<(shaft.triangleStart+shaft.triangleCount)*3;j++) {
            distance=Math.min(distance,v.fromBufferAttribute(pos,j).distanceTo(contact));
          }
          close(distance,0,2e-6);
        }
      }
      const cornice=roles(plan,'cornice')[0];
      for(const capital of roles(plan,'capital'))close(capital.topY,cornice.bottomY);
      if(roof!=='none')close(roles(plan,'dome')[0].bottomY,cornice.topY);
      m.dispose();
    }
  }
});

test('A repeated rotunda preserves local up, floor levels, columns and bay directions',()=>{
  const proto=prepareStructure('rotunda',path,{steps:3},ground);
  const matrix=new Matrix4().makeRotationZ(.31).setPosition(31,2,12);
  const batch=proto.instantiate([{id:'first',matrix:new Matrix4()},{id:'second',matrix}],'low');
  const site=batch.describe(1), plan=proto.plan;
  const at=p=>vec(p).applyMatrix4(matrix);
  close(vec(site.rotunda.center).distanceTo(at(plan.rotunda.center)),0);
  close(vec(site.rotunda.up).distanceTo(new Vector3(0,1,0).transformDirection(matrix)),0);
  for(const [i,y] of plan.stepHeights.entries()) {
    close(vec(site.rotunda.steps[i]).distanceTo(at({...plan.rotunda.center,y})),0);
  }
  for(const [i,column] of plan.columns.entries()){
    close(vec(site.columns[i].position).distanceTo(at(column.position)),0);
    close(vec(site.guides[i].points[1]).distanceTo(at(plan.guides[i].points[1])),0);
    close(vec(site.connectors[i].direction).distanceTo(vec(plan.connectors[i].direction).transformDirection(matrix)),0);
  }
  site.rotunda.stepRadii[0]=0;
  assert.ok(batch.describe(0).rotunda.stepRadii[0]>0);
  batch.dispose();
  proto.dispose();
});

test('The handle sets direction alone, and unsupported layouts fail explicitly',()=>{
  const a=buildStructure('rotunda',path);
  const b=buildStructure('rotunda',[path[0],{x:2.6,z:-.2}]);
  close(a.bounds.max.distanceTo(b.bounds.max),0,1e-5);
  close(a.bounds.min.distanceTo(b.bounds.min),0,1e-5);
  a.dispose();
  b.dispose();
  assert.throws(()=>buildStructure('rotunda',[...path,{x:2,z:5}]),/centre/);
  for(const options of [{steps:0},{steps:2.4},{columns:7},{roof:'open'},{stone:'oak'}]) {
    assert.throws(()=>buildStructure('rotunda',path,options));
  }
});
