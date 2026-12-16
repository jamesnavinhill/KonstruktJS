import { BufferAttribute, BufferGeometry, Group } from 'three'
import { gateClearWidth } from './fence.js'

function checkAngle(angle) {
  if (!Number.isFinite(angle)) throw new TypeError('Expected a finite gate angle in degrees.')
  if (Math.abs(angle) > 105) throw new RangeError('Gate angles must lie between -105 and 105 degrees.')
}

const point = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)

// Validate all ownership and index ranges before allocating any GPU resources.
// Batch 0 holds the fence and the fixed halves of the hinges.
function splitPlan(model) {
  const {plan, group} = model ?? {}
  if (!['yardFence', 'estateFence', 'gardenPortal'].includes(plan?.kind)
    || !group?.isGroup || !Array.isArray(plan.parts) || plan.gates?.length !== 1)
    throw new TypeError('Use a yardFence, estateFence or gardenPortal with a single or double gate.')
  const [gate] = plan.gates
  if (!Number.isFinite(gate?.width) || gate.width <= 0 || !Array.isArray(gate.leaves)
    || ![1, 2].includes(gate.leaves.length)) throw new TypeError('Invalid gate layout.')
  const maxAngle = gate.maxAngle ?? 105
  if (!Number.isFinite(maxAngle) || maxAngle < 0 || maxAngle > 105) throw new RangeError('Invalid gate swing.')
  const moving = new Map()
  for (const [i, leaf] of gate.leaves.entries()) {
    if (!leaf?.id || (i && gate.leaves[0].id === leaf.id) || !point(leaf.hinge) || !point(leaf.tip) || !Number.isFinite(leaf.width)
      || leaf.width <= 0 || !Array.isArray(leaf.partIds) || !leaf.partIds.length)
      throw new TypeError('Invalid gate leaf.')
    checkAngle(leaf.angle)
    if (Math.abs(leaf.angle) > maxAngle) throw new RangeError('Gate angle exceeds the available swing.')
    for (const id of leaf.partIds) {
      if (moving.has(id)) throw new TypeError('A gate part cannot belong to two leaves.')
      moving.set(id, i + 1)
    }
  }
  const batches = new Map()
  for (const mesh of group.children) {
    if (!mesh.isMesh || !mesh.geometry?.index || !mesh.material?.isMaterial || batches.has(mesh.name))
      throw new TypeError('Expected the original indexed gate batches.')
    const sections = Array.from({length: 1 + gate.leaves.length}, () => [])
    batches.set(mesh.name, {mesh, sections, count: 0})
  }
  for (const part of plan.parts) {
    const batch = batches.get(part.material)
    if (!batch || batch.count !== part.triangleStart || !Number.isInteger(part.triangleCount) || part.triangleCount < 1)
      throw new TypeError('Invalid gate triangle range.')
    const slot = moving.get(part.id) ?? 0
    if (slot ? gate.leaves[slot - 1].id !== part.parent : gate.leaves.some(leaf => leaf.id === part.parent))
      throw new TypeError('Invalid gate part ownership.')
    batch.sections[slot].push(part)
    batch.count += part.triangleCount
    moving.delete(part.id)
  }
  if (moving.size) throw new TypeError('Missing gate parts.')
  for (const {mesh, count} of batches.values()) {
    if (count * 3 !== mesh.geometry.index.count) throw new TypeError('Incomplete gate triangle ranges.')
  }
  return {gate, batches, maxAngle}
}

// Each section gets compact, owned buffers. Sharing a source attribute here
// would also share its GPU lifetime when either geometry is disposed.
function sectionMesh(source, parts, pivot) {
  const input = source.geometry
  const mesh = source.clone(false)
  if (pivot) mesh.position.sub(pivot)
  // A stone wall or an unshared timber leaf already fills its own batch.
  // Keep the index order and copy its typed buffers directly.
  if (parts.reduce((n, p) => n + p.triangleCount, 0) * 3 === input.index.count) {
    mesh.geometry = input.clone()
    return mesh
  }
  const geometry = new BufferGeometry()
  const vertices = new Map()
  const indices = []
  for (const part of parts) {
    const end = (part.triangleStart + part.triangleCount) * 3
    for (let i = part.triangleStart * 3; i < end; i++) {
      const index = input.index.array[i]
      if (!vertices.has(index)) vertices.set(index, vertices.size)
      indices.push(vertices.get(index))
    }
  }
  geometry.setIndex(indices)
  for (const [key, attr] of Object.entries(input.attributes)) {
    const array = new attr.array.constructor(vertices.size * attr.itemSize)
    const out = new BufferAttribute(array, attr.itemSize, attr.normalized)
    for (const [from, to] of vertices) out.copyAt(to, attr, from)
    geometry.setAttribute(key, out)
  }
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  mesh.geometry = geometry
  return mesh
}

/** A local-space view of a built gate. The source owns all materials. */
export function createGateRig(model) {
  const {gate, batches, maxAngle} = splitPlan(model)
  const group = model.group.clone(false)
  const leaves = gate.leaves.map(({id, angle, hinge, tip}) => {
    const pivot = new Group()
    pivot.name = id
    pivot.position.copy(hinge)
    group.add(pivot)
    return {id, group: pivot, angle, hinge: {...hinge}, tip: {...tip}}
  })
  const buffers = []
  for (const {mesh, sections} of batches.values()) {
    for (const [slot, parts] of sections.entries()) {
      if (!parts.length) continue
      const leaf = leaves[slot - 1]
      const child = sectionMesh(mesh, parts, leaf?.hinge)
      buffers.push(child.geometry)
      const owner = leaf?.group ?? group
      owner.add(child)
    }
  }
  // Always rotate from the pose that was actually built, even if it was open.
  // Never accumulate floating point error by integrating frame deltas.
  const rest = leaves.map(({angle, hinge, tip}) => ({angle, x: tip.x - hinge.x, z: tip.z - hinge.z}))
  const width = gate.width, leafWidth = gate.leaves[0].width
  let clearWidth = gateClearWidth(width, leafWidth, leaves)
  let disposed = false
  function rotate(i, angle) {
    const leaf = leaves[i], base = rest[i]
    if (leaf.angle === angle) return
    const yaw = (i === 0 ? -1 : 1) * (angle - base.angle) * Math.PI / 180
    leaf.angle = angle
    leaf.group.rotation.y = yaw
    const c = Math.cos(yaw), s = Math.sin(yaw)
    leaf.tip.x = leaf.hinge.x + c * base.x + s * base.z
    leaf.tip.z = leaf.hinge.z + c * base.z - s * base.x
  }
  function setAngles(first, second = first) {
    if (disposed) throw new Error('The gate rig has been disposed.')
    checkAngle(first)
    checkAngle(second)
    if (Math.abs(first) > maxAngle || Math.abs(second) > maxAngle)
      throw new RangeError('Gate angle exceeds the available swing.')
    if (leaves[0].angle === first && (leaves.length === 1 || leaves[1].angle === second)) return
    rotate(0, first)
    if (leaves.length === 2) rotate(1, second)
    clearWidth = gateClearWidth(width, leafWidth, leaves)
  }
  function dispose() {
    if (disposed) return
    disposed = true
    for (const geometry of buffers) geometry.dispose()
  }
  return {group, leaves, get clearWidth() { return clearWidth }, setAngles, dispose}
}
