import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { makeSurface, makeInsectView, makeBird, localFlight, makeAnimalGroup, insectLibrary, disposeInsectLibrary } from './animajs.js'

export async function visitors(scene,site,planting) {
  const library=insectLibrary(await new GLTFLoader().loadAsync(new URL('./wildlife.glb',import.meta.url).href))
  const view=makeInsectView({maxDistance:23})
  const wind=new Vector3(.82,0,.27)
  const groups=[]
  const origin=site.perch
  const post=makeSurface({origin,forward:new Vector3(.52,0,.87)}).sample(0,0,0)
  function add(name,motions) {
    const group=makeAnimalGroup(scene,library.get(name),motions.length,{batchFar:true})
    // Wildlife moves independently of the cached sun shadow.
    for(const part of group.parts)part.mesh.castShadow=false
    groups.push({group,motions})
  }
  add('robin',[makeBird({model:library.get('robin'),perch:()=>post})])
  add('blackbird',[makeBird({model:library.get('blackbird'),activity:'flight',
    ground:makeSurface({height:(x,z)=>3.16+.62*Math.sin(z*.43)}),
    path:(t,out)=>out.set(7.5*Math.cos(t*.55),4.6*Math.sin(t*.55)-1.4)})])
  for(const [index,name] of ['peacock','brimstone'].entries()){
    const motions=planting.flowers.filter((_,i)=>i%2===index).map((p,i)=>{
      const home=makeSurface({origin:p,forward:new Vector3(Math.cos(i*1.77),0,Math.sin(i*1.77))}).sample(0,0,0)
      return localFlight({model:library.get(name),home,flower:()=>home,phase:i*1.91+index*.93})
    })
    add(name,motions)
  }
  return {
    update(camera,seconds) {
      let visible=0
      view.update(camera)
      for(const {group,motions} of groups) {
        group.reset(view)
        for(const m of motions)group.place(m({seconds,wind}))
        visible+=group.finish().visible
      }
      return visible
    },
    dispose(){
      groups.forEach(({group})=>group.dispose())
      disposeInsectLibrary(library)
    }
  }
}
