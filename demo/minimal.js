import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { buildStructure, createFinishes } from 'konstruktjs'

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(33, 1, .05, 120)
const options = { canvas: document.querySelector('canvas'), antialias: true, alpha: true }
const gpu = new URLSearchParams(location.search).get('backend') === 'gpu'
const renderer = gpu
  ? new (await import('three/webgpu')).WebGPURenderer(options)
  : new THREE.WebGLRenderer(options)
if (gpu) await renderer.init()
document.querySelector('output').textContent = renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'
const controls = new OrbitControls(camera, renderer.domElement)
controls.target.set(0, 1.3, 0)
controls.maxPolarAngle = Math.PI / 2
controls.maxDistance = 60
const sun = new THREE.DirectionalLight(0xffeed9, 2.8)
sun.position.set(-5, 6, 3)
scene.add(sun, new THREE.HemisphereLight(0xedf2ff, 0xe7d2ab, 1.65))

const path = [{ x: -3.9, z: 0 }, { x: 0, z: -.75 }, { x: 3.9, z: 0 }]
const model = buildStructure('pergola', path, { width: 2.2, trellis: 'left' })
const finishes = createFinishes()
finishes.apply(model.group)
scene.add(model.group)

let pending = false, previous = -Infinity
function draw(now) {
  if (now - previous < 33) return requestAnimationFrame(draw)
  pending = false
  previous = now
  renderer.render(scene, camera)
  renderer.domElement.dataset.ready = 'true'
}
function invalidate() {
  if (!pending) requestAnimationFrame(draw)
  pending = true
}
function resize() {
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.position.set(7, 5, 10).multiplyScalar(Math.max(1, 1.38 / camera.aspect))
  camera.updateProjectionMatrix()
  controls.update()
  invalidate()
}
controls.addEventListener('change', invalidate)
window.addEventListener('resize', resize)
resize()

// When removing the model, call model.dispose(). After the last use of the
// shared texture set, call finishes.dispose(). The host owns the renderer.
