import * as T from 'three'
import { creek, ground, waterY } from './valley.js'

// A small mirror of the opposite bank, refreshed only on camera movement.
// The same spectrum drives displacement and the analytic surface derivative.
const waves=`
  uniform float seconds;
  void ripple(vec2 p, inout vec3 signal, vec2 d, float lambda, float amplitude){
    float k = 6.283185 / lambda;
    float phase = dot(p,d)*k - sqrt(9.81*k)*seconds*.49;
    signal.x += amplitude*sin(phase);
    signal.yz += amplitude*k*d*cos(phase);
  }
  vec3 water(vec2 p){
    vec3 w = vec3(0.);
    ripple(p,w,vec2(.2425,.9701),1.90,.009);
    ripple(p,w,vec2(-.625,.781),.91,.005);
    ripple(p,w,vec2(.788,.616),.53,.0035);
    ripple(p,w,vec2(-.11,.994),.31,.0021);
    return w;
  }
`
export function createStream(scene, renderer) {
  const shape=new T.PlaneGeometry(5.4,49,42,368).rotateX(-Math.PI/2)
  const p=shape.attributes.position,waterDepth=[]
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i),x=p.getX(i)+creek(z)
    p.setXYZ(i,x,waterY,z)
    waterDepth.push(waterY-ground(x,z))
  }
  shape.setAttribute('depthM',new T.Float32BufferAttribute(waterDepth,1))
  const target=new T.WebGLRenderTarget(innerWidth>940?768:448,innerWidth>940?512:448,{type:T.HalfFloatType})
  const mirror=new T.PerspectiveCamera(), reflection=new T.Matrix4(), old=new T.Matrix4()
  const material=new T.ShaderMaterial({
    uniforms:{seconds:{value:0},reflection:{value:reflection},mirrorMap:{value:target.texture}},
    transparent:true,depthWrite:false,
    vertexShader:waves+`
      attribute float depthM;
      varying vec3 worldPos;
      varying float thickness;
      void main(){
        vec3 wave=water(position.xz);
        worldPos=position+vec3(0.,wave.x,0.);
        thickness=depthM+wave.x;
        gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);
      }
    `,
    fragmentShader:waves+`
      uniform mat4 reflection;
      uniform sampler2D mirrorMap;
      varying vec3 worldPos;
      varying float thickness;
      void main(){
        vec3 wave=water(worldPos.xz);
        float attenuation=1.-smoothstep(.018,.083,max(fwidth(worldPos.x),fwidth(worldPos.z)));
        ripple(worldPos.xz,wave,vec2(.857,.514),.16,.0012*attenuation);
        ripple(worldPos.xz,wave,vec2(-.628,.778),.073,.00052*attenuation);
        vec3 n=normalize(vec3(-wave.y,1.,-wave.z));
        vec3 eye=normalize(cameraPosition-worldPos);
        vec4 p=reflection*vec4(worldPos,1.);
        vec2 uv=p.xy/p.w*.5+.5+n.xz*vec2(.09,.17);
        vec3 reflected=texture2D(mirrorMap,clamp(uv,.001,.999)).rgb;
        float facing=max(dot(n,eye),0.);
        float fresnel=.037+.963*pow(1.-facing,5.);
        float absorb=1.-exp(-3.3*max(0.,thickness)/(.32+.68*facing));
        vec3 body=mix(vec3(.215,.284,.193),vec3(.023,.126,.118),absorb);
        vec3 light=normalize(vec3(-9.,14.,9.));
        float glitter=pow(max(0.,dot(reflect(-eye,n),light)),315.);
        vec3 c=mix(body,reflected,min(.98,.17+fresnel*.87)) + vec3(2.4,2.,1.4)*glitter;
        gl_FragColor=vec4(c,clamp(.19+absorb*.59+fresnel*.8,.18,.98));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  const stream=new T.Mesh(shape,material)
  stream.name='Mill brook'
  scene.add(stream)
  const normal=new T.Vector3(0,1,0)
  const q=new T.Vector4(),clip=new T.Vector4(),look=new T.Vector3(), plane=new T.Plane()
  const bounds=new T.Box3(new T.Vector3(-3,waterY-.04,-23),new T.Vector3(3,waterY+.04,23))
  const frustum=new T.Frustum(), vp=new T.Matrix4()
  function update(camera,seconds,force=false) {
    material.uniforms.seconds.value=seconds
    camera.updateMatrixWorld()
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if((!force && old.equals(vp)) || !frustum.setFromProjectionMatrix(vp).intersectsBox(bounds))return
    old.copy(vp)
    mirror.position.copy(camera.position)
    mirror.position.y=2*waterY-camera.position.y
    camera.getWorldDirection(look);look.y=-look.y
    mirror.up.set(0,1,0).applyQuaternion(camera.quaternion);mirror.up.y*=-1
    mirror.lookAt(look.add(mirror.position))
    mirror.updateMatrixWorld()
    mirror.projectionMatrix.copy(camera.projectionMatrix)
    reflection.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
    // Use the surface as the oblique near plane to exclude the submerged riverbed.
    plane.set(normal,-waterY+.021).applyMatrix4(mirror.matrixWorldInverse)
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    const m=mirror.projectionMatrix.elements
    q.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14])
    clip.multiplyScalar(2/clip.dot(q))
    m[2]=clip.x;m[6]=clip.y;m[10]=clip.z+1;m[14]=clip.w
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
    const previous=renderer.getRenderTarget()
    stream.visible=false
    renderer.setRenderTarget(target)
    try {renderer.render(scene,mirror)}
    finally {renderer.setRenderTarget(previous);stream.visible=true}
  }
  return {update,dispose(){stream.removeFromParent();target.dispose();shape.dispose();material.dispose()}}
}
