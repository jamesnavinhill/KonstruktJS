import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BoxGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RGBAFormat,
  UnsignedByteType
} from 'three'
import { createWetness } from 'konstruktjs'

test('independent host shaders keep distinct Three.js cache keys',()=>{
  const root=new Group()
  const a=new Mesh(new BoxGeometry(),new MeshStandardMaterial())
  const b=new Mesh(a.geometry,new MeshStandardMaterial())
  root.add(a,b)
  a.material.onBeforeCompile=shader=>{shader.uniforms.grain={value:.2}}
  b.material.onBeforeCompile=shader=>{shader.uniforms.lichen={value:.8}}
  const wet=createWetness(root,0)
  assert.notEqual(a.material.customProgramCacheKey(),b.material.customProgramCacheKey())
  assert.equal(shaderFor(a.material).uniforms.grain.value,.2)
  wet.dispose()
  a.geometry.dispose()
  a.material.dispose()
  b.material.dispose()
})

function shaderFor(material) {
  const shader = {
    uniforms: {},
    vertexShader: '#include <common>\nvoid main() {\n#include <worldpos_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main() {\n#include <color_fragment>\n#include <roughnessmap_fragment>\n}'
  }
  material.onBeforeCompile(shader, {})
  return shader
}

function colorGeometry() {
  const geometry = new BoxGeometry(6, 0.16, 0.42)
  geometry.setAttribute('color', new Float32BufferAttribute(
    new Float32Array(geometry.attributes.position.count * 3).fill(0.8), 3
  ))
  return geometry
}

test('a rotated plot shares one local gauge across instances and keeps the host frame intact',()=>{
  const root=new Group()
  root.position.set(178,-345,57)
  root.rotation.set(.6,.11,-1.37)
  const mesh=new InstancedMesh(new BoxGeometry(2,.3,.5),new MeshStandardMaterial(),2)
  mesh.setMatrixAt(0,new Matrix4().makeTranslation(-3,1,0))
  mesh.setMatrixAt(1,new Matrix4().makeTranslation(3,1,0))
  root.add(mesh)
  root.updateMatrixWorld()
  const localToWorld=root.matrixWorld.clone()
  let draws=0
  mesh.material.onBeforeRender=()=>{draws++}
  const gauge=createWetness(mesh,0,{localToWorld})
  assert.ok(localToWorld.equals(root.matrixWorld))
  localToWorld.identity()
  const shader=shaderFor(mesh.material)
  assert.equal(mesh.material.defines.KJS_WET_LOCAL,1)
  const u=shader.uniforms
  const toLocal=root.matrixWorld.clone().invert()
  assert.ok(u.uKJSWetModelToLocal.value.equals(toLocal.clone().multiply(mesh.matrixWorld)))
  gauge.update(x=>x>0?.5:null)
  assert.deepEqual([...u.uKJSWetBounds.value],[-4,-.25,8,.5])
  mesh.position.z+=1
  gauge.update()
  mesh.material.onBeforeRender(null,null,null,mesh.geometry,mesh)
  assert.equal(draws,1)
  assert.ok(u.uKJSWetModelToLocal.value.equals(toLocal.clone().multiply(mesh.matrixWorld)))
  assert.deepEqual([...u.uKJSWetBounds.value],[-4,.75,8,.5])
  gauge.dispose()
  assert.throws(()=>createWetness(mesh,0,{localToWorld:localToWorld.makeScale(-1,1,1)}),/rigid/)
  assert.equal(mesh.material.defines.KJS_WET_LOCAL,undefined)
  mesh.dispose()
  mesh.geometry.dispose()
  mesh.material.dispose()
})

test('a water mask retains a boundary across a 6 cm member',()=>{
  const mesh=new Mesh(new BoxGeometry(.06,1,.06),new MeshStandardMaterial())
  const wet=createWetness(mesh,x=>x<0?0:null)
  const {image}=shaderFor(mesh.material).uniforms.uKJSWetField.value
  assert.ok(image.width>=9)
  const valid=i=>image.data[4*i+2]
  assert.equal(valid(2),255)
  assert.equal(valid(image.width-3),0)
  wet.dispose()
  mesh.geometry.dispose()
  mesh.material.dispose()
})

test('callback fields sample long members in transformed world space and filter per fragment', () => {
  const root = new Group()
  root.position.set(13, 1.2, -8)
  root.rotation.y = Math.PI / 4
  const geometry = colorGeometry()
  const material = new MeshStandardMaterial({ name: 'wood', vertexColors: true, roughness: 0.9 })
  const mesh = new Mesh(geometry, material)
  mesh.position.x = 2
  root.add(mesh)

  const samples = []
  const wetness = createWetness(root, (x, z) => {
    samples.push([x, z])
    return 0.03 * x - 0.02 * z
  })
  assert.ok(samples.length > 30, 'callback should sample the member interior, not only its ends')
  assert.ok(new Set(samples.map(([x]) => x.toFixed(3))).size > 10)
  assert.ok(samples.some(([x]) => x > 14))
  assert.ok(samples.some(([, z]) => z < -9))

  const patched = mesh.material
  const shader = shaderFor(patched)
  assert.match(shader.vertexShader, /vKJSWetWorldPosition = kjsWetWorldPosition\.xyz/)
  assert.match(shader.vertexShader, /#ifdef USE_INSTANCING/)
  assert.match(shader.vertexShader, /kjsWetWorldPosition = modelMatrix \* kjsWetWorldPosition/)
  assert.match(shader.fragmentShader, /kjsWetFieldCell/)
  assert.match(shader.fragmentShader, /smoothstep\(0\.0, transition, distanceAboveWater\)/)
  assert.equal(shader.uniforms.uKJSWetMode.value, 1)
  assert.ok(shader.uniforms.uKJSWetField.value.isDataTexture)
  assert.ok(shader.uniforms.uKJSWetField.value.image.width > 2)
  assert.ok(shader.uniforms.uKJSWetField.value.image.height > 2)
  assert.equal(shader.uniforms.uKJSWetBand.value, 0.23)
  assert.equal(shader.uniforms.uKJSWetStrength.value, 1)

  wetness.dispose()
  assert.equal(mesh.material, material)
  geometry.dispose()
  material.dispose()
})

test('numeric water updates are uniform-only; dispose restores shared originals and leaves geometry intact', () => {
  const root = new Group()
  const geometry = colorGeometry()
  const originalColors = geometry.attributes.color
  const mapData = new Uint8Array([128, 128, 128, 255])
  const map = new DataTexture(mapData, 1, 1, RGBAFormat, UnsignedByteType)
  const shared = new MeshStandardMaterial({
    name: 'stone', color: 0x9a8b76, map, vertexColors: true, roughness: 0.94
  })
  const originalColor = shared.color.clone()
  const originalCompile = shared.onBeforeCompile
  const first = new Mesh(geometry, shared)
  const second = new Mesh(geometry, shared)
  second.position.x = 8
  root.add(first, second)

  const wetness = createWetness(root, 0.2, { strength: 0.65 })
  assert.notEqual(first.material, shared)
  assert.notEqual(second.material, shared)
  assert.notEqual(first.material, second.material)
  assert.equal(first.material.map, map)
  assert.equal(first.material.vertexColors, true)
  assert.equal(shared.map, map)
  assert.equal(shared.onBeforeCompile, originalCompile)
  assert.ok(shared.color.equals(originalColor))
  assert.equal(geometry.attributes.color, originalColors)

  const shader = shaderFor(first.material)
  const levelUniform = shader.uniforms.uKJSWetLevel
  assert.equal(levelUniform.value, 0.2)
  wetness.update(0.41)
  assert.equal(levelUniform.value, 0.41)
  assert.equal(shader.uniforms.uKJSWetMode.value, 0)
  wetness.update()
  assert.equal(levelUniform.value, 0.41)

  let cloneDisposals = 0
  first.material.addEventListener('dispose', () => cloneDisposals++)
  wetness.dispose()
  wetness.dispose()
  assert.equal(first.material, shared)
  assert.equal(second.material, shared)
  assert.equal(cloneDisposals, 1)
  assert.equal(shared.map, map)
  assert.ok(shared.color.equals(originalColor))
  assert.equal(geometry.attributes.color, originalColors)

  map.dispose()
  geometry.dispose()
  shared.dispose()
})

test('null callback samples stay dry, callback updates refresh textures, and invalid updates are atomic', () => {
  const mesh = new Mesh(new BoxGeometry(3, 0.1, 0.3), new MeshPhysicalMaterial({ roughness: 0.92 }))
  const wetness = createWetness(mesh, () => null, { band: 0.31, strength: 0.8 })
  const clone = mesh.material
  const shader = shaderFor(clone)
  const texture = shader.uniforms.uKJSWetField.value
  assert.ok(texture.image.data.every((byte, index) => index % 4 !== 2 || byte === 0))
  assert.equal(shader.uniforms.uKJSWetBand.value, 0.31)
  assert.equal(shader.uniforms.uKJSWetStrength.value, 0.8)

  wetness.update((x, z) => 0.15 + 0.1 * Math.sin(x) + 0.05 * z)
  assert.equal(shader.uniforms.uKJSWetMode.value, 1)
  assert.equal(shader.uniforms.uKJSWetField.value, texture)
  const before = texture.image.data.slice()
  assert.throws(() => wetness.update(() => NaN), /finite height or null/)
  assert.deepEqual(texture.image.data, before)
  assert.equal(shader.uniforms.uKJSWetMode.value, 1)

  wetness.update(-0.4)
  assert.equal(shader.uniforms.uKJSWetMode.value, 0)
  assert.equal(shader.uniforms.uKJSWetField.value.name, 'KonstruktJS wetness: empty field')
  wetness.dispose()
  mesh.geometry.dispose()
  mesh.material.dispose()
})

test('invalid roots, options, levels, and callback results fail before replacing materials', () => {
  assert.throws(() => createWetness({}, 0), TypeError)
  assert.throws(() => createWetness(new Group(), 0), /at least one MeshStandardMaterial/)

  const material = new MeshStandardMaterial()
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), material)
  assert.throws(() => createWetness(mesh, NaN), TypeError)
  assert.throws(() => createWetness(mesh, 0, { band: -0.1 }), RangeError)
  assert.throws(() => createWetness(mesh, 0, { band: Infinity }), RangeError)
  assert.throws(() => createWetness(mesh, 0, { strength: 1.01 }), RangeError)
  assert.throws(() => createWetness(mesh, 0, { strength: NaN }), RangeError)
  assert.throws(() => createWetness(mesh, () => undefined), /finite height or null/)
  assert.equal(mesh.material, material)
  assert.equal(material.version, 0)

  const wetness = createWetness(mesh, 0)
  assert.throws(() => wetness.update(Infinity), TypeError)
  wetness.dispose()
  assert.throws(() => wetness.update(1), /disposed wetness/)
  mesh.geometry.dispose()
  material.dispose()
})

test('dispose does not overwrite a material assigned by the caller after wetness setup', () => {
  const original = new MeshStandardMaterial()
  const callerMaterial = new MeshStandardMaterial({ color: new Color('red') })
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), original)
  const wetness = createWetness(mesh, 0)
  mesh.material = callerMaterial
  wetness.dispose()
  assert.equal(mesh.material, callerMaterial)
  mesh.geometry.dispose()
  original.dispose()
  callerMaterial.dispose()
})

test('source compile and cache hooks are composed on the clone and never changed on the original', () => {
  const material = new MeshStandardMaterial()
  let compileCalls = 0
  material.onBeforeCompile = shader => {
    compileCalls++
    shader.fragmentShader += '\n// source hook retained'
  }
  material.customProgramCacheKey = () => 'source-cache-key'
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), material)
  const sourceCompile = material.onBeforeCompile
  const sourceCacheKey = material.customProgramCacheKey
  const wetness = createWetness(mesh, 0)
  const clone = mesh.material
  assert.match(clone.customProgramCacheKey(), /source-cache-key\|konstruktjs-wetness-v1/)
  const shader = shaderFor(clone)
  assert.equal(compileCalls, 1)
  assert.match(shader.fragmentShader, /source hook retained/)
  assert.match(shader.fragmentShader, /kjsWetness\(/)
  assert.equal(material.onBeforeCompile, sourceCompile)
  assert.equal(material.customProgramCacheKey, sourceCacheKey)
  wetness.dispose()
  assert.equal(mesh.material, material)
  mesh.geometry.dispose()
  material.dispose()
})
