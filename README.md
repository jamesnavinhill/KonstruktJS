<h1 align="center">KonstruktJS</h1>
<p align="center">Procedural garden structures for <strong>Three.js</strong> · WebGL 2 &amp; WebGPU</p>

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/"><img src="docs/media/open-lab.svg" width="328" alt="Launch live demo"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=archBridge"><img src="docs/media/structure-loop.gif" width="100%" alt="A garden bridge taking shape, a pergola, woven branches, a stone arch, a double gate and a rolling pool cover"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?catalog">Structure library</a> ·
  <a href="https://maxliebscher.github.io/KonstruktJS/demo/fits.html">Field studies</a> ·
  <a href="https://maxliebscher.github.io/KonstruktJS/gorge.html">Sandstone Gorge</a> ·
  <a href="https://maxliebscher.github.io/KonstruktJS/garden.html">Walk the garden</a> ·
  <a href="https://maxliebscher.github.io/KonstruktJS/courtyard.html?site=terrace&amp;view=passage">Elbe terrace</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/API.md">API guide</a> ·
  <a href="docs/placement.md">Game integration</a> ·
  <a href="https://maxliebscher.github.io/KonstruktJS/example.html">Minimal scene</a> ·
  <a href="LICENSE">MIT license</a>
</p>

Draw a fence across a slope. The posts stay upright, the rails follow the grade and each gate swings on its own hinges. Raise one play tower and use its new deck position to fit a bridge, a ladder and a slide.

KonstruktJS turns a path, dimensions and terrain samples into a Three.js group and a plan of named parts. A [bench](https://maxliebscher.github.io/KonstruktJS/?kind=bench) takes two points. A [willow fence](https://maxliebscher.github.io/KonstruktJS/?kind=livingWillow) can follow an entire garden boundary. The same geometry runs in a browser, a worker or Node.js.

## Moving parts and connected paths · 0.12

**0.12.1** keeps moving parts and their shadows live in engines that cache static geometry. All five animation rigs now opt out of the finished model’s [static cache hints](docs/API.md#rendering).

Open one sluice gate while the other holds its level. Swing two seats in opposite directions, or open a greenhouse door and tilt the roof vent. [`createMotionRig`](docs/placement.md#moving-parts) moves the original parts and reports the new clearances without rebuilding the model.

<table>
  <tr>
    <td width="33%"><a href="https://maxliebscher.github.io/KonstruktJS/?kind=greenhouse&amp;preset=airy"><img src="docs/media/greenhouse-preset-airy.webp" alt="A hinged glass door and an open pane in a pitched roof"><br>Greenhouse door and vent</a></td>
    <td width="33%"><a href="https://maxliebscher.github.io/KonstruktJS/?kind=vault&amp;preset=split"><img src="docs/media/vault-preset-split.webp" alt="Two wooden shutters at different heights below a masonry bridge"><br>Twin sluice</a></td>
    <td width="33%"><a href="https://maxliebscher.github.io/KonstruktJS/?kind=basin&amp;preset=trough"><img src="docs/media/basin-preset-trough.webp" alt="An end tap, timber coping and a recessed drain in a dry trough"><br>Stone trough</a></td>
  </tr>
  <tr>
    <td width="33%"><a href="https://maxliebscher.github.io/KonstruktJS/?kind=road&amp;preset=walk"><img src="docs/media/road-preset-walk.webp" alt="A running bond sidewalk beside a sloped kerb and street inlet"><br>Paved sidewalk</a></td>
    <td width="33%"><a href="https://maxliebscher.github.io/KonstruktJS/?kind=roadJunction&amp;preset=diagonal"><img src="docs/media/roadJunction-preset-diagonal.webp" alt="Two side arms meet a crowned street at 65 degrees"><br>Skew crossroads</a></td>
    <td width="33%"><a href="https://maxliebscher.github.io/KonstruktJS/?kind=plaza&amp;preset=parterre"><img src="docs/media/plaza-preset-parterre.webp" alt="Four paths between planting beds in a circular paved court"><br>Radial courtyard</a></td>
  </tr>
</table>

Select **[Try swings](https://maxliebscher.github.io/KonstruktJS/?kind=playFrame)** in the studio, then open the code panel to copy the controls. Your game supplies the clock. [Update the floor probe](docs/terrain.md#vaults-and-sluices) to check whether a small boat clears a raised shutter.

Extend [both side roads](docs/terrain.md#crossroads) on a slope, follow a dropped kerb with [pavers or slabs](docs/terrain.md#sidewalks), or join [radial paths](docs/terrain.md#radial-courtyards) to a paved court. All **94 generators** support reversible assembly.

<details>
<summary>Earlier releases · 0.5–0.11</summary>

## Garden structures and site works · 0.11

**15 new generators bring the library to 94.** Lay out a path, connect a crossing and walk through it. Each design comes with editable inputs, measured parts and a reversible assembly sequence.

<table>
  <tr>
    <td width="33%"><a href="https://maxliebscher.github.io/KonstruktJS/?kind=timberBridge"><img src="docs/media/timberBridge.webp" alt="Roofed timber footbridge over a brook"><br>Covered bridge</a></td>
    <td width="33%"><a href="https://maxliebscher.github.io/KonstruktJS/?kind=gazebo"><img src="docs/media/gazebo.webp" alt="A timber gazebo with masonry steps and slate roof"><br>Garden gazebo</a></td>
    <td width="33%"><a href="https://maxliebscher.github.io/KonstruktJS/?kind=greenhouse"><img src="docs/media/greenhouse.webp" alt="A pitched glass roof on a framed greenhouse"><br>Greenhouse</a></td>
  </tr>
</table>

- **Roads.** Keep a [6% grade](https://maxliebscher.github.io/KonstruktJS/?kind=roadJunction&preset=grade) through a T-junction or angle the [side road at 65°](https://maxliebscher.github.io/KonstruktJS/?kind=roadJunction&preset=skew). Connect a [roundabout](https://maxliebscher.github.io/KonstruktJS/?kind=roundabout), drop a [kerb beside a street inlet](https://maxliebscher.github.io/KonstruktJS/?kind=road&preset=crossing) and lay a [gravel drain](https://maxliebscher.github.io/KonstruktJS/?kind=drain&preset=gravel) along a [twin-track drive](https://maxliebscher.github.io/KonstruktJS/?kind=driveway).
- **Water.** Query the [channel and deck](docs/terrain.md#vaults-and-sluices) separately at a [twin sluice](https://maxliebscher.github.io/KonstruktJS/?kind=vault&preset=lift). Follow a [lined stream](https://maxliebscher.github.io/KonstruktJS/?kind=stonePath&preset=rill) or change the [fill level](docs/terrain.md#stone-basins) of a [wall fountain](https://maxliebscher.github.io/KonstruktJS/?kind=basin&preset=wall).
- **Stonework.** Set a [passage off centre](https://maxliebscher.github.io/KonstruktJS/?kind=gardenPortal&preset=side), add a [tiled canopy](https://maxliebscher.github.io/KonstruktJS/?kind=gardenPortal&preset=clay) or put [timber pickets on a wall](https://maxliebscher.github.io/KonstruktJS/?kind=vineyardWall&preset=pickets). Try a [three-cell bed](https://maxliebscher.github.io/KonstruktJS/?kind=bondedWall&preset=triple), [ornamental court](https://maxliebscher.github.io/KonstruktJS/?kind=plaza&preset=rosette) or [stone labyrinth](https://maxliebscher.github.io/KonstruktJS/?kind=labyrinth).
- **Terraces.** Aim [fan steps](https://maxliebscher.github.io/KonstruktJS/?kind=radialSteps) at a garden entrance, arrange [concentric tiers](https://maxliebscher.github.io/KonstruktJS/?kind=radialSteps&preset=arena) around a level floor or flank a [courtyard with two flights](https://maxliebscher.github.io/KonstruktJS/?kind=terraceStairs&preset=twin).
- **Frames and roofs.** Hang [fabric between rafters](https://maxliebscher.github.io/KonstruktJS/?kind=pergola&preset=cloth), set beams on [stone piers](https://maxliebscher.github.io/KonstruktJS/?kind=pergola&preset=piers), swing a [pergola gate](https://maxliebscher.github.io/KonstruktJS/?kind=arborGate) or turn a [cycle shelter](https://maxliebscher.github.io/KonstruktJS/?kind=shelter) into a [market hall](https://maxliebscher.github.io/KonstruktJS/?kind=shelter&preset=market).
- **Garden and play.** Connect a [timber rose arch](https://maxliebscher.github.io/KonstruktJS/?kind=roseArch&preset=timber) to a [trellis planter](https://maxliebscher.github.io/KonstruktJS/?kind=planter&preset=diamond), shade a [round sandpit](https://maxliebscher.github.io/KonstruktJS/?kind=sandbox&preset=round) or choose a [swing](https://maxliebscher.github.io/KonstruktJS/?kind=playFrame), [net crossing](https://maxliebscher.github.io/KonstruktJS/?kind=playFrame&preset=net) or [climbing arch](https://maxliebscher.github.io/KonstruktJS/?kind=playFrame&preset=arch).

## Water and site works · 0.10

- Meet a [3.4 m street with a 1.8 m gravel path](https://maxliebscher.github.io/KonstruktJS/?kind=roadJunction). The kerbs turn into the side path and the [three sockets](docs/terrain.md#t-junctions) carry their own width, height, tangent and crossfall.
- Lay a [cast grate](https://maxliebscher.github.io/KonstruktJS/?kind=drain), [slot drain](https://maxliebscher.github.io/KonstruktJS/?kind=drain&preset=slot) or [open channel](https://maxliebscher.github.io/KonstruktJS/?kind=drain&preset=open). [Follow a surveyed road edge](docs/terrain.md#channel-drains) and direct the fall to either outlet.
- Carry a road over a [creek](https://maxliebscher.github.io/KonstruktJS/?kind=culvert) or a [skew crossing](https://maxliebscher.github.io/KonstruktJS/?kind=culvert&preset=skew). [Measure clearance](docs/terrain.md#box-culverts) along the channel floor, including when another model supplies the road.
- Retain the bank with a [timber revetment](https://maxliebscher.github.io/KonstruktJS/?kind=revetment). Set a fixed [quay edge](https://maxliebscher.github.io/KonstruktJS/?kind=revetment&preset=quay) or [follow the water level](docs/terrain.md#timber-revetments) with round or square piles.
- On a [spherical world](docs/placement.md#spherical-worlds), use the same local metre grid for terrain, water, structures and collision checks.

## Level integration · 0.9

- Fit a [shore ramp](https://maxliebscher.github.io/KonstruktJS/?kind=shoreRamp) to either end of a pier. [Walk from dry ground onto the boards](docs/terrain.md#from-bank-to-boardwalk) using the same joint heights as the model.
- Draw a [kerbed street](https://maxliebscher.github.io/KonstruktJS/?kind=road), a [country lane](https://maxliebscher.github.io/KonstruktJS/?kind=road&preset=country) or a [gravel path](https://maxliebscher.github.io/KonstruktJS/?kind=road&preset=path). Lay an [80 mm wearing course](docs/stone-bridge.md#generate-the-road) over a measured arch and connect both banks.
- [Check the space beneath a road](docs/stone-bridge.md#moving-above-and-below-the-road) even when your own level supplies the paving. A swimmer can pass under the crown while traffic crosses overhead.
- Update collision boxes and the clear opening when a [gate moves](docs/yardFence.md#moving-a-gate-in-a-game). The same query works on a wicket, estate gate, garden portal or measured post-and-rail gate.
- [Snap a route](docs/placement.md#snap-to-a-survey) to a socket, wall end, segment or crossing. A road over a lower towpath stays on its own level.

## Measured joints and moving parts · 0.8

- Fit a [masonry arch beneath an existing road](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=canal&setting=Road&survey=1). Keep a surveyed width up to 6 m, set each spring height and leave the paving to your scene. [Bridge API](docs/stone-bridge.md#under-an-existing-road)
- Switch [from five capstones to nine](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=caps&setting=Nine+slabs&survey=1) and keep all 31 stones underneath. Give the wall exact joint positions or a target slab length. [Flat coping](docs/stonecraft.md#measured-joints)
- [Open the wicket and carriage gate](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=gates&setting=Boards). Mount your own boards on the leaf and check the remaining passage as it turns. [Gate API](docs/measured.md#moving-the-leaf)
- [Fill and drain a rain barrel](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=rain). Attach streams at the open fittings and move the water surface without rebuilding the barrel. [Water API](docs/workshop.md#rainwater)

## Measured layouts · 0.7

Open the **[field studies](https://maxliebscher.github.io/KonstruktJS/demo/fits.html)** and press **Survey** to see the measurements. Scrub the assembly timeline or switch between **Full** and **Low** to check how the parts meet.

- Look [under the stone arch](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=canal&view=close), then [edit the bridge](https://maxliebscher.github.io/KonstruktJS/?kind=archBridge&preset=canal) in the studio.
- Inspect [a portal and a right-angle return](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=terrace&survey=1), follow [a 12.5% grade](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=verge&survey=1) or compare [flat slabs with upright fieldstones](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=caps&survey=1).
- Fit [a gate between stone piers](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=gates&setting=Boards), [move a wire anchor](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=wires&survey=1) or place [a vine arbor on existing sockets](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=vines&setting=Narrow+sockets&survey=1) just 1.16 m apart.

[Scene recipes](https://github.com/maxliebscher/KonstruktJS/blob/main/demo/fit-cases.js) · [Measured bays and wire runs](docs/measured.md) · [Wall joints](docs/masonry-joints.md) · [Stone bridge](docs/stone-bridge.md) · [Flat coping](docs/stonecraft.md#flat-coping) · [Vine supports](docs/vines.md)

## Assembly animation · 0.6

[Open the flooded gorge](https://maxliebscher.github.io/KonstruktJS/gorge.html?level=1.71) and press **Refit pier**. The old deck comes apart. Longer piles go in, boards follow the bend and the pavilion closes with a copper ridge. Press **Rebuild pier** to see it again.

All 94 generators support **Assemble** in the [studio](https://maxliebscher.github.io/KonstruktJS/?kind=boardwalk). Pause, drag the timeline in either direction and open **Code** to copy that pose into your project. [`createAssemblyRig`](docs/API.md#assembly-animation) runs on your clock. The moving parts stay in their material batches.

## Terrain & water · 0.5

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/gorge.html"><img src="docs/media/gorge.webp" width="100%" alt="A suspension bridge between sandstone cliffs above a curved timber pier and a copper-roofed river pavilion"></a>
</p>

[Walk the high crossing](https://maxliebscher.github.io/KonstruktJS/gorge.html?view=bridge) or [enter the river](https://maxliebscher.github.io/KonstruktJS/gorge.html?view=river). The same floor query lets you walk across the bridge, wade at the water’s edge and swim below the span.

[Start under the bridge](https://maxliebscher.github.io/KonstruktJS/gorge.html?view=bridge&layer=under&survey) and choose **On the bridge** to compare both floors at exactly the same map coordinates. **Survey** shows the walkable triangles, fixed rock surfaces and pile contacts.

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/gorge.html?view=gorge&amp;level=1.71"><img src="docs/media/gorge-flood.webp" width="49%" alt="A flood submerges the original deck and reaches through the cross rails"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/gorge.html?view=gorge&amp;level=1.71&amp;design=1.71"><img src="docs/media/gorge-refit.webp" width="49%" alt="The replacement pier and pavilion stand above the same flood level on longer piles"></a>
</p>

At [high water](https://maxliebscher.github.io/KonstruktJS/gorge.html?view=gorge&amp;level=1.71) the original deck lies 1.08 m below the surface. The 451 parts of the replacement pier and pavilion bring the deck 63 cm above the water. Lower the river again to see the new piles reach the bed.

[Terrain and game integration](docs/terrain.md) · [Scene recipe](demo/gorge-site.js) · [Procedural Rock & Cliff Lab](https://github.com/maxliebscher/threejs-procedural-rocks-cliffs)

</details>

## In the workshop

**94 generators · [All designs](#structure-library) · [Assembly studies](https://maxliebscher.github.io/KonstruktJS/?kind=pergola) · [Pool and cover](https://maxliebscher.github.io/KonstruktJS/?kind=pool)**

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=pergola"><img src="docs/media/pergola.webp" width="32%" alt="Timber pergola with a climbing rose"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=archBridge"><img src="docs/media/archBridge.webp" width="32%" alt="Arched footbridge with two timber rails"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=pavilion"><img src="docs/media/pavilion.webp" width="32%" alt="Raised pavilion with a hipped roof"></a>
</p>

Drag or swipe the thumbnail strip in the [studio](https://maxliebscher.github.io/KonstruktJS/) and pick a design. Press **←** or **→** to step through the 94 models, or **/** to search. Use the arrows beside the variant name to compare builds. **Assemble** shows how the parts fit together.

Open **Customize** for dimensions and materials, or **Edit path** to draw a route. **Code** gives you the JavaScript and a link to your settings. **Export GLB** saves the finished structure. The display garden stays in the studio.

## Quick start

Install from GitHub with Three.js. To pin a revision, replace `main` in the URL with a commit SHA.

```sh
npm install three@0.185.1 https://github.com/maxliebscher/KonstruktJS/archive/main.tar.gz
```

Add a pergola to a lit scene. Distances are in metres, with Y pointing up. The last argument samples the ground at each support.

```js
import { buildStructure, createFinishes } from 'konstruktjs'

const path = [{ x: -3.9, z: 0 }, { x: 0, z: -0.75 }, { x: 3.9, z: 0 }]
const model = buildStructure('pergola', path, {
  width: 2.2, height: 2.5, bay: 2.6, trellis: 'left'
}, (x, z) => 0.035 * x + 0.02 * z)

const finishes = createFinishes()
finishes.apply(model.group)
scene.add(model.group)

const posts = model.plan.parts.filter(part => part.role === 'post')
console.log(posts.length, model.stats)

// When removing this structure
// model.dispose()
// After the last structure sharing the maps
// finishes.dispose()
```

Three.js is a peer dependency. The host owns the scene, camera, lighting and render loop. The [API guide](docs/API.md) covers dimensions, terrain callbacks, closed paths, controlled openings and disposal. The [minimal example](demo/minimal.js) runs with [WebGL 2](https://maxliebscher.github.io/KonstruktJS/example.html) or [WebGPU](https://maxliebscher.github.io/KonstruktJS/example.html?backend=gpu) and displays the active backend. The studio, gardens and gorge use WebGL 2.

## From the lane to the lookout

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/courtyard.html?site=terrace&amp;view=passage"><img src="docs/media/elbe-passage.webp" width="100%" alt="An open iron gate frames a flight of sandstone steps and a copper-roofed garden rotunda"></a>
</p>

Open the [Elbe terrace](https://maxliebscher.github.io/KonstruktJS/courtyard.html?site=terrace&view=passage) and press **Walk**. The iron leaves turn below a fixed fanlight. The path climbs the measured treads and reaches a clear bay between two columns. Choose a view and use **Edit** to open that structure in the studio.

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/courtyard.html?site=terrace&amp;view=lane"><img src="docs/media/elbe-lane.webp" width="49%" alt="Stone wall, climbing roses and a double gate seen from the lane"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/courtyard.html?site=terrace&amp;view=temple"><img src="docs/media/elbe-temple.webp" width="49%" alt="Open circular stone colonnade seen from the upper landing"></a>
</p>

The walls and railings take their proportions from garden boundaries along the Elbe in Dresden. The layout is original. See the [complete assembly](demo/elbe.js), [wall and stair options](docs/stonecraft.md#terraces-and-openings) and [instanced rotundas](docs/placement.md#repeat-a-rotunda).

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=gardenPortal&amp;preset=loschwitz"><img src="docs/media/gardenPortal-preset-loschwitz.webp" width="32%" alt="Green door and iron rail on a sloping sandstone boundary"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=vineyardWall&amp;preset=vines"><img src="docs/media/vineyardWall-preset-vines.webp" width="32%" alt="Paired diagonal timber laths on a stepped vineyard wall"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=balustrade&amp;preset=parade"><img src="docs/media/balustrade-preset-parade.webp" width="32%" alt="Recessed panels between capped piers"></a>
</p>

A single wall path sets out the masonry and its railing. Deck stones carry the posts. When the wall steps, the rail starts a new bay. Try the [river railing](https://maxliebscher.github.io/KonstruktJS/?kind=vineyardWall&preset=elbe), [villa entrance](https://maxliebscher.github.io/KonstruktJS/?kind=gardenPortal) or [vineyard fence](https://maxliebscher.github.io/KonstruktJS/?kind=vineyardWall&preset=vines).

```js
import { buildStructure, createGateRig } from 'konstruktjs'

const portal = buildStructure('gardenPortal', [
  { x: -4, z: 0 }, { x: 4, z: 0 }
], {
  gate: 'double', door: 'iron', openingWidth: 1.8,
  openingHeight: 2.5, parapet: 'turned', finish: 'rubble'
}, x => x * 0.045)

const rig = createGateRig(portal)
scene.add(rig.group)
rig.setAngles(90, 65)
console.log(rig.clearWidth, portal.plan.crowns)

// On removal, detach the rig and release it before the source.
scene.remove(rig.group)
rig.dispose()
portal.dispose()
```

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=arcade&amp;preset=ruin"><img src="docs/media/arcade-preset-ruin.webp" width="32%" alt="A pair of pointed arches beneath a broken crest"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=courtWall&amp;preset=brick"><img src="docs/media/courtWall-preset-brick.webp" width="32%" alt="Brick infill and clay coping on a stone plinth"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=yardFence&amp;preset=round-pen"><img src="docs/media/yardFence-preset-round-pen.webp" width="32%" alt="Closed paddock with one braced gate"></a>
</p>

Switch **Preset** to try [a single pierced ruin](https://maxliebscher.github.io/KonstruktJS/?kind=arcade&preset=window), [a brick orchard gate](https://maxliebscher.github.io/KonstruktJS/?kind=estateFence&preset=orchard) or [a round pen](https://maxliebscher.github.io/KonstruktJS/?kind=yardFence&preset=round-pen). Each is an editable recipe.

## From cuttings to a living fence

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=deadHedge"><img src="docs/media/deadHedge.webp" width="49%" alt="Densely packed brushwood between paired wooden stakes"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=deadHedge&amp;recipe=%7B%22points%22%3A%5B%7B%22x%22%3A-3%2C%22z%22%3A0.3%7D%2C%7B%22x%22%3A0%2C%22z%22%3A-0.23%7D%2C%7B%22x%22%3A3%2C%22z%22%3A0.3%7D%5D%2C%22options%22%3A%7B%22style%22%3A%22prunings%22%7D%7D"><img src="docs/media/prunings.webp" width="49%" alt="An open pile of larger prunings held by steel rods"></a>
</p>

Select **Brush** for a dense dead hedge between peeled stakes or **Prunings** for thicker branches and steel rods. The branches settle on the ground and on earlier stems. The same seed reproduces the pile.

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=wattle"><img src="docs/media/wattle.webp" width="32%" alt="Interwoven willow rods"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=hurdle"><img src="docs/media/hurdle.webp" width="32%" alt="Woven hazel panels"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=livingWillow"><img src="docs/media/livingWillow.webp" width="32%" alt="Crossed, rooted willow shoots"></a>
</p>

[Wattle](https://maxliebscher.github.io/KonstruktJS/?kind=wattle) alternates around each upright. [Hurdles](https://maxliebscher.github.io/KonstruktJS/?kind=hurdle) form individual framed panels. [Living willow](https://maxliebscher.github.io/KonstruktJS/?kind=livingWillow) returns the climbing paths so your own plant system can follow the rods. [Wildwood settings and WeedsJS example](docs/wildwood.md)

## A bridge between two decks

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/garden.html?spot=play"><img src="docs/media/play.webp" width="100%" alt="A timber lookout, climbing net, suspension bridge, second deck and slide"></a>
</p>

A connector records position, outward direction and available width. With two facing towers, the connection is a small, editable recipe.

```js
import { buildStructure, spanBetween } from 'konstruktjs'

const tower = (x, height) => buildStructure('playTower',
  [{ x: x - 1, z: 0 }, { x: x + 1, z: 0 }],
  { width: 2, height, roof: 'none' }
)
const left = tower(-3, 1.24)
const right = tower(3, 1.48)
const [, from] = left.plan.connectors
const [to] = right.plan.connectors
const span = spanBetween('suspensionBridge', from, to, { sag: .26 })
const bridge = buildStructure(span.kind, span.points, span.options)
scene.add(left.group, bridge.group, right.group)
```

[Walk around the play yard](https://maxliebscher.github.io/KonstruktJS/garden.html?spot=play) · [Complete assembly](demo/playground.js) · [Bridge settings](docs/crossings.md) · [Play and garden fittings](docs/workshop.md)

## The slope belongs to the design

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=yardFence"><img src="docs/media/yardFence.webp" width="49%" alt="Double gate on sloping terrain"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=courtWall"><img src="docs/media/courtWall.webp" width="49%" alt="Stepped plaster panels between sandstone piers"></a>
</p>

Open each leaf of the [yard gate](https://maxliebscher.github.io/KonstruktJS/?kind=yardFence) and inspect the clearance. The [courtyard wall](https://maxliebscher.github.io/KonstruktJS/?kind=courtWall) surveys both faces separately. Its sandstone base can step at different levels on the two sides. A [vine arbor](https://maxliebscher.github.io/KonstruktJS/?kind=vineArbor) exposes the clear passage, fasteners and wire paths to the host application.

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=dryStone"><img src="docs/media/dryStone.webp" width="32%" alt="Battered dry stone wall"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=polygonal"><img src="docs/media/polygonal.webp" width="32%" alt="Fitted polygonal stonework"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=gabion"><img src="docs/media/gabion.webp" width="32%" alt="A wire cage filled with individual rocks"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/garden.html?spot=gate"><img src="docs/media/gate.webp" width="49%" alt="Closed double picket gate at the garden entrance"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/garden.html?spot=gate"><img src="docs/media/gateOpen.webp" width="49%" alt="Both leaves open to reveal a rose arch and the bridge"></a>
</p>

For a moving gate, `createGateRig` separates the leaves once. The host can set both angles and read the resulting gap without rebuilding the fence.

[Try the hinged gate](https://maxliebscher.github.io/KonstruktJS/garden.html?spot=gate) · [Hillside gates](docs/yardFence.md) · [Stonecraft](docs/stonecraft.md) · [Vineyard supports](docs/vines.md)

## Below the waterline

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=pool"><img src="docs/media/pool.webp" width="49%" alt="Mosaic pool with a full-width flight and a partly open cover"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=pool&amp;view=top"><img src="docs/media/pool-top.webp" width="49%" alt="Plan view of the waterline and shallow steps"></a>
</p>

A [swimming pool](https://maxliebscher.github.io/KonstruktJS/?kind=pool) starts at the shallow wall. Pick full-width stairs, a submerged ledge, a corner flight or an uninterrupted floor. The plan records the exposed faces and integrates the water volume above them. Click **Try cover** to watch the slats leave the drum. Switch off planting with the leaf button to see the dry shell.

```js
import { buildStructure, createCoverRig } from 'konstruktjs'

const pool = buildStructure('pool', [{ x: -4, z: 0 }, { x: 4, z: 0 }], {
  entry: 'corner', floor: 'slope', depth: 1.65, cover: 'slatted'
})
const rig = createCoverRig(pool)
scene.add(rig.group)
rig.setProgress(0.6)
console.log(pool.plan.pool.volume, rig.radius, rig.tip)

// On removal, call rig.dispose() before pool.dispose()
```

Water belongs to the host. The studio traces refracted rays against the planned steps and graded floor. [Pool geometry and roller](docs/pool.md) · [Water preview](demo/pool-water.js) · [Rounded coping for an existing opening](https://maxliebscher.github.io/KonstruktJS/?kind=poolCoping)

## A garden at walking height

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/garden.html?spot=brook"><img src="docs/media/brook.webp" width="100%" alt="A timber bridge over a stream, with a robin on the rail and a rose-covered pergola on the far bank"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/garden.html?spot=roses"><img src="docs/media/roses.webp" width="49%" alt="Climbing roses on the walk approaching the bridge"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/garden.html?spot=kitchen"><img src="docs/media/kitchen.webp" width="49%" alt="Tomatoes, cabbages and sunflowers in the kitchen garden"></a>
</p>

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/garden.html?spot=robin"><img src="docs/media/robin.webp" width="49%" alt="A European robin perches on the end cap of a bridge post"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/garden.html?spot=butterfly"><img src="docs/media/butterfly.webp" width="49%" alt="A peacock butterfly settles on an oxeye daisy"></a>
</p>

In the [brook garden](https://maxliebscher.github.io/KonstruktJS/garden.html?spot=brook), walk with **WASD** or the arrow keys, drag to look around and press **Play** for moving water and wildlife. At the garden gate press **E** or tap **Open gate**. On a phone, use the thumb control. The robin sits on a generated post cap. A butterfly lands on a flower vertex. [WeedsJS](https://github.com/maxliebscher/WeedsJS) supplies the plants and [animaJS](https://github.com/maxliebscher/animaJS) supplies the visitors. Both stay in the demo.

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/garden.html?spot=brush"><img src="docs/media/brush.webp" width="49%" alt="Brushwood held between uprights beside a footpath"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/courtyard.html?view=joint"><img src="docs/media/joint.webp" width="49%" alt="Bearing surfaces under the pergola roof"></a>
</p>

The separate [rose walk](https://maxliebscher.github.io/KonstruktJS/courtyard.html) has orbit controls for studying the roof joints, freestanding lattice and masonry arch. [Garden layout](demo/site.js) · [Plant placement](demo/planting.js) · [Rose walk source](demo/courtyard.js)

## Structure library

Each link opens an editable example. Use the leaf button to hide the garden, **Edit path** to move an endpoint and **Code** to share a recipe.

| Family | Designs |
| --- | --- |
| Roads | [Road](https://maxliebscher.github.io/KonstruktJS/?kind=road) · [Road junction](https://maxliebscher.github.io/KonstruktJS/?kind=roadJunction) · [Roundabout](https://maxliebscher.github.io/KonstruktJS/?kind=roundabout) · [Twin-track driveway](https://maxliebscher.github.io/KonstruktJS/?kind=driveway) · [Channel drain](https://maxliebscher.github.io/KonstruktJS/?kind=drain) |
| Paths and plazas | [Stone path](https://maxliebscher.github.io/KonstruktJS/?kind=stonePath) · [Plaza](https://maxliebscher.github.io/KonstruktJS/?kind=plaza) · [Labyrinth](https://maxliebscher.github.io/KonstruktJS/?kind=labyrinth) · [Fan steps and tiers](https://maxliebscher.github.io/KonstruktJS/?kind=radialSteps) |
| Frames and roofs | [Garden gazebo](https://maxliebscher.github.io/KonstruktJS/?kind=gazebo) · [Greenhouse](https://maxliebscher.github.io/KonstruktJS/?kind=greenhouse) · [Shelter](https://maxliebscher.github.io/KonstruktJS/?kind=shelter) · [Pergola gate](https://maxliebscher.github.io/KonstruktJS/?kind=arborGate) |
| Vaults and spans | [Covered timber bridge](https://maxliebscher.github.io/KonstruktJS/?kind=timberBridge) · [Barrel vault](https://maxliebscher.github.io/KonstruktJS/?kind=vault) · [Twin sluice](https://maxliebscher.github.io/KonstruktJS/?kind=vault&preset=lift) |
| Water crossings | [Box culvert](https://maxliebscher.github.io/KonstruktJS/?kind=culvert) · [Shore ramp](https://maxliebscher.github.io/KonstruktJS/?kind=shoreRamp) · [Timber revetment](https://maxliebscher.github.io/KonstruktJS/?kind=revetment) |
| Timber | [Pergola](https://maxliebscher.github.io/KonstruktJS/?kind=pergola) · [Boardwalk](https://maxliebscher.github.io/KonstruktJS/?kind=boardwalk) · [Timber stairs](https://maxliebscher.github.io/KonstruktJS/?kind=stairs) · [Trellis](https://maxliebscher.github.io/KonstruktJS/?kind=trellis) |
| Crossings | [Arch bridge](https://maxliebscher.github.io/KonstruktJS/?kind=archBridge) · [Suspension bridge](https://maxliebscher.github.io/KonstruktJS/?kind=suspensionBridge) · [Stepping logs](https://maxliebscher.github.io/KonstruktJS/?kind=steppingLogs) · [Rope railing](https://maxliebscher.github.io/KonstruktJS/?kind=ropeRail) |
| Wildwood | [Dead hedge](https://maxliebscher.github.io/KonstruktJS/?kind=deadHedge) · [Wattle fence](https://maxliebscher.github.io/KonstruktJS/?kind=wattle) · [Hazel hurdle](https://maxliebscher.github.io/KonstruktJS/?kind=hurdle) · [Living willow](https://maxliebscher.github.io/KonstruktJS/?kind=livingWillow) · [Fascine](https://maxliebscher.github.io/KonstruktJS/?kind=fascine) |
| Terraces | [Vineyard wall](https://maxliebscher.github.io/KonstruktJS/?kind=vineyardWall) · [Garden portal](https://maxliebscher.github.io/KonstruktJS/?kind=gardenPortal) · [Garden arcade](https://maxliebscher.github.io/KonstruktJS/?kind=arcade) · [Terrace stairs](https://maxliebscher.github.io/KonstruktJS/?kind=terraceStairs) · [Stone balustrade](https://maxliebscher.github.io/KonstruktJS/?kind=balustrade) · [Garden rotunda](https://maxliebscher.github.io/KonstruktJS/?kind=rotunda) |
| Stonecraft | [Bonded wall and bed](https://maxliebscher.github.io/KonstruktJS/?kind=bondedWall) · [Courtyard wall](https://maxliebscher.github.io/KonstruktJS/?kind=courtWall) · [Dry stone wall](https://maxliebscher.github.io/KonstruktJS/?kind=dryStone) · [Gabion](https://maxliebscher.github.io/KonstruktJS/?kind=gabion) · [Boulder edging](https://maxliebscher.github.io/KonstruktJS/?kind=boulders) · [Polygonal wall](https://maxliebscher.github.io/KonstruktJS/?kind=polygonal) |
| Stone | [Stone wall](https://maxliebscher.github.io/KonstruktJS/?kind=wall) · [Paving](https://maxliebscher.github.io/KonstruktJS/?kind=paving) · [Stone steps](https://maxliebscher.github.io/KonstruktJS/?kind=stoneStairs) · [Stepping stones](https://maxliebscher.github.io/KonstruktJS/?kind=stepping) · [Edging](https://maxliebscher.github.io/KonstruktJS/?kind=edging) · [Ramp](https://maxliebscher.github.io/KonstruktJS/?kind=ramp) · [Platform](https://maxliebscher.github.io/KonstruktJS/?kind=platform) · [Hillside path](https://maxliebscher.github.io/KonstruktJS/?kind=hillside) |
| Split rail | [Skigard](https://maxliebscher.github.io/KonstruktJS/?kind=skigard) · [Post & rail](https://maxliebscher.github.io/KonstruktJS/?kind=post-rail) · [Zigzag](https://maxliebscher.github.io/KonstruktJS/?kind=worm) · [Stake & rider](https://maxliebscher.github.io/KonstruktJS/?kind=stake) · [Hybrid rail](https://maxliebscher.github.io/KonstruktJS/?kind=hybrid) |
| Boundaries | [Terrace railing](https://maxliebscher.github.io/KonstruktJS/?kind=terraceRail) · [Chestnut fence](https://maxliebscher.github.io/KonstruktJS/?kind=chestnut) · [Palisade](https://maxliebscher.github.io/KonstruktJS/?kind=palisade) · [Picket fence](https://maxliebscher.github.io/KonstruktJS/?kind=picket) · [Pointed pickets](https://maxliebscher.github.io/KonstruktJS/?kind=pointed) · [Ranch fence](https://maxliebscher.github.io/KonstruktJS/?kind=ranch) · [Rope fence](https://maxliebscher.github.io/KonstruktJS/?kind=rope) · [Crossbuck](https://maxliebscher.github.io/KonstruktJS/?kind=cross) · [Privacy screen](https://maxliebscher.github.io/KonstruktJS/?kind=privacy) · [Horizontal rails](https://maxliebscher.github.io/KonstruktJS/?kind=horizontal) · [Hedge](https://maxliebscher.github.io/KonstruktJS/?kind=hedge) |
| Water features | [Stone basin](https://maxliebscher.github.io/KonstruktJS/?kind=basin) · [Wall fountain](https://maxliebscher.github.io/KonstruktJS/?kind=basin&preset=wall) · [Octagonal fountain](https://maxliebscher.github.io/KonstruktJS/?kind=basin&preset=octagon) · [Reflecting pool](https://maxliebscher.github.io/KonstruktJS/?kind=basin&preset=mirror) |
| Garden | [Pavilion](https://maxliebscher.github.io/KonstruktJS/?kind=pavilion) · [Rose arch](https://maxliebscher.github.io/KonstruktJS/?kind=roseArch) · [Shade sail](https://maxliebscher.github.io/KonstruktJS/?kind=shadeSail) · [Raised bed](https://maxliebscher.github.io/KonstruktJS/?kind=raisedBed) · [Planter](https://maxliebscher.github.io/KonstruktJS/?kind=planter) · [Swimming pool](https://maxliebscher.github.io/KonstruktJS/?kind=pool) · [Pool coping](https://maxliebscher.github.io/KonstruktJS/?kind=poolCoping) |
| Furniture | [Garden bench](https://maxliebscher.github.io/KonstruktJS/?kind=bench) · [Trestle table](https://maxliebscher.github.io/KonstruktJS/?kind=table) · [Parasol](https://maxliebscher.github.io/KonstruktJS/?kind=parasol) · [Modular lounge](https://maxliebscher.github.io/KonstruktJS/?kind=lounge) |
| Play | [Swing and climbing frames](https://maxliebscher.github.io/KonstruktJS/?kind=playFrame) · [Play tower](https://maxliebscher.github.io/KonstruktJS/?kind=playTower) · [Ladder](https://maxliebscher.github.io/KonstruktJS/?kind=ladder) · [Climbing net](https://maxliebscher.github.io/KonstruktJS/?kind=climbingNet) · [Slide](https://maxliebscher.github.io/KonstruktJS/?kind=slide) · [Balance beam](https://maxliebscher.github.io/KonstruktJS/?kind=balanceBeam) · [Sandpit](https://maxliebscher.github.io/KonstruktJS/?kind=sandbox) |
| Homestead | [Estate fence](https://maxliebscher.github.io/KonstruktJS/?kind=estateFence) · [Yard fence](https://maxliebscher.github.io/KonstruktJS/?kind=yardFence) · [Rain barrel](https://maxliebscher.github.io/KonstruktJS/?kind=rainBarrel) · [Compost bays](https://maxliebscher.github.io/KonstruktJS/?kind=compostBin) · [Clothesline](https://maxliebscher.github.io/KonstruktJS/?kind=clothesline) · [Steel edging](https://maxliebscher.github.io/KonstruktJS/?kind=bedEdge) · [Vine arbor](https://maxliebscher.github.io/KonstruktJS/?kind=vineArbor) · [Wire trellis](https://maxliebscher.github.io/KonstruktJS/?kind=wireTrellis) |

## Geometry and draw calls

| Studio example | Planned parts | Triangles | Low detail | Mesh batches |
| --- | ---: | ---: | ---: | ---: |
| Pergola | 160 | 2,528 | Same | 2 |
| Arch bridge | 198 | 13,312 | 3,528 | 3 |
| Suspension bridge | 210 | 26,964 | 4,776 | 3 |
| Double yard gate and fence | 136 | 2,268 | 1,612 | 2 |
| Courtyard wall | 148 | 16,954 | 6,016 | 2 |
| Estate fence | 354 | 15,912 | 2,508 | 2 |
| Vineyard wall | 471 | 55,436 | 7,480 | 1 |
| Terrace stairs | 300 | 5,712 | 2,928 | 2 |
| Garden rotunda | 30 | 40,536 | 13,068 | 2 |
| Pool with slatted cover | 251 | 7,556 | 3,728 | 4 |
| Brushwood hedge | 1,769 | 114,348 | 37,686 | 2 |

Counts cover the selected structure. The studio reports the separate cost of the scene and shadow passes. In a game, use `prepareStructure` to share a model across a row of plots with the same terrain profile. Each material batch needs one draw per pass, even with multiple instances. [Placement, picking and collision boxes](docs/placement.md)

The studio, gardens and gorge render on demand. Interaction and optional animation are capped at 30 fps. The library itself starts no render loop.

## Run the studio locally

Use Node.js 24 and a WebGL 2 browser. From a checkout run

```sh
npm ci
npm run dev
```

Open [the studio](http://127.0.0.1:4878/), [Sandstone Gorge](http://127.0.0.1:4878/gorge.html), [the brook garden](http://127.0.0.1:4878/garden.html), [the rose walk](http://127.0.0.1:4878/courtyard.html), [the Elbe terrace](http://127.0.0.1:4878/courtyard.html?site=terrace) or the [minimal scene](http://127.0.0.1:4878/example.html). If port 4878 is busy, use the local address printed by the server. All demo assets are local. To install your own version in another project, run `npm pack` here and install the resulting tarball alongside Three.js.

| Command | Result |
| --- | --- |
| `npm test` | Tests geometry, joints, terrain contact, hinges, rollers, placement, disposal and TypeScript imports. |
| `npm run check:catalog` | Sweeps studio controls, slopes and axis limits. Checks coverage in the docs and the gallery. |
| `npm run check:joints` | Checks exposed coplanar faces across the catalogue, presets and measured layouts. Append `-- canal` to check just the bridge study. |
| `npm run build` | Writes the studio, eight field studies, three gardens, gorge and minimal scene to `dist/`. |
| `npm run check:gorge` | Checks bridge and pier traversal, refit animation, temporary path closures, water levels, LOD, mobile layouts and idle rendering. |
| `npm run qa` | Runs desktop and mobile checks of editing, navigation, motion and idle rendering. Install Chromium with `npx playwright install chromium` first. |
| `node tools/qa.mjs --dist --exports` | Compares every exported GLB with its source geometry after a build. |
| `npm run check:renderers` | Draws every generator and selected field-study models in WebGLRenderer and WebGPURenderer, checks assembly, reverse seeks and silhouettes, and reports the active backend. |
| `npm run check:pages` | Serves the built site under the repository path and checks the published examples locally in Chrome. |
| `npm run gallery -- --collection` | Rebuilds the transparent studio thumbnails in catalogue order. Run after adding or reordering designs. |
| `npm run gallery` | Regenerates the documentation images. Add `-- gardenPortal-preset-loschwitz` for one variant, `-- --terrace passage temple` for two garden views or `-- --gorge` for the river comparison. |
| `npm run reel -- --preview` · `npm run reel` | Renders a contact sheet or a 1080p60 film to `test-results/`. Requires Chrome, FFmpeg and ffprobe. Use `--loop` for the README and `--poster` for the cover. After rendering, `npm run reel -- --post` makes a smaller H.264 copy. |

The [Pages workflow](.github/workflows/pages.yml) builds from `main` and also supports a manual run. To suggest a new structure or share a reproducible example, [open an issue](https://github.com/maxliebscher/KonstruktJS/issues/new/choose).

KonstruktJS produces visual models for scenes and games. Validate real structures separately for loads, foundations, fall protection and site conditions.

## License

[MIT](LICENSE) · [Credits and third-party notices](THIRD_PARTY.md) · [Procedural Rock & Cliff Lab](https://github.com/maxliebscher/threejs-procedural-rocks-cliffs)
