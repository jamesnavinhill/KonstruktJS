import * as T from '../node_modules/three/build/three.module.js'

const {smoothstep,lerp}=T.MathUtils
export const axis=z=>.62*Math.sin(z*.47)+.86*Math.sin(z*.19-.8)+5*smoothstep(-z,10,20)-13*smoothstep(-z,20,28)-7*smoothstep(z,14,24)
export const shore=(x,z)=>Math.abs(x-axis(z))-5.5-.54*Math.sin(.63*z)-.22*Math.cos(1.71*z)
export function bed(x,z){
  const edge=shore(x,z), r=Math.hypot(x,z)
  const rough=.12*Math.sin(x*1.04+z*.13)*Math.sin(z*1.29)+.095*Math.sin(z*1.08+x*.5)
  const far=smoothstep(r,13,28)
  const bank=.67+.35*smoothstep(edge,0,6)+rough+far*(1.9+1.5*Math.sin(x*.35+.3*z))
  const floor=-2.7+.3*Math.cos(.7*x+.51*z)+.075*Math.sin(3.77*x+z*2.35)
  return lerp(floor,bank,smoothstep(edge,-3.15,1.58))
}

// Intersect the eye ray with the river. Reuse opaque colour, depth and the
// clipped mirror while the camera stands still. Only this triangle animates.
const water=`
  uniform mat4 invVP,mirrorVP;
  uniform sampler2D bank,bankZ,reflection;
  uniform float seconds,level,reveal;
  uniform int field;
  uniform vec3 light;
  varying vec2 uv0;
  vec3 world(vec2 uv,float z) {
    vec4 p=invVP*vec4(uv*2.-1.,z*2.-1.,1.);
    return p.xyz/p.w;
  }
  void wave(inout vec3 w,vec2 x,vec2 d,float lengthM,float amp,float pixel) {
    float k=6.283185/lengthM;
    float a=amp*(1.-smoothstep(.19,.48,pixel/lengthM));
    // A slowly changing current bends the wavefronts. The derivative of the
    // warp goes into the same gradient as the primary travelling wave.
    vec2 side=vec2(d.y,-d.x);
    float bend=dot(side,x)*2.1-.48*seconds;
    float phase=(dot(d,x)+.145*sin(bend))*k-sqrt(9.81*k)*seconds*.61;
    w+=vec3(a*sin(phase),a*k*(d+.3045*cos(bend)*side)*cos(phase));
  }
  vec3 river(vec3 dry) {
    vec3 surface=world(uv0,texture2D(bankZ,uv0).r);
    vec3 ray=normalize(world(uv0,.5)-cameraPosition);
    float t=(cameraPosition.y-level)/max(.0001,-ray.y);
    vec3 p=cameraPosition+t*ray;
    float px=length(fwidth(p.xz));
    if(ray.y>=-.0001||surface.y>level+.023||t>90.||field==7)return dry;
    vec3 w=vec3(0.);
    wave(w,p.xz,vec2(.2425,.9701),2.36,.010,px);
    wave(w,p.xz,vec2(-.621,.784),1.04,.005,px);
    wave(w,p.xz,vec2(.859,.512),.51,.0027,px);
    wave(w,p.xz,vec2(-.92,.392),.275,.0016,px);
    wave(w,p.xz,vec2(.487,.874),.143,.00094,px);
    wave(w,p.xz,vec2(-.57,.82),.069,.00046,px);
    p+=ray*(w.x/ray.y);
    float path=dot(surface-p,ray);
    if(path<=0.)return dry;
    vec3 n=normalize(vec3(-w.y,1.,-w.z));
    float facing=max(0.,dot(n,-ray));
    float f=.024+.976*pow(1.-facing,5.);
    vec2 shift=(viewMatrix*vec4(n.x,0.,n.z,0.)).xy;
    vec4 m=mirrorVP*vec4(p,1.);
    vec2 rUV=m.xy/m.w*.5+.5+shift*vec2(.065,.245);
    vec3 sky=texture2D(reflection,clamp(rUV,.001,.999)).rgb;
    // Screen-space bending is approximate. Reject samples on a foreground
    // pylon or bank; optical distance comes from the actual scene depth.
    vec2 bent=clamp(uv0-.093*shift*smoothstep(0.,.9,path),.001,.999);
    vec3 q=world(bent,texture2D(bankZ,bent).r);
    if(q.y>=p.y || abs(length(q-p)-path)>max(.41,path*.6)){bent=uv0;q=surface;}
    float depth=length(p-q);
    vec3 absorption=exp(-vec3(1.38,.68,.49)*depth);
    vec3 bedLight=texture2D(bank,bent).rgb;
    vec3 tint=mix(vec3(.064,.30,.236),vec3(.012,.123,.123),smoothstep(.2,5.6,depth));
    vec3 base=bedLight*absorption+tint*(1.-absorption);
    float rim=1.-smoothstep(.002,.047,abs(surface.y-p.y));
    float glint=pow(max(0.,dot(reflect(ray,n),light)),760.);
    float ripples=smoothstep(.002,.016,w.x)*.36+.043;
    vec3 c=mix(base,sky,.11+.89*f)+vec3(3.5,2.7,1.9)*glint;
    c+=rim*ripples*vec3(.35,.38,.32);
    if(field==1)return n*.5+.5;
    if(field==2)return vec3(f);
    if(field==3)return sky;
    if(field==4)return absorption;
    if(field==5)return bedLight;
    if(field==6)return vec3(.5+w.x*25.);
    return mix(mix(c,vec3(.57,.71,.76),smoothstep(27.,72.,t)),dry,reveal);
  }
  void main() {
    gl_FragColor=vec4(river(texture2D(bank,uv0).rgb),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function createRiver(renderer,scene,camera,sun,field='') {
  const size=new T.Vector2(), mirror=new T.PerspectiveCamera()
  const vp=new T.Matrix4(), reflected=new T.Matrix4(), look=new T.Vector3(), plane=new T.Plane()
  const clip=new T.Vector4(),q=new T.Vector4()
  const main=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4,
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
  const reverse=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType})
  const fields=['beauty','normal','fresnel','reflection','absorption','refraction','waves','bed']
  const values={invVP:new T.Matrix4(),mirrorVP:reflected,seconds:0,level:0,reveal:0,
    field:Math.max(0,fields.indexOf(field)),bank:main.texture,bankZ:main.depthTexture,
    reflection:reverse.texture,light:sun.position.clone().normalize()}
  const uniforms=Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]))
  const material=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms,
    vertexShader:'varying vec2 uv0; void main(){ uv0=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader:water})
  const triangle=new T.BufferGeometry()
  triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const screen=new T.Mesh(triangle,material)
  screen.frustumCulled=false
  function reflect(y){
    mirror.position.copy(camera.position)
    mirror.position.y=2*y-camera.position.y
    camera.getWorldDirection(look);look.y=-look.y
    mirror.up.set(0,1,0).applyQuaternion(camera.quaternion)
    mirror.up.y*=-1
    mirror.lookAt(look.add(mirror.position))
    mirror.updateMatrixWorld()
    mirror.projectionMatrix.copy(camera.projectionMatrix)
    reflected.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
    // Oblique near clipping leaves only geometry above the mean waterline.
    plane.normal.set(0,1,0);plane.constant=-y+.012
    plane.applyMatrix4(mirror.matrixWorldInverse)
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    const m=mirror.projectionMatrix.elements
    q.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14])
    clip.multiplyScalar(2/clip.dot(q))
    m[2]=clip.x;m[6]=clip.y;m[10]=clip.z+1;m[14]=clip.w
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
    renderer.setRenderTarget(reverse)
    renderer.render(scene,mirror)
  }
  let sceneCount=0,mirrorCount=0
  function render(level,seconds,dirty,survey=false) {
    uniforms.reveal.value=survey?.72:0
    renderer.getDrawingBufferSize(size)
    if(main.width!==size.x||main.height!==size.y) {
      main.setSize(size.x,size.y)
      const scale=Math.min(.68,1152/size.x)
      reverse.setSize(Math.ceil(size.x*scale),Math.ceil(size.y*scale))
      dirty=true
    }
    const moved=level!==uniforms.level.value
    uniforms.level.value=level
    uniforms.seconds.value=seconds
    const prev=renderer.getRenderTarget()
    try {
      if(dirty) {
        renderer.setRenderTarget(main)
        renderer.render(scene,camera)
        vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
        values.invVP.copy(vp).invert()
        sceneCount++
      }
      if(dirty||moved){reflect(level);mirrorCount++}
    } finally {renderer.setRenderTarget(prev)}
    renderer.render(screen,camera)
  }
  return {render,stats:()=>({sceneCount,mirrorCount,main:[main.width,main.height],mirror:[reverse.width,reverse.height]}),
    dispose(){main.dispose();reverse.dispose();material.dispose();triangle.dispose()}}
}
