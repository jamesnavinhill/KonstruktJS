import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector4 } from 'three'

// A bounded, air-side optical preview. It samples the very same treads,
// landing, sloped bed and lining as the dry model, in metres from corner 0.
// Only the demo owns this draw. The host can substitute its own water.
export function poolWater(model) {
  const {pool,waterline,surfaces,cover}=model.plan
  const {width:w,length:l,waterY,finish}=pool
  const [a,b]=waterline
  const dx=(b.x-a.x)/l,dz=(b.z-a.z)/l
  const x=p=>(p.x-a.x)*dx+(p.z-a.z)*dz
  const z=p=>-(p.x-a.x)*dz+(p.z-a.z)*dx
  const patches=surfaces.filter(s=>['floor','ledge','tread'].includes(s.role))
  const tile=model.group.getObjectByName('tile'), map=tile.material.map
  const shade=role=>{
    const part=model.plan.parts.find(p=>p.role===role)
    const v=tile.geometry.index.getX(part.triangleStart*3)
    return new Color().fromBufferAttribute(tile.geometry.attributes.color,v)
  }
  const rate=pool.slopeStart===l?0:(pool.depth-pool.shallowDepth)/(l-pool.slopeStart)
  const water=new Mesh(new PlaneGeometry(l,w).rotateX(-Math.PI/2),new ShaderMaterial({
    defines:{PATCHES:patches.length},
    uniforms:{
      seconds:{value:0}, field:{value:shade('floor')}, trim:{value:shade('waterline-band')},
      dimensions:{value:new Vector2(l,w)},axis:{value:new Vector2(dx,dz)},
      bounds:{value:patches.map(({points:[u,v,r]})=>new Vector4(x(u),x(v),z(u),z(r)))},
      levels:{value:patches.map(({points:[u,v],role})=>new Vector4(u.y-waterY,(v.y-u.y)/(x(v)-x(u)),role==='floor'?0:1,0))},
      tileMap:{value:map}, tiling:{value:map.repeat.x},
      grade:{value:new Vector2(pool.slopeStart,Math.hypot(1,rate)-1)},
      shadowEdge:{value:l+2}, sun:{value:new Vector2(-.88*dx+.88*dz,.88*dz+.88*dx)},
      clarity:{value:finish==='basalt'?.72:1}
    },
    vertexShader:`
      varying vec3 world;
      varying vec2 local;
      uniform vec2 dimensions;
      void main(){
        local=position.xz+dimensions*.5;
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
    fragmentShader:`
      varying vec3 world;
      varying vec2 local;
      uniform vec2 dimensions,axis,grade,sun;
      uniform float seconds,tiling,shadowEdge,clarity;
      uniform vec3 field,trim;
      uniform sampler2D tileMap;
      uniform vec4 bounds[PATCHES], levels[PATCHES];

      // The analytic gradient and its derivative come from the same five
      // wave components. The planar interface stays flush against each wall.
      void band(vec2 p,vec2 d,float k,float amp,float px,inout vec2 g,inout mat2 h){
        float phi=dot(p,d)*k-seconds*sqrt(9.81*k)*.53;
        float a=amp*k*(1.-smoothstep(.85,2.4,px*k));
        g+=d*(a*cos(phi));
        h-=outerProduct(d,d)*(k*a*sin(phi));
      }
      vec2 gradient(vec2 p,float px,out mat2 h){
        h=mat2(0.);
        vec2 g=vec2(0.);
        band(p,vec2(.6,.8),5.2,.0074,px,g,h);
        band(p,vec2(-.954,.30),9.35,.0045,px,g,h);
        band(p,vec2(.316,-.949),15.1,.0032,px,g,h);
        band(p,vec2(.784,.621),25.7,.00135,px,g,h);
        band(p,vec2(-.48,.877),42.9,.00059,px,g,h);
        return g;
      }
      void main(){
        vec3 eye=normalize(cameraPosition-world);
        vec3 view=vec3(dot(eye.xz,axis),eye.y,dot(eye.xz,vec2(-axis.y,axis.x)));
        float px=max(length(dFdx(local)),length(dFdy(local)));
        mat2 h;
        vec2 g=gradient(local,px,h);
        vec3 n=normalize(vec3(-g.x,1.,-g.y));
        vec3 r=refract(-view,n,1./1.333);
        vec2 inv=1./(r.xz+vec2(1e-7));
        vec2 sides=(step(vec2(0.),r.xz)*dimensions-local)*inv;
        float travel=min(sides.x,sides.y);
        float face=sides.x<sides.y?1.:2.;
        float edge=0.;
        // The first positive intersection, including vertical fronts along
        // the exposed sides of the short corner stair.
        for(int i=0;i<PATCHES;i++){
          vec4 b=bounds[i],s=levels[i];
          float t=(s.x+s.y*(local.x-b.x))/(r.y-s.y*r.x);
          vec2 pos=local+r.xz*t;
          if(t>0. && t<travel && pos.x>=b.x-.00001 && pos.x<=b.y+.00001 && pos.y>=b.z-.00001 && pos.y<=b.w+.00001){
            travel=t;
            face=0.;
            edge=s.z*(1.-smoothstep(.030,.042,b.y-pos.x));
          }
          if(s.z>.5){
            t=(b.y-local.x)*inv.x;
            float z=local.y+r.z*t;
            if(t>0. && t<travel && t*r.y<s.x && z>b.z && z<b.w){travel=t; face=1.;edge=0.;}
            t=(b.z-local.y)*inv.y;
            float x=local.x+r.x*t;
            if(t>0. && t<travel && t*r.y<s.x && x>b.x && x<b.y){travel=t;face=2.;edge=0.;}
          }
        }
        vec3 hit=vec3(local.x,0.,local.y)+travel*r;
        vec2 wall=min(hit.xz,dimensions-hit.xz);
        vec2 uv=face==0.?hit.xz:face==1.?hit.zy:hit.xy;
        if(face==0.)uv.x+=max(0.,hit.x-grade.x)*grade.y;
        else {edge=1.-smoothstep(.071,.080,-hit.y);uv.y-=.025;}
        vec3 tile=mix(field,trim,edge)*texture2D(tileMap,uv*tiling).rgb;
        vec3 light=normalize(vec3(sun.x,1.17,sun.y));
        vec3 beam=refract(-light,vec3(0.,1.,0.),1./1.333);
        vec2 inlet=hit.xz-beam.xz*(hit.y/beam.y);
        vec2 margin=min(inlet,dimensions-inlet);
        float direct=smoothstep(-.05,.05,min(min(margin.x,margin.y),shadowEdge-inlet.x));
        // First-order area change of a refracted pencil of sunlight.
        vec2 grad=gradient(inlet,px,h);
        float det=abs(determinant(mat2(1.)-h*(.32*hit.y)));
        float caustic=mix(1.,clamp(1./max(det,.42),.50,2.2),.74);
        float ao=face==0.?.65+.35*smoothstep(.0,.28,min(wall.x,wall.y)):.7;
        tile*=ao*(.49+direct*(.58*caustic));
        vec3 transmission=exp(-travel*vec3(.78,.235,.162)*clarity);
        vec3 body=mix(vec3(.016,.265,.303),tile,transmission);
        vec3 sky=reflect(-view,n);
        vec3 reflected=mix(vec3(.88,.90,.76),vec3(.32,.65,.87),clamp(sky.y,0.,1.));
        float highlight=pow(max(0.,dot(sky,light)),524.);
        float fresnel=.021+.979*pow(1.-clamp(dot(n,view),0.,1.),5.);
        float shade=mix(.66,1.,smoothstep(-.05,.21,shadowEdge-local.x));
        vec3 result=mix(body,reflected,fresnel)+vec3(1.,.96,.79)*highlight*1.35;
        gl_FragColor=vec4(result*shade,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }))
  water.name='Pool water'
  water.rotation.y=-Math.atan2(dz,dx)
  water.position.set((a.x+waterline[2].x)/2,waterY,(a.z+waterline[2].z)/2)
  function setTime(time,tip=cover?.tip){
    water.material.uniforms.seconds.value=time
    water.material.uniforms.shadowEdge.value=tip?x(tip):l+2
  }
  setTime(0)
  return {mesh:water,setTime}
}
