import { DoubleSide } from 'three'
import { Assembly, beam, member, random, strand, vec, xyz } from '../crossings/geometry.js'

const timber = 0x704830
const timberLight = 0x936743
const metal = 0x52615d
const stone = 0x8e8879
const glass = 0xa9c8bd
const film = 0xf0f0e7
const up = vec(0, 1, 0)
const EPS = 1e-8

function finite(value, name) {
  if (!Number.isFinite(value)) throw new TypeError('Expected a finite ' + name + '.')
  return value
}

function range(value, name, min, max, fallback) {
  const resolved = value === undefined ? fallback : finite(value, name)
  if (resolved < min || resolved > max)
    throw new RangeError('Choose ' + name + ' between ' + min + ' and ' + max + '.')
  return resolved
}

function settings(kind, points, options, heightAt) {
  if (kind !== 'greenhouse') throw new RangeError('Choose greenhouse as the structure kind.')
  if (!options || typeof options !== 'object' || Array.isArray(options))
    throw new TypeError('Expected an options object.')
  if (!Array.isArray(points) || points.length !== 2)
    throw new RangeError('A greenhouse needs two end-centres on one straight axis.')
  const [a, b] = points
  if (![a?.x, a?.z, b?.x, b?.z].every(Number.isFinite))
    throw new TypeError('Use finite greenhouse end-centres.')
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  if (length < 3 - EPS || length > 20 + EPS)
    throw new RangeError('Choose a greenhouse axis between 3 and 20 m.')
  if (typeof heightAt !== 'function') throw new TypeError('Expected a terrain height function.')

  const profile = options.profile ?? 'gable'
  if (!['gable', 'arched', 'tunnel'].includes(profile))
    throw new RangeError('Choose gable, arched or tunnel for the profile.')
  const defaultSkin = profile === 'tunnel' ? 'film' : 'glass'
  const skin = options.skin ?? defaultSkin
  if (!['glass', 'film'].includes(skin)) throw new RangeError('Choose glass or film for the skin.')
  const width = range(options.width, 'width', 2, 10, 3.6)
  const bay = range(options.bay, 'bay', .6, 3, 1.2)
  const height = range(options.height, 'height', 1.8, 6, profile === 'tunnel' ? 2.7 : 3.35)
  const eaveHeight = range(options.eaveHeight, 'eaveHeight', 1.4, 4, profile === 'gable' ? 2.3 : 2.2)
  if (profile !== 'tunnel' && height - eaveHeight < .35)
    throw new RangeError('Keep at least 0.35 m between the eave and ridge.')
  const plinthHeight = range(options.plinthHeight, 'plinthHeight', 0, .8, profile === 'tunnel' ? .06 : .32)
  const door = options.door ?? 'open'
  if (!['open', 'leaf', 'none'].includes(door)) throw new RangeError('Choose open, leaf or none for the door.')
  const doorAt = options.doorAt ?? 'start'
  if (!['start', 'end'].includes(doorAt)) throw new RangeError('Choose start or end for doorAt.')
  const doorWidth = range(options.doorWidth, 'doorWidth', .65, 1.8, 1)
  const requestedDoorHeight = range(options.doorHeight, 'doorHeight', 1.5, 2.65, 2.05)
  const roofVents = options.roofVents ?? false
  if (typeof roofVents !== 'boolean') throw new TypeError('Expected a boolean for roofVents.')
  if (roofVents && profile === 'tunnel') throw new RangeError('Roof vents are available on glazed profiles.')
  if (roofVents && skin !== 'glass') throw new RangeError('Roof vents require a glass skin.')
  const detail = options.detail ?? 'full'
  if (!['full', 'low'].includes(detail)) throw new TypeError('Expected full or low detail.')
  const seed = options.seed ?? 19
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new RangeError('Use an unsigned 32-bit seed.')

  return {
    a, b, length, profile, skin, width, bay, height, eaveHeight, plinthHeight,
    door, doorAt, doorWidth, requestedDoorHeight, roofVents, detail, seed, heightAt,
    bayCount: Math.max(1, Math.ceil(length / bay)),
    ventBayIndex: Math.floor(Math.max(1, Math.ceil(length / bay)) / 2),
  }
}

function measureFrame(s) {
  const { a, b, length, width, bayCount, profile, plinthHeight, heightAt } = s
  const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length
  // Local +Z points right when looking from the start toward the end.
  const rx = -dz, rz = dx
  const world = (station, across, y) => vec(a.x + station * dx + across * rx, y, a.z + station * dz + across * rz)
  const groundAt = (station, across) => {
    const p = world(station, across, 0)
    const y = heightAt(p.x, p.z)
    if (!Number.isFinite(y)) throw new TypeError('heightAt(x, z) must return finite elevations.')
    return y
  }
  const stations = Array.from({ length: bayCount + 1 }, (_, i) => length * i / bayCount)
  const heights = []
  for (const station of stations) {
    for (const across of [-width / 2, 0, width / 2]) heights.push(groundAt(station, across))
  }
  // Interior floor samples catch a small hump between the support stations.
  for (let i = 0; i < bayCount; i++) {
    const station = (stations[i] + stations[i + 1]) / 2
    for (const across of [-width / 2, -width / 4, 0, width / 4, width / 2])
      heights.push(groundAt(station, across))
  }
  const datum = Math.max(...heights)
  const eaveY = datum + s.eaveHeight
  const crownY = datum + s.height
  const doorHeight = Math.min(s.requestedDoorHeight, s.eaveHeight - .22, s.height - .32)
  if (s.door !== 'none' && doorHeight < 1.42)
    throw new RangeError('The sampled ground leaves too little clear height for the entrance.')
  const sections = stations.map(station => ({
    station,
    leftGround: xyz(world(station, -width / 2, groundAt(station, -width / 2))),
    rightGround: xyz(world(station, width / 2, groundAt(station, width / 2))),
    eaveLeft: xyz(world(station, -width / 2, eaveY)),
    crown: xyz(world(station, 0, crownY)),
    eaveRight: xyz(world(station, width / 2, eaveY)),
  }))
  return { dx, dz, rx, rz, world, groundAt, stations, datum, eaveY, crownY, doorHeight, sections, bayCount }
}

function crossProfile(s, frame, station) {
  const { width, profile, plinthHeight } = s
  const { world, groundAt, eaveY, crownY } = frame
  const base = across => groundAt(station, across) + plinthHeight
  if (profile === 'gable') {
    return [
      { across: -width / 2, y: base(-width / 2), name: 'leftBase' },
      { across: -width / 2, y: eaveY, name: 'leftEave' },
      { across: 0, y: crownY, name: 'ridge' },
      { across: width / 2, y: eaveY, name: 'rightEave' },
      { across: width / 2, y: base(width / 2), name: 'rightBase' },
    ].map(p => ({ ...p, point: world(station, p.across, p.y) }))
  }
  const steps = profile === 'tunnel' ? 20 : 24
  const sideY = across => profile === 'tunnel' ? base(across) : eaveY
  const first = { across: -width / 2, y: groundAt(station, -width / 2) + plinthHeight }
  const last = { across: width / 2, y: groundAt(station, width / 2) + plinthHeight }
  const points = []
  if (profile === 'arched') points.push(first, { across: -width / 2, y: eaveY })
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, across = -width / 2 + width * t
    const normalized = 2 * t - 1
    const crown = Math.sqrt(Math.max(0, 1 - normalized * normalized))
    const baseLine = (1 - t) * sideY(-width / 2) + t * sideY(width / 2)
    const y = profile === 'arched'
      ? eaveY + (crownY - eaveY) * crown
      : baseLine + (crownY - baseLine) * crown
    points.push({ across, y })
  }
  if (profile === 'arched') points.push({ across: width / 2, y: eaveY })
  points.push(last)
  // Collapse coincident endpoints at the arch spring to keep the surface clean.
  const compact = points.filter((p, i) => !i || Math.hypot(p.across - points[i - 1].across, p.y - points[i - 1].y) > 1e-5)
  return compact.map((p, i) => ({ ...p, name: i === 0 ? 'leftBase' : i === compact.length - 1 ? 'rightBase' : undefined,
    point: world(station, p.across, p.y) }))
}

function sectionAt(s, frame, station, across) {
  const { width, profile, plinthHeight } = s
  const y0 = frame.groundAt(station, -width / 2) + plinthHeight
  const y1 = frame.groundAt(station, width / 2) + plinthHeight
  const t = Math.max(0, Math.min(1, (across + width / 2) / width))
  if (profile === 'gable') {
    const y = Math.abs(across) <= EPS ? frame.crownY
      : frame.eaveY + (frame.crownY - frame.eaveY) * (1 - Math.abs(across) / (width / 2))
    return frame.world(station, across, y)
  }
  const normalized = 2 * t - 1
  const arch = Math.sqrt(Math.max(0, 1 - normalized * normalized))
  if (profile === 'arched') {
    if (Math.abs(across) >= width / 2 - EPS) return frame.world(station, across, frame.eaveY)
    return frame.world(station, across, frame.eaveY + (frame.crownY - frame.eaveY) * arch)
  }
  return frame.world(station, across, (1 - t) * y0 + t * y1 + (frame.crownY - ((1 - t) * y0 + t * y1)) * arch)
}

function normalFor(a, b, c) {
  return b.clone().sub(a).cross(c.clone().sub(a)).normalize()
}

function seededTone(color, seed, index) {
  const tone = .96 + random(seed ^ Math.imul(index + 1, 8191)) * .08
  const channel = shift => Math.min(255, Math.round(((color >> shift) & 255) * tone))
  return (channel(16) << 16) | (channel(8) << 8) | channel(0)
}

function panel(model, role, material, color, corners, uvSize, info = {}) {
  const area1 = corners[1].clone().sub(corners[0]).cross(corners[2].clone().sub(corners[0]))
  const area2 = corners[2].clone().sub(corners[0]).cross(corners[3].clone().sub(corners[0]))
  if (area1.lengthSq() < 1e-10 || area2.lengthSq() < 1e-10) return null
  const [u, v] = uvSize
  const tint = seededTone(color, model.plan.seed, model.plan.parts.length)
  return model.add(role, material, tint, info, batch => {
    const greenhouse = model.plan.greenhouse
    const verticalTone = point => {
      if (material !== 'glass' && material !== 'film') return 1
      const height = Math.max(0, Math.min(1, (point.y - greenhouse.floorY) / (greenhouse.crownY - greenhouse.floorY)))
      // A restrained sky wash gives translucent panels a readable height gradient.
      return (material === 'glass' ? .88 : .94) + height * (material === 'glass' ? .16 : .08)
    }
    const triangle = (a, b, c, uvA, uvB, uvC) => {
      const n = normalFor(a, b, c)
      const ia = batch.vertex(a, n, uvA[0], uvA[1], verticalTone(a))
      const ib = batch.vertex(b, n, uvB[0], uvB[1], verticalTone(b))
      const ic = batch.vertex(c, n, uvC[0], uvC[1], verticalTone(c))
      batch.indices.push(ia, ib, ic)
    }
    triangle(corners[0], corners[1], corners[2], [0, 0], [u, 0], [u, v])
    triangle(corners[0], corners[2], corners[3], [0, 0], [u, v], [0, v])
  })
}

function addMember(model, role, material, color, centers, across, width, height, info = {}) {
  const sections = centers.map(center => ({ center, across: across.clone(), vertical: up.clone() }))
  return member(model, role, material, color, sections, width, height, { info, bevel: model.full ? .006 : 0 })
}

function frameMembers(model, s, frame) {
  const { width, profile, plinthHeight } = s
  const metalFrame = profile !== 'gable'
  const frameMaterial = metalFrame ? 'metal' : 'wood'
  const frameColor = metalFrame ? metal : timber
  const across = vec(frame.rx, 0, frame.rz)
  const stations = frame.stations

  // Footings and independent cross frames follow the actual terrain at each leg.
  for (const station of stations) {
    for (const side of [-1, 1]) {
      const acrossValue = side * width / 2
      const ground = frame.groundAt(station, acrossValue)
      const p = frame.world(station, acrossValue, ground)
      const footing = beam(model, 'footing', 'stone', stone,
        p.clone().addScaledVector(up, -.18), p, .22, .22,
        { info: { station, side, embed: .18 } })
      model.plan.footings.push({ id: footing.id, position: xyz(p), embed: .18 })
      const sill = frame.world(station, acrossValue, ground + plinthHeight)
      if (profile === 'gable') {
        beam(model, 'frame-post', frameMaterial, frameColor, sill,
          frame.world(station, acrossValue, frame.eaveY), .075, .085,
          { info: { station, side } })
      } else {
        const ribBase = frame.world(station, acrossValue, ground + plinthHeight)
        if (plinthHeight > .035)
          beam(model, 'arch-post', frameMaterial, frameColor, p, ribBase, .055, .055,
            { info: { station, side } })
      }
    }
    const ring = crossProfile(s, frame, station).map(p => p.point)
    if (profile === 'gable') {
      const left = frame.world(station, -width / 2, frame.eaveY)
      const ridge = frame.world(station, 0, frame.crownY)
      const right = frame.world(station, width / 2, frame.eaveY)
      const ridgeInset = .04
      const leftEnd = ridge.clone().add(left.clone().sub(ridge).normalize().multiplyScalar(ridgeInset))
      const rightEnd = ridge.clone().add(right.clone().sub(ridge).normalize().multiplyScalar(ridgeInset))
      beam(model, 'gable-rafter', 'wood', timberLight, left, leftEnd, .09, .065,
        { info: { station, side: 'left' } })
      beam(model, 'gable-rafter', 'wood', timberLight, rightEnd, right, .09, .065,
        { info: { station, side: 'right' } })
      beam(model, 'tie-beam', 'wood', timber, left, right, .12, .10,
        { info: { station } })
    } else {
      const path = ring.map(p => p.clone())
      strand(model, 'arch-rib', frameColor, path, metalFrame ? .055 : .065,
        { material: frameMaterial, stripe: false, sides: model.full ? 10 : 6,
          info: { station, profile } })
    }
  }

  // Longitudinal members are single planned parts, with measured support elevations.
  for (const side of [-1, 1]) {
    const z = side * width / 2
    for (let i = 0; i < stations.length - 1; i++) {
      const a = stations[i] + .045, b = stations[i + 1] - .045
      const baseCenters = [a, b].map(station => frame.world(station, z, frame.groundAt(station, z) + plinthHeight))
      addMember(model, 'base-rail', frameMaterial, frameColor, baseCenters, across, .075, .075,
        { side, bay: i })
    }
    const midCenters = stations.map(station => {
      const base = frame.groundAt(station, z) + plinthHeight
      return frame.world(station, z, base + (frame.eaveY - base) * .54)
    })
    if (profile !== 'tunnel')
      addMember(model, 'side-rail', frameMaterial, frameColor, midCenters, across, .052, .05, { side, fraction: .54 })
    if (profile === 'gable') {
      const eaveCenters = stations.map(station => frame.world(station, z, frame.eaveY))
      addMember(model, 'eave-rail', frameMaterial, frameColor, eaveCenters, across, .07, .065, { side })
      for (const fraction of [.34, .68]) {
        const centers = stations.map(station => sectionAt(s, frame, station,
          side * width / 2 * (1 - fraction)))
        addMember(model, 'roof-purlin', frameMaterial, frameColor, centers, across, .052, .045,
          { side, fraction })
      }
    }
  }

  if (profile === 'gable') {
    addMember(model, 'ridge-purlin', 'wood', timber, stations.map(station => frame.world(station, 0, frame.crownY)),
      across, .075, .065, { station: 'ridge' })
  } else {
    const divisions = profile === 'tunnel' ? 8 : 10
    for (let i = 1; i < divisions; i++) {
      const acrossValue = -width / 2 + width * i / divisions
      const centers = stations.map(station => sectionAt(s, frame, station, acrossValue))
      addMember(model, 'purlin', frameMaterial, frameColor, centers, across, .045, .045,
        { across: acrossValue })
    }
  }

  // Bracing closes the first and last side bays without crossing the entrance.
  if (stations.length > 2) {
    for (const endIndex of [0, stations.length - 1]) {
      const neighbor = endIndex === 0 ? 1 : endIndex - 1
      for (const side of [-1, 1]) {
        let a, b
        if (profile === 'tunnel') {
          // A tunnel has no vertical eave. Set each diagonal on the measured
          // hoop/purlin intersections; the straight brace chord sits inside the arch.
          a = sectionAt(s, frame, stations[endIndex], side * width * .375)
          b = sectionAt(s, frame, stations[neighbor], side * width * .125)
        } else {
          const z = side * width / 2
          a = frame.world(stations[endIndex], z, frame.groundAt(stations[endIndex], z) + plinthHeight + .12)
          b = frame.world(stations[neighbor], z, frame.eaveY - .15)
        }
        beam(model, 'brace', frameMaterial, frameColor, a, b, .045, .045,
          { info: { side, end: endIndex === 0 ? 'start' : 'end' } })
      }
    }
  }
}

function addGlassWall(model, s, frame, stationA, stationB, side) {
  const { width, plinthHeight, skin } = s
  const z = side * width / 2
  const role = skin === 'film' ? 'film-sheet' : 'glass-pane'
  const material = skin === 'film' ? 'film' : 'glass'
  const tint = skin === 'film' ? film : glass
  const rows = 2
  for (let row = 0; row < rows; row++) {
    const fractionA = row / rows, fractionB = (row + 1) / rows
    const baseA = frame.groundAt(stationA, z) + plinthHeight
    const baseB = frame.groundAt(stationB, z) + plinthHeight
    const top = frame.eaveY - .08
    const yA0 = baseA + (top - baseA) * fractionA + .012
    const yA1 = baseA + (top - baseA) * fractionB - .012
    const yB0 = baseB + (top - baseB) * fractionA + .012
    const yB1 = baseB + (top - baseB) * fractionB - .012
    if (Math.min(yA1 - yA0, yB1 - yB0) < .035) continue
    const p0 = frame.world(stationA + .045, z, yA0)
    const p1 = frame.world(stationB - .045, z, yB0)
    const p2 = frame.world(stationB - .045, z, yB1)
    const p3 = frame.world(stationA + .045, z, yA1)
    panel(model, role, material, tint, [p0, p1, p2, p3], [stationB - stationA - .09, Math.max(yA1 - yA0, yB1 - yB0)],
      { side, bay: Math.round(stationA / ((stationB - stationA) || 1)), row })
  }
}

function addGableRoofPanes(model, s, frame, stationA, stationB, side) {
  const { width, skin } = s
  const role = skin === 'film' ? 'film-sheet' : 'glass-pane'
  const material = skin === 'film' ? 'film' : 'glass'
  const tint = skin === 'film' ? film : glass
  const segments = 3
  const bayIndex = Math.round(stationA / (s.length / s.bayCount))
  const ventBay = s.roofVents && side === 1 && bayIndex === s.ventBayIndex
  for (let j = 0; j < segments; j++) {
    // The vent sash replaces this pane. It never sits on top of a second glass layer.
    if (ventBay && j === 1) continue
    const f0 = j / segments + .015, f1 = (j + 1) / segments - .015
    const across0 = side * width / 2 * (1 - f0)
    const across1 = side * width / 2 * (1 - f1)
    const a0 = sectionAt(s, frame, stationA + .045, across0)
    const a1 = sectionAt(s, frame, stationA + .045, across1)
    const b0 = sectionAt(s, frame, stationB - .045, across0)
    const b1 = sectionAt(s, frame, stationB - .045, across1)
    panel(model, role, material, tint, [a0, b0, b1, a1],
      [stationB - stationA - .09, Math.hypot(a1.x - a0.x, a1.y - a0.y)],
      { side, bay: stationA, roofRow: j })
  }
}

function addCurvedPanes(model, s, frame, stationA, stationB) {
  const { profile, width, skin } = s
  const divisions = profile === 'tunnel' ? 8 : 10
  const role = skin === 'film' ? 'film-sheet' : 'glass-pane'
  const material = skin === 'film' ? 'film' : 'glass'
  const tint = skin === 'film' ? film : glass
  const bayIndex = Math.round(stationA / (s.length / s.bayCount))
  const ventBay = s.roofVents && profile === 'arched' && bayIndex === s.ventBayIndex
  for (let j = 0; j < divisions; j++) {
    if (ventBay && j === Math.floor(divisions / 2) - 1) continue
    const t0 = j / divisions + .012, t1 = (j + 1) / divisions - .012
    const z0 = -width / 2 + width * t0, z1 = -width / 2 + width * t1
    const p0 = sectionAt(s, frame, stationA + .045, z0)
    const p1 = sectionAt(s, frame, stationB - .045, z0)
    const p2 = sectionAt(s, frame, stationB - .045, z1)
    const p3 = sectionAt(s, frame, stationA + .045, z1)
    const arcLength = Math.hypot(p3.x - p0.x, p3.y - p0.y, p3.z - p0.z)
    panel(model, role, material, tint, [p0, p1, p2, p3], [stationB - stationA - .09, arcLength],
      { bay: stationA, acrossStart: z0, acrossEnd: z1 })
  }
}

function addPlinthPanes(model, s, frame, stationA, stationB, side) {
  if (s.plinthHeight < .04) return
  const z = side * s.width / 2
  const a0 = frame.groundAt(stationA, z), a1 = frame.groundAt(stationB, z)
  const p0 = frame.world(stationA + .018, z, a0)
  const p1 = frame.world(stationB - .018, z, a1)
  const p2 = frame.world(stationB - .018, z, a1 + s.plinthHeight)
  const p3 = frame.world(stationA + .018, z, a0 + s.plinthHeight)
  const corners = side < 0 ? [p0, p3, p2, p1] : [p0, p1, p2, p3]
  panel(model, 'plinth-panel', 'stone', stone, corners, [stationB - stationA - .036, s.plinthHeight], { side, bay: stationA })
}

function topAtAcross(s, frame, station, across) {
  const w = s.width, normalized = Math.max(-1, Math.min(1, 2 * across / w))
  if (s.profile === 'gable') return frame.eaveY + (frame.crownY - frame.eaveY) * (1 - Math.abs(normalized))
  const arch = Math.sqrt(Math.max(0, 1 - normalized * normalized))
  if (s.profile === 'arched') return Math.abs(normalized) > .999 ? frame.eaveY : frame.eaveY + (frame.crownY - frame.eaveY) * arch
  const t = (normalized + 1) / 2
  const baseA = frame.groundAt(station, -w / 2) + s.plinthHeight
  const baseB = frame.groundAt(station, w / 2) + s.plinthHeight
  const base = baseA * (1 - t) + baseB * t
  return base + (frame.crownY - base) * arch
}

function addEndPanels(model, s, frame, end) {
  const { width, profile, skin, plinthHeight, door, doorAt, doorWidth } = s
  const station = end === 'start' ? 0 : s.length
  const panelStation = end === 'start' ? .035 : s.length - .035
  const role = skin === 'film' ? 'film-sheet' : 'glass-pane'
  const material = skin === 'film' ? 'film' : 'glass'
  const tint = skin === 'film' ? film : glass
  const doorHere = door !== 'none' && doorAt === end
  const halfDoor = doorWidth / 2
  const breaks = new Set([-width / 2, width / 2])
  const divisions = profile === 'gable' ? 8 : profile === 'tunnel' ? 10 : 12
  for (let i = 1; i < divisions; i++) breaks.add(-width / 2 + width * i / divisions)
  if (doorHere) { breaks.add(-halfDoor); breaks.add(halfDoor) }
  const across = [...breaks].sort((a, b) => a - b)
  const mullionMaterial = profile === 'gable' ? 'wood' : 'metal'
  const mullionColor = profile === 'gable' ? timberLight : metal
  if (profile === 'gable') for (const z of across.slice(1, -1)) {
    if (doorHere && Math.abs(z) <= halfDoor + .035) continue
    const bottom = frame.groundAt(station, z) + plinthHeight
    const top = topAtAcross(s, frame, station, z)
    if (top - bottom < .12) continue
    beam(model, 'end-mullion', mullionMaterial, mullionColor,
      frame.world(station, z, bottom), frame.world(station, z, top), .045, .045,
      { info: { end, across: z } })
  }
  for (let i = 0; i < across.length - 1; i++) {
    const z0 = across[i] + .012, z1 = across[i + 1] - .012
    if (z1 - z0 < .025) continue
    const mid = (z0 + z1) / 2
    const inDoor = doorHere && Math.abs(mid) < halfDoor - .005
    const floor0 = frame.groundAt(station, z0)
    const floor1 = frame.groundAt(station, z1)
    const base0 = floor0 + plinthHeight, base1 = floor1 + plinthHeight
    const top0 = topAtAcross(s, frame, station, z0)
    const top1 = topAtAcross(s, frame, station, z1)
    const doorTop0 = floor0 + frame.doorHeight
    const doorTop1 = floor1 + frame.doorHeight
    const paneBottom0 = inDoor ? Math.max(base0, doorTop0) : base0
    const paneBottom1 = inDoor ? Math.max(base1, doorTop1) : base1
    const a = frame.world(panelStation, z0, paneBottom0 + .012)
    const b = frame.world(panelStation, z1, paneBottom1 + .012)
    const c = frame.world(panelStation, z1, top1 - .025)
    const d = frame.world(panelStation, z0, top0 - .025)
    if (c.y > b.y + .035 && d.y > a.y + .035) {
      panel(model, role, material, tint, [a, b, c, d], [z1 - z0, Math.max(c.y - b.y, d.y - a.y)],
        { end, acrossStart: z0, acrossEnd: z1, aboveDoor: inDoor })
    }
    if (!inDoor && plinthHeight > .04) {
      const q0 = frame.world(panelStation, z0, floor0 + .012)
      const q1 = frame.world(panelStation, z1, floor1 + .012)
      const q2 = frame.world(panelStation, z1, base1 - .012)
      const q3 = frame.world(panelStation, z0, base0 - .012)
      const corners = end === 'start' ? [q0, q1, q2, q3] : [q0, q3, q2, q1]
      panel(model, 'plinth-panel', 'stone', stone, corners, [z1 - z0, plinthHeight], { end })
    }
  }
  if (doorHere) {
    const left = frame.world(station, -halfDoor, frame.groundAt(station, -halfDoor))
    const right = frame.world(station, halfDoor, frame.groundAt(station, halfDoor))
    const topLeft = frame.world(station, -halfDoor, left.y + frame.doorHeight)
    const topRight = frame.world(station, halfDoor, right.y + frame.doorHeight)
    const jambColor = profile === 'gable' ? timberLight : metal
    const jambMaterial = profile === 'gable' ? 'wood' : 'metal'
    for (const [side, position] of [['left', left], ['right', right]]) {
      const footing = beam(model, 'footing', 'stone', stone,
        position.clone().addScaledVector(up, -.14), position, .18, .18,
        { info: { station, side: 'door-' + side, embed: .14 } })
      model.plan.footings.push({ id: footing.id, position: xyz(position), embed: .14 })
    }
    beam(model, 'door-jamb', jambMaterial, jambColor, left, topLeft, .09, .085, { info: { end, side: 'left' } })
    beam(model, 'door-jamb', jambMaterial, jambColor, right, topRight, .09, .085, { info: { end, side: 'right' } })
    beam(model, 'door-header', jambMaterial, jambColor, topLeft, topRight, .12, .11,
      { info: { end, clearWidth: doorWidth, clearHeight: frame.doorHeight } })
    if (door === 'leaf') {
      const inset = .07
      const p0 = frame.world(station + (end === 'start' ? .018 : -.018), -halfDoor + inset, left.y + .04)
      const p1 = frame.world(station + (end === 'start' ? .018 : -.018), halfDoor - inset, right.y + .04)
      const p2 = frame.world(station + (end === 'start' ? .018 : -.018), halfDoor - inset, right.y + frame.doorHeight - .06)
      const p3 = frame.world(station + (end === 'start' ? .018 : -.018), -halfDoor + inset, left.y + frame.doorHeight - .06)
      const doorMaterial = skin === 'film' ? 'film' : 'glass'
      panel(model, 'door-leaf', doorMaterial, skin === 'film' ? film : glass, [p0, p1, p2, p3],
        [doorWidth - inset * 2, frame.doorHeight - .1], { end, hingeSide: 'left' })
      beam(model, 'door-handle', 'metal', metal,
        frame.world(station + (end === 'start' ? .055 : -.055), halfDoor - inset - .055, left.y + frame.doorHeight * .52),
        frame.world(station + (end === 'start' ? .055 : -.055), halfDoor - inset - .055, left.y + frame.doorHeight * .52 + .08),
        .018, .018, { info: { end } })
    }
    const threshold = frame.world(station, 0, frame.groundAt(station, 0) + .015)
    const direction = end === 'start' ? vec(-frame.dx, 0, -frame.dz) : vec(frame.dx, 0, frame.dz)
    model.plan.connectors.push({ id: end, position: xyz(threshold), direction: xyz(direction), width: doorWidth })
    const clearOpening = [xyz(left), xyz(right), xyz(topRight), xyz(topLeft)]
    const leafPart = door === 'leaf' ? model.plan.parts.find(part => part.role === 'door-leaf' && part.end === end) : null
    model.plan.greenhouse.door = {
      end, mode: door, width: doorWidth, height: frame.doorHeight,
      threshold: xyz(threshold), leftJamb: xyz(left), rightJamb: xyz(right),
      topLeft: xyz(topLeft), topRight: xyz(topRight), clearOpening,
      leafId: leafPart?.id ?? null, obstruction: leafPart ? { id: leafPart.id, bounds: leafPart.bounds } : null,
    }
  } else {
    const direction = end === 'start' ? vec(-frame.dx, 0, -frame.dz) : vec(frame.dx, 0, frame.dz)
    model.plan.connectors.push({ id: end, position: xyz(frame.world(station, 0, frame.groundAt(station, 0) + .015)), direction: xyz(direction), width: 0 })
  }
}

function addRoofVents(model, s, frame) {
  if (!s.roofVents) return []
  const vents = []
  const start = s.length * s.ventBayIndex / s.bayCount + .06
  const end = s.length * (s.ventBayIndex + 1) / s.bayCount - .06
  let across0, across1, side = 1
  if (s.profile === 'gable') {
    across0 = s.width / 2 * (1 - (1 / 3 + .015))
    across1 = s.width / 2 * (1 - (2 / 3 - .015))
  } else {
    const divisions = 10
    const j = Math.floor(divisions / 2) - 1
    across0 = -s.width / 2 + s.width * j / divisions + .012 * s.width
    across1 = -s.width / 2 + s.width * (j + 1) / divisions - .012 * s.width
  }
  const corners = [
    sectionAt(s, frame, start, across0).addScaledVector(up, .025),
    sectionAt(s, frame, end, across0).addScaledVector(up, .025),
    sectionAt(s, frame, end, across1).addScaledVector(up, .025),
    sectionAt(s, frame, start, across1).addScaledVector(up, .025),
  ]
  const p0 = sectionAt(s, frame, start, across0)
  const p1 = sectionAt(s, frame, end, across0)
  const hinge = strand(model, 'roof-vent-hinge', metal, [p0, p1], .014,
    { material: 'metal', stripe: false, sides: 6 })
  const leaf = panel(model, 'roof-vent-leaf', 'glass', glass, corners,
    [end - start, Math.abs(across1 - across0)], { side, stationStart: start, stationEnd: end })
  vents.push({ id: leaf?.id, hingeId: hinge.id, from: xyz(p0), to: xyz(p1), corners: corners.map(xyz) })
  return vents
}

export function buildGreenhouse(kind, points, options = {}, heightAt = () => 0, site) {
  const s = settings(kind, points, options, heightAt)
  const frame = measureFrame(s)
  const { width, length, profile, skin } = s
  frame.sections = frame.sections.map(section => ({
    ...section,
    profile: crossProfile(s, frame, section.station).map(point => ({
      ...(point.name ? { name: point.name } : {}), across: point.across, point: xyz(point.point),
    })),
  }))
  const model = new Assembly({
    kind, anchors: points, closed: false, axisLength: length, seed: s.seed, detail: s.detail,
    width, parts: [], footings: [], connectors: [], surfaces: [],
    greenhouse: {
      profile, skin, length, width, bay: length / frame.bayCount, bayCount: frame.bayCount,
      eaveY: frame.eaveY, crownY: frame.crownY, floorY: frame.datum,
      door: null, sections: frame.sections, vents: [],
    },
  })
  frameMembers(model, s, frame)
  for (let i = 0; i < frame.stations.length - 1; i++) {
    const a = frame.stations[i], b = frame.stations[i + 1]
    if (profile === 'gable') {
      for (const side of [-1, 1]) {
        addPlinthPanes(model, s, frame, a, b, side)
        addGlassWall(model, s, frame, a, b, side)
        addGableRoofPanes(model, s, frame, a, b, side)
      }
    } else {
      addCurvedPanes(model, s, frame, a, b)
      if (profile === 'arched') {
        for (const side of [-1, 1]) addPlinthPanes(model, s, frame, a, b, side)
      }
    }
  }
  addEndPanels(model, s, frame, 'start')
  addEndPanels(model, s, frame, 'end')
  model.plan.greenhouse.vents = addRoofVents(model, s, frame)

  const floor = [
    frame.world(0, -width / 2, frame.groundAt(0, -width / 2)),
    frame.world(length, -width / 2, frame.groundAt(length, -width / 2)),
    frame.world(length, width / 2, frame.groundAt(length, width / 2)),
    frame.world(0, width / 2, frame.groundAt(0, width / 2)),
  ].map(xyz)
  const floorSections = []
  const floorRows = 4
  for (let i = 0; i < frame.stations.length - 1; i++) {
    for (let row = 0; row < floorRows; row++) {
      const z0 = -width / 2 + width * row / floorRows
      const z1 = -width / 2 + width * (row + 1) / floorRows
      const a = frame.stations[i], b = frame.stations[i + 1]
      const points = [
        frame.world(a, z0, frame.groundAt(a, z0)),
        frame.world(b, z0, frame.groundAt(b, z0)),
        frame.world(b, z1, frame.groundAt(b, z1)),
        frame.world(a, z1, frame.groundAt(a, z1)),
      ].map(xyz)
      const surface = { id: `greenhouse-floor-${i}-${row}`, role: 'greenhouse-floor', points }
      model.plan.surfaces.push(surface)
      floorSections.push(surface)
    }
  }
  model.plan.greenhouse.floor = floor
  model.plan.greenhouse.floorSections = floorSections

  const { group, plan } = model.compile()
  if (plan.greenhouse.door?.leafId) {
    const leaf = plan.parts.find(part => part.id === plan.greenhouse.door.leafId)
    if (leaf) plan.greenhouse.door.obstruction.bounds = leaf.bounds
  }
  for (const mesh of group.children) {
    if (mesh.name === 'glass' || mesh.name === 'film') {
      mesh.material.transparent = true
      mesh.material.opacity = mesh.name === 'film' ? .38 : .38
      mesh.material.depthWrite = false
      mesh.material.side = DoubleSide
      mesh.material.roughness = mesh.name === 'film' ? .72 : .3
      mesh.material.metalness = 0
      mesh.material.needsUpdate = true
      // Glass and film do not cast an opaque shadow. The frame carries the structure shadow.
      mesh.castShadow = false
      mesh.receiveShadow = false
    }
  }
  return { group, plan }
}
