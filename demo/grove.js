import * as T from 'three'

const V = T.Vector3, TAU = Math.PI * 2, up = new V(0, 1, 0)
const clamp = x => Math.max(0, Math.min(1, x))
function sequence(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
}

function texture(data, size) {
  const map = new T.DataTexture(data, size, size)
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// Continuous ridges, short broken fissures and pale patches on a seamless tile.
function barkMap() {
  const size = 512, random = sequence(132)
  const data = new Uint8Array(size * size * 4)
  const cells = Float32Array.from({ length: 256 * 256 }, random)
  function noise(x, y, w, h) {
    const u = (x + 2) * w, v = (y + 2) * h
    const a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b
    const left = a % w, right = (a + 1) % w, low = b % h * 256, high = (b + 1) % h * 256
    return (cells[left + low] * (1-f) + cells[right + low] * f) * (1-g)
         + (cells[left + high] * (1-f) + cells[right + high] * f) * g
  }
  for (let i = 0; i < size * size; i++) {
    const x = i % size / size, y = Math.floor(i / size) / size
    const u = x + .087 * noise(x, y, 4, 3) + .019 * noise(x, y, 19, 13) + .004 * noise(x, y, 68, 51)
    const rift = Math.abs(noise(u, y, 27, 4) - .48)
    const ridge = noise(u, y, 44, 8)
    const fleck = noise(x, y, 15, 23) * noise(x, y, 83, 87) > .53
    const l = Math.min(255, 108 + 48 * noise(u, y, 9, 3) + 45 * ridge + 46 * noise(u, y, 120, 27)
      + 45 * random() - 69 * clamp(1 - rift * 15) + (fleck ? 38 : 0))
    data.set([l, l, l * (fleck ? 1 : .95), 255], i * 4)
  }
  const map = texture(data, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

// Draw two small branches and two denser, more distant sprays, all rooted
// at the lower midpoint. The silhouettes survive both mipmapping and shadows.
function leafMap() {
  const random = sequence(734), size = 1024, tile = size / 2
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const pen = canvas.getContext('2d')
  function stem(x, y, u, v, width) {
    pen.lineWidth = width
    pen.strokeStyle = '#b39b74'
    pen.beginPath()
    pen.moveTo(x, y)
    pen.lineTo(u, v)
    pen.stroke()
  }
  function leaf(x, y, angle, length) {
    const w = length * (.3 + .18 * random())
    const shade = Math.floor(142 + 77 * random() + 38 * (1-y))
    pen.save()
    pen.translate(x, y)
    pen.rotate(angle)
    pen.beginPath()
    pen.moveTo(0, 0)
    pen.bezierCurveTo(length * .28, -w * .85, length * .64, -w * .6, length, -w * .08)
    pen.bezierCurveTo(length * .66, w * .27, length * .25, w, 0, 0)
    pen.fillStyle = 'rgb(' + shade + ',' + shade + ',' + Math.floor(shade * .87) + ')'
    pen.fill()
    pen.lineWidth = length * .018
    pen.strokeStyle = '#faffc870'
    pen.beginPath()
    pen.moveTo(0, 0)
    pen.lineTo(.84 * length, -.07 * w)
    pen.stroke()
    pen.restore()
  }
  function shoot(x, y, u, v, l) {
    stem(x, y, u, v, .032 * l)
    const a = Math.atan2(v-y, u-x)
    for (let i = 0; i < 6; i++) {
      const t = .16 + .138 * i
      leaf(x + (u-x)*t, y + (v-y)*t, a + (i % 2 ? 1 : -1) * (1.38 - .55 * t + .33 * random()), l * (.7 + .4 * random()))
    }
    leaf(u, v, a, .88 * l)
  }
  for (let n = 0; n < 4; n++) {
    pen.save()
    pen.translate(n % 2 * tile, Math.floor(n / 2) * tile)
    pen.scale(tile, tile)
    pen.beginPath()
    pen.rect(.003, .003, .994, .994)
    pen.clip()
    const lean = random() * .14 - .07
    stem(.5, 1, .5 + lean, .18, .012)
    for (let i = 0; i < 9; i++) {
      const t = (i + random() * .56) / 9
      const x = .5 + lean * t, y = .96 - .76 * t
      const u = x + (i % 2 ? -1 : 1) * (.25 + random() * .08) * (1 - t*t)
      const v = y - (.24 - .12 * t) * (.65 + random() * .53)
      if (n < 2) shoot(x, y, u, v, .15)
      else {
        stem(x, y, u, v, .004)
        for (let j = 0; j < 3; j++) {
          const s = .17 + j * .35, p = x + s * (u-x), q = y + s * (v-y)
          shoot(p, q, p + (u-x) * .4 + .12 * (random() - .5), q + (j % 2 ? .11 : -.11) * (1 - .5*t), .089)
        }
      }
    }
    pen.restore()
  }
  // Fill the RGB of empty texels so leaf borders don't fade to black in lower mips.
  const pixels = pen.getImageData(0, 0, size, size).data
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i+3]) pixels[i] = pixels[i+1] = pixels[i+2] = 201
  }
  return texture(new Uint8Array(pixels.buffer), size)
}

function batch() {
  const positions = [], normals = [], uvs = [], colors = [], indices = []
  function point(p, n, u, v, c, light) {
    positions.push(p.x, p.y, p.z)
    normals.push(n.x, n.y, n.z)
    uvs.push(u, v)
    colors.push(c.r * light, c.g * light, c.b * light)
  }
  function mesh(material, shade) {
    const geo = new T.BufferGeometry()
    geo.setIndex(indices)
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.computeBoundingSphere()
    const m = new T.Mesh(geo, material)
    m.name = material.name
    m.castShadow = shade
    m.receiveShadow = true
    return m
  }
  return { point, indices, mesh, count: () => positions.length / 3 }
}

// Length (m), initial radius (m or parent fraction), retained tip radius,
// lateral count, first emergence, inclination, twist, roughness, steps, sides.
const specimen = [
  [5.1, .225, .28, 7, .515, 0, .09, .084, 16, 16],
  [3.42, .61, .26, 4, .27, 68, -.11, .176, 8, 8],
  [1.45, .64, .22, 4, .11, 57, .13, .179, 5, 5],
  [.96, .54, .12, 0, 0, 58, 0, .15, 3, 3]
]
const woodland = [
  [5.1, .2, .33, 5, .42, 0, .14, .086, 8, 8],
  [3.1, .68, .21, 3, .18, 59, -.09, .2, 5, 5],
  [1.71, .61, .07, 0, 0, 55, 0, .26, 3, 3]
]
const shrub = [
  [.69, .03, .4, 4, .09, 0, .15, .16, 2, 4],
  [.82, .59, .08, 0, 0, 48, 0, .22, 2, 3]
]

function lateral(axis, angle) {
  const v = Math.abs(axis.x) < .85 ? new V(1, 0, 0) : new V(0, 0, 1)
  v.addScaledVector(axis, -v.dot(axis)).normalize()
  return v.applyAxisAngle(axis, angle)
}

// Parallel-transport the section frame along each limb, retaining a UV seam.
// The bark coordinates use arc length in metres on both axes.
function limb(wood, nodes, sides, color, phase, base) {
  let radial = lateral(nodes[0].axis, phase), previous, length = 0
  for (const { p, axis, r } of nodes) {
    if (previous) length += previous.distanceTo(p)
    radial = radial.addScaledVector(axis, -radial.dot(axis)).normalize()
    const tangent = new V().crossVectors(axis, radial)
    const start = wood.count()
    for (let j = 0; j <= sides; j++) {
      const theta = TAU * j / sides
      const outward = radial.clone().multiplyScalar(Math.cos(theta)).addScaledVector(tangent, Math.sin(theta))
      const flute = .052 * Math.sin(theta * 5 + phase + length) + .04 * Math.cos(theta * 3 - length * .8)
      const surface = p.clone().addScaledVector(outward, r * (1 + flute))
      const light = (.48 + .52 * clamp((surface.y - base) * 1.65)) * (1 + flute)
      wood.point(surface, outward, theta * r / .72 + phase, length / .85 + phase, color, light)
      if (previous && j < sides) {
        const a = start + j - sides - 1, b = start + j
        wood.indices.push(a, a+1, b, b, a+1, b+1)
      }
    }
    previous = p
  }
}

function at(nodes, t) {
  const step = t * (nodes.length - 1), i = Math.floor(step)
  const a = nodes[i], b = nodes[i+1] || a, f = step-i
  return { p: a.p.clone().lerp(b.p, f), axis: a.axis.clone().lerp(b.axis, f).normalize(), r: a.r + (b.r-a.r)*f }
}

function roots(wood, random, ground, base, radius, bark) {
  for (let j = 0; j < 7; j++) {
    const a = (j + random() * .67) * TAU / 7, reach = (.6 + .88 * random()) * radius * 4
    const ring = []
    for (let i = 0; i <= 6; i++) {
      const t = i / 6, d = radius * .1 + reach * t
      const x = base.x + d * Math.cos(a + .24 * t), z = base.z + d * Math.sin(a + .24 * t)
      const y = ground(x, z) + radius * (2.1 * (1-t)**4 - .255 - .21 * t*t)
      ring.push({ p: new V(x, y, z), axis: new V(), r: radius * (.69 - .51 * t) })
    }
    for (let i = 0; i <= 6; i++) {
      ring[i].axis.subVectors(ring[Math.min(6, i+1)].p, ring[Math.max(i-1, 0)].p).normalize()
    }
    limb(wood, ring, 8, bark, a, base.y)
  }
}

function spray(leaves, random, node, ray, extent, tint, light, near, crown) {
  const { p } = node
  const side = new V().crossVectors(ray, up)
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
  side.normalize().applyAxisAngle(ray, (random() - .5) * 2.44)
  const normal = new V().crossVectors(side, ray)
  // Vary normals over each spray, with most of the curvature coming from
  // its place in the crown so the planes don't read as flat facets.
  const outward = p.clone().sub(crown).addScaledVector(ray, .65).normalize()
  normal.multiplyScalar(.34).addScaledVector(outward, .66).addScaledVector(up, .5).normalize()
  const u = random() < .5 ? 0 : .5, v = near ? 0 : .5
  const start = leaves.count(), width = extent * (.39 + .27 * random())
  const mirror = random() < .5 ? -1 : 1
  for (let i = 0; i < 4; i++) {
    const s = i % 2 ? 1 : -1, t = i >> 1
    const point = p.clone().addScaledVector(side, width * s).addScaledVector(ray, t * extent)
    const n = normal.clone().addScaledVector(side, s * .33).addScaledVector(ray, t * .46).normalize()
    leaves.point(point, n, u + .25 * (s * mirror + 1), v + .5 * (1-t), tint, light * (.74 + .35 * t))
  }
  leaves.indices.push(start, start+1, start+2, start+2, start+1, start+3)
}

function grow(wood, leaves, ground, random, x, z, scale, shape) {
  const near = shape === specimen, low = shape === shrub
  const base = new V(x, ground(x, z), z), radius = shape[0][1] * scale
  const bark = new T.Color(0x73645a).lerp(new T.Color(0x998770), random())
  const color = new T.Color(low ? 0x203c18 : near ? 0x537b39 : 0x364e22)
    .lerp(new T.Color(low ? 0x74953b : near ? 0x90b142 : 0x829934), random())
  const crown = base.clone().addScaledVector(up, (low ? .9 : 5.9) * scale)
  const axis = new V(random() - .5, near ? 4.5 : 3.8, random() - .5).normalize()
  const jobs = [{ p: base.clone().addScaledVector(up, -.09), axis, r: radius, level: 0 }]
  const tips = []
  if (near) roots(wood, random, ground, base, radius, bark)
  for (const job of jobs) {
    const { level, r } = job
    const [length, , taper, count, first, , twist, roughness, steps, sides] = shape[level]
    const stride = length * scale * (.83 + random() * .32) / steps
    const nodes = [], phase = random() * TAU
    let p = job.p, dir = job.axis
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const flare = !level ? (near ? .73 : .25) * Math.exp(-t * 18) : 0
      // Overlap consecutive tubes where the number of radial segments changes.
      const center = !i && job.continuation ? p.clone().addScaledVector(dir, -.65 * r) : p
      nodes.push({ p: center, axis: dir, r: r * (1 - (1-taper) * t + flare) })
      const bend = lateral(dir, phase + random() * TAU + i * twist)
      const next = dir.clone().addScaledVector(bend, roughness)
        .addScaledVector(up, level ? .061 : .095).normalize()
      if (near && level && p.y < base.y + 3.4) {
        next.y = Math.max(next.y, -.62 + (base.y + 3.4 - p.y))
        next.normalize()
      }
      p = p.clone().addScaledVector(dir, stride * .5).addScaledVector(next, stride * .5)
      dir = next
    }
    limb(wood, nodes, sides, bark, phase, base.y)
    if (!count) {
      tips.push(nodes)
      continue
    }
    const next = shape[level+1]
    const slots = Array.from({ length: count }, (_, i) => i)
    for (let i = 0; i < count; i++) {
      const t = first + (1 - first) * (i + random() * .74) / count
      const node = at(nodes, t)
      const slot = slots.splice(Math.floor(random() * slots.length), 1)[0]
      const azimuth = phase + TAU * (slot + random() * .53) / count + twist * t
      const side = lateral(node.axis, azimuth)
      const angle = (next[5] + random() * 27 - 12) * Math.PI / 180
      const dir = node.axis.multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle))
      jobs.push({ p: node.p, axis: dir, r: node.r * next[1], level: level+1 })
    }
    jobs.push({ ...nodes[steps], continuation: true, level: level+1 })
  }
  const sprays = near ? 9 : low ? 10 : 12
  const size = near ? .575 * scale : low ? .73 * scale : 1.22 * scale
  for (const nodes of tips) {
    const phase = random() * TAU
    for (let i = 0; i < sprays; i++) {
      const t = (i + random()) / sprays
      const node = at(nodes, .09 + .91 * t)
      const ray = lateral(node.axis, phase + i * 2.4 + random() * .92)
        .addScaledVector(node.axis, i === sprays-1 ? 2 : random() * 1.22)
        .addScaledVector(up, low ? .44 : -.09).normalize()
      const height = clamp((node.p.y - base.y) / scale / (low ? 1.5 : 8))
      const light = (.27 + .73 * height) * (.64 + random() * .78) * (near ? 1.35 : .84)
      spray(leaves, random, node, ray, size * (.64 + random() * .53), color, light, near, crown)
    }
  }
}

/** Static, seeded woodland. The host owns the lights, frame loop and terrain. */
export function grove(scene, ground = () => 0, gardenTrees, allowTree) {
  const group = new T.Group()
  group.name = 'Grove'
  const bark = barkMap(), foliage = leafMap()
  const wood = new T.MeshLambertMaterial({
    name: 'Bark', map: bark, bumpMap: bark, bumpScale: .011, vertexColors: true
  })
  const leaves = new T.MeshLambertMaterial({
    name: 'Foliage', map: foliage, side: T.DoubleSide, vertexColors: true, alphaTest: .405
  })
  // Both sides of a spray share the normal of the crown.
  leaves.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;')
  }

  // Batch by quadrant, keeping the four shadow-casting garden trees separate.
  function plant(trees, seed, shade) {
    const trunks = batch(), canopy = batch(), random = sequence(seed)
    for (const tree of trees) grow(trunks, canopy, ground, random, ...tree)
    group.add(trunks.mesh(wood, shade), canopy.mesh(leaves, shade))
  }
  const trees=gardenTrees??[[-5.4,-3.45,.96],[5.4,4.35,.9],[-11,8.5,1.08],[12.6,-4.1,1.02]]
  plant(trees.map(t=>[...t,specimen]),41,true)
  const random = sequence(639)
  for (let q = 0; q < 4; q++) {
    const trees = []
    function row(total, distance, depth, minScale, range, shape) {
      for (let i = 0; i < total; i++) {
        const a = (q + (i + random()) / total) * TAU / 4
        const r = distance + random() * depth
        const x = Math.sign(Math.cos(a)) * Math.max(2.65, Math.abs(r * Math.cos(a))), z = r * Math.sin(a)
        if (Math.abs(x) < 15 && Math.abs(z) < 13) continue
        if (allowTree && !allowTree(x,z)) continue
        trees.push([x, z, minScale + range * random(), shape])
      }
    }
    row(8, 24, 6, 1.05, .72, woodland)
    row(6, 19, 3.8, .83, .67, woodland)
    row(5, 18, 5, .47, .4, woodland)
    row(22, 21, 6, 1, 1.5, shrub)
    row(32, 17.8, 4, .38, 1.3, shrub)
    plant(trees, 233 + q * 193, false)
  }
  scene.add(group)
  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    group.removeFromParent()
    for (const mesh of group.children) mesh.geometry.dispose()
    group.clear()
    wood.dispose()
    leaves.dispose()
    bark.dispose()
    foliage.dispose()
  }
}
