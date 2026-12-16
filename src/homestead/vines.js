import { preparePath } from '../stone/path.js'
import { Assembly, along, beam, lerp, member, strand, tau, up, vec, xyz } from '../crossings/geometry.js'

const timber = 0xa3693e, dark = 0x7c4529, iron = 0x35433e, brass = 0xb3894c, wire = 0x515e59
const sides = [-1, 1]
const move = (p, dir, d) => p.clone().addScaledVector(dir, d)
const level = (p, y) => vec(p.x, y, p.z)
const join = (a, b, d) => move(a, along(a, b), d)

function settings(arbor, input) {
  function number(key, initial, min, max) {
    const value = input[key] === undefined ? initial : input[key]
    if (!Number.isFinite(value)) throw new TypeError('Expected a finite value for ' + key + '.')
    return Math.max(min, Math.min(max, value))
  }
  function choice(key, values) {
    const value = input[key] === undefined ? values[0] : input[key]
    if (!values.includes(value)) throw new RangeError('Choose ' + key + ' from ' + values.join(', ') + '.')
    return value
  }
  return {
    detail: choice('detail', ['full', 'low']), seed: input.seed ?? 7,
    width: arbor ? number('width', 3.2, 1.4, 4.8) : 0,
    height: arbor ? number('height', 2.65, 1.9, 3.8) : number('height', 1.85, .85, 3.2),
    bay: number('bay', arbor ? 2.4 : 2.1, arbor ? 1.1 : .9, 3.4),
    postWidth: arbor ? number('postWidth', .18, .12, .26) : number('postWidth', .14, .10, .22),
    rows: Math.round(number('rows', arbor ? 6 : 5, 2, arbor ? 10 : 8)),
    sag: number('sag', .045, 0, .15), wireDiameter: number('wireDiameter', .012, .006, .024),
    mount: arbor ? 'posts' : choice('mount', ['posts', 'wall']),
    side: arbor ? 'both' : choice('side', ['right', 'left']),
    standOff: arbor ? .065 : number('standOff', .12, .06, .30)
  }
}

// A wall path lies on the mounting face. An arbor path runs down the centre
// of the clear opening. A chord must stay outside the opening even on a bend.
function stations(path, o) {
  const { at, length, closed } = path
  const count = Math.max(closed ? 4 : 1, Math.round(length / o.bay))
  const result = [0]
  function add(a, b) {
    const s = (a + b) / 2
    let canSplit = b - a > .92
    let err = false
    for (const side of sides) {
      const offset = side * (o.width / 2 + o.postWidth + o.standOff)
      const p = at(a, offset), q = at(b, offset), m = at(s, offset)
      if (Math.min(Math.hypot(m.x - p.x, m.z - p.z), Math.hypot(m.x - q.x, m.z - q.z)) < o.postWidth * 1.75) {
        canSplit = false
      }
      if (Math.hypot(m.x - (p.x + q.x) / 2, m.z - (p.z + q.z) / 2) > .12) err = true
    }
    if (err && canSplit) { add(a, s); add(s, b) }
    else result.push(b)
  }
  for (let i = 0; i < count; i++) add(i * length / count, (i + 1) * length / count)
  return result.slice(0, closed ? -1 : undefined).map((s, i) => {
    const center = at(s), q = at(s, 1)
    const across = vec(q.x - center.x, 0, q.z - center.z).normalize()
    const forward = up.clone().cross(across)
    return { s, i, center, across, forward, at: (t, y) => move(level(center, y), across, t) }
  })
}

function post(model, frame, p, top, size, ground) {
  const floor = ground(p), base = floor + .107
  const options = { across: frame.across, bevel: .009 }
  const pad = beam(model, 'stone-pad', 'stone', 0xada18c, level(p, floor - .13), level(p, floor + .12),
    size * 1.58, size * 1.58, { ...options, bevel: .018 })
  model.plan.footings.push({ id: pad.id, position: xyz(level(p, floor)), embed: .13 })
  const shaft = beam(model, 'upright', 'wood', timber, level(p, base), level(p, top), size, size, options)
  beam(model, 'post-shoe', 'metal', iron, level(p, floor + .115), level(p, floor + .23),
    size + .023, size + .023, options)
  if (model.full) for (const sign of sides) {
    const seat = level(p, floor + .175)
    strand(model, 'shoe-bolt', brass,
      [.50, .64].map(k => move(seat, frame.across, sign * k * size)), .030,
      { material: 'metal', stripe: false, sides: 8 })
  }
  return shaft
}

// The wire passes through the eye's centre. The stem joins the back of the
// ring and the wall plate or post face, never the open centre of the eye.
function eye(model, center, normal, radial, diameter) {
  const r = Math.max(.017, diameter * .5 + .012)
  const cord = .0055
  const axis = normal.clone().cross(radial).normalize()
  const n = model.full ? 12 : 7, m = model.full ? 6 : 3
  return model.add('wire-eye', 'metal', iron, { center: xyz(center), radius: r }, batch => {
    let previous
    for (let i = 0; i <= n; i++) {
      const theta = i % n * tau / n
      const outward = normal.clone().multiplyScalar(Math.cos(theta)).addScaledVector(radial, Math.sin(theta))
      const origin = move(center, outward, r)
      const ring = []
      for (let j = 0; j <= m; j++) {
        const phi = j % m * tau / m
        const direction = outward.clone().multiplyScalar(Math.cos(phi)).addScaledVector(axis, Math.sin(phi))
        ring.push(batch.vertex(move(origin, direction, cord), direction, i / n * tau * r, j / m * tau * cord))
      }
      if (previous) for (let j = 0; j < m; j++) batch.quad(previous[j], ring[j], ring[j + 1], previous[j + 1])
      previous = ring
    }
  })
}

function attach(model, mount, o) {
  const { face, normal, radial, host } = mount
  const center = move(face, normal, o.standOff)
  // Seat the conductor on the lower inside rim, with a small bearing overlap.
  const eyeRadius = Math.max(.017, o.wireDiameter * .5 + .012)
  const eyeCenter = move(center, up, eyeRadius - .0055 - o.wireDiameter / 2 + .0007)
  const loop = eye(model, eyeCenter, normal, radial, o.wireDiameter)
  const back = move(eyeCenter, normal, -loop.radius)
  const stem = strand(model, 'stand-off', iron, [move(face, normal, -.014), back], .022,
    { material: 'metal', stripe: false, info: { eye: loop.id } })
  let support = host
  if (o.mount === 'wall') {
    const plate = move(face, normal, .008)
    const half = Math.min(.067, (o.height - .3) / (o.rows - 1) * .40)
    support = beam(model, 'wall-plate', 'metal', iron, move(plate, up, -half), move(plate, up, half),
      .018, .084, { across: normal, bevel: .004 })
    for (const sign of sides) {
      const p = move(face, up, sign * half * .65)
      const bolt = strand(model, 'wall-bolt', brass, [move(p, normal, -.042), move(p, normal, .029)], .019,
        { material: 'metal', stripe: false, sides: model.full ? 8 : 5 })
      model.plan.wallAnchors.push({ id: bolt.id, position: xyz(p), direction: xyz(normal), plate: support.id })
    }
    if (o.standOff > .09) {
      const base = move(plate, up, -half * .66)
      beam(model, 'bracket-gusset', 'metal', iron, base, lerp(plate, back, .73), .014, .02, { bevel: .002 })
    }
  } else if (model.full) {
    strand(model, 'washer', brass, [move(face, normal, -.004), move(face, normal, .009)], .051,
      { material: 'metal', stripe: false, sides: model.full ? 10 : 5 })
  }
  return { center, eye: loop.id, stem: stem.id, host: support.id, face, normal }
}

function train(model, mounts, o, location, row) {
  const anchors = mounts.map(m => attach(model, m, o))
  const points = [anchors[0].center], indices = [0]
  const spans = model.plan.closed ? anchors.length : anchors.length - 1
  for (let i = 0; i < spans; i++) {
    const a = anchors[i].center, b = anchors[(i + 1) % anchors.length].center
    const span = a.distanceTo(b)
    if (span < .10) throw new RangeError('Wire anchors overlap on the inside of the bend.')
    const sag = Math.min(o.sag, span * .13)
    const count = Math.max(4, Math.ceil(span / .20))
    for (let j = 1; j < count; j++) {
      const t = j / count
      points.push(lerp(a, b, t).addScaledVector(up, -4 * t * (1 - t) * sag))
    }
    indices.push(points.length)
    points.push(b)
  }
  const seam = model.plan.closed ? along(points.at(-2), points[1]) : undefined
  const run = strand(model, 'training-wire', wire, points, o.wireDiameter, {
    material: 'metal', sides: model.full ? 7 : 4, stripe: false, startSocket: seam, endSocket: seam,
    info: { location, row }
  })
  const guide = { id: run.id, points: points.map(xyz), radius: o.wireDiameter / 2, location, row }
  model.plan.guides.push(guide)
  for (const [i, a] of anchors.entries()) {
    model.plan.fasteners.push({
      id: a.eye, partId: a.eye, guideId: run.id, sampleIndex: indices[i], position: xyz(a.center),
      direction: xyz(a.normal), mountPoint: xyz(a.face), hostId: a.host, stemId: a.stem
    })
  }
  if (!model.plan.closed) for (const [a, b] of [[points[0], points[1]], [points.at(-1), points.at(-2)]]) {
    const length = Math.min(.088, a.distanceTo(b) * .78)
    const from = join(a, b, -.022), to = join(a, b, length)
    strand(model, 'tension-sleeve', brass, [from, to], o.wireDiameter + .016,
      { material: 'metal', stripe: false, sides: 6, info: { wire: run.id } })
  }
}

function trellis(model, frames, o, ground) {
  const sign = o.side === 'left' ? -1 : 1
  const supports = frames.map(frame => {
    const y = ground(frame.center), position = level(frame.center, y)
    const normal = frame.across.clone().multiplyScalar(sign)
    if (o.mount === 'wall') return { face: position, normal, radial: up }
    const crown = y + o.height + .14
    const host = post(model, frame, position, crown, o.postWidth, ground)
    beam(model, 'post-cap', 'wood', dark, level(position, crown - .012), level(position, crown + .03),
      o.postWidth + .03, o.postWidth + .03, { across: frame.across, bevel: .01 })
    return { face: move(position, normal, o.postWidth / 2), normal, radial: up, host }
  })
  for (let row = 0; row < o.rows; row++) {
    const y = .30 + row * (o.height - .30) / (o.rows - 1)
    train(model, supports.map(s => ({ ...s, face: move(s.face, up, y) })), o, o.side, row)
  }
}

function arbor(model, path, frames, o, ground) {
  const half = o.width / 2, offset = half + o.postWidth + .06
  const depth = o.postWidth * 1.12, cross = o.postWidth * .88
  function high(station) {
    const steps = Math.ceil(2 * offset / .24)
    let top = -Infinity
    for (let j = 0; j <= steps; j++) {
      top = Math.max(top, ground(path.at(station, offset * (2 * j / steps - 1))))
    }
    return top
  }
  const checks = Math.ceil(path.length / .22)
  let grade = Math.max(...frames.map(frame => high(frame.s)))
  for (let i = 0; i <= checks; i++) grade = Math.max(grade, high(i * path.length / checks))
  const underside = grade + o.height + .045
  const header = underside + depth + cross / 2 - .012
  const posts = frames.map(f => {
    const floor = high(f.s), top = floor + o.height
    const points = [f.at(-half, floor), f.at(half, floor), f.at(half, top), f.at(-half, top)]
    model.plan.passages.push({ id: 'portal-' + f.i, station: f.s, width: o.width, height: o.height,
      direction: xyz(f.forward), points: points.map(xyz) })
    const lintel = beam(model, 'lintel', 'wood', dark,
      f.at(-offset - .25, header), f.at(offset + .25, header), o.postWidth, cross,
      { bevel: .009 })
    const uprights = sides.map(side => {
      const footing = f.at(side * offset, 0)
      const shaft = post(model, f, footing, underside + .04, o.postWidth, ground)
      const axis = f.across.clone().multiplyScalar(side)
      const pivot = f.at(side * offset, underside - .11)
      strand(model, 'post-pin', brass, [.43, .56].map(k => move(pivot, axis, k * o.postWidth)),
        .042, { material: 'metal', stripe: false, sides: model.full ? 10 : 5 })
      return { shaft, axis, footing }
    })
    return { lintel, uprights }
  })

  const bays = path.closed ? frames.length : frames.length - 1
  for (let i = 0; i < bays; i++) {
    const pair = [frames[i], frames[(i + 1) % frames.length]]
    for (const side of sides) {
      const sections = pair.map(f => ({ center: f.at(side * offset, underside + depth / 2), across: f.across }))
      member(model, 'carrier', 'wood', dark, sections, o.postWidth * .92, depth, { bevel: .008 })
      const [a, b] = sections.map(section => section.center)
      const reach = Math.min(.61, a.distanceTo(b) * .33)
      if (reach < o.postWidth * 1.4) continue
      for (const [end, other] of [[a, b], [b, a]]) {
        const start = level(join(end, other, o.postWidth * .32), underside - reach * .83)
        const tip = level(join(end, other, reach), underside + .032)
        beam(model, 'knee-brace', 'wood', timber, start, tip, o.postWidth * .63, o.postWidth * .69)
      }
    }
  }
  for (let row = 0; row < o.rows; row++) {
    const t = (row / (o.rows - 1) - .5) * o.width
    train(model, frames.map((f, i) => ({
      face: f.at(t, header + cross / 2), normal: up, radial: f.across, host: posts[i].lintel
    })), o, 'canopy', row)
  }
  for (const [j, side] of sides.entries()) for (let row = 0; row < 3; row++) {
    train(model, posts.map(({ uprights }) => {
      const { shaft, axis, footing } = uprights[j]
      const y = ground(footing) + o.height * (.21 + row * .25)
      return { face: move(level(footing, y), axis, o.postWidth / 2), normal: axis, radial: up, host: shaft }
    }), o, side < 0 ? 'left' : 'right', row)
  }
}

/** Bare wire guides and real mounting hardware for host-side vine growth. */
export function build(kind, points, options = {}, heightAt = () => 0) {
  if (kind !== 'vineArbor' && kind !== 'wireTrellis') throw new RangeError('Unknown vine support kind.')
  const o = settings(kind === 'vineArbor', options)
  const path = preparePath(points, o.width ? o.width + 2 * o.postWidth + .12 : Math.max(.30, 2 * o.standOff))
  const { anchors, closed, length } = path
  const plan = { kind, anchors, closed, length, detail: o.detail, seed: o.seed, mount: o.mount,
    parts: [], footings: [], guides: [], fasteners: [], wallAnchors: [], passages: [] }
  const ground = p => {
    const y = heightAt(p.x, p.z)
    if (!Number.isFinite(y)) throw new TypeError('heightAt must return a finite height in metres.')
    return y
  }
  const frames = stations(path, o)
  // Reject a fold only when the actual offset footings or their anchors
  // would reverse order. A single tight pointer sample is harmless.
  const bayCount = path.closed ? frames.length : frames.length - 1
  for (let i = 0; i < bayCount; i++) {
    const a = frames[i], b = frames[(i + 1) % frames.length]
    for (const sign of sides) {
      const offset = o.width ? o.width / 2 + o.postWidth + .06 : 0
      const travel = b.at(sign * offset, 0).sub(a.at(sign * offset, 0))
      const clear = o.mount === 'wall' ? .11 : o.postWidth * 1.65
      if (travel.length() < clear || travel.dot(a.forward) < .09 || travel.dot(b.forward) < .09) {
        throw new RangeError('The inner supports overlap. Widen the turn or use a narrower opening.')
      }
    }
  }
  const model = new Assembly(plan)
  if (kind === 'vineArbor') arbor(model, path, frames, o, ground)
  else trellis(model, frames, o, ground)
  return model.compile()
}
