# KonstruktJS API

All distances are in metres. The path lies in the XZ plane and Y points up. With a path running toward +X, left is −Z. The library imports Three.js and works without a canvas, renderer, animation loop, network connection or application state.

- [Build a structure](#build-a-structure)
- [Terrain, water, collision and wet materials](terrain.md)
- [Read the plan](#read-the-plan)
- [Measured bays, roadside parapets and wire runs](measured.md)
- [Wall and portal joints](masonry-joints.md) and [stone bridge profiles](stone-bridge.md)
- [Assembly animation](#assembly-animation)
- [Wood and stone finishes](#wood-and-stone-finishes)
- [Timber](#timber)
- [Walls, paths and grade changes](#walls-paths-and-grade-changes)
- [Fences and planting](#fences-and-planting)
- [Wildwood and living willow](wildwood.md)
- [Crossings, landings and rope rails](crossings.md)
- [Stonecraft and courtyard walls](stonecraft.md)
- [Terrace stairs, gates, arcades and rotundas](stonecraft.md#terraces-and-openings)
- [Hillside gates](yardFence.md) and [vineyard supports](vines.md)
- [Swimming pools and rolling covers](pool.md)
- [Garden structures, furniture, play and household fixtures](workshop.md)
- [Game placement, repeated geometry and collision boxes](placement.md)
- [Editing and export](#editing-and-export)

## Rendering

Meshes use Three.js buffer geometry, linear vertex colours and standard materials. The studio, gardens and gorge use WebGL 2. Open the [WebGPU example](https://maxliebscher.github.io/KonstruktJS/example.html?backend=gpu) for the same pergola in WebGPURenderer. That renderer can fall back to WebGL 2. The label shows the active backend. See [wet materials](terrain.md#wet-materials) for both rendering paths.

`buildStructure` marks its finished group with `userData.staticSubtree` and `userData.staticShadow`. Hosts can use these hints to cache the finished model. The assembly, gate, motion, pool cover and rain barrel rigs keep the source intact and clear both hints on their own nodes. The rig root has `userData.animated = true`. The root and each mesh have `userData.dynamicShadow = true` so shadow passes can classify a branch or individual casters.

Mount the rig outside any frozen parent. When replacing a cached model with its rig or switching back, invalidate any static scene and shadow caches that still contain the previous group.

## Build a structure

```js
import { buildStructure, createFinishes, kinds } from 'konstruktjs'

const points = [{ x: -4, z: 0 }, { x: 0, z: -0.8 }, { x: 4, z: 0 }]
const heightAt = (x, z) => 0.045 * x + 0.018 * z
const walk = buildStructure('boardwalk', points, {
  width: 1.65, deckRise: 0.7, railing: 'both', railStyle: 'cross'
}, heightAt)
scene.add(walk.group)
console.table(walk.stats)
```

`buildStructure(kind, points, options?, terrain?)` builds synchronously. The fourth argument accepts a height function or a [terrain object](terrain.md) with separate ground, water and mesh data. `kinds` is the frozen list of supported identifiers. The [TypeScript declarations](../src/index.d.ts) describe the options for each kind. For a TypeScript host, also install the matching `@types/three` release.

- Check `axisLimits(kind)` before choosing an input tool. A returned pair gives the minimum and maximum permitted length in metres. These rigid objects use two endpoints. A return value of `undefined` identifies a path-based construction.
- Pass 2–3,000 finite `{x, z}` points spanning 0.5–100 m of path. Split rails have tighter limits. Adjacent duplicates are ignored. Repeat the first point at the end for a closed run when the family supports it. A generous radius works best for wide decks. Keep positions near a local origin for millimetre detail in Float32 buffers.
- Use a pure synchronous `heightAt(x, z)` function. It must return finite elevations even alongside or beyond the centreline. A flat site at Y = 0 is the default. Split rails sample a 0.32 m grid with a 3 m margin. A measured gate can extend that margin up to 4 m for its swing. Provide enough heightfield coverage. A terrain callback never modifies your terrain.
- The planners simplify dense strokes, form construction stations and sample supports. They can reject folds, crossings, impossible spans or gates without enough room. A requested size may be fitted to the available span or clamped to the supported interval. Inspect the returned plan for resolved dimensions.
- Supply the same path, options, terrain and library version to reproduce a model. Use an unsigned 32-bit integer for `seed`. Its effect depends on the family. For example, stepping stones vary their outlines while a regular frame keeps its bay layout.

## Read the plan

| Result | Meaning |
| --- | --- |
| `group` | A new `THREE.Group` containing material batches. Add to your scene or parent it under a local transform. |
| `plan.kind`, `plan.closed` | The requested identifier and resolved closure. |
| `plan.anchors` | Sparse authored anchors after path preparation. |
| `plan.parts` | Members with a unique ID within the build, role, material and local `bounds.min/max`. IDs can change when a bay is added. |
| `bounds` | A `THREE.Box3` for the newly built assembly, including buried parts. Recompute after transforming the group. |
| `stats` | `members`, `vertices`, `triangles`, mesh `batches` and input polyline `pathLength`. Screen draw calls also depend on shadows and extra passes. |
| `dispose()` | Detach the group and release its original materials and geometry. Safe to call twice. Shared finish textures and host replacements remain yours. |

A member may be one of hundreds in a batch. For placement and quantities, use the plan. Looping over `group.children` only visits the batches.

```js
const posts = walk.plan.parts.filter(part => part.role === 'pile')
const heights = posts.map(({ bounds }) => bounds.max.y - bounds.min.y)
```

Timber parts with an axis expose `from` and `to`. Stone blocks carry `triangleStart` and `triangleCount` in the stone batch. The stone compiler may translate a mesh to keep its vertices near zero. Apply its matrix before comparing raw positions with plan coordinates. Additional family-specific diagnostics and legacy field names are implementation details. Save your input recipe to rebuild after an upgrade.

## Operating a finished model

Use [`createMotionRig(model)`](placement.md#moving-parts) to drive swing seats, sluice gates, greenhouse doors and vents. Read each channel's current value and limits, set a pose with `rig.set({door:75})` and query it with `rig.describe()`. Pass a live placement to [`walk.replace`](terrain.md#game-queries) when clearance changes.

## Assembly animation

Use `createAssemblyRig(model, options?)` with any standalone result of `buildStructure`. The [studio](https://maxliebscher.github.io/KonstruktJS/?kind=pergola) uses the same API. Select **Assemble** and drag the timeline to inspect a joint. Open **Code** to copy the current pose and an update function.

```js
import { buildStructure, createAssemblyRig } from 'konstruktjs'

const model = buildStructure('pergola', [{ x: 0, z: 0 }, { x: 7, z: 0 }])
const rig = createAssemblyRig(model)
scene.add(rig.group)

// Call from an existing frame loop, a scrubber or a replicated game clock.
function showAt(elapsedSeconds) {
  rig.setProgress(Math.max(0, Math.min(1, elapsedSeconds / 4)))
  return rig.placed
}

showAt(2)   // halfway through the build
showAt(1)   // seek back to inspect the supports
showAt(4)   // fully seated

rig.dispose()
scene.add(model.group)
// When the finished structure leaves the scene, call model.dispose().
```

| Value | Meaning |
| --- | --- |
| `progress` | Absolute fraction in [0, 1], initially 0 unless supplied in the options. Use `setProgress(t)` to seek. Decreasing values take the build apart. |
| `placed`, `total` | Number of completed plan members and total members. Several parts can land together. |
| `steps[i]` | Immutable timing of `model.plan.parts[i]`. A part starts at `start` and seats at `start + duration`. Both values use fractions of the full sequence. |
| `options.lift` | Override the initial local Y offset in metres. A negative value approaches from below. Zero reveals parts in place. |
| `options.timing(part, proposed)` | Return any of `{ start, duration, lift }` to override the proposed values, or return nothing. The interval must have positive duration and fit in [0, 1]. |

The rig resolves timing once per independently moving member. Attached cuts, forks and leaves follow their parent. A trimmed hedge is one continuous crown with its leaves, so it rises as one unit. On paths, parts follow the authored direction through bends. The sequence illustrates how the design fits together. It does not simulate loads, curing or worksite safety.

For example, to make the roof arrive during the last quarter of the sequence, reserve the first three quarters for all other parts.

```js
const build = createAssemblyRig(model, {
  timing(part, step) {
    const roof = part.role === 'rafter'
    const span = roof ? 0.25 : 0.75
    return {
      start: (roof ? 0.75 : 0) + step.start * span,
      duration: step.duration * span,
      lift: roof ? 0.45 : step.lift
    }
  }
})
```

**Ownership.** The rig copies local transforms and owns independent geometry. It borrows the current materials. Apply finishes and wetness first. Keep the model and any material effects alive until you call `rig.dispose()`. Show one group at a time under the same parent. If you already display the model, create the rig before hiding the original. Disposal detaches the animated group and releases its geometry. A disposed rig cannot seek again.

**Rendering.** No timer or render loop starts. The rig reorders triangle ranges within the existing batches and moves whole parts along local Y. The final pose restores the original triangle order. With cached shadows, request a shadow update when progress changes. For a gate or rolling pool cover, switch from assembly to its operating rig after the build completes. For repeated instances, animate a standalone copy and add its completed placement to your batch.

**Gameplay.** The plan, GLB export and walk surfaces still describe the finished structure. Decide when to register collision in your game. The [flood example](terrain.md#build-for-one-level-and-play-through-another) closes just the pier during the changeover.

## Wood and stone finishes

```js
const finishes = createFinishes({ size: 512, seed: 7 })
finishes.apply(walk.group, { wood: 0xc0ad99, stone: 0xf0dfbb, relief: 1 })
// Once the model is no longer needed
walk.dispose()
// After the last model sharing these maps
finishes.dispose()
```

The optional finish set creates its textures lazily from seeded grain, end-grain and stone fields. It uses metre-scaled UVs, mipmaps, roughness and bump relief. Choose 128, 256, 512 or 1024 texels per edge. Each map is RGBA8 before mipmaps. Share a set across builds. Reapplying a tint uses the original material colour so the model does not darken on each edit. Keep vertex colours enabled on replacement materials.

## Timber

| Kind | Main controls and defaults |
| --- | --- |
| `pergola` | `width: 2.2`, `height: 2.5` clear, `bay: 2.6`, roof `spacing: 0.70`, `braces: 'all'`, `trellis: 'left'`, `plinth: 'left'`, `trellisHeight: 1`, `lattice: 0.30`, `plinthHeight: 0.5`. For [existing post sockets](vines.md#measured-layouts) set `supportWidth` and `postWidth`. |
| `trellis` | `bay: 2.4`, `trellisHeight: 1.35`, `lattice: 0.3`, `plinthHeight: 0.5`. Use `plinth: 'none'` to remove the base. |
| `boardwalk` | `width: 1.6`, `deckRise: 0.85`, `plankWidth: 0.16`, `plankGap: 0.012`, `pattern: 'across'` or `'along'`. For [wet or rocky sites](terrain.md) use `freeboard: 0.45`, `maxGrade: 0.14` and `headroom: 1.9`. |
| `shoreRamp` | [Connect a dry bank to a deck](terrain.md#from-bank-to-boardwalk). Two centres 1–12 m apart, `width: 1.6` (0.8–3 m), optional absolute `startY` and `endY`, `maxGrade: 0.2`, `railing: 'both'`, `railingHeight: 0.94`. |
| `stairs` | `width: 1.4`, `targetRiser: 0.17`. The signed `rise` is **added to the endpoint terrain difference**. It defaults to 1.8 on nearly flat sites and 0 when the absolute elevation change reaches 0.3. |

The pergola keeps the roof level while changing post lengths. Every frame station receives a transverse roof slat. Use `braces` with `all`, `alternate`, `ends` or `none`. The trellis and plinth sides are independent. Frame widths run from 1.8 to 5 m, clear heights from 2.2 to 3.4 m and target bays from 1.6 to 3.2 m. Add `stonePiers: true` for coursed supports. With `canopy: 'cloth'`, choose `fabricColor` (`terracotta`, `ivory`, `sand` or `sage`) and `clothSagM` (0.08–0.38 m). `plan.cloth.panels` describes the fabric edges and `plan.cloth.attachments` lists each loop with its support ID, lower contact and upper mount point.

For stairs and decks, choose `railing` from `both`, `left`, `right` or `none`, and `railStyle` from `rail`, `cross`, `rope`, `picket` or `horizontal`. The default rail bay is 1.8 m. A stair needs two distinct landings. The library does not build the connecting floor or modify the hillside.

## Walls, paths and grade changes

| Kind | Controls |
| --- | --- |
| `wall` | `width` 0.16–1.2, `height` 0.35–4, `courseHeight` 0.1–0.4, `blockLength` 0.3–1.2, `coping` boolean. Set `openingWidth` above zero to request a central round arch. The [parapet profile](measured.md#roadside-parapet) follows the grade between capped piers. |
| `paving` | `width: 1.65`, `slabLength: 0.62`, `rows: 3`, `gap: 0.014`. Each slab follows a local terrain fit. For a fitted path, pass a [radial socket](terrain.md#radial-courtyards) to `approachTo('paving', socket, run)`. |
| `roadJunction` | [T-junction](terrain.md#t-junctions) or [crossroads](terrain.md#crossroads) with `arms: 3` or `4`. Set `branchProfile` to `path` or `country`. Set `grade` as signed rise per metre or pin `startY` and `endY`. The branch uses `branchAngle` (50–130 degrees from the forward main axis). Set `side`, `width`, `branchWidth`, `branchLength` and `cornerRadius`. Extend each socket with `approachTo`. |
| `roundabout` | [Three or four streets](terrain.md#roundabouts) around a centre island. Place the centre and the first arm end. Set `arms`, `width`, `laneWidth`, `islandRadius`, `island`, `cornerRadius` and `markings`. |
| `driveway` | [Twin wheel tracks](terrain.md#twin-track-driveways) on open paths. `trackWidth: .62`, `trackSpacing: 1.42`, `slabLength: 1.25`, `jointGap: .014`, `thickness: .14`. |
| `basin` | [Stone basins and fountains](terrain.md#stone-basins). Use `shape` to choose a round, octagonal, straight or rounded-end pool. Choose a wall outlet, tap or centre jet with `source`. Fit a trough with `tapAt`, `courseHeight`, `timberCoping` and `slotDrain`. `createBasinWater` returns the wetted outline, holes, volume and point sampler. |
| `stonePath` | Draw an open path or loop. Set `profile` to `flags`, `coursed`, `cobbles`, `earth` or `rill`. Set `width` between the banks, `stoneSize`, `gap`, `walls`, `wallWidth` and `wallHeight`. Rills require both banks. See [water and walking](terrain.md#stone-paths-and-rills). |
| `terraceStairs` | `layout: 'double'` places two flights with a walkable lower court, back wall and shared landing. `width` applies to one flight, `courtWidth` to the space between them. |
| `vault` | Two transverse endpoints define the full 2.8–12 m span. Use `width` for the depth of the passage. Set `springHeight`, `rise`, `pierWidth` and `wallThickness`. `mode: 'sluice'` adds a centre pier, two shutters, wing walls and a deck above the channels. [Choose the floor and check headroom](terrain.md#vaults-and-sluices). Set `gateHeight` and either `gateLift` or a pair of `gateLifts` in metres. |
| `labyrinth` | Place its centre and aim its entrance. Choose `circuits` (2–9), `hand` (`left` or `right`), `laneWidth`, stone `width`, `height` and `blockLength`. `plan.labyrinth.route` is a continuous line on the host terrain, from entry to centre. |
| `bondedWall` | Two points along the back edge. `shape` is `run`, `corner`, `bed` or `backed`. Set `width` for the thickness, `depth` for the return, `height` for the rear and `bedHeight` for the lower rim. Bed profiles accept `cells` from 1 to 6. Read `plan.bond.cells` for individual planting outlines and soil levels. Choose `finish` (`rubble` or `brick`), `coping`, `soil`, `returnEnd`, `courseHeight`, `blockLength` or a `render` amount from 0 to 1 for the lime coat. |
| `gazebo` | Give a centre and an entrance direction. Choose `shape` (square, hexagon, octagon), `radius`, `baseRise`, `steps`, `stairWidth`, `height`, `roofRise`, `roof`, `infill` and `stone`. Over water, `freeboard` sets the minimum deck clearance. |
| `plaza` | Two end centres 2–16 m apart. Choose `shape` (`rectangle`, `corner`, `island`, `triangle`, `grate`), `width`, `settSize` and `openingRatio`. Rectilinear courts use `pattern` (`diamonds`, `chevron`, `medallion`, `bond`). Use `plan.plaza.hole` for the clear planting outline. For [radial beds](terrain.md#radial-courtyards), set `shape:'parterre'`, `sectors` and `pedestal`. Each bed reports an outline. |
| `shelter` | Two end centres 2.4–18 m apart. Choose `profile` (`cycle`, `shed`, `stop`, `market`), `width`, `height`, `eaveHeight`, `bay`, `roofShape`, `roof`, `sideWalls`, `weatherboard`, `paving`, `stoneBases` and `plinthHeight`. Read `plan.shelter.entrances` for clear dimensions. |
| `playFrame` | `mode` selects `swing` (2.4–6 m), `net` (1.8–8 m) or `arch` (2–12 m). Set `seatCount` to 1 or 2 and `angle` between −45° and 45°. Each swing seat reports its pivot, axis and individual part IDs. |
| `greenhouse` | Two end centres 3–20 m apart. Set `profile` to `'gable'`, `'arched'` or `'tunnel'`. Choose `skin` (`'glass'` or `'film'`), `width`, `height`, `bay`, `plinthHeight`, `doorAt` and `door`. A `door:'leaf'` accepts `doorAngle` (0–95°). Glazed roofs accept `roofVents:true` and `ventAngle` (0–45°). |
| `timberBridge` | `style` selects `'covered'`, `'truss'` or `'deck'`. Set `width`, `bay`, `deckRise`, `supportBents`, `stairs` and `freeboard`. Read `plan.timberBridge.sections` for the edges, centre and tangent at each station. |
| `radialSteps` | A centre and a direction define fan steps or an amphitheater. Set `mode`, `radius`, `steps`, `rise`, `tread`, `openingAngle` in degrees and `landingDepth`. The two sockets mark the outside entrance and the landing. |
| `arborGate` | Two front post centres 1–3 m apart. Four upright posts carry the pergola. Set `depth`, `height`, `spacing`, `braces`, `gateHeight` and `style` (`'board'`, `'stake'` or `'picket'`). Use `gate: 'single'`, `'double'` or `'none'`. With a gate, `createGateRig` swings each leaf up to 90° in either direction. |
| `gardenPortal` | `openingAt` measures the arch centre from the first point in metres. `wingProfile: 'stepped'` lowers the side walls by the requested `wingDrop` (0.2–1.2 m). Read the fitted heights in `plan.portalWings`. Use `roof: 'clay'` with `parapet: 'none'` to seat a tiled roof above the arch. |
| `vineyardWall` | Use `passage: true` and an optional `openingAt` for a clear opening. Leave space on both sides for the jambs. `parapet: 'rails'` adds timber rails and `'picket'` adds upright slats to the coping. See [wall joints](masonry-joints.md). |
| `culvert` | [Box culvert](terrain.md#box-culverts) under a road. Set road `width`, `clearSpan`, `clearHeight`, `skew` in degrees, `wingLength`, `inlet` side and the road or channel levels. |
| `revetment` | [Timber bank protection](terrain.md#timber-revetments) with round or square piles. Set a relative `height` or an absolute `topY`. The default `waterSide` is right. |
| `drain` | [Channel drain](terrain.md#channel-drains) with `cover` set to `'grate'`, `'slot'`, `'gravel'` or `'open'`. `width: .48`, `depth: .22`, `minFall: .01`, `blockLength: .8`, `outlet: 'auto'`. Use `drainAlongRoad` for a fitted run. |
| `road` | [Street, country lane or gravel path](terrain.md#roads-and-paths). The `width` measures the carriageway. Set `crossfall`, `shoulderWidth`, `maxGrade` and optional end heights. Streets also have `gutterWidth`, `kerbHeight` and `blockLength`. [Add a sidewalk](terrain.md#sidewalks) with `sidewalk`, `sidewalkWidth` and `sidewalkPattern`. [Fit a bridge deck](stone-bridge.md#generate-the-road) using `roadOnBridge`. |
| `stepping` | `width: 1.02`, `spacing: 1.05`, `height: 0.065`, `scatter: 0.42`, `sizeVariation: 0.38`. The last two controls run from 0 to 1. |
| `edging` | `width: 0.08`, `blockLength: 0.34`, total `height: 0.16`, `gap: 0.012`. The buried portion is included. |
| `stoneStairs` | `width: 1.8`, signed total `rise` −6 to 6, `steps` 2–40. Use `endY` alone to fit an ascending approach to a bridge socket. With neither option, the planner follows an endpoint difference of at least 0.24 m or uses a short visible flight up to 1.25 m. |
| `ramp` | `width: 1.55`, signed total `rise: 0.45`. The slab clears the highest terrain relative to its grade. |
| `platform` | `width: 2.6`, `height: 0.24` above the highest sampled point. |
| `hillside` | `width: 1.55`, `targetRiser: 0.16`. Local grade selects level runs, ramps and flights. |

For a wall, try `{height: 2.6, openingWidth: 1.5, courseHeight: 0.2}` on a 7 m run. The opening adjusts to the height and available length. Check `plan.opening` for the effective span and crown. It is absent when there is too little space. The wall steps in whole courses. Keep a margin at the edges of a terrain mesh for buried foundations.

Ramps, platforms and hillside approaches accept `rows` from 1 to 8 and `slabLength` from 0.24 to 1.4. The planner limits row count to maintain a usable slab width. The masonry compiler limits an assembly to 6,400 pieces. The following example changes from ramp to stairs and back.

```js
const trail = buildStructure('hillside', [{x:-4.5,z:0},{x:4.5,z:0}],
  { width: 1.55, targetRiser: 0.16 },
  x => 0.075 * x + Math.min(1.3, Math.max(0, (x + 1.4) * 0.43)))
console.table(trail.plan.sections)
```

## Fences and planting

| Kind | Construction |
| --- | --- |
| `worm`, `stake` | Alternating zigzag rails, with extra riders for `stake`. Choose 3–8 `layers` and 0.45–0.85 `spread`. |
| `post-rail` | Split rails between posts. Set `height` 1–1.5, `rows` 2–4 and `bay` 2–3. For a [single bay or gate](measured.md#one-fence-section) use two bearing centres and `layout`. |
| `skigard` | Inclined rails between paired stakes. Set `height` 1–1.5, `spacing` 0.7–1, `density` 1–3 and `direction` 1 or −1. |
| `hybrid` | A zigzag run changes to Skigard at `transition`, a percentage from 20 to 80. |
| `chestnut` | Split vertical pales, `height: 1.05`, `gap: 0.05`, `bay: 1.8`, `binding` of `wire`, `rope` or `wood`. |
| `palisade` | `style` of `border`, `retaining`, `pointed`, `roll` or `split`. Set `diameter` 0.04–0.3, exposed `height` 0.2–2.4 and optional `foundation`. |
| `picket`, `pointed` | Vertical boards or pointed pales with adjustable `gap` and `picketWidth`. |
| `ranch`, `rope`, `cross`, `horizontal`, `privacy` | Post-and-panel runs with rails, hanging rope, diagonal braces, closely spaced bars or solid boards. |
| `hedge` | `species` of `hornbeam`, `boxwood`, `yew` or `cherry-laurel`. Set `width` 0.2–1.6, `height` 0.25–3 and `trim` and `growth` from 0 to 1. |

The first five split-rail kinds accept `section` of `split`, `round`, `half` or `square` where applicable. Use 2.3–65 m paths. They accept a closed farm gate with `gate: true` and `gateWidth` 0.9–2.6. A gate needs at least 2.3 m on each side plus its clear width and 1.1 m of fittings (1.64 m on a rider fence). The hybrid transition needs at least 2.3 m on either side of a 0.9 m transfer. A hybrid or gate requires an open path. Start with a gentle 10–12 m line. Contact checks can take appreciably longer than building a panel fence.

The seven panel kinds share `height`, `bay`, `postWidth` and optional gates. Set `rows` where the infill uses rails. For a single gate use `{gate:true, gateWidth:1.25, gateAngle:45}`. For multiple openings, distances run from the first point along the path. Explicit openings take precedence. Angles describe a static pose.

```js
const fence = buildStructure('picket', [{x:0,z:0},{x:10,z:0}], {
  openings: [
    { atM: 2, widthM: 1.2, leafMode: 'open', swingDeg: 65 },
    { atM: 7, widthM: 1.8, leafMode: 'none' }
  ]
})
```

## Connect structures

Use [`createSnapIndex()`](placement.md#snap-to-a-survey) to pick an attachment or a level crossing. Use `spanBetween(kind, start, end, options?)` to fit `archBridge`, `suspensionBridge` or `timberBridge` between two aligned sockets. Use `approachTo(kind, slot, run, options?)` to fit a [road](stone-bridge.md#generate-the-road), [shore ramp](terrain.md#from-bank-to-boardwalk), ladder, climbing net or slide to one of them. Both fitting helpers return a reusable `{ kind, points, options }` recipe in the local frame. [Assembly example and dimension limits](workshop.md#play)

Call `createGateRig(model)` on a single or double `yardFence`, `estateFence`, `arborGate` or `gardenPortal` gate, or a [measured post-and-rail gate](measured.md#moving-the-leaf), to drive the hinges without rebuilding. [Gate controls and ownership](yardFence.md)

Use [`createRainBarrelRig(model)`](workshop.md#rainwater) to adjust a rain barrel's water level and read its live surface. The tap and downpipe expose separate stream origins and clear diameters.

For repeated placement, `prepareStructure(kind, points, options?, sampleGround?)` creates a reusable prototype. Its `instantiate(placements, detail?)` method accepts an array of `{ id, matrix }` records and builds a group of instanced meshes. A standalone plan can be queried with `describePlacement(plan, matrix?, include?)`. [Placement API and local terrain projection](placement.md)

## Editing and export

Build a replacement before disposing the previous structure. A failed edit then leaves the last valid model intact. For long split-rail runs, debounce input or rebuild on pointer release. Use the same height callback for every edit.

In the studio, **Edit path** opens a metric drawing grid. For rigid objects, use the length slider or drag the two handles. For a path, drag handles, tap a segment to add a handle, or draw a new stroke. Release near the start to close it. **Undo** restores the last draft. **Apply** replaces the path. **Cancel** restores the previous model. **Code** provides a snippet and a share link. The shape, terrain settings and finish are encoded in the URL. Orbit gestures are local to the current view.

**Export GLB** writes the selected assembly with UVs, vertex colours and base-colour maps. It omits the surrounding garden, shadow setup, bump relief, procedural history and plan. Wireframe is a viewport aid. Retain the recipe if you want to edit the result later. Use the geometry for visualisation and prototypes. Check real projects separately for structural loads, drainage, collisions and applicable building requirements.
