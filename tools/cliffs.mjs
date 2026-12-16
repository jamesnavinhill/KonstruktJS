// Like the AnimaJS adapter, keep a reproducible local module for the demo only.
// No extra package dependency and no network request when entering the gorge.
import { resolve } from 'node:path'
import { build } from 'esbuild'

if(!process.argv[2]) throw new Error('Provide the path to a Procedural Rock & Cliff Lab checkout.')
await build({
  stdin:{contents:[
    "export { planLandscaping } from './src/landscaping-planner.js'",
    "export { compileLandscapingV10 } from './src/landscaping-compiler.js'"
  ].join('\n'), resolveDir:resolve(process.argv[2])},
  bundle:true,format:'esm',external:['three'],minify:true,legalComments:'inline',
  banner:{js:'/*! Procedural Rock & Cliff Lab | Copyright (c) 2026 Max Liebscher | MIT, see ../LICENSE */'},
  outfile:'demo/cliffs.js'
})
