# Terrain, water and walkable surfaces

[Walk through Sandstone Gorge](https://maxliebscher.github.io/KonstruktJS/gorge.html) · [Site recipe](https://github.com/maxliebscher/KonstruktJS/blob/main/demo/gorge-site.js) · [Placement and instances](placement.md)

A pier has three relevant elevations. Its piles meet the riverbed. Its boards sit above a design water level. A character moving underneath can still reach the water. Keep all three in the same local, Y-up frame, in metres.

## Build for one level and play through another

```js
import { buildStructure, createWalkSurface, createWetness } from 'konstruktjs'

let level = 0
const reach = {
  heightAt: (x, z) => Math.max(-3, 0.3 - 0.6 * x) + 0.04 * z,
  waterAt: (x, z) => x > 0.5 ? level : null
}
const pier = buildStructure('boardwalk', [{ x: 0, z: 0 }, { x: 8, z: 0 }], {
  width: 1.6, deckRise: 0.18, freeboard: 0.63, maxGrade: 0.12
}, reach)
scene.add(pier.group)

const wet = createWetness(pier.group, reach.waterAt)
const walk = createWalkSurface(reach)
const { positions, indices } = walk.add('pier', pier.plan)

walk.sample(7, 0).mode       // 'walk' on the boards
walk.sample(7, 2).mode       // 'swim' beside the pier
const under = walk.sample(7, 0, -1)
under.mode                   // 'swim' underneath
under.blocked                // true, the framing is too low for a swimmer
level = -0.72
wet.update()
walk.sample(7, 0, -1).blocked // false, the water has dropped
level = 0.85
wet.update()                 // resample the water field
walk.sample(7, 0).mode       // 'wade' on the flooded deck
```

The two typed arrays form an upward-facing, indexed triangle collider for the walking surface. Supply them to your physics engine if it needs its own ground queries. Changing the live gauge leaves the built model and its collider fixed. To change the design, build a replacement and swap the model and its registration together. When removing it, call `walk.remove('pier')`, `wet.dispose()`, then `pier.dispose()`.

Try [Refit pier](https://maxliebscher.github.io/KonstruktJS/gorge.html?level=1.71) in Sandstone Gorge. The demo first surveys the replacement at the requested gauge. It removes the two lower walking surfaces during the [assembly](API.md#assembly-animation), then registers both finished decks in the same frame. The bridge stays open. Moving the slider mid-build changes the water and wetness while the new pile lengths stay fixed. **Rebuild pier** repeats the sequence at the same design level. Skip with the arrow button or Escape. Reduced motion uses the immediate swap.

The [site recipe](https://github.com/maxliebscher/KonstruktJS/blob/main/demo/gorge-site.js) owns the walk surfaces. The [refit sequence](https://github.com/maxliebscher/KonstruktJS/blob/main/demo/refit.js) shows how two assembly rigs can share one clock.

### Construction survey

`buildStructure(kind, points, options, terrain)` accepts the original height callback or an object. All kinds can use the surveyed ground. A fence can pass through water with every post planted in the bed.

| Terrain input | Contract |
| --- | --- |
| `heightAt(x,z)` | Required for an object. Return the elevation of the soil or bed, including dry banks. Sample outside the centreline too. |
| `waterAt` | Optional constant elevation or synchronous function returning an absolute elevation. Return `null` outside the water mask. Zero and negative levels are valid. |
| `meshes` | Optional array of fixed [terrain meshes](#cliffs-and-overhangs). The highest exposed upward surface wins over lower soil. |
| `ceiling` | Optional absolute upper limit when choosing a mesh as ground. Use it to author a path under a shelf. The overhead geometry still participates in clearance checks. |

Use pure, synchronous callbacks while building. Values must be finite within ±100 km of the local origin. `prepareStructure` captures both detail levels immediately for a terrain object. An immutable height-only function keeps the original lazy compilation. Build a separate prototype per distinct ground profile.

| Structure | Behaviour |
| --- | --- |
| `boardwalk` | The top clears both the high side of the bed by `deckRise` and the water by `freeboard` (0.45 m). On wet paths and mesh terrain, the upper limit on rise per horizontal metre defaults to `maxGrade: 0.14`. Set it to zero for a level pier. Supply it explicitly to smooth a dry height field. |
| `archBridge`, `suspensionBridge` | A terrain object enables a survey across the span, including the spaces between boards. `freeboard` defaults to 0.45 m. The fitted deck protects the ribs or bearers. `startY` and `endY` lock their respective connectors. If the span needs to rise with a fixed connector, the build throws a `RangeError`. |
| `pavilion` | The entire floor stays level at the higher of the bank plus `deckRise` and the sampled water plus `freeboard` (0.45 m). The posts meet the bed. Read `plan.deckY`. |
| `stoneStairs` | To meet a bridge, draw from the bank toward the socket and pass its top elevation as `endY`. The fitted flight climbs to that elevation in equal steps. Choose `rise` for relative or descending stairs. |

For a boardwalk, the planner surveys both rims, the centre, intermediate lanes and the actual board ends. Its grade limit propagates heights back toward the shore and around closed paths. The two sides of a bent bay can have different pile lengths. A timber support longer than 30 m including embedment is rejected. For abrupt details narrower than the sampling interval, supply the obstacle as a triangle mesh.

## Roads and paths

```js
import { buildStructure, createWalkSurface } from 'konstruktjs'

const route = [{ x: -7, z: 1 }, { x: 0, z: -.6 }, { x: 7, z: 1 }]
const ground = (x, z) => .055 * x + .02 * z
const street = buildStructure('road', route, {
  profile: 'street', width: 3.4, crossfall: .02, maxGrade: .12,
  gutterWidth: .22, kerbHeight: .135, shoulderWidth: .32
}, ground)
scene.add(street.group)

const walk = createWalkSurface(ground)
walk.add('street', street.plan)
const hit = walk.sample(0, -.6)
console.log(hit.role, hit.partId, hit.floorY)
```

| Profile | Cross section from the centre out |
| --- | --- |
| `street` | Half a 3.4 m crowned carriageway, a 220 mm channel, a 155 mm wide kerb and a 320 mm shoulder. Each kerb and gutter block is an individual part. |
| `country` | Half a 3.4 m lane and a 520 mm shoulder. |
| `path` | Half a 1.8 m gravel path and a 150 mm shoulder. |

`width` (0.8–8 m) measures only the travel lane. `plan.road.overallWidth` includes the edges on both sides. A `shoulderWidth` of zero omits the shoulders. Otherwise use 0.06–1.5 m per side. Street gutters accept 0.08–0.5 m and kerb heights accept 0.045–0.24 m. The target `blockLength` is 0.86 m (0.32–1.5 m). The route divides into whole blocks.

The centre is the high point. `crossfall` is the drop per metre to either side (0–0.08, default 0.02). The survey samples the full footprint and leaves 28 mm of cover above the highest required ground level. `maxGrade` limits the centreline rise per horizontal metre (0–0.5, default 0.2). Zero gives a level road. The roadbed follows the terrain under the edge strips. Water can flood the road. Use a [bridge](stone-bridge.md#generate-the-road) for an open channel.

Fix either centre height with `startY` or `endY`. Two heights define a straight grade, raised locally where required for ground clearance. A fixed end cannot be moved. Incompatible end heights, a bend that folds the inside edge or a mesh obstacle in the travel prism raise a `RangeError`. Set `headroom` for the vehicle envelope (default 1.9 m). Height callbacks sample at intervals up to 0.2 m along the centreline. Use triangle meshes for thinner obstacles. A closed loop shares its seam and has no end sockets.

`plan.road.sections` stores the station in metres, the crown centre and a unit vector across the road. A placement transforms these frames along with the connectors. Walkable polygons identify `carriageway`, `gutter`, `kerb` and `shoulder` separately. Render and collision triangles share the same diagonal through each bend. The profile follows one route. It does not merge intersections or paint lane markings.

Pass a road connector to `approachTo('road', socket, run)` to continue a route along the outward tangent. Its `road` record supplies the profile, crossfall, shoulder width and any kerb and gutter dimensions. A bridge connector uses zero crossfall. Give the recipe the local ground survey when you build it.

### Dropped kerbs and street inlets

On a `street`, use metres along the path for each `at` value. The side is relative to the direction of the path. Length and width run parallel to the kerb.

```js
const street = buildStructure('road', [{x:0,z:0},{x:7,z:0}], {
  gutterWidth:.34, shoulderWidth:.72,
  inlets:[{at:1.75, side:'right', length:.72}],
  crossings:[{at:4.15, side:'right', width:1.4}]
}, ground)
```

Inlets need at least 0.12 m of gutter. Choose a length of 0.4–1.5 m. The inlet replaces a section of the surface with a frame, recessed sump and grate. Walking queries bridge the gaps between bars. A crossing needs a sidewalk or at least 0.2 m of shoulder on its side. Allow an extra 0.42 m of transition at each end of the 0.7–4 m opening. Both lists accept up to 32 entries. Leave the openings and transitions inside the road ends. Read the resulting stations on `plan.streetDetails`.

### Sidewalks

Set `sidewalk` on a street to `'left'`, `'right'` or `'both'`. The default is `'none'`. On each selected side the paving takes the place of the shoulder. Choose a `sidewalkWidth` of 1–4 m (default 1.6 m) and a `sidewalkPattern` of `'bond'` (200 × 100 mm) or `'slabs'` (600 × 600 mm). The rows follow the street, fall 2% outwards and meet the tactile panel at a dropped kerb. Walking queries span the recessed joints.

```js
const lane = buildStructure('road', [{x:0,z:0},{x:8,z:0}], {
  profile:'street', sidewalk:'left', sidewalkWidth:1.8,
  sidewalkPattern:'slabs', crossings:[{side:'left', at:4, width:1.5}]
}, x => .04 * x)
```

Read `plan.sidewalks` for the tile dimensions, counts and member IDs. `plan.road.leftExtent` and `rightExtent` measure from the crown. Their sum gives `overallWidth`. Use the signed offsets in `sidewalkBounds.left` and `sidewalkBounds.right` for placement. `safetyWidth` reserves the larger extent on both sides for bend checks. [Roadside drains](#channel-drains) follow the selected outer edge. `approachTo('road', socket, run)` preserves the paved side in world space even when the new run approaches against the original direction.

## Roundabouts

The first point is the centre. The second sets the heading and reach of the first arm (8–20 m). The other arms follow at equal angles. The finished ring is level. The arms blend back into the crowned profile of each connecting street.

```js
import { approachTo, buildStructure, createSnapIndex } from 'konstruktjs'

const ground = () => 0
const circle = buildStructure('roundabout', [{x:0,z:0},{x:0,z:9}], {
  arms:3, island:'paved', islandRadius:2, laneWidth:3.35, width:3.4
}, ground)
const snap = createSnapIndex()
snap.add('circle', circle.plan)
const streets = circle.plan.connectors.map(socket => {
  const r = approachTo('road', socket, 3)
  return buildStructure(r.kind, r.points, r.options, ground)
})
scene.add(circle.group, ...streets.map(s => s.group))
```

- `arms` is 3 or 4. Each socket carries its street profile. `width` is the approach width (1.8–5.2 m). `laneWidth` controls the circular lane (2.4–5 m). `islandRadius` includes the kerb (0.85–3 m).
- Choose `island: 'gravel'`, `'paved'` or `'open'`. Open islands expose the host terrain. The raised edging remains. Set `markings: 'none'` to omit the inset zebra crossings.
- `cornerRadius` measures the return on the carriageway edge (0.65–3.2 m). Leave room for the gutter, kerb, shoulder and crossing. The planner rejects intersecting returns or short arms. Choose a larger reach or a narrower section.
- By default the circle clears the highest ground in its footprint. Set `levelY` for a fixed lane elevation. The whole junction sits on one pad. Split large grade changes onto the approach roads.
- `plan.roundabout.ring` closes at its first sample. `approaches` contains one line per arm. Pass the plan or `describePlacement` result to `createSnapIndex` to follow the circular route.

## Stone basins

The two points mark the centres of the two ends of the shell. Use a span of 1.2–14 m. For a circle the span sets the diameter. For an octagon it measures between opposite flats. A rectangular trough, an `apse` with a semicircular end and a `capsule` with two round ends use a separate `width` of 0.78–6 m.

```js
import { buildStructure, createBasinWater, createWalkSurface } from 'konstruktjs'

const heightAt = (x, z) => .04 * x
const fountain = buildStructure('basin', [{x:-2,z:0},{x:2,z:0}], {
  shape:'octagon', stone:'slate', depth:.32, source:'jet', fill:.6
}, heightAt)
let water = createBasinWater(fountain.plan)
const walk = createWalkSurface({heightAt, waterAt:(x,z) => water.waterAt(x,z)})
walk.add('fountain', fountain.plan)
const nozzle = fountain.plan.connectors.find(c => c.id === 'spout')
water = createBasinWater(fountain.plan, .9)
console.log(nozzle.position, water.volume, walk.sample(1,0).depth)
```

The shell is dry geometry. The host can render the water polygon from `waterline` and subtract the `holes` occupied by a centre pedestal. The studio shows this surface with the garden layer on. Pass the original plan or an upright `describePlacement` result to `createBasinWater`. A fill of zero yields an empty waterline. The sampler returns `null` outside the wet area. Use square metres for `area`, cubic metres for `volume` and metres for `levelY`. The water calculation follows the same cut edges as the masonry.

- Set `depth` to 0.12–0.65 m, `rimWidth` to 0.10–0.24 m and `fill` to 0–1. The floor is level above the highest sampled point. The base reaches into the low side of a slope.
- `source` accepts `'none'`, `'jet'`, `'tap'` or `'wall'`. A wall needs at least 1.26 m of straight back edge. Its outlet and the tap point down into the basin. Use the connector position, direction and bore diameter to attach a stream.
- `entry: true` adds stone steps against a straight side and an `entry` connector. The front rim remains continuous. Use `stone: 'limestone'`, `'sandstone'` or `'slate'`.

For a [stone trough](https://maxliebscher.github.io/KonstruktJS/?kind=basin&preset=trough), try `{shape:'capsule', width:1.35, source:'tap', tapAt:'end', timberCoping:true, courseHeight:.11, slotDrain:true, fill:0}`. Move the tap to `'start'` or `'side'` (default). `courseHeight` sets the target maximum course height in metres (0.085–0.45). Timber caps replace selected stones.

The slot drain cuts through the finished floor. Read `plan.basin.drain` for its ends, width, depth, slot count, clear slot width and bar IDs. The walk surface runs across the grate. Water volume is measured above that surface. The host sets fill and discharge. A centre jet would cover the drain, so choose one fitting.

## Twin-track driveways

```js
const drive = buildStructure('driveway', [{x:0,z:0},{x:3,z:.5},{x:6,z:0}], {
  trackWidth:.62, trackSpacing:1.42, slabLength:1.25, jointGap:.014
}, ground)
```

Use an open path. The default 0.62 m strips have 1.42 m between their centre lines. Each strip samples the ground across its own width. Keep at least 0.2 m clear between the inner edges. The host can supply grass, soil or another surface through the gap. `createWalkSurface` registers just the slabs. `createSnapIndex` follows both tracks independently. Read `plan.driveway.sections` for the left and right wheel centres at each station. Each track also provides a socket at each end.

`trackWidth` accepts 0.4–1 m, `trackSpacing` 1.1–2 m, `slabLength` 0.55–2.5 m and `jointGap` 0.004–0.04 m. Use `clearance` for the lift above the surveyed soil, `thickness` for the depth of concrete and `startY` or `endY` to meet fixed elevations.

## T-junctions

Build the junction first. Each of the three sockets carries the measured profile needed by its extension. On a street from −X to +X, `side:'right'` opens a path towards +Z. The opposite gutter and kerb run through. Two curved returns taper to the branch shoulders. The path meets the street edge without a kerb or a gutter across the opening.

```js
import { approachTo, buildStructure, createWalkSurface } from 'konstruktjs'

const terrain = () => 0
const node = buildStructure('roadJunction', [{x:-3.2,z:0},{x:3.2,z:0}], {
  width:3.4, branchWidth:1.8, branchProfile:'path', side:'right',
  branchLength:3, cornerRadius:.75
}, terrain)
const walk = createWalkSurface(terrain)
walk.add('junction', node.plan)
scene.add(node.group)
const roads = node.plan.connectors.map(socket => {
  const r = approachTo('road', socket, 2.4)
  const arm = buildStructure(r.kind, r.points, r.options, terrain)
  walk.add(socket.id, arm.plan)
  scene.add(arm.group)
  return arm
})
```

- The main street runs between two endpoints 5–24 m apart. The branch starts at its midpoint, perpendicular by default. Measure `branchLength` from the carriageway edge to the outer socket and `cornerRadius` at the land side of each turn. Leave room for both returns. Increasing branch width or corner radius can require a longer street.
- By default the junction sits on one level pad. Use `levelY` to prescribe the centre elevation. Preserve the through slope with `grade` (signed rise divided by length, positive towards the second point) or supply both `startY` and `endY` at the two main crowns. Use either method. The default `maxGrade` is 0.20. The surveyed profile must leave room for the pavement and gutter.
- Set `branchAngle` from 50° to 130° relative to the forward main street. The two sides use separate tangent stations. At 90° the branch is perpendicular. Sharper angles and wider shoulders require more room for the two returns. Lengthen either road when necessary.
- The street keeps its transverse `crossfall`, `gutterWidth`, `kerbHeight` and `shoulderWidth`. The branch can use its own `branchCrossfall` and `branchShoulderWidth`. At the branch socket the full transverse profile is restored. The three sockets are named `start`, `end` and `branch`.
- Read `plan.junction.sections` for the main street stations, centres and transverse unit vectors, ordered from start to end even for a left branch. `branchTransition` marks the first regular shoulder section after the returns.

```js
// The two main sockets differ by 48 cm on this 8 m street.
const hill = buildStructure('roadJunction', [{x:-4,z:0},{x:4,z:0}], {
  grade: .06, branchAngle: 65, branchLength: 3.9
}, x => .06 * x)
const [downhill, uphill, spur] = hill.plan.connectors
```
- Use `plan.junction.center`, `branchOrigin` and `branchCrown` to follow the path across the street crown, edge and first full branch section. `createSnapIndex` uses both axes independently. The walk polygons use the same cuts as the mesh. Keep the junction footprint clear of other road meshes.
- The two input points can face any direction. Plan curves and changes in grade as separate approach runs.

### Crossroads

Set `arms:4` for a second opening across the main street. The two side arms share a line through the centre, even on a skew crossing. One continuous crown carries both. `side` chooses the first branch. The sockets are `start`, `end`, `branch` and `opposite`. Extend them with the same loop as above.

```js
const junction = buildStructure('roadJunction', [{x:-4.8,z:0},{x:4.8,z:0}], {
  arms:4, branchAngle:65, grade:.065, branchLength:4.5, branchProfile:'country'
}, x => .065 * x)
const [first, second] = junction.plan.junction.branches
```

Each branch reports its own `origin`, `crown`, `transition`, angle and side. Snapping and placement use both axes. With the default `arms:3` the original single branch and its three connectors are unchanged.

## Vaults and sluices

The two anchors run **across** the opening. The passage runs along `plan.vault.zAxis`. Each pair of floor sockets can accept a path or water channel. A twin sluice also provides deck sockets along the anchor line.

```js
import { buildStructure, createWalkSurface } from 'konstruktjs'

const span = buildStructure('vault', [{x:-3,z:0},{x:3,z:0}], {
  mode:'sluice', width:3.2, wingLength:1.2, gateLift:.4
})
const walk = createWalkSurface({heightAt:()=>0, waterAt:()=>.18})
walk.add('sluice', span.plan)
const {passages, gates} = span.plan.vault
const p = passages[0].center
const above = walk.sample(p.x, p.z)       // upper deck
const below = walk.sample(p.x, p.z, p.y)  // channel floor
const [a,,b] = gates[0].blockingPlane
const gate = walk.sample((a.x+b.x)/2, (a.z+b.z)/2, p.y)
console.log(above.role, below.role, gate.headroom) // deck, channel-floor, 0.4 m
```

The floor query follows the facets of the arch, the solid piers and the lower edge of the shutter. A closed gate leaves zero headroom. The example uses a constant water level for the point probe. The host owns the water surface, current and bank profile. For a dry barrel vault use `mode:'passage'` and omit the gate controls.
Use `gateLifts:[.12,.48]` to set the two shutters separately at build time or `gateLift` to move both together. The maximum stroke is the smaller of 0.6 m and `springHeight - gateHeight - .08`. Each gate reports its `maxLift`, `clearWidth`, moving `partIds` and current `blockingPlane`.

```js
// Continue the span example with createMotionRig imported from 'konstruktjs'.
const shutters = createMotionRig(span)
scene.add(shutters.group)
shutters.set({'gate-0':0, 'gate-1':.55})
walk.replace('sluice', shutters.describe())
console.log(walk.sample((a.x+b.x)/2, (a.z+b.z)/2, p.y).headroom) // 0
```

[Move the shutters](placement.md#moving-parts) from the game clock. Update the floor query when the new pose matters to gameplay. The studio illustrates changing water levels. Your host supplies the water model.

## Box culverts

Use a `culvert` for a narrow channel under a road. The two endpoints describe the **road** in the local XZ plane. With zero skew the stream runs across the road. A positive `skew` moves the right-hand portal towards the end of the road. The measured clear span is perpendicular to the stream, even on a diagonal.

```js
import { buildStructure, createDrainCut, createWalkSurface, roadOnBridge } from 'konstruktjs'

const terrain = x => .04*x
const box = buildStructure('culvert', [{x:-3,z:0},{x:3,z:0}], {
  width:3.7, clearSpan:1.55, clearHeight:1.2, skew:18,
  inlet:'left', inletY:-1.75, outletY:-1.85, wingLength:1, paving:false
}, terrain)
const top = roadOnBridge(box.plan)
const lane = buildStructure(top.kind, top.points, top.options)
const cut = createDrainCut(box.plan, terrain)
const walk = createWalkSurface({heightAt:cut, waterAt:-1.6})
walk.add('crossing', box.plan)
walk.add('lane', lane.plan)

console.log(walk.sample(0,0).role)             // carriageway
console.log(walk.sample(0,0,-1.8).headroom)   // 1.6 m above the bed
```

- A 2.4–12 m road segment carries a 0.8–8 m lane. Set `startY` and `endY` for a measured road, or let the builder sample both banks. With the default `paving:true` the assembly includes its own wearing course. When supplying the top separately use `paving:false`, as above.
- Choose `clearSpan` between 0.4 and 4 m. Leave at least 0.28 m of bank on both sides at both portals. Lengthen the road as the skew increases. Use a [bridge](stone-bridge.md) for a wider channel.
- `clearHeight` sets the minimum opening above the bed at the lowest corner. With no surveyed levels the bed fits this opening. Set `inletY` or `outletY` to pin the bed elevation at the outer end of an apron. `fall` is a grade in metres per metre along the stream, default 0.012. Two pinned levels determine the grade. Omit `fall` in that case.
- `plan.culvert.grade` is the measured grade. `plan.culvert.fall` is the total drop in metres. Channel sections run from left to right across the road. Their widths follow the road axis and include the flared aprons. Set `wingLength:0` for flush ends. `plan.passages` locates both clear portals. The four connector IDs are `start`, `end`, `inlet` and `outlet`.
- Use the cut height sampler when generating the host terrain and querying the floor. Extend the stream beyond the two aprons in the host. Existing mesh colliders stay intact. If a rock occupies the opening, change the survey or cut the source terrain mesh first. The floor probe reports headroom at a point. Use a physics controller for side collisions.

## Timber revetments

Trace the foot of the bank with an open path. The path direction determines the wet side. On a run towards +X, `right` puts the exposed piles and wales on +Z. Supply the bed level under the boards and piles. Backfill belongs to the host terrain.

```js
const bank = buildStructure('revetment', [{x:-4,z:0},{x:0,z:-.4},{x:4,z:0}], {
  height:1.15, bay:1.5, waterSide:'right', pileShape:'round',
  embedDepth:.55, freeboard:.15
}, {heightAt:x=>.03*x, waterAt:.95})

const crest = bank.plan.guides.find(g=>g.id==='copingEdge')
console.log(crest.points, bank.plan.footings)
```

With a relative height the cap rises where necessary to leave the requested freeboard. Use `topY` instead for a fixed quay edge. Insufficient freeboard at that height is an error. Choose a wall height of 0.45–3 m, a maximum bay of 0.7–2.4 m and embedment of 0.25–2 m. The end sockets sit on the cap. The pile footings record ground contact and embedment separately.

## Channel drains

Draw an open line with `buildStructure('drain', points, options, ground)` or take the exact cross sections of an existing road. The second method keeps both sides of each bend on the original survey. Use an open ground road. A kerbed street needs space for a shoulder beyond its kerb.

```js
import { buildStructure, createDrainCut, createWalkSurface, drainAlongRoad } from 'konstruktjs'

const ground = (x, z) => .04 * x
const road = buildStructure('road', [{x:-6,z:0},{x:0,z:.6},{x:6,z:0}],
  {profile:'country', width:3.7}, ground)
const recipe = drainAlongRoad(road.plan, 'right', {cover:'grate', width:.44})
const run = buildStructure(recipe.kind, recipe.points, recipe.options)
scene.add(road.group, run.group)

const heightAt = createDrainCut(run.plan, ground)
const walk = createWalkSurface(heightAt)
walk.add('road', road.plan)
walk.add('drain', run.plan)
const discharge = run.plan.connectors.find(c => c.id === 'outlet')
console.log(discharge.position, run.plan.drain.fall)
```

Feed the returned height function to the host terrain as well. It lowers the height field to 2 mm below the base where necessary and leaves the rest alone. Use a sufficiently fine grid near the channel walls. Existing triangle meshes need their own cut. For a placed model, pass an upright `describePlacement` result to `createDrainCut` in the same frame as the terrain.

- `width` spans both outer faces (0.28–0.9 m). `depth` is the minimum distance from rim to invert, the bottom of the flow channel (0.12–0.65 m). The target block length is 0.4–1.5 m.
- `minFall` is the minimum vertical drop per horizontal metre, from 0 to 0.1. The default 0.01 gives 1 cm per metre. The lower endpoint is the outlet by default. Choose `outlet: 'start'` or `'end'` to direct flow. The bed can deepen beneath a crest. Split the run at abrupt steps or where it would need more than 3 m depth.
- `cover: 'open'` exposes the bed to walk and water queries. Both `'grate'` and `'slot'` have actual openings in the mesh and a continuous travel surface. The two levels of detail share the same dimensions, part IDs, connections and navigation polygons.
- `cover: 'gravel'` fills the channel between its concrete cheeks. The invert still falls towards the outlet. Foot traffic follows a continuous `gravel-fill` surface 22 mm below the rim. Each module batches the aggregate with the masonry. Use `detail: 'low'` for distant runs.
- `createDrainCut` also accepts a street with inlets. It lowers only the terrain inside the measured openings, leaving the carriageway and verges unchanged.
- `plan.drain.sections` gives the rim centre, transverse direction, invert and station. The inlet and outlet connectors sit on the invert. Use the channel profile for a water effect or a host simulation. KonstruktJS does not calculate discharge capacity.

## From bank to boardwalk

Build the pier first. Its connector already includes the freeboard and the direction away from the deck. `approachTo` measures the horizontal run out from that socket, then returns a recipe pointing back toward it.

```js
import { approachTo, buildStructure, createWalkSurface } from 'konstruktjs'

const bank = { heightAt: x => x <= -3.5 ? 0 : -.9, waterAt: -.15 }
const pier = buildStructure('boardwalk', [{x: 0, z: 0}, {x: 7, z: 0}],
  { width: 1.75, railing: 'both' }, bank)
const entry = approachTo('shoreRamp', pier.plan.connectors[0], 4)
const ramp = buildStructure(entry.kind, entry.points, entry.options, bank)
scene.add(pier.group, ramp.group)

const walk = createWalkSurface(bank)
walk.add('pier', pier.plan)
walk.add('ramp', ramp.plan)
walk.sample(-.01, 0, .30).id  // 'ramp'
walk.sample( .01, 0, .30).id  // 'pier'
```

The first end needs dry ground. The deck may cross water. The ramp uses the socket width up to 3 m. Request a narrower `width` for a smaller landing. `startY` fixes the bank end and `maxGrade` limits the absolute rise per horizontal metre. Increase the run if the two heights require too steep a slope. Use `buildStructure('shoreRamp', [bankPoint, dockPoint], {startY, endY})` to fit two surveyed elevations directly.

When neither elevation is fixed, the ramp starts 35 mm above the highest bank sample. Its free end aims for a 450 mm rise, limited by the allowed grade and raised as needed to clear the far bank. A dry sill needs room under the first boards. Mesh obstacles are tested over each plank and its `headroom` (1.9 m by default). A conflict rejects the run so it cannot drift off its socket. Inspect `plan.footings` for pile contacts with the bed and `plan.profile.grade` for the signed slope.

## Cliffs and overhangs

```js
import { createTerrainMesh, buildStructure } from 'konstruktjs'

// A static Mesh, Group, InstancedMesh, LOD or BufferGeometry.
const rock = createTerrainMesh(cliffGroup)
const terrain = { heightAt: groundHeight, waterAt: riverHeight, meshes: [rock] }
const bridge = buildStructure('suspensionBridge', banks, {
  width: 1.55, headroom: 1.9, freeboard: 0.52
}, terrain)
const top = rock.heightAt(x, z)
const tunnelFloor = rock.heightAt(x, z, tunnelRoofY - 0.01)
const layers = rock.hitsAt(x, z)
```

The snapshot bakes world transforms once, including parent transforms and instances. A raw geometry supplies world coordinates directly. For an LOD the snapshot reads the current child. Keep this collider for the lifetime of the placement. You can refine or dispose of the visible cliff independently. When switching to a very different surface, check that each `plan.footings` position still has enough embedment to reach it. A changed landscape needs a new survey.

- `positions` and `indices` are read-only by convention. They are packed Float32 XYZ and Uint32 triangle indices. The snapshot owns no GPU resources.
- `hitsAt` returns the vertical intersections in ascending order, with `y`, outward `normal`, `triangle` index and `inside` for the interval immediately above the hit. `heightAt` selects the highest exposed upward hit under the optional ceiling and returns `null` on a miss.
- `intersects(points, { below, above })` tests an ordered convex XYZ polygon and a vertical clearance in metres on either side. `lift` returns the upward offset to the next clear position, including a small contact tolerance. Both distances default to zero. A projected footprint must have area in XZ.
- The volume test requires closed, outward-wound solids. Keep a separate open ground sheet in its own mesh. Open faces support height and direct intersection queries. Bake animated, skinned or batched terrain to static geometry first.

Both bridges and the boardwalk test their connected deck polygons against mesh obstacles, allowing 1.9 m of `headroom` by default. A route that already fits under an overhang keeps its height. An obstructed route can move upward as a unit. The solver repeats the check for stacked ledges. Read the extra offset from `plan.clearance?.lift`. The clearance envelope covers travel and under-deck framing. Check towers, cables, side rails and any wider approaches separately when space is tight. The planner follows the authored route and never cuts terrain or invents a detour.

### Tilted plots and spherical worlds

On a hillside in a flat game world, keep Y vertical and pass the slope to `heightAt`. On a planet, use a [local tangent frame](placement.md#keep-the-survey-local) for each plot. A Three.js group can hold that frame. With the plot already in the scene, use the same matrix to survey existing world meshes and shade the local waterline.

```js
plot.updateWorldMatrix(true, false, true)
const localToWorld = plot.matrixWorld.clone()
const worldToLocal = localToWorld.clone().invert()
const rock = createTerrainMesh(worldCliff, { localToWorld })
const site = { heightAt: localGroundHeight, waterAt: localRiverHeight, meshes: [rock] }
const span = buildStructure('archBridge', localBanks, { freeboard: 0.6 }, site)
plot.add(span.group)
const wet = createWetness(span.group, site.waterAt, { localToWorld })
const floors = createWalkSurface(site)
floors.add('crossing', span.plan)
const localFeet = worldFeet.clone().applyMatrix4(worldToLocal)
const hit = floors.sample(localFeet.x, localFeet.z, localFeet.y)
```

Both helpers copy the rigid transform. The rock vertices and the shader’s model transform enter plot space before conversion to single precision. Keep geometry and instance translations small within the plot. A water callback receives plot XZ and returns plot Y. A constant is a plane in that same frame. If the host rebases the world, reinstall the wet effect with the new plot matrix. The local collider remains valid while the cliff stays fixed relative to the plot.

## Game queries

```js
const floors = createWalkSurface(terrain, {
  stepHeight: 0.32, bodyHeight: 1.8, swimDepth: 1.05
})
floors.add('crossing', bridge.plan)
const hit = floors.sample(nextX, nextZ, player.feetY)
if (!hit.blocked) {
  player.mode = hit.mode
  player.groundY = hit.floorY
}
```

Register a plan in its own survey frame or pass the result of `describePlacement(plan, matrix)` or `batch.describe(index)` for a placed model. Use unique string IDs. `remove(id)` deletes one registration and `clear()` removes all of them. Keep one set for the active region of a large world.

On a [dressed-stone arch](stone-bridge.md), `plan.arch.soffit` supplies an independent ceiling beneath the path. A sample at the riverbed has more headroom at the crown than near a springing. A sample inside a solid abutment is blocked. The returned walking mesh includes only the upper surface.

With [host paving](stone-bridge.md#under-an-existing-road), `add` registers just the bridge clearance and returns empty vertex and index buffers. Add the road separately, in either order. The bridge and road can then be removed independently.

`replace(id, planOrPlacement)` swaps a registered floor and its overhead clearance together. It returns fresh triangle buffers like `add`. An unknown ID or invalid replacement leaves the current entry intact. For a transformed rig, pass the updated world matrix to `describe` first.

Omit the third coordinate for a top-down spawn. During movement pass the current foot elevation. This lets a character pass below a bridge without snapping to its deck. `stepHeight` limits upward reach. A height field steeper than that reach or a ceiling too low for the character sets `blocked`. For swimmers the occupied height rises with the water column. Respect `blocked` before moving.

| Result | Meaning |
| --- | --- |
| `source`, `role`, `id`, `partId` | Terrain, mesh or structure and the selected surface. Member IDs are available where a polygon has one physical owner. |
| `floorY`, `groundY`, `waterY` | Selected floor, underlying exposed ground and absolute water elevation. Dry areas have `waterY: null`. |
| `depth`, `mode` | Water depth **above the selected floor**. Dry feet give `walk`, shallow water gives `wade`, and the default swimming threshold is 1.05 m. |
| `headroom`, `blocked` | Clearance above the floor, or infinity under open sky. Overhead decks reserve the depth of their framing. |

The probe uses explicit deck, stair, landing, ramp, slab, balance beam, stepping stone, stump, coping, pool floor, ledge and sand surfaces. It spans small drainage joints between bridge boards and preserves open water between separate stepping stones. A ladder, table, planting bed or abstract clearance zone cannot become a walking floor. For an excavated pool, supply the cut ground and its water mask in the same frame.

This is a vertical point query. The host still controls lateral sweeps, body radius, gravity, jumping, fall distance, buoyancy and navigation. Use [member boxes](placement.md) for a broad phase or snapshot a static structure with `createTerrainMesh(model.group)` for a triangle collider. Keep walls, handrails and roofs out of the list of walkable floors.

## Radial courtyards

For `plaza` with `shape:'parterre'`, the two points locate the centre and orient the first path. `width` gives the diameter. Choose 3–8 `sectors` and set `pedestal:false` to keep the centre open. The planting beds are cut out of the paving. Read each `plan.plaza.beds[i].outline` to supply soil or planting in your scene.

```js
import { approachTo, buildStructure } from 'konstruktjs'

const slope = (x,z) => .04*x - .02*z
const court = buildStructure('plaza', [{x:-2,z:0},{x:2,z:0}], {
  shape:'parterre', width:5.4, sectors:6, pedestal:false
}, slope)
const socket = court.plan.connectors.find(c => c.id === 'radial-0')
const run = approachTo('paving', socket, 3.8)
const path = buildStructure(run.kind, run.points, run.options, slope)
```

Each spoke ends at a straight cut. The approach ends at that cut with the same width, centre elevation and transverse slope. A fitted `paving` run uses two points and accepts `startY`, `endY` and `crossSlope` in rise per metre. Leave one end free to survey it. A fitted run may be as narrow as 0.22 m. Ordinary terrain-following paving keeps its 0.45 m minimum. A fixed end buried in the terrain or a longitudinal grade above 0.5 raises a `RangeError`.

## Stone paths and rills

The [fieldstone path](https://maxliebscher.github.io/KonstruktJS/?kind=stonePath) fits a bedding course to each surveyed cross-section. Choose `'flags'` for individually cut stones, `'coursed'` for split slabs, `'cobbles'` for rounded stones or `'earth'` for the exposed bed. Set `walls` to `'left'`, `'right'`, `'both'` or `'none'`. The requested `width` is the route between the walls. Register the whole plan with the walk surface to query both the joints and the crowns.

The [stream](https://maxliebscher.github.io/KonstruktJS/?kind=stonePath&preset=rill) levels each cross-section between two banks. Height varies along the path. Depth is measured from the bedding, so individual stones can break through the water. Use an inclined route for a downhill stream. The ribbon follows the survey and does not simulate flow.

```js
import { buildStructure, createRillWater, createWalkSurface } from 'konstruktjs'

const heightAt = (x, z) => 1.4 - x * 0.06
const stream = buildStructure('stonePath', [
  { x: -3, z: 0 }, { x: 0, z: 0.65 }, { x: 3, z: 0 }
], { profile: 'rill', width: 1.2, waterDepth: 0.14 }, heightAt)

let sheet = createRillWater(stream.plan)
const walk = createWalkSurface({ heightAt, waterAt: (x, z) => sheet.waterAt(x, z) })
walk.add('stream', stream.plan)
const crossing = walk.sample(0, 0.65)
sheet = createRillWater(stream.plan, 0.21)
const highWater = walk.sample(0, 0.65)
```

Use the same `sheet.positions` (XYZ doubles) and `sheet.indices` (32-bit triangles) for the visible water. Cast positions to local floats for the renderer. Pass an upright placement from `describePlacement` after moving a stream. Zero depth returns empty buffers. Outside the banks, `waterAt` returns `null`.

## Wet materials

Apply any finishes first. Use `createWetness` from `konstruktjs` with Three.js WebGLRenderer. For WebGPURenderer, use the optional node material entry instead.

```js
import { createWetness } from 'konstruktjs/webgpu'

const wet = createWetness(model.group, 0, { band: 0.23, strength: 1 })
wet.update(0.35)
wet.dispose()
```

The effect darkens the surface and reduces roughness up to the waterline, then fades over `band` metres. Strength runs from 0 to 1. A fixed level updates uniforms. A callback is sampled over each transformed mesh’s XZ bounds at a target spacing of 10.5 cm, with finer spacing on narrow members. The limits are 512 samples per axis and 65,536 per mesh. Call `update()` after moving a mesh or changing a callback’s field. Subdivide very large regions if a narrow bank matters.

The effect clones standard and physical materials, shares their existing maps and restores the original material references on disposal. Keep the rig alive until you remove it. Material changes are visual, so a GLB export needs its own wetness treatment. The [river shader](https://github.com/maxliebscher/KonstruktJS/blob/main/demo/gorge-river.js) belongs to the WebGL demo. It uses an above-water camera, scene depth, approximate screen-space refraction and a clipped reflection. The package starts no render loop and supplies no water simulation.
