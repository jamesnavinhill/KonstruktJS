import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

// glTF base colour maps are sRGB, whereas KonstruktJS samples its height fields in linear space.
function baseMap(source) {
  const {width,height,data}=source.image
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d')
  const image=ctx.createImageData(width,height)
  for(let i=0;i<data.length;i++) {
    const v=data[i]/255
    image.data[i]=Math.round(255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055))
  }
  ctx.putImageData(image,0,0)
  const map=new CanvasTexture(canvas)
  map.wrapS=map.wrapT=RepeatWrapping
  map.colorSpace=SRGBColorSpace
  map.flipY=false
  return map
}
export async function exportGlb(build) {
  const copy=build.group.clone(), maps=new Map()
  copy.traverse(mesh=>{
    if(!mesh.isMesh)return
    const geo=mesh.geometry=mesh.geometry.clone()
    const m=mesh.material=mesh.material.clone()
    m.wireframe=false
    m.bumpMap=m.roughnessMap=null
    if(m.map) {
      const uv=geo.attributes.uv
      for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*m.map.repeat.x,uv.getY(i)*m.map.repeat.y)
      if(!maps.has(m.map))maps.set(m.map,baseMap(m.map))
      m.map=maps.get(m.map)
    }
    const c=geo.attributes.color
    if(c){
      for(let i=0;i<c.count;i++)c.setXYZ(i,
        Math.min(1,c.getX(i)*m.color.r),Math.min(1,c.getY(i)*m.color.g),Math.min(1,c.getZ(i)*m.color.b))
      m.color.set(0xffffff)
    }
  })
  const data=await new GLTFExporter().parseAsync(copy,{binary:true})
  const url=URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}))
  const a=document.createElement('a')
  a.href=url
  a.download='konstrukt-'+copy.name+'.glb'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
