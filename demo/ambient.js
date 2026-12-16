import * as T from 'three'

// A small world-space occupancy field for a static garden. Rasterise hard
// surfaces once. The normal offset keeps a lone board from occluding itself.
// Only indirect diffuse light is attenuated. No history or screen-space pass.
export function bakeAmbient(scene, structures, terrain, region) {
  const size=region?.size??(terrain?new T.Vector3(240,46,204):new T.Vector3(240,60,160))
  const origin=region?.origin??(terrain?new T.Vector3(-18,-1,-15.3):new T.Vector3(-12,-1,-8))
  const {x:w,y:h,z:d}=size
  const voxel=terrain?.15:.1, count=w*h*d
  let field=new Float32Array(count), out=new Float32Array(count)
  const a=new T.Vector3(), b=a.clone(), c=a.clone(), p=a.clone(), q=a.clone()
  function mark(v){
    const x=Math.floor(v.x),y=Math.floor(v.y),z=Math.floor(v.z)
    if(x>=0&&x<w&&y>=0&&y<h&&z>=0&&z<d)field[x+w*(y+h*z)]=1
  }
  scene.updateMatrixWorld(true)
  for(const s of structures)s.group.traverse(mesh=>{
    if(!mesh.isMesh)return
    const {index,attributes:{position}}=mesh.geometry
    function point(v,i){
      v.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld).sub(origin).divideScalar(voxel)
    }
    for(let i=0;i<(index?.count??position.count);i+=3){
      point(a,i);point(b,i+1);point(c,i+2)
      const n=Math.max(1,Math.ceil(Math.max(a.distanceTo(b),a.distanceTo(c))*1.4))
      for(let j=0;j<=n;j++){
        p.lerpVectors(a,b,j/n)
        q.lerpVectors(a,c,j/n)
        const m=Math.max(1,Math.ceil(p.distanceTo(q)*1.4))
        for(let l=0;l<=m;l++)mark({x:p.x+(q.x-p.x)*l/m,y:p.y+(q.y-p.y)*l/m,z:p.z+(q.z-p.z)*l/m})
      }
    }
  })
  if(terrain) {
    for(let z=0;z<d;z++)for(let x=0;x<w;x++){
      const n=(terrain(origin.x+voxel*(x+.5),origin.z+voxel*(z+.5))-origin.y)/voxel
      for(let y=0;y<Math.min(n,h);y++)field[x+w*(y+h*z)]=Math.max(field[x+w*(y+h*z)],.8*Math.min(n-y,1))
    }
  } else for(let z=0;z<d;z++)field.fill(.8,z*w*h,z*w*h+10*w)
  for(let pass=0;pass<4;pass++)for(const offset of [1,w,w*h]){
    for(let i=offset;i<count-offset;i++)out[i]=.25*(field[i-offset]+field[i+offset])+.5*field[i]
    ;[field,out]=[out,field]
  }
  const bytes=Uint8Array.from(field,n=>Math.round(255*n))
  const volume=new T.Data3DTexture(bytes,w,h,d)
  volume.format=T.RedFormat
  volume.minFilter=volume.magFilter=T.LinearFilter
  volume.needsUpdate=true
  const extent=size.clone().multiplyScalar(voxel)
  scene.traverse(m=>{
    if(!m.material?.isMeshStandardMaterial || m.material.onBeforeCompile!==T.Material.prototype.onBeforeCompile)return
    m.material.onBeforeCompile=shader=>{
      shader.uniforms.occupied={value:volume}
      shader.uniforms.occupancyOrigin={value:origin}
      shader.uniforms.occupancyExtent={value:extent}
      shader.uniforms.normalOffset={value:voxel*2.1}
      shader.fragmentShader='uniform highp sampler3D occupied; uniform vec3 occupancyOrigin,occupancyExtent; uniform float normalOffset;\n'+shader.fragmentShader.replace(
        '#include <aomap_fragment>',`#include <aomap_fragment>
        vec3 nWorld = transformDirectionByInverseViewMatrix(normal, viewMatrix);
        vec3 posWorld = cameraPosition - (vec4(vViewPosition,0.0) * viewMatrix).xyz;
        vec3 uvw = (posWorld - occupancyOrigin + nWorld * normalOffset) / occupancyExtent;
        float coverage = texture(occupied,uvw).r;
        float visibility = 1. - smoothstep(.065,.51,coverage)*.74;
        reflectedLight.indirectDiffuse *= visibility;`)
    }
  })
  return volume
}
