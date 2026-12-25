import * as THREE from 'three'
import { deck, pool, stops, type Station } from './sceneNavigation'

const ink = 0x073f4b, cream = 0xfff2d0, gold = 0xffb82f, coral = 0xff6240
const wood = 0x995333, mint = 0x64e5d5, teal = 0x068d97, white = 0xfffbed
const pi = Math.PI

// Satu draw call untuk setiap bentuk dasar per kelompok, bukan per papan atau paku.
function parts(parent: THREE.Object3D) {
  const cube = new THREE.BoxGeometry()
  const drum = new THREE.CylinderGeometry(1, 1, 1, 16)
  const ball = new THREE.SphereGeometry(1, 12, 8)
  const batches = new Map<THREE.BufferGeometry, { matrix: THREE.Matrix4; color: number }[]>()
  const piece = new THREE.Object3D()
  function add(shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number,
    w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) {
    piece.position.set(x, y, z)
    piece.rotation.set(rx, ry, rz)
    piece.scale.set(w, h, d)
    piece.updateMatrix()
    if (!batches.has(shape)) batches.set(shape, [])
    batches.get(shape)!.push({ matrix: piece.matrix.clone(), color })
  }
  function box(color: number, x: number, y: number, z: number, w: number, h: number, d: number,
    rx = 0, ry = 0, rz = 0) {
    add(cube, color, x, y, z, w, h, d, rx, ry, rz)
  }
  function cylinder(color: number, x: number, y: number, z: number, r: number, h: number, rx = 0) {
    add(drum, color, x, y, z, r, h, r, rx)
  }
  function oval(color: number, x: number, y: number, z: number, w: number, h: number, d: number, rz = 0) {
    add(ball, color, x, y, z, w, h, d, 0, 0, rz)
  }
  function finish() {
    const material = new THREE.MeshLambertMaterial()
    for (const [shape, batch] of batches) {
      const mesh = new THREE.InstancedMesh(shape, material, batch.length)
      batch.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new THREE.Color(color))
      })
      mesh.castShadow = mesh.receiveShadow = parent instanceof THREE.Scene
      parent.add(mesh)
    }
  }
  return { add, box, cylinder, oval, finish }
}

type Parts = ReturnType<typeof parts>

function pier({ box, cylinder, oval }: Parts) {
  const { left, right, front, back } = deck
  const colors = [0xffd698, 0xf5c686, 0xffd094, 0xfbd098, 0xffda9b]
  box(wood, 0, -0.38, 0.55, 16.28, 0.48, 8.5)
  box(0xd1804b, 0, -0.2, 0.55, 16.4, 0.14, 8.6)
  box(0x673f36, 0, -0.1, 0.55, 16, 0.12, 8.2)
  for (let i = 0; i < 32; i++) {
    const x = -7.75 + i * 0.5
    box(colors[(i * 7) % 5], x, -0.07, 0.575, 0.485, 0.14, 8.15)
    for (const z of [4.27, -3.16]) cylinder(wood, x, 0, z, 0.026, 0.016)
  }
  for (const z of [front, back]) {
    box(cream, 0, 0, z, 16, 0.14, 0.26)
    if (z === front) box(wood, 0, 0.39, z, 16, 0.075, 0.085)
    else for (const side of [-1, 1]) box(wood, 5 * side, 0.39, z, 6, 0.075, 0.085)
  }
  for (const x of [left, right]) {
    box(cream, x, 0, 0.575, 0.26, 0.14, 8.15)
    box(wood, x, 0.39, 0.575, 0.085, 0.075, 8.15)
  }
  function piling(x: number, z: number) {
    cylinder(wood, x, -0.1, z, 0.155, 1.54)
    cylinder(ink, x, 0.49, z, 0.17, 0.16)
    cylinder(cream, x, 0.65, z, 0.165, 0.11)
  }
  for (let i = 0; i <= 8; i++) {
    piling(left + i * 2, front)
    if (i !== 4) piling(left + i * 2, back)
  }
  for (let i = 1; i < 4; i++) for (const x of [left, right]) piling(x, back + i * 2.04)

  // Kolam sentuh dengan bibir bertingkat, petunjuk jalur dan ikan kecil.
  const z = (pool.back + pool.front) / 2
  const w = pool.right - pool.left, d = pool.front - pool.back
  box(wood, 0, 0.035, z, w + 0.24, 0.12, d + 0.24)
  box(cream, 0, 0.135, z, w + 0.22, 0.1, d + 0.22)
  box(0x086572, 0, 0.185, z, w - 0.12, 0.03, d - 0.12)
  box(0x1bc2c1, 0, 0.205, z + 0.08, w - 0.34, 0.025, d - 0.34)
  for (const side of [-1, 1]) {
    for (let i = 1; i < 10; i++) {
      cylinder(cream, side * i * 0.56, 0.012, 3.2, 0.063, 0.015)
    }
    for (let i = 0; i < 4; i++) cylinder(cream, side * 5.76, 0.012, 1.27 + i * 0.56, 0.063, 0.015)
    for (let i = 0; i < 3; i++) {
      const x = side * (0.66 + 0.62 * i), fz = z + side * (i % 2 === 0 ? 0.32 : -0.29)
      oval(i === 1 ? cream : gold, x, 0.224, fz, 0.21, 0.038, 0.095)
      box(coral, x - side * 0.22, 0.23, fz, 0.12, 0.023, 0.12, 0, pi / 4)
    }
  }
}

function booths(p: Parts) {
  const { box, cylinder, oval } = p
  for (const { id, target: [x, z] } of stops) {
    const color = id === 'A' ? teal : id === 'B' ? coral : gold
    const center = z - 2.23
    box(wood, x, -0.26, center, 3.72, 0.45, 2.85)
    box(cream, x, 0.03, center, 3.55, 0.16, 2.67)
    box(ink, x, 0.27, center, 3.28, 0.32, 2.36)
    box(color, x, 0.68, center, 3.13, 0.53, 2.18)
    box(cream, x, 1, center, 3.37, 0.15, 2.38)
    box(ink, x, 0.71, center + 1.12, 1.83, 0.34, 0.07)
    for (const dx of [-0.56, 0, 0.56]) cylinder(cream, x + dx, 0.71, center + 1.19, 0.087, 0.08, pi / 2)
    for (const side of [-1, 1]) {
      if (id !== 'B') cylinder(wood, x + side * 1.35, 1.59, center, 0.086, 1.15)
      cylinder(color, x + side * 1.35, 1.2, center + 0.85, 0.14, 0.25)
    }
  }
  // A: kanopi lengkung bergaris di atas layar gelombang.
  const a = stops[0].target[0]
  box(ink, a, 1.49, -1.38, 2.28, 0.86, 0.4)
  for (let i = 0; i < 11; i++) {
    box(mint, a + (i - 5) * 0.19, 1.44 + Math.sin(i * 0.89) * 0.14, -1.15, 0.13, 0.23, 0.08)
  }
  for (let i = -4; i <= 4; i++) {
    const color = i % 2 ? mint : teal
    const x = a + i * 0.4
    for (const side of [-1, 1]) {
      box(color, x, 2.43, -2.35 + side * 0.61, 0.4, 0.16, 1.33, side * 0.34)
    }
    cylinder(color, x, 2.22, -1.13, 0.2, 0.16, pi / 2)
  }
  // B: menara berpita, galeri bundar dan atap kerucut.
  for (let i = 0; i < 3; i++) cylinder(i === 1 ? coral : cream, 0, 1.27 + 0.38 * i, -4.63, 0.91 - i * 0.08, 0.4)
  cylinder(ink, 0, 2.29, -4.63, 1.14, 0.17)
  cylinder(gold, 0, 2.74, -4.63, 0.71, 0.78)
  for (let i = 0; i < 8; i++) {
    const angle = i * pi / 4
    cylinder(ink, Math.cos(angle) * 0.72, 2.74, -4.63 + Math.sin(angle) * 0.72, 0.052, 0.82)
  }
  cylinder(cream, 0, 3.15, -4.63, 1.13, 0.08)
  p.add(new THREE.ConeGeometry(1.18, 0.88, 12), coral, 0, 3.62, -4.63, 1, 1, 1)
  // C: gudang beratap gigi gergaji dan derek peti.
  const c = stops[2].target[0]
  box(0xbf6335, c, 1.62, -2.71, 3.06, 1.11, 1.42)
  for (const side of [-1, 1]) {
    const x = c + side * 0.83
    box(ink, x, 2.25, -2.5, 1.64, 0.48, 1.84)
    box(gold, x, 2.59, -2.5, 1.83, 0.21, 2.14, 0, 0, 0.32)
  }
  box(ink, c - 1.18, 1.94, -1.46, 0.19, 1.87, 0.18)
  box(gold, c - 0.73, 2.38, -1.46, 0.17, 1.14, 0.17, 0, 0, -0.86)
  box(gold, c - 0.19, 2.82, -1.46, 2.6, 0.21, 0.24)
  box(ink, c + 0.73, 2.28, -1.46, 0.048, 1, 0.048)
  box(coral, c + 0.73, 1.58, -1.46, 0.65, 0.55, 0.61)
  for (const dx of [0.56, 0.9]) box(cream, c + dx, 1.58, -1.46, 0.068, 0.57, 0.63)
  for (const x of [-3.26, 3.26]) {
    cylinder(coral, x, 0.23, -3.37, 0.31, 0.48)
    for (const side of [-1, 0, 1]) oval(side ? teal : mint, x + side * 0.23, 0.77, -3.37, 0.18, 0.51, 0.18, -side * 0.66)
  }
}

function badge(id: Station) {
  const surface = document.createElement('canvas')
  surface.width = surface.height = 160
  const ctx = surface.getContext('2d')!
  ctx.lineWidth = 12
  ctx.strokeStyle = '#fff'
  ctx.fillStyle = '#063f49'
  ctx.beginPath()
  ctx.arc(80, 80, 71, 0, 2 * pi)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.font = '900 96px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(id, 80, 115)
  const map = new THREE.CanvasTexture(surface)
  map.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false }))
  sprite.renderOrder = 2
  return sprite
}

// Model prosedural sementara: robot lentera.
function lantern() {
  const shell = new THREE.Group()
  const p = parts(shell)
  p.cylinder(ink, 0, 0.19, 0, 0.37, 0.23)
  p.cylinder(coral, 0, 0.36, 0, 0.34, 0.19)
  p.oval(cream, 0, 0.71, 0, 0.44, 0.43, 0.42)
  p.oval(ink, 0, 0.76, 0.24, 0.38, 0.29, 0.28)
  for (const side of [-1, 1]) {
    p.oval(mint, side * 0.14, 0.81, 0.49, 0.055, 0.09, 0.04)
    p.oval(coral, side * 0.43, 0.61, 0, 0.095, 0.15, 0.12)
  }
  p.cylinder(ink, 0, 1.08, 0, 0.24, 0.11)
  p.oval(gold, 0, 1.27, 0, 0.19, 0.23, 0.19)
  p.finish()
  return shell
}

export function buildHarbor(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight(0xfff8ee, 0x92cdda, 1.96))
  const sun = new THREE.DirectionalLight(0xfff3dd, 1.85)
  sun.position.set(-5, 10, -2.5)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -11, right: 11, bottom: -10, top: 10, far: 32 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.025
  sun.shadow.bias = -0.0006
  scene.add(sun)
  const fixed = parts(scene)
  pier(fixed)
  booths(fixed)
  fixed.finish()
  const markers = stops.map(({ id, target: [x, z] }) => {
    const marker = badge(id)
    marker.position.set(x, id === 'B' ? 4.46 : 3.54, z - 2.25)
    scene.add(marker)
    return marker
  })
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshBasicMaterial({ color: 0x087883 }))
  sea.rotation.x = -pi / 2
  sea.position.y = -0.68
  scene.add(sea)
  // Air dangkal di sekitar dermaga, pelampung kecil di luar pagar.
  const shallows = parts(scene)
  for (const side of [-1, 1]) {
    shallows.oval(0x0c96a0, side * 4, -0.688, 0.5, 5.6, 0.016, 6.1)
    const x = side * 7.4, z = side * 0.4 - 5.2
    shallows.oval(0x13aab0, x, -0.659, z, 0.7, 0.012, 0.48)
    shallows.oval(coral, x, -0.53, z, 0.32, 0.42, 0.32)
    shallows.cylinder(white, x, -0.42, z, 0.32, 0.12)
    shallows.cylinder(ink, x, -0.12, z, 0.08, 0.22)
  }
  shallows.finish()
  const waves = new THREE.Group()
  const foam = parts(waves)
  for (let i = 0; i < 290; i++) {
    const x = Math.sin(i * 15.27) * 17, z = ((i * 37) % 137) * 0.21 - 15
    foam.oval(i % 4 ? 0x12959a : 0x51c4bd, x, -0.67, z, 0.19 + (i % 7) * 0.084, 0.015, 0.041)
  }
  for (let i = 0; i < 6; i++) foam.oval(mint, (i - 2.5) * 0.74, 0.24, i % 2 ? 1.16 : -0.42, 0.24, 0.012, 0.032)
  foam.finish()
  scene.add(waves)
  const robot = new THREE.Group(), body = lantern()
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial({ color: ink, transparent: true, opacity: 0.34 }))
  shadow.rotation.x = -pi / 2
  shadow.position.y = 0.02
  robot.add(body, shadow)
  const destination = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.51, 24), new THREE.MeshBasicMaterial({ color: ink }))
  destination.rotation.x = -pi / 2
  scene.add(robot, destination)
  return {
    robot, destination, markers,
    animate(time: number, moving: boolean) {
      waves.position.x = Math.sin(time * 0.95) * 0.27
      body.position.y = 0.035 + Math.sin(time * 3) * 0.035 + (moving ? 0.046 * Math.sin(time * 16) : 0)
      body.rotation.x = moving ? 0.11 : 0
    },
  }
}
