// Hero scene: the Groundwork logo over a patch of ground with job pins.
// Tokens that pass the safety check circle the logo; the blocked one is kept outside.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const host = document.getElementById('scene')
const still = matchMedia('(prefers-reduced-motion: reduce)').matches

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.toneMapping = THREE.ACESFilmicToneMapping
host.append(renderer.domElement)
host.classList.add('ready')

const scene = new THREE.Scene()
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
// Coloured lights give the chrome some contrast.
for (const [color, x, y, z] of [[0xd5e8e2, -4, 3, 2], [0x6f8f85, 4, -1, 3], [0xff6a2b, 4, 4, -3]]) {
  const light = new THREE.DirectionalLight(color, 1.6)
  light.position.set(x, y, z)
  scene.add(light)
}
scene.environmentIntensity = 0.7
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50)
const world = new THREE.Group()
scene.add(world)

const chrome = new THREE.MeshPhysicalMaterial({ color: 0xc4d2cd, metalness: 1, roughness: 0.12, clearcoat: 1 })
const mint = new THREE.MeshStandardMaterial({ color: 0xd5e8e2, emissive: 0xd5e8e2, emissiveIntensity: 0.35, roughness: 0.4 })

// The logo's own outline (64×68 view box), extruded.
const at = ([x, y]) => new THREE.Vector2((x - 32) / 20, (34 - y) / 20)
const outline = (points, Type = THREE.Shape) => new Type(points.map(at))
function solid(shape) {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.34, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 5 })
  geometry.translate(0, 0, -0.17)
  return new THREE.Mesh(geometry, chrome)
}
const diamond = outline([[32, 4], [50, 22], [32, 40], [14, 22]])
diamond.holes.push(outline([[32, 16], [26, 22], [32, 28], [38, 22]], THREE.Path))
const top = solid(diamond)
const base = solid(outline([[8, 40], [20, 40], [32, 52], [44, 40], [56, 40], [32, 64]]))
const logo = new THREE.Group()
logo.add(top, base)
logo.position.y = 0.25
world.add(logo)

// Ground: rings and a dot grid, like a map around the worker.
const ground = new THREE.Group()
ground.position.y = -1.75
world.add(ground)
const flat = (mesh) => ((mesh.rotation.x = -Math.PI / 2), mesh)
const faint = (opacity) => new THREE.MeshBasicMaterial({ color: 0xd5e8e2, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })
for (const [radius, opacity] of [[1, 0.35], [1.9, 0.22], [2.8, 0.12]]) ground.add(flat(new THREE.Mesh(new THREE.RingGeometry(radius, radius + 0.012, 96), faint(opacity))))
const dots = []
for (let x = -3; x <= 3; x += 0.3) for (let z = -3; z <= 3; z += 0.3) if (Math.hypot(x, z) < 3) dots.push(x, 0, z)
const grid = new THREE.BufferGeometry()
grid.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3))
ground.add(new THREE.Points(grid, new THREE.PointsMaterial({ color: 0x9ba39f, size: 0.025, transparent: true, opacity: 0.6 })))

// Open jobs: a pin with a ring that pulses outwards.
const pins = [[-1.5, 0.7], [1.3, 1.1], [0.5, -1.7]].map(([x, z], i) => {
  const pin = new THREE.Group()
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 24), mint)
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 24), mint)
  head.position.y = 0.38
  tip.position.y = 0.16
  tip.rotation.x = Math.PI
  const pulse = flat(new THREE.Mesh(new THREE.RingGeometry(0.16, 0.19, 48), faint(0.6)))
  pin.add(head, tip, pulse)
  pin.position.set(x, 0, z)
  ground.add(pin)
  return { head, tip, pulse, phase: i / 3 }
})

// Token coins, using the official token images.
const loader = new THREE.TextureLoader()
function coin(file, rim) {
  const texture = loader.load(`/assets/brands/${file}`, () => still && draw(0))
  texture.colorSpace = THREE.SRGBColorSpace
  const face = new THREE.MeshBasicMaterial({ map: texture, transparent: true })
  const group = new THREE.Group()
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.09, 48, 1, true), new THREE.MeshStandardMaterial({ color: rim, metalness: 0.9, roughness: 0.25 }))
  edge.rotation.x = Math.PI / 2
  const front = new THREE.Mesh(new THREE.CircleGeometry(0.34, 48), face)
  front.position.z = 0.046
  const back = front.clone()
  back.position.z = -0.046
  back.rotation.y = Math.PI
  group.add(edge, front, back)
  world.add(group)
  return group
}
const orbit = ['bonk.jpg', 'wif.jpg', 'jup.png'].map((file) => coin(file, 0xd5e8e2))
const blocked = coin('usdc.png', 0xff6a2b)
const barrier = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.022, 12, 64), new THREE.MeshBasicMaterial({ color: 0xff6a2b }))
const slash = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.045, 0.045), barrier.material)
slash.rotation.z = -Math.PI / 4
slash.position.z = 0.08
blocked.add(barrier, slash)

const pointer = new THREE.Vector2()
addEventListener('pointermove', (e) => pointer.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5), { passive: true })

function draw(ms) {
  const t = ms / 1000
  logo.rotation.y = Math.sin(t * 0.55) * 0.55
  top.position.y = Math.sin(t * 1.4) * 0.06
  orbit.forEach((c, i) => {
    const a = t * 0.45 + (i / orbit.length) * Math.PI * 2 + 0.6
    c.position.set(Math.cos(a) * 1.8, 0.1 + Math.sin(a * 2) * 0.18, Math.sin(a) * 1.35)
    c.rotation.y = Math.sin(t * 0.8 + i) * 0.45
  })
  blocked.position.set(1.4, 1.95 + Math.sin(t * 0.9) * 0.08, -0.5)
  blocked.rotation.y = Math.sin(t * 0.7) * 0.3
  for (const p of pins) {
    const k = (t * 0.45 + p.phase) % 1
    p.pulse.scale.setScalar(1 + k * 2.6)
    p.pulse.material.opacity = 0.6 * (1 - k)
    p.head.position.y = 0.38 + Math.sin(t * 2 + p.phase * 6) * 0.04
  }
  world.rotation.y += (pointer.x * 0.5 - world.rotation.y) * 0.05
  world.rotation.x += (pointer.y * 0.22 - world.rotation.x) * 0.05
  renderer.render(scene, camera)
}

function resize() {
  const { clientWidth: w, clientHeight: h } = host
  renderer.setSize(w, h)
  camera.aspect = w / h
  // On wide screens the canvas fills the hero and the scene sits to the right of the text.
  const beside = innerWidth > 900
  if (beside) camera.setViewOffset(w, h, -w * 0.23, 0, w, h)
  else camera.clearViewOffset()
  // Pull back on narrow panels so the orbit stays inside.
  const distance = beside ? Math.max(9.6, 17 / camera.aspect) : Math.max(8.6, 7.4 / camera.aspect)
  camera.position.set(0, distance * 0.24, distance)
  camera.lookAt(0, -0.15, 0)
  camera.updateProjectionMatrix()
  draw(0)
}
new ResizeObserver(resize).observe(host)

// Animate only while the scene is on screen.
if (!still) new IntersectionObserver(([e]) => renderer.setAnimationLoop(e.isIntersecting ? draw : null)).observe(host)
