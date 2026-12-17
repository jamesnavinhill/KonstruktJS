import {build} from 'esbuild'
import {mkdir,readFile,writeFile,copyFile,cp,readdir,unlink} from 'node:fs/promises'

await mkdir('dist/demo',{recursive:true})
const result=await build({
  metafile:true,
  entryPoints:['demo/studio.js','demo/minimal.js','demo/courtyard.js','demo/trail.js','demo/gorge.js','demo/gorge-worker.js','demo/fits.js'],
  outdir:'dist/demo', bundle:true, format:'esm', splitting:true,
  minify:true, legalComments:'inline', target:'es2022',
  alias:{konstruktjs:'./src/index.js'}
})
// Only remove old content-hashed chunks from this build's output directory.
for(const name of await readdir('dist/demo')){
  if(/^(?:chunk|three\.webgpu)-[A-Z0-9]{8}\.js$/.test(name) && !Object.hasOwn(result.metafile.outputs,'dist/demo/'+name))
    await unlink('dist/demo/'+name)
}
for(const file of ['index.html','example.html','courtyard.html','garden.html','gorge.html','demo/fits.html']){
  const html=(await readFile(file,'utf8')).replace(/<script type="importmap">.*?<\/script>/,'')
  await writeFile('dist/'+file,html)
}
for(const file of ['demo/mark.svg','demo/collection.webp','demo/style.css','demo/studio.css','demo/fits.css','demo/plants.glb','demo/trail.css','demo/gorge.css','demo/brook.glb','demo/wildlife.glb','LICENSE','THIRD_PARTY.md']){
  await copyFile(file,'dist/'+file)
}
await cp('docs/media','dist/docs/media',{recursive:true})
await copyFile('docs/SPLIT-RAIL-LICENSE.txt','dist/docs/SPLIT-RAIL-LICENSE.txt')
await copyFile('node_modules/three/LICENSE','dist/docs/THREE-LICENSE.txt')
console.log('Studio, field studies, three gardens, sandstone gorge and minimal example ready in dist/.')
