// A module worker cannot see a document import map. The static build bundles
// this relative Three.js entry into the same shared chunk as the main scene.
import * as T from '../node_modules/three/build/three.module.js'
import { planLandscaping, compileLandscapingV10 } from './cliffs.js'
import { bed } from './gorge-river.js'

const banks=[
  [[-14,-5.7],[-12.6,-9.6],[-9.6,-10.4],[-7.6,-9.4],[-5.28,-8.6],[-5.49,-6.8],[-4.34,-5.1],
    [-4.62,-3.75],[-5.46,-3.1],[-5.15,-1.69],[-6.3,-.88],[-9.21,-.74],[-10.6,.24],[-13.43,-1.2]],
  [[4.3,-6.14],[5.53,-8.66],[7.54,-8.17],[9.69,-10.6],[13,-9.99],[14.68,-7.2],[13.31,-4.01],
    [13.68,-.08],[11.03,1.53],[9.3,.96],[7.8,1.34],[6.62,.31],[6.38,-1.3],[5.84,-2.17],[5.53,-4.1]]
]
export function compileBanks(seed,quality) {
  return banks.map((points,i)=>{
    const line=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)),true)
    const centerline=line.getSpacedPoints(104).map(({x,z})=>({x,z}))
    const plan=planLandscaping({centerline,heightAt:bed,closed:true,settings:{
      mode:'brush',preset:'cliff',widthM:4.2,cliffBody:'edge',quality:'low',side:'left',
      cliffHeightM:i?3.96:3.18,seed:seed+i*38
    }})
    const detail=quality==='fine'?{cellM:.195,targetTriangles:10200}:{cellM:.31,targetTriangles:4800}
    // Both elevations use the cliff lab's surveyed plateau. It preserves
    // bedding and undercuts while providing a usable stair and tower seat.
    const rock=compileLandscapingV10(T,plan,{heightAt:bed,rockType:'sandstone',crownMode:'plane',...detail})
    const {boundaryEdges,degenerateTriangles,windingConflicts,signedVolume}=rock.metrics
    if(boundaryEdges||degenerateTriangles||windingConflicts||!(signedVolume>0))
      throw new Error('Invalid cliff surface for seed '+seed)
    const geo=rock.geometries.main
    const data={positions:geo.attributes.position.array,normals:geo.attributes.normal?.array,
      indices:geo.index.array,metrics:rock.metrics}
    rock.dispose()
    return data
  })
}
if(typeof self!=='undefined' && !('document' in self)) self.onmessage=({data:{seed,quality}})=>{
  try {
    const banks=compileBanks(seed,quality)
    const buffers=banks.flatMap(b=>[b.positions.buffer,b.normals?.buffer,b.indices.buffer].filter(Boolean))
    self.postMessage({banks,quality},buffers)
  } catch(e) {self.postMessage({error:e.message,quality})}
}
