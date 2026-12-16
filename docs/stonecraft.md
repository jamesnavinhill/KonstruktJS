# Stonecraft

Pass one of these kinds to `buildStructure(kind, points, options, heightAt)`.
Use local XZ points and metres. The optional terrain callback returns Y.
These builders accept an unsigned `seed` (default 1) and `detail` (`'full'` or
`'low'`). Low detail keeps the construction layout. Small decorative parts can be omitted.

| Kind | Defaults | Assembly |
| --- | --- | --- |
| `dryStone` | `width: 0.56, height: 1.12, blockLength: 0.44, courseHeight: 0.17, batter: 0.18, coping: true` | Irregular beds, wedged packing stones and upright caps. Batter is the fraction of base width removed at the crown. |
| `polygonal` | `width: 0.42, height: 1.45, stoneSize: 0.48, gap: 0.012, coping: true` | Fitted elevation cells and slab caps. The joint opens at the face while the inner bearing surfaces meet. |
| `gabion` | `width: 0.55, height: 1, bay: 1.8, stoneSize: 0.18, meshSize: 0.10` | Six welded faces around each independently levelled basket. Wire pitch is limited to 80% of target stone size. |
| `boulders` | `width: 0.88, height: 0.58, spacing: 0.82, sizeVariation: 0.74, geology: 'granite'` | Individually seated rocks. Granite has broad lobes, limestone has intersecting cuts and sandstone has eroded beds. |
| `courtWall` | `width: 0.34, height: 1.55, bay: 2.2, plinthHeight: 0.38, capOverhang: 0.06, coping: true` | Lime plaster on both faces, stepped red sandstone plinths, projecting capstones and solid end piers. |

```js
import { buildStructure } from 'konstruktjs'

const wall = buildStructure('dryStone',
  [{ x: -3, z: 0 }, { x: 0, z: -0.8 }, { x: 3, z: 0 }],
  { height: 1.2, batter: 0.22, seed: 17 },
  (x, z) => 0.09 * x + 0.04 * z
)
scene.add(wall.group)
// When removing the assembly, call wall.dispose().
```

The two exposed stone walls store the fitted elevation contour of each stone
in `part.polygon`, with arc station `s` and elevation `y`. A wrapped member may
run past `plan.length` on a closed loop. Gabions expose `plan.baskets` with
terrain extrema, wire divisions and fill counts. Boulder records include
the surveyed ground range and the horizontal fit between their neighbours.

## Flat coping

For a low field edge without piers, choose `coping: 'flat'` on `dryStone`. Each
slab sits on a horizontal run. The next run steps up or down with the ground.
The default `true` keeps the irregular upright stones. Use `false` for a bare wall.

```js
import { buildStructure } from 'konstruktjs'

const edge = buildStructure('dryStone', [{ x: 0, z: 0 }, { x: 5, z: 0 }], {
  height: .66, width: .46, courseHeight: .24,
  coping: 'flat', capThickness: .11, capOverhang: .05
})
scene.add(edge.group)
const slabs = edge.plan.parts.filter(part => part.role === 'coping')
console.log(slabs.map(({ stationStart, stationEnd, topY }) => [stationStart, stationEnd, topY]))
```

On level ground at zero the slabs span 0.56 m across the wall, bear at 0.55 m
and finish at 0.66 m. `capOverhang` is measured from each side of the nominal
wall width before batter. Read `plan.crowns` for the crest segments and their
widths. The same stations and heights apply in both detail levels and the
crest transforms with a [placed copy](placement.md). Open
`/demo/fits.html?case=caps&survey=1` on the local server to compare coping styles.
Open the [five-metre wall in the studio](https://maxliebscher.github.io/KonstruktJS/?kind=dryStone&preset=slabs) to edit the dimensions.
Slab thickness ranges from 0.05 to 0.24 m and may reach 45% of the wall height.
Overhang ranges from zero to half the wall width, with a maximum of 0.16 m.

### Measured joints

The six-metre run below has 31 stones under five slabs by default.
Eight interior joints give it nine slabs without changing a single stone below.

```js
const wall = buildStructure('dryStone', [{ x: 0, z: 0 }, { x: 6, z: 0 }], {
  seed: 413, width: .435, height: .59, blockLength: .754, courseHeight: .24,
  coping: 'flat', capThickness: .11, capOverhang: .0605,
  capStations: [2/3, 4/3, 2, 8/3, 10/3, 4, 14/3, 16/3]
})
console.log(wall.plan.capStations, wall.plan.crowns.length) // eight joints, nine slabs
```

- Supply `capStations` in increasing metres along the surveyed centreline.
  Leave out the two ends. An empty array keeps only the joints at changes
  of bearing height. Leave more than 20 mm for the two bevels between cuts.
- Alternatively set `capLength: .67`. Each level stretch gets the nearest
  whole number of equally long slabs, at least one. The minimum target is
  0.03 m. Omit both options to keep the original spacing based on `blockLength`.
- Both options require `coping: 'flat'`. Each change of bearing height
  forces a joint. A surveyed joint within 0.001 mm of that step counts once.
  `plan.capStations` lists the resulting interior joints in metres.
  Each slab and its crown expose `stationStart` and `stationEnd`.
  A run across the seam of a closed path can end past `plan.length`.

On bends the slab follows the curve as one assembly part. Full and low detail
share the measured slab bounds. Use the crown endpoints for attachment.
If the inside edge folds over itself, reduce the overhang or widen the turn.
For flat-capped walls, `describePlacement` also encloses both detail levels of
each chipped stone in a single `colliderBounds` box. The visible geometry keeps
its own tighter `bounds`. On a complete ring a single box spans the interior.
Use shorter slabs or provide a separate walking boundary for that case.

For `courtWall`, the target height is measured from the higher side of each
panel, rounded to the coursing grid. `plan.sections[i].left` and `.right` each
report `groundY`, `groundMin`, `groundMax`, `exposedHeight`, `plinthTopY` and
`samples` along the actual plinth edge. Left of a path heading toward +X is −Z.
The cap bridges both faces. Free ends are tagged in `plan.piers[].end` as
`'start'` or `'end'`. Closed paths have no terminal pier. The generator samples
existing terrain and leaves earthwork and collisions to the host application.

Use `part.material` to find the corresponding mesh. `triangleStart` and
`triangleCount` refer to triangles in that batch. The gabion uses stone and
metal. The courtyard wall uses stone and plaster. Dense baskets are more expensive to generate
than walls. Increase `stoneSize` or split long runs if the mesh budget is reached.

For brick panels choose `field: 'brick'` instead of `'plaster'`. Set `capStyle: 'tile'` for individual clay tiles or `'stone'` for the default coping. With `coping: false` the field stays uncapped. The pilasters retain their own stone caps. Each brick face reports its own `brickCourses` and `brickHeight`.

## Terraces and openings

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/courtyard.html?site=terrace&amp;view=site"><img src="https://maxliebscher.github.io/KonstruktJS/docs/media/elbe-site.webp" width="49%" alt="Layout of the lower lane, gate, stair and upper colonnade"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/courtyard.html?site=terrace&amp;view=walk"><img src="https://maxliebscher.github.io/KonstruktJS/docs/media/elbe-walk.webp" width="49%" alt="A flight with two retaining walls, landing and railings"></a>
</p>

The [terrace example](../demo/elbe.js) starts at the stair. Its top connector sets the centre line for the rotunda. The deck elevation sets the upper grade and the coping on the wing walls. Open the [whole garden](https://maxliebscher.github.io/KonstruktJS/courtyard.html?site=terrace&view=site) to see how the parts meet.

[Walk through the gate](https://maxliebscher.github.io/KonstruktJS/courtyard.html?site=terrace&view=passage) or study the [scene assembly](../demo/elbe.js). The lower paving, stair, upper path and rotunda share an entrance axis. The host supplies ground on two levels and places plants separately.

### Vineyard walls

```js
import { buildStructure } from 'konstruktjs'

const retaining = buildStructure('vineyardWall', [
  { x: -5, z: 0 }, { x: 0, z: -.64 }, { x: 5, z: 0 }
], {
  height: 2.4, width: .64, finish: 'rubble',
  niches: 'single', buttresses: true, parapet: 'iron',
  railingHeight: 1.05, railBay: 2.4
}, (x, z) => .08 * x - .12 * z)
console.log(retaining.plan.sections, retaining.plan.crowns)
scene.add(retaining.group)
```

| Input | Meaning |
| --- | --- |
| `width`, `height` | Thickness 0.4–1.1 and nominal height 0.95–4.2. Defaults are 0.64 and 2.4. |
| `bay`, `courseHeight` | Target bay 1.8–5.5 and bed pitch 0.14–0.32. Defaults are 3.1 and 0.19. |
| `finish`, `side` | `'sandstone'` or darker `'rubble'`. The detailed face is `'right'` by default, toward +Z for a path going along +X. Use `'left'` to reverse it. |
| `buttresses`, `niches` | Tapered buttresses default to true. Use `'none'`, `'single'` (default) or `'each'` for blind arches. A niche has a recessed back and a sill. |
| `passage` | Set true for a through arch at the middle bay. It takes precedence over a niche in that bay. `openingWidth` 0.75–2.5, `openingHeight` 1.4–3 to the crown. Defaults are 1.4 and 2.15. Leave room for both jambs and a straight chord. |
| `parapet` | `'none'` by default. Choose `'iron'`, `'pipe'`, `'cross'`, `'lattice'`, `'turned'` or `'panel'`. Use `railingHeight` 0.68–1.5 and `railBay` 1.2–3.8, default 1 and 2.45. |

The higher face sets the local course level. Arches can raise a bay to fit the requested clear opening. `plan.crowns` gives consecutive level bearing chords with `from`, `to` and `width`. These chords set out the railing, including steps and curved returns. `plan.sections` records terrain on both sides. `plan.portal` describes a through opening and `plan.niches` contains only the recesses. Very long runs use coarser dressing to limit mesh size.

[Iron railing](https://maxliebscher.github.io/KonstruktJS/?kind=vineyardWall&preset=elbe) · [Timber lattice](https://maxliebscher.github.io/KonstruktJS/?kind=vineyardWall&preset=vines) · [Buttresses](https://maxliebscher.github.io/KonstruktJS/?kind=vineyardWall&preset=embankment)

### Gates, arches and ruins

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=vineyardWall&amp;preset=elbe"><img src="https://maxliebscher.github.io/KonstruktJS/docs/media/vineyardWall-preset-elbe.webp" width="32%" alt="Riverside iron rail above a stepped wall"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=arcade&amp;preset=window"><img src="https://maxliebscher.github.io/KonstruktJS/docs/media/arcade-preset-window.webp" width="32%" alt="Stone window with a raised sill"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=terraceStairs&amp;preset=quay"><img src="https://maxliebscher.github.io/KonstruktJS/docs/media/terraceStairs-preset-quay.webp" width="32%" alt="Quayside steps with continuous pipe handrails"></a>
</p>

`gardenPortal` fits an opening in a vineyard wall with defaults of 2.95 m wall height, 0.58 m wall thickness and a 1.55 m × 2.52 m opening. It starts with a turned balustrade and no buttresses. Set `gate` to `'single'`, `'double'` (default) or `'none'`. Choose `door: 'iron'`, `'oak'` or `'green'`. The fanlight stays fixed above the leaves. The gate rig limits `gateAngle` and `secondAngle` to ±90° to clear the stone reveals. Read `plan.gates[0].clearance` for the measured bottom gap. The static arch and gate share one placed opening. A through arch uses a level threshold 15 mm above the highest sampled point between its jambs. The opening stays clear beneath the threshold. Give the approach path its own paving or ground profile. [Moving gates](yardFence.md#moving-a-gate-in-a-game)

`arcade` repeats real openings. Use `shape: 'round'` or `'pointed'`, `condition: 'intact'` or `'ruin'`, and `finish: 'sandstone'` or `'rubble'`. The default bay is 2.85 m (1.55–4.6), wall height 3.25 m (1.65–4.8) and thickness 0.52 m (0.32–0.95). Allow at least 1.35 m of path. Raising `sill` from zero to at most 1.45 m makes window openings. Treat those as windows in navigation. The plan reports `arches[]` with jamb endpoints, centre, threshold, spring and crown. [Single ruin](https://maxliebscher.github.io/KonstruktJS/?kind=arcade&preset=window)

### Railings and stairs

- `balustrade` supports `style: 'turned'` and `'panel'`, `stone: 'limestone'`, `'sandstone'` or `'travertine'`, and optional `spheres`. Defaults are `height: 1.08`, `width: .34`, `bay: 2.45` and `spacing: .25`. Inspect the resolved count in `plan.balustrade.bays`.
- `terraceRail` uses `style: 'iron'`, `'pipe'`, `'cross'` or `'lattice'`. Choose height 0.55–1.65, bay 1.2–3.8 and spacing 0.09–0.38 for bars or laths. Read `plan.rail` for the supports and their spans. Close a boundary by repeating the first point.
- `terraceStairs` takes exactly two points, the bottom riser and upper exit, 2–8 m apart. Choose `width` 0.9–4.2, `rise` 0.5–3, `targetRiser` 0.12–0.22, `wings` 0 or 0.35–4 per side and `stone` of `'sandstone'` or `'limestone'`. Railings use `railing: 'iron'`, `'pipe'`, `'cross'` or `'none'`. Set `railingHeight` from 0.62 to 1.3. The first point stays downhill. The flight can grow to clear the ground and rejects a bank it cannot span.
- Inspect `plan.stair` for the actual rise, step count, going and landing length. Use `plan.surfaces` for walking, `plan.connectors` for approach paths and `plan.rails` for both parapets. The host owns the backfill.

### Rotunda

Use a centre point and a second point toward the entrance. The handle sets direction. Set `radius` independently from 1.65 to 4.5 m, measured to the column axes. Choose `columns` of 6, 8 or 10, `steps` of 1, 2 or 3, `height` of 2–3.8 m to the cornice, `stone` of `'limestone'` or `'sandstone'` and `roof` of `'verdigris'`, `'slate'` or `'none'`. The open version retains the cornice.

The highest surveyed ground point sets the base datum. Steps rise by 0.165 m with a 0.345 m tread. `stepHeights` and `rotunda.stepRadii` run from the outermost step to the deck. A downhill approach can expose extra foundation. Grade the approach to the first step in your scene. [Placement example](placement.md#repeat-a-rotunda)
