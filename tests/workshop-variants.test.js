import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { buildStructure } from 'konstruktjs'

const ground=(x,z)=>.054*x+.033*z+.019*Math.cos(z*5.2+x*1.14)
const axis=(length,angle=.71)=>[-1,1].map(s=>({x:2.6+s*length*.5*Math.cos(angle),z:4.7+s*length*.5*Math.sin(angle)}))
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`)

function local(point,points) {
  const [a,b]=points,L=Math.hypot(b.x-a.x,b.z-a.z),dx=(b.x-a.x)/L,dz=(b.z-a.z)/L
  const x=point.x-(a.x+b.x)/2,z=point.z-(a.z+b.z)/2
  return {x:x*dx+z*dz,z:-x*dz+z*dx}
}

function parts(model,role) { return model.plan.parts.filter(p=>p.role===role) }
function triangles(model) { return model.plan.parts.reduce((n,p)=>n+p.triangleCount,0) }

function auditGeometry(model) {
  const meshes=new Map(model.group.children.map(m=>[m.name,m]))
  assert.equal(new Set(model.plan.parts.map(p=>p.id)).size,model.plan.parts.length)
  for(const part of model.plan.parts) {
    assert.ok(part.id&&part.role&&part.triangleCount>0,part.id)
    const mesh=meshes.get(part.material),{position,normal}=mesh.geometry.attributes,index=mesh.geometry.index
    assert.ok(mesh&&index,part.material)
    for(let i=part.triangleStart*3;i<(part.triangleStart+part.triangleCount)*3;i+=3) {
      const read=k=>new Vector3().fromBufferAttribute(position,index.getX(k))
      const a=read(i),b=read(i+1),c=read(i+2)
      const area=b.sub(a).cross(c.sub(a))
      assert.ok(area.lengthSq()>1e-20,part.id+' has a collapsed face')
      const n=new Vector3().fromBufferAttribute(normal,index.getX(i))
        .add(new Vector3().fromBufferAttribute(normal,index.getX(i+1)))
        .add(new Vector3().fromBufferAttribute(normal,index.getX(i+2)))
      assert.ok(n.toArray().every(Number.isFinite),part.id+' has a non-finite normal')
      assert.ok(area.dot(n)>0,part.id+' has reversed face winding')
    }
  }
}

function auditFootings(model) {
  for(const {position,embed} of model.plan.footings) {
    near(position.y,ground(position.x,position.z))
    assert.ok(embed>0)
  }
}

function sandRing(model) {
  const faces=model.plan.surfaces.filter(s=>s.role==='sand')
  assert.ok(faces.length>=24)
  const center=faces[0].points[0],degree=new Map(),edges=new Set()
  const key=p=>[p.x,p.y,p.z].map(v=>Math.round(v*1e6)).join('/')
  for(const face of faces) {
    assert.equal(face.points.length,3)
    near(face.points[0].x,center.x);near(face.points[0].y,center.y);near(face.points[0].z,center.z)
    near(face.points[1].y,center.y);near(face.points[2].y,center.y)
    const a=key(face.points[1]),b=key(face.points[2]),edge=[a,b].sort().join('|')
    assert.ok(!edges.has(edge),'duplicate perimeter segment')
    edges.add(edge)
    degree.set(a,(degree.get(a)??0)+1);degree.set(b,(degree.get(b)??0)+1)
  }
  assert.ok(degree.size>=24)
  assert.ok([...degree.values()].every(n=>n===2),'sand rim is open')
  const rim=faces.flatMap(face=>face.points.slice(1))
  return {faces,vertices:degree.size,centerY:center.y,
    minX:Math.min(...rim.map(p=>p.x)),maxX:Math.max(...rim.map(p=>p.x)),
    minZ:Math.min(...rim.map(p=>p.z)),maxZ:Math.max(...rim.map(p=>p.z))}
}

test('wall mounted sail connects its membrane, ledger and bolts to one wall plane',()=>{
  const points=axis(4.5),options={mount:'wall',fabric:'sand',rise:.9,sag:.16,width:3.7}
  const full=buildStructure('shadeSail',points,{...options,detail:'full'},ground)
  const low=buildStructure('shadeSail',points,{...options,detail:'low'},ground)
  try {
    auditGeometry(full);auditGeometry(low);auditFootings(full);auditFootings(low)
    assert.deepEqual(full.plan.connectors,low.plan.connectors)
    assert.deepEqual(full.plan.footings,low.plan.footings)
    assert.deepEqual(full.plan.wallAnchors,low.plan.wallAnchors)
    assert.ok(triangles(low)<triangles(full))
    assert.equal(parts(full,'mast').length,2)
    assert.equal(parts(full,'sail-ledger').length,1)
    assert.equal(parts(full,'tension-membrane').length,1)
    assert.equal(parts(full,'anchor-strap').length,full.plan.wallAnchors.length/2)
    assert.equal(parts(full,'anchor-bolt').length,full.plan.wallAnchors.length)
    assert.equal(full.plan.wallAnchors.length,10)
    const ledger=parts(full,'sail-ledger')[0]
    for(const anchor of full.plan.wallAnchors) {
      const bolt=full.plan.parts.find(p=>p.id===anchor.id)
      assert.equal(bolt.role,'anchor-bolt')
      assert.equal(anchor.plate,ledger.id)
      near(local(anchor.position,points).z,-options.width/2)
      near(Math.hypot(anchor.direction.x,anchor.direction.z),1)
      near(anchor.direction.y,0)
      near(bolt.from.y,anchor.position.y)
      const a=local(bolt.from,points),b=local(bolt.to,points)
      assert.ok(Math.min(a.z,b.z)<-options.width/2&&Math.max(a.z,b.z)>-options.width/2,
        'wall anchor bolt crosses the ledger contact plane')
    }
    assert.deepEqual(full.plan.connectors.map(c=>c.id).sort(),
      ['tie-0-0','tie-0-1','tie-1-0','tie-1-1'])
    const membrane=parts(full,'tension-membrane')[0]
    assert.ok(membrane.bounds.max.y>ledger.bounds.min.y&&membrane.bounds.min.y<ledger.bounds.max.y,
      'the membrane and wall ledger occupy one continuous bearing band')
    assert.ok(full.plan.width>options.width)
  } finally {full.dispose();low.dispose()}
})

test('round and boat sandpits keep a closed sand floor and grounded sail supports',()=>{
  const cases=[
    ['round',axis(3.2),{shape:'round',width:3.2,shade:true,fabric:'sand'}],
    ['boat',axis(3.6),{shape:'boat',width:1.75,height:.37,shade:true,fabric:'sage'}]
  ]
  for(const [name,points,options] of cases) {
    const full=buildStructure('sandbox',points,{...options,detail:'full'},ground)
    const low=buildStructure('sandbox',points,{...options,detail:'low'},ground)
    try {
      auditGeometry(full);auditGeometry(low);auditFootings(full);auditFootings(low)
      assert.deepEqual(full.plan.connectors,low.plan.connectors)
      assert.deepEqual(full.plan.footings,low.plan.footings)
      assert.ok(triangles(low)<triangles(full),name)
      assert.equal(parts(full,'tension-membrane').length,1)
      assert.equal(parts(full,'mast').length,4)
      assert.ok(parts(full,name==='round'?'palisade':'hull-plank').length>0)
      const fullRing=sandRing(full),lowRing=sandRing(low)
      for(const key of ['centerY','minX','maxX','minZ','maxZ'])near(fullRing[key],lowRing[key],.006)
      assert.ok(parts(full,'mast').every(m=>m.from.y<ground(m.from.x,m.from.z)))
      const localMasts=parts(full,'mast').map(m=>local(m.from,points))
      if(name==='round') {
        const a=points[0],b=points[1],L=Math.hypot(b.x-a.x,b.z-a.z)
        const radius=L/2-.068
        assert.ok(localMasts.every(p=>(p.x/radius)**2+(p.z/radius)**2>1.2),
          'round sandbox masts sit outside the curved rim')
      } else {
        const beam=options.width/2-.068,length=points[0].x===points[1].x?0:Math.hypot(points[1].x-points[0].x,points[1].z-points[0].z)/2-.068
        assert.ok(localMasts.every(p=>Math.abs(p.x)>length||Math.abs(p.z)>beam),
          'boat sail masts clear the gunwale')
      }
    } finally {full.dispose();low.dispose()}
  }
})

test('timber rose arches seat their bows, purlins and both trellis patterns',()=>{
  for(const trellis of ['grid','diamond']) {
    const points=axis(5.1),options={frame:'timber',width:2.1,height:2.8,trellis,lattice:.27}
    const full=buildStructure('roseArch',points,{...options,detail:'full'},ground)
    const low=buildStructure('roseArch',points,{...options,detail:'low'},ground)
    try {
      auditGeometry(full);auditGeometry(low);auditFootings(full);auditFootings(low)
      assert.deepEqual(full.plan.connectors,low.plan.connectors)
      assert.deepEqual(full.plan.footings,low.plan.footings)
      assert.ok(triangles(low)<triangles(full))
      const ribs=parts(full,'timber-bow'),posts=parts(full,'arch-post'),shoes=parts(full,'arch-shoe')
      assert.ok(ribs.length>=3)
      assert.equal(posts.length,ribs.length*2)
      assert.equal(shoes.length,posts.length)
      assert.ok(parts(full,'arch-purlin').length>=5)
      assert.ok(parts(full,'training-lath').length>0)
      const bows=full.plan.guides.filter(g=>g.id.startsWith('timber-bow-'))
      const laths=full.plan.guides.filter(g=>g.id.startsWith('training-lath-'))
      const lowLaths=low.plan.guides.filter(g=>g.id.startsWith('training-lath-'))
      assert.equal(bows.length,ribs.length)
      assert.deepEqual(laths,lowLaths)
      for(const bow of bows) {
        const member=full.plan.parts.find(p=>p.id===bow.id)
        assert.equal(member.role,'timber-bow')
        assert.ok(bow.points.length>=20)
        const stations=bow.points.map(p=>local(p,points).x)
        assert.ok(stations.every(x=>Math.abs(x-stations[0])<1e-6),'each bow follows one transverse plane')
        assert.ok(bow.points[0].y>ground(bow.points[0].x,bow.points[0].z)+1.5)
      }
      for(const lath of laths) {
        assert.ok(full.plan.parts.some(p=>p.id===lath.id&&p.role==='training-lath'))
        assert.equal(lath.points.length,2)
        assert.ok(new Vector3(lath.points[0].x,lath.points[0].y,lath.points[0].z)
          .distanceTo(new Vector3(lath.points[1].x,lath.points[1].y,lath.points[1].z))>.1)
      }
    } finally {full.dispose();low.dispose()}
  }
})

test('planter and raised bed trellises land on the rim and stay between posts',()=>{
  for(const [kind,length] of [['planter',1.64],['raisedBed',3.8]])for(const trellis of ['grid','diamond']) {
    const points=axis(length),options={trellis,trellisHeight:1.45,lattice:.22,soil:true}
    const full=buildStructure(kind,points,{...options,detail:'full'},ground)
    const low=buildStructure(kind,points,{...options,detail:'low'},ground)
    try {
      auditGeometry(full);auditGeometry(low);auditFootings(full);auditFootings(low)
      assert.deepEqual(full.plan.connectors,low.plan.connectors)
      assert.deepEqual(full.plan.footings,low.plan.footings)
      assert.deepEqual(full.plan.surfaces,low.plan.surfaces)
      assert.deepEqual(full.plan.guides,low.plan.guides)
      assert.ok(triangles(low)<triangles(full))
      const top=Math.max(...parts(full,'rim').map(p=>p.bounds.max.y))
      const posts=parts(full,'trellis-post')
      assert.ok(posts.length>=2)
      for(const post of posts) {
        near(post.bounds.min.y,top)
        near(post.bounds.max.y,top+options.trellisHeight)
      }
      for(const cap of parts(full,'trellis-cap'))near(cap.bounds.max.y,top+options.trellisHeight+.03)
      const postXs=posts.map(p=>local({x:(p.from.x+p.to.x)/2,z:(p.from.z+p.to.z)/2},points).x)
      const lowPostX=Math.min(...postXs),highPostX=Math.max(...postXs)
      const guides=full.plan.guides
      assert.ok(guides.length>4)
      for(const guide of guides) {
        const member=full.plan.parts.find(p=>p.id===guide.id)
        assert.equal(member.role,'training-lath')
        assert.equal(guide.points.length,2)
        const ends=guide.points.map(p=>({...local(p,points),y:p.y}))
        assert.ok(ends.every(p=>p.x>lowPostX&&p.x<highPostX))
        assert.ok(ends.every(p=>p.y>=top+.08&&p.y<=top+options.trellisHeight-.1))
      }
      assert.ok(full.plan.planting?.points.length===4)
      const soil=parts(full,'soil')[0]
      for(const p of full.plan.planting.points)near(soil.bounds.max.y,p.y)
    } finally {full.dispose();low.dispose()}
  }
})

test('variant controls reject invalid mount, shape, frame and trellis ranges',()=>{
  assert.throws(()=>buildStructure('shadeSail',axis(4),{mount:'roof'}),/mount/)
  assert.throws(()=>buildStructure('sandbox',axis(3),{shape:'oval'}),/shape/)
  assert.throws(()=>buildStructure('sandbox',axis(2.5),{shape:'boat',width:3}),/boat length/)
  assert.throws(()=>buildStructure('roseArch',axis(3),{frame:'metallic'}),/frame/)
  assert.throws(()=>buildStructure('roseArch',axis(3),{frame:'timber',trellis:'mesh'}),/trellis/)
  assert.throws(()=>buildStructure('roseArch',axis(3),{frame:'timber',trellis:'grid',lattice:.09}),/spacing/)
  assert.throws(()=>buildStructure('planter',axis(1.3),{trellis:'diamond',trellisHeight:.3}),/height/)
  assert.throws(()=>buildStructure('raisedBed',axis(3),{trellis:'grid',lattice:.5}),/spacing/)
})
