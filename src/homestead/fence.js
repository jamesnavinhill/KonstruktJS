import { workshop } from '../workshop/frame.js'
import { prepareConstructionCenterline } from '../timber/construction-centerline.js'
import { closestSegmentApproach, createArcTable, sampleArc } from '../timber/path-layout.js'

const iron = 0x333632, bronze = 0x947142, chestnut = 0x855535, fir = 0xaf794a
const jamb = .15, postSize = .108, pivotOffset = .094, drainage = .045
const mix = (a, b, t) => a + (b - a) * t
const distance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z)
const at = ([x, y, z]) => ({x, y, z})
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const toRadians = d => d * Math.PI / 180

function settings(o) {
  function range(key, value, min, max) {
    const n = o[key] ?? value
    if (!Number.isFinite(n) || n < min || n > max) throw new RangeError(key + ' must be between ' + min + ' and ' + max + '.')
    return n
  }
  const style = o.style ?? 'picket', gate = o.gate ?? 'none'
  if (!['picket', 'stake', 'board'].includes(style)) throw new RangeError('Choose picket, stake or board infill.')
  if (!['none', 'single', 'double'].includes(gate)) throw new RangeError('Choose none, single or double for the gate.')
  const gateAngle = range('gateAngle', 0, -105, 105)
  return {
    style, gate, gateAngle, secondAngle: range('secondAngle', gateAngle, -105, 105),
    height: range('height', 1.15, .7, 1.8), bay: range('bay', 1.8, 1, 2.8),
    gap: range('gap', style === 'board' ? .012 : .04, .005, .12),
    gateAt: o.gateAt, gateWidth: range('gateWidth', gate === 'double' ? 2.8 : 1.05, .75, 4.2),
    seed: o.seed ?? 7, detail: o.detail ?? 'full'
  }
}

function frame(origin, tx, tz) {
  const pos = (s, y, d = 0) => [origin.x + tx * s - tz * d, y, origin.z + tz * s + tx * d]
  return { tx, tz, pos, tangent: [tx, 0, tz], normal: [-tz, 0, tx] }
}

function axis(a, b) {
  const length = distance(a, b)
  if (length < .001) throw new RangeError('Fence posts must be distinct.')
  return frame(a, (b.x - a.x) / length, (b.z - a.z) / length)
}

// Fit a straight gate between two posts. Its width is the physical clearance
// between jamb faces, even when the authored path bends gently across it.
function opening(table, breaks, o, closed) {
  if (o.gate === 'none') return null
  const desired = o.gateAt ?? table.totalLength / 2
  if (!Number.isFinite(desired) || desired < 0 || desired > table.totalLength)
    throw new RangeError('gateAt must be a station along the fence, in metres.')
  const span = o.gateWidth + jamb
  const candidates = []
  for (let i = 1; i < breaks.length; i++) {
    const lo = breaks[i - 1], hi = breaks[i]
    if (hi - lo < span - 1e-7) continue
    const fit = (width, centre) => {
      const start = clamp(centre - width / 2, lo, hi - width)
      const end = start + width
      const length = distance(sampleArc(table, start), sampleArc(table, end))
      return { start, end, length }
    }
    function solve(centre) {
      let left = span, right = Math.min(hi - lo, span * 1.14)
      if (fit(right, centre).length < span - 1e-7) return
      let g = fit(left, centre)
      for (let j = 0; j < 32 && Math.abs(g.length - span) > 1e-8; j++) {
        const mid = (left + right) / 2
        g = fit(mid, centre)
        if (g.length < span) left = mid
        else right = mid
      }
      return g
    }
    // Reserve room beside a return for the overshoot past 90 degrees.
    // On a tight frontage a jamb may itself become the corner post.
    const setback = Math.max(.36, o.gateWidth / (o.gate === 'double' ? 2 : 1) * .26 + .1)
    const minCentre = lo + span / 2 + (closed || lo > 0 ? setback : 0)
    const maxCentre = hi - span / 2 - (closed || hi < table.totalLength ? setback : 0)
    let g = solve(minCentre <= maxCentre ? clamp(desired, minCentre, maxCentre) : desired)
    if (!g) continue
    if (g.start - lo < .34) g = solve(lo)
    else if (hi - g.end < .34) g = solve(hi)
    if (!g || [g.start - lo, hi - g.end].some(v => v > 1e-6 && v < .24)) continue
    const at = (g.start + g.end) / 2
    candidates.push({ ...g, at })
  }
  if (!candidates.length) throw new RangeError('The gate needs a longer straight run between corners. Reduce its width or extend the fence.')
  return candidates.sort((a, b) => Math.abs(a.at - desired) - Math.abs(b.at - desired))[0]
}

function prepare(points, o, heightAt) {
  const path = prepareConstructionCenterline(points, { widthM: .38, allowClosure: true })
  const table = createArcTable(path.authoredPoints)
  const { points: anchors, lengths, totalLength } = table
  const end = anchors.length - 1
  if (totalLength < .45 || end < 1 || (path.closed && end < 3)) throw new RangeError('Use at least half a metre of fence.')
  const breaks = [0]
  for (let i = 0; i < end; i++) {
    const a = anchors[i], b = anchors[i + 1], c = anchors[i + 2] ?? (path.closed ? anchors[1] : null)
    if (c) {
      const incoming = axis(a, b), outgoing = axis(b, c)
      const cosine = incoming.tx * outgoing.tx + incoming.tz * outgoing.tz
      if (cosine < -.8) throw new RangeError('The fence folds back on itself. Widen the return.')
      if (cosine < .91 && i + 1 < end) breaks.push(lengths[i + 1])
    }
    for (let j = i + 2; j < end; j++) {
      if (path.closed && !i && j === end - 1) continue
      if (closestSegmentApproach(a, b, anchors[j], anchors[j + 1]).distance < .12) {
        throw new RangeError('Fence runs intersect. Move one of the corners.')
      }
    }
  }
  breaks.push(totalLength)
  const gate = opening(table, breaks, o, path.closed)
  const fixed = gate ? [...lengths.filter(s => s < gate.start - .23 || s > gate.end + .23), gate.start, gate.end] : lengths.slice()
  fixed.sort((a, b) => a - b)
  const posts = []
  const isGate = (a, b) => gate && Math.abs(a - gate.start) < 1e-6 && Math.abs(b - gate.end) < 1e-6
  function insert(station) {
    const p = sampleArc(table, station)
    const endpoint = path.closed && Math.abs(station - totalLength) < 1e-6
    if (endpoint) return
    const aliases = path.closed && !station ? [0, totalLength] : [station]
    const jambPost = !!gate && aliases.some(s => Math.abs(s - gate.start) < 1e-6 || Math.abs(s - gate.end) < 1e-6)
    const groundY = heightAt(p.x, p.z)
    posts.push({ id: 'post-' + posts.length, x: p.x, z: p.z, groundY,
      station, jamb: jambPost, size: jambPost ? jamb : postSize, topY: groundY + o.height + .025 })
  }
  // Sample the chord, not the source curve. Split a bay where a straight
  // rail would cut into a local rise or bridge an excessive depression.
  function divide(a, b) {
    const p = sampleArc(table, a), q = sampleArc(table, b)
    const h0 = heightAt(p.x, p.z), h1 = heightAt(q.x, q.z)
    if (b - a > .86) for (let i = 1; i < 8; i++) {
      const t = i / 8, ground = heightAt(mix(p.x, q.x, t), mix(p.z, q.z, t))
      if (Math.abs(ground - mix(h0, h1, t)) > .087) {
        const mid = (a + b) / 2
        divide(a, mid)
        divide(mid, b)
        return
      }
    }
    insert(b)
  }
  insert(fixed[0])
  for (let i = 1; i < fixed.length; i++) {
    const a = fixed[i - 1], b = fixed[i]
    if (isGate(a, b)) { insert(b); continue }
    const count = Math.max(1, Math.ceil((b - a) / (o.bay * 1.12)))
    for (let k = 0; k < count; k++) divide(mix(a, b, k / count), mix(a, b, (k + 1) / count))
  }
  const bays = []
  for (let i = 0; i < posts.length - (path.closed ? 0 : 1); i++) {
    const a = posts[i], b = posts[(i + 1) % posts.length]
    const span = distance(a, b)
    if (span < .2) throw new RangeError('Leave at least 20 cm between corner posts.')
    const entry = {
      id: 'bay-' + i, a, b, frame: axis(a, b), span,
      slope: (b.groundY - a.groundY) / span,
      gate: !!isGate(a.station, b.station || totalLength)
    }
    bays.push(entry)
  }
  for (let i = 0; i < posts.length; i++) {
    const p = posts[i]
    const incoming = bays[i - 1] ?? (path.closed ? bays.at(-1) : null)
    const outgoing = bays[i]
    const reference = incoming?.gate ? incoming : outgoing?.gate ? outgoing : null
    if (reference) p.frame = frame(p, reference.frame.tx, reference.frame.tz)
    else {
      const x = (incoming?.frame.tx ?? 0) + (outgoing?.frame.tx ?? 0)
      const z = (incoming?.frame.tz ?? 0) + (outgoing?.frame.tz ?? 0)
      p.frame = frame(p, x / Math.hypot(x, z), z / Math.hypot(x, z))
    }
  }
  return { anchors, closed: path.closed, posts, bays, gate, length: totalLength }
}

function apex(f, role, post, y, width, height) {
  const d = width * .5, P = post.frame.pos
  const ring = [P(-d, y, -d), P(d, y, -d), P(d, y, d), P(-d, y, d)]
  const tip = P(0, y + height)
  const sides = ring.map((p, i) => [p, tip, ring[(i + 1) % 4]])
  const part = f.sheet(role, [ring, ...sides], chestnut, 'wood', false)
  part.parent = post.id
}

function emitPost(f, p) {
  const { pos, tangent } = p.frame
  const h = p.size / 2
  let ground = p.groundY
  for (const x of [-h, h]) for (const z of [-h, h]) {
    const q = pos(x, 0, z)
    ground = Math.min(ground, f.ground(q[0], q[2]))
  }
  const embed = p.jamb ? .55 : .4
  const footY = ground - embed
  const shaft = f.beam(p.jamb ? 'gate-post' : 'post', pos(0, footY), pos(0, p.topY),
    p.size, p.size, chestnut, 'wood', tangent)
  shaft.id = p.id
  shaft.groundY = p.groundY
  f.plan.footings.push({ id: p.id, position: at(pos(0, p.groundY)), embed: p.groundY - footY })
  if (!f.low) {
    const collar = f.beam('cap-band', pos(0, p.topY - .025), pos(0, p.topY + .004),
      p.size + .022, p.size + .022, 0x784c30, 'wood', tangent)
    collar.parent = p.id
  }
  apex(f, 'post-cap', p, p.topY + (f.low ? 0 : .004), p.size + .025, p.size * .4)
  return { id: p.id, x: p.x, z: p.z, station: p.station, groundY: p.groundY,
    topY: p.topY, footY, size: p.size, jamb: p.jamb }
}

// Extrude a convex, headed paling. Start the two broad faces along a vertical
// edge so their metric U coordinate follows the grain into the shoulders.
function paling(f, local, x, bottom, top, width, z, thickness, style, role) {
  const half = width / 2
  if (style === 'stake') {
    const a = local.pos(x, bottom, z), b = local.pos(x, top, z)
    return f.tube(role, [a, b], half, 0x916540, 'wood', f.low ? 5 : 8, half * .91,
      role === 'gate-stake' ? local.tangent : undefined)
  }
  const chamfer = Math.min(half * .42, .012)
  const profile = style === 'board'
    ? [[half, bottom], [half, top - chamfer], [half - chamfer, top],
      [-half + chamfer, top], [-half, top - chamfer], [-half, bottom]]
    : [[half, bottom], [half, top - width * .59], [0, top],
      [-half, top - width * .59], [-half, bottom]]
  const face = d => profile.map(([s, y]) => local.pos(x + s, y, z + d))
  const front = face(thickness / 2), back = face(-thickness / 2)
  const sides = front.map((p, i) => {
    const j = (i + 1) % front.length
    return [p, back[i], back[j], front[j]]
  })
  const member = f.sheet(role, [front, back.reverse(), ...sides], style === 'board' ? 0xa4744d : fir, 'wood', false)
  member.from = at(local.pos(x, bottom, z))
  member.to = at(local.pos(x, top, z))
  member.width = width
  return member
}

function infill(f, o, frame, start, end, bottom, top, parent, gate = false) {
  const expected = o.style === 'picket' ? .082 : o.style === 'board' ? .137 : .053
  const span = end - start
  if (span < .033) return []
  const count = Math.max(1, Math.min(Math.round((span + o.gap) / (expected + o.gap)),
    Math.floor((span + o.gap) / (.75 * expected + o.gap))))
  const pitch = (span + o.gap) / count
  const width = Math.min(span, pitch - o.gap)
  const depth = o.style === 'stake' ? width : .027
  const offset = (gate ? .009 : .025) + depth / 2 - (o.style === 'stake' ? .0035 : .0015)
  const members = []
  for (let i = 0; i < count; i++) {
    const x = start + width / 2 + i * pitch
    const rough = o.style === 'stake' ? .026 * Math.sin(i * 19.8 + o.seed * 1.05) : 0
    const y0 = bottom(x, offset, width, depth)
    const y1 = top(x) + rough
    if (y1 < y0 + .22) throw new RangeError('Terrain cuts into a paling. Shorten this bay.')
    const member = paling(f, frame, x, y0, y1, width, offset, depth,
      o.style, gate ? 'gate-' + o.style : o.style)
    member.parent = parent
    members.push(member.id)
  }
  return members
}

function emitBay(f, o, bay) {
  const { frame, a, b, span, slope, id } = bay
  const base = x => a.groundY + slope * x
  const rails = []
  const along = p => {
    const dot = Math.abs(frame.tx * p.frame.tx + frame.tz * p.frame.tz)
    return p.size * .5 * (dot + Math.sqrt(Math.max(0, 1 - dot * dot)))
  }
  const x0 = along(a), x1 = span - along(b)
  for (const fraction of [.24, .76]) {
    const endpoint = x => frame.pos(x, base(x) + o.height * fraction)
    const rail = f.beam('rail', endpoint(x0 - .033), endpoint(x1 + .033), .073, .05, chestnut)
    rail.parent = id
    rail.supports = [a.id, b.id]
    rails.push(rail.id)
  }
  const members = infill(f, o, frame, x0 + .014, x1 - .014, (x, offset, width, depth) => {
    let high = -Infinity
    for (const sign of [-1, 1]) for (const face of [-1, 1]) {
      const p = frame.pos(x + sign * width / 2, 0, offset + face * depth / 2)
      high = Math.max(high, f.ground(p[0], p[2]))
    }
    return high + drainage
  }, x => base(x) + o.height - .028, id)
  return { id, from: a.id, to: b.id, length: span, slope, rails, members }
}

// The leaf turns around a vertical pin. Its rake belongs to the closed gate
// and travels rigidly with the leaf. The bottom never re-fits the soil when
// the pose changes, so both hinges stay fixed through a complete swing.
function hingeFrame(bay, sign, angle) {
  const { frame: axis, span } = bay
  const theta = sign * toRadians(angle)
  const c = Math.cos(theta), s = Math.sin(theta)
  const start = jamb / 2 + pivotOffset
  const root = at(axis.pos(sign > 0 ? start : span - start, 0))
  return frame(root, axis.tx * c - axis.tz * s, axis.tz * c + axis.tx * s)
}

function leafGrade(bay, sign, distance) {
  const relative = jamb / 2 + pivotOffset + distance
  return bay.a.groundY + bay.slope * (sign > 0 ? relative : bay.span - relative)
}

function sweepLift(f, bay, leaves) {
  let lift = 0
  for (const leaf of leaves) {
    const n = Math.ceil(leaf.width / .08)
    for (let angle = -105; angle <= 105; angle += 5) {
      const frame = hingeFrame(bay, leaf.sign, angle)
      for (let j = 0; j <= n; j++) {
        const d = leaf.width * (j / n)
        const grade = leafGrade(bay, leaf.sign, d)
        for (const offset of [-.060, 0, .068]) {
          const p = frame.pos(leaf.sign * d, 0, offset)
          lift = Math.max(lift, f.ground(p[0], p[2]) - grade)
        }
      }
    }
  }
  return lift + .073
}

function hinge(f, bay, leaf, y, reach, face) {
  const { sign, angle } = leaf
  const local = hingeFrame(bay, sign, angle)
  const rise = d => y + d * bay.slope
  const pivot = local.pos(0, y)
  const mount = bay.frame.pos(sign === 1 ? jamb / 2 - .012 : bay.span - jamb / 2 + .012, y - .056)
  const bracket = f.beam('hinge-bracket', mount, local.pos(0, y - .056), .028, .034, iron, 'metal')
  const pin = f.tube('hinge-pin', [local.pos(0, y - .073), local.pos(0, y + .064)], .011, iron)
  const barrel = f.tube('hinge-barrel', [local.pos(0, y - .043), local.pos(0, y + .043)],
    .021, iron, 'metal', undefined, undefined, local.tangent)
  const neck = f.beam('hinge-neck', local.pos(0, y, .012), local.pos(sign * .04, rise(sign * .04), face),
    .039, .01, iron, 'metal')
  const strap = f.beam('hinge-strap', local.pos(sign * .033, rise(sign * .033), face), local.pos(sign * reach, rise(sign * reach), face),
    .046, .009, iron, 'metal')
  const joint = { id: pin.id, position: at(pivot), direction: { x: 0, y: 1, z: 0 },
    member: leaf.id, support: sign > 0 ? bay.a.id : bay.b.id, bracket: bracket.id,
    barrel: barrel.id, neck: neck.id, strap: strap.id }
  f.plan.fasteners.push(joint)
  if (!f.low) {
    f.tube('hinge-head', [local.pos(0, y + .048), local.pos(0, y + .064)], .018, iron)
    for (const t of [.2, .55, .91]) {
      const d = sign * mix(.034, reach, t)
      f.tube('strap-bolt', [local.pos(d, rise(d), face + .003), local.pos(d, rise(d), face + .011)], .0075, bronze, 'metal', 6)
    }
  }
  return pin.id
}

function emitLeaf(f, o, bay, leaf, lift) {
  const { id, width, angle, sign } = leaf
  const local = hingeFrame(bay, sign, angle)
  const grade = d => leafGrade(bay, sign, d) + lift
  const pos = (d, offset = 0, z = 0) => local.pos(sign * d, grade(d) + offset, z)
  const h = o.height
  const first = f.plan.parts.length
  const start = .027, stile = Math.min(.075, (width - start) * .19)
  const low = h * .21, high = h * .76
  for (const d of [start + stile / 2, width - stile / 2]) {
    f.beam('gate-stile', pos(d, .017, -.02), pos(d, h - .084, -.02),
      stile, .058, chestnut, 'wood', local.tangent)
  }
  const a = start + stile - .016, b = width - stile + .016
  for (const y of [low, high]) {
    f.beam('gate-rail', pos(a, y, -.02), pos(b, y, -.02), .086, .058, chestnut)
  }
  f.beam('gate-brace', pos(a, low + .063, -.02), pos(b, high - .063, -.02),
    Math.min(.075, stile), .052, chestnut)
  const min = sign > 0 ? start : -width, max = sign > 0 ? width : -start
  const crown = d => {
    const u = (d - start) / (width - start)
    return Math.sin(Math.PI * u * (o.gate === 'double' ? .5 : 1)) * (o.style === 'board' ? .076 : .108)
  }
  const palings = infill(f, o, local, min, max, x => grade(x * sign),
    x => grade(x * sign) + h - .016 + crown(x * sign), id, true)
  const section = (max - min + o.gap) / palings.length - o.gap
  const face = o.style === 'stake' ? .009 + section * .953 : .038
  const reach = Math.min(.51, .54 * width)
  const pins = [low, high].map(rise => hinge(f, bay, leaf, grade(0) + rise, reach, face))

  // An iron keeper and a short drop handle stay attached to their own leaf.
  const catchY = grade(width) + h * .52
  const grip = Math.min(.155, width * .33)
  f.beam(sign > 0 ? 'latch-plate' : 'keeper-plate', local.pos(sign * (width - grip), catchY, face),
    local.pos(sign * (width - .005), catchY, face), .069, .012, iron, 'metal')
  if (sign > 0) {
    const x = width - grip * .66
    f.tube('latch-spindle', [local.pos(x, catchY, face), local.pos(x, catchY, face + .047)], .012, bronze)
    f.tube('handle', [local.pos(x, catchY, face + .045),
      local.pos(x - grip * .49, catchY - .012, face + .045)], .011, iron)
  }
  const partIds = []
  for (const part of f.plan.parts.slice(first)) {
    if (['hinge-bracket', 'hinge-pin', 'hinge-head'].includes(part.role)) {
      part.parent = sign > 0 ? bay.a.id : bay.b.id
    } else {
      part.parent = id
      partIds.push(part.id)
    }
  }
  return { id, angle, width, hinge: at(pos(0)), tip: at(pos(width)), pins, partIds }
}

export function gateClearWidth(gateWidth, leafWidth, leaves) {
  let occupied = 0
  for (let i = 0; i < leaves.length; i++) {
    const angle = toRadians(leaves[i].angle)
    occupied += pivotOffset + Math.max(.028,
      leafWidth * Math.cos(angle) + .065 * Math.abs(Math.sin(angle)))
  }
  const gap = gateWidth - occupied - (leaves.length === 2 ? .022 : .028)
  return gap < 1e-6 ? 0 : gap
}

function emitGate(f, o, bay, opening) {
  const n = o.gate === 'double' ? 2 : 1
  const width = (o.gateWidth - n * pivotOffset - (n === 2 ? .022 : .028)) / n
  const leaves = Array.from({ length: n }, (_, i) => ({
    id: 'leaf-' + i, sign: i === 0 ? 1 : -1,
    angle: i === 0 ? o.gateAngle : o.secondAngle, width
  }))
  const lift = sweepLift(f, bay, leaves)
  const built = leaves.map(leaf => emitLeaf(f, o, bay, leaf, lift))
  for (const p of [bay.a, bay.b]) p.topY = p.groundY + lift + o.height + .079
  if (n === 1) {
    const p = bay.span - jamb / 2
    const y = built[0].tip.y + .52 * o.height
    f.beam('keeper', bay.frame.pos(p - .017, y, .04), bay.frame.pos(p + .013, y, .04),
      .087, .054, iron, 'metal')
  }
  const clearWidth = gateClearWidth(o.gateWidth, width, leaves)
  const direction = at(bay.frame.normal)
  const position = at(bay.frame.pos(bay.span / 2, 0))
  position.y = f.ground(position.x, position.z)
  return {
    id: 'gate-0', at: opening.at, requestedAt: o.gateAt ?? f.plan.axisLength / 2,
    width: o.gateWidth, position, direction, mode: o.gate, leaves: built,
    posts: [bay.a.id, bay.b.id], clearWidth, lift
  }
}

// Measure the assembled leaf edges against the same sampling function as
// the planner. Include the infill corners between the sweep's radial samples.
function measureClearance(group, plan, ground) {
  const meshes = new Map(group.children.map(m => [m.material.name, m.geometry]))
  const parts = new Map(plan.parts.map(p => [p.id, p]))
  for (const gate of plan.gates) {
    // Board edges are shared by several triangles, often with duplicate
    // vertices for hard normals. Only their bottom vertex can meet the soil.
    const columns = new Map()
    for (const leaf of gate.leaves) for (const id of leaf.partIds) {
      const part = parts.get(id)
      const g = meshes.get(part.material)
      const position = g.attributes.position
      const end = (part.triangleStart + part.triangleCount) * 3
      for (let i = part.triangleStart * 3; i < end; i++) {
        const k = g.index.array[i]
        const x = position.getX(k), z = position.getZ(k), y = position.getY(k)
        let row = columns.get(x)
        if (!row) columns.set(x, row = new Map())
        if (y < (row.get(z) ?? Infinity)) row.set(z, y)
      }
    }
    let clearance = Infinity
    for (const [x, row] of columns) for (const [z, y] of row) {
      clearance = Math.min(clearance, y - ground(x, z))
    }
    gate.clearance = clearance
  }
}

export function build(kind, points, options = {}, heightAt = () => 0) {
  const o = settings(options)
  const ground = (x, z) => {
    const y = heightAt(x, z)
    if (!Number.isFinite(y)) throw new TypeError('heightAt must return a finite local elevation.')
    return y
  }
  const route = prepare(points, o, ground)
  // The workshop compiler receives world coordinates. Its identity axis avoids
  // imposing one orientation on a path with several distinct fence returns.
  const f = workshop(kind, [{x: -1, z: 0}, {x: 1, z: 0}], o, ground)
  const { plan } = f
  Object.assign(plan, {
    anchors: route.anchors, closed: route.closed, axisLength: route.length, settings: o,
    posts: [], bays: [], gates: [], fasteners: [], width: jamb
  })
  for (const bay of route.bays) {
    if (bay.gate) plan.gates.push(emitGate(f, o, bay, route.gate))
    else plan.bays.push(emitBay(f, o, bay))
  }
  for (const post of route.posts) plan.posts.push(emitPost(f, post))
  if (route.gate && !plan.gates.length) throw new RangeError('Gate could not be positioned on this path.')
  const result = f.finish()
  measureClearance(result.group, plan, ground)
  return result
}
