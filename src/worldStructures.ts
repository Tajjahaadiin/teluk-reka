import * as THREE from 'three'
import { bridges, cliffStair, cliffTerrace, type ArchedBridge } from './terrain'

const V = THREE.Vector3
const PI = Math.PI

function makeBatch(parent: THREE.Group, roughness = 0.76) {
  const xyz: number[] = []
  const rgb: number[] = []
  const color = new THREE.Color()

  function add(g: THREE.BufferGeometry, hex: number, x = 0, y = 0, z = 0) {
    const p = g.getAttribute('position')
    color.setHex(hex)
    const count = g.index ? g.index.count : p.count
    for (let i = 0; i < count; i++) {
      const j = g.index ? g.index.getX(i) : i
      xyz.push(x + p.getX(j), y + p.getY(j), z + p.getZ(j))
      rgb.push(color.r, color.g, color.b)
    }
    g.dispose()
  }

  function finish(castShadow = true) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
    g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness }))
    mesh.castShadow = castShadow
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  return { add, finish }
}

function buildArchedBridge(add: ReturnType<typeof makeBatch>['add'], b: ArchedBridge) {
  const [ax, az] = b.start
  const [bx, bz] = b.end
  const dx = bx - ax, dz = bz - az
  const len = Math.hypot(dx, dz)
  const yaw = Math.atan2(dx, dz)
  const hw = b.halfWidth
  const arch = b.archHeight

  const at = (t: number, lat: number, dy = 0) => {
    const ux = dx / len, uz = dz / len
    const px = -uz, pz = ux
    const y = arch * 4 * t * (1 - t) + dy
    return new V(ax + dx * t + px * lat, y, az + dz * t + pz * lat)
  }

  const planks = Math.max(14, Math.round(len * 3.4))
  const plankLen = len / planks
  const tones = [0xd99254, 0xe5a562, 0xcf874c]
  for (let i = 0; i < planks; i++) {
    const t = (i + 0.5) / planks
    const c = at(t, 0, -0.04)
    const slope = Math.atan2(arch * 4 * (1 - 2 * t), len)
    const g = new THREE.BoxGeometry(hw * 2, 0.11, plankLen * 0.90)
    g.rotateX(-slope)
    g.rotateY(yaw)
    add(g, tones[i % 3], c.x, c.y, c.z)
  }

  // Timber posts + arched wooden rail beams + side rope railings
  const posts = Math.ceil(len / 2)
  for (const side of [-1, 1]) {
    const lat = side * (hw - 0.08)
    for (let i = 0; i <= posts; i++) {
      const t = i / posts
      const top = at(t, lat, 0.64)
      const bottomY = -0.7
      const h = top.y - bottomY
      add(new THREE.CylinderGeometry(0.095, 0.12, h, 8), 0x8f5236, top.x, bottomY + h / 2, top.z)
      add(new THREE.CylinderGeometry(0.105, 0.105, 0.10, 8), 0xf2c985, top.x, top.y - 0.18, top.z)
      if (i < posts) {
        const p0 = at(t, lat, 0.52)
        const p1 = at((i + 1) / posts, lat, 0.52)
        const mid = p0.clone().lerp(p1, 0.5)
        mid.y -= 0.06
        add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, mid, p1), 8, 0.036, 6, false), 0xd89c5a)
      }
    }
  }
}

function buildCliffStair(add: ReturnType<typeof makeBatch>['add']) {
  const [ax, az] = cliffStair.start
  const [bx, bz] = cliffStair.end
  const dx = bx - ax, dz = bz - az
  const len = Math.hypot(dx, dz)
  const yaw = Math.atan2(dx, dz)
  const hw = cliffStair.halfWidth
  const steps = 14
  const stepD = len / steps
  const stepH = (cliffStair.y1 - cliffStair.y0) / steps
  const tones = [0xdba063, 0xe8b274, 0xd09255]

  const at = (t: number, lat: number, dy = 0) => {
    const ux = dx / len, uz = dz / len
    const px = -uz, pz = ux
    return new V(ax + dx * t + px * lat, cliffStair.y0 + (cliffStair.y1 - cliffStair.y0) * t + dy, az + dz * t + pz * lat)
  }

  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps
    const h = (i + 1) * stepH
    const c = at(t, 0)
    c.y = h / 2
    const g = new THREE.BoxGeometry(hw * 2, h, stepD * 1.01)
    g.rotateY(yaw)
    add(g, tones[i % 3], c.x, c.y, c.z)
  }

  for (const side of [-1, 1]) {
    const lat = side * (hw - 0.06)
    for (let i = 0; i <= 3; i++) {
      const t = i / 3
      const base = at(t, lat, 0)
      add(new THREE.CylinderGeometry(0.10, 0.12, 1.05, 8), 0x8a5035, base.x, base.y + 0.35, base.z)
      add(new THREE.CylinderGeometry(0.115, 0.115, 0.11, 8), 0xf2c985, base.x, base.y + 0.68, base.z)
      if (i < 3) {
        const p0 = at(t, lat, 0.72)
        const p1 = at((i + 1) / 3, lat, 0.72)
        const mid = p0.clone().lerp(p1, 0.5)
        mid.y -= 0.1
        add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, mid, p1), 8, 0.035, 6, false), 0xf5dba0)
      }
    }
  }
}

function buildCliffRocks(add: ReturnType<typeof makeBatch>['add']) {
  const { cx, cz, rx, rz, yaw, height } = cliffTerrace
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const rockTones = [0xb5ab9a, 0xa19788, 0xc3b9a8, 0x8f887d]

  const count = 56
  for (let i = 0; i < count; i++) {
    const a = (i / count) * PI * 2
    const lx = Math.cos(a) * (rx + 0.35)
    const lz = Math.sin(a) * (rz + 0.35)
    const wx = cx + lx * c + lz * s
    const wz = cz - lx * s + lz * c
    if (Math.abs(wx) < cliffStair.halfWidth + .9 && wz > cz) continue
    const sx = .58 + (i % 3) * .12
    const sy = height * (.45 + (i % 4) * .05)
    const sz = .56 + ((i + 1) % 3) * .12
    const g = new THREE.DodecahedronGeometry(1, 0)
    g.scale(sx, sy, sz)
    g.rotateY(a + i * 0.7)
    add(g, rockTones[i % rockTones.length], wx, sy * 0.62 - 0.15, wz)
  }
}

function buildOuterIsletsAndBuoys(add: ReturnType<typeof makeBatch>['add']) {
  // Distant Ring 3 rocky sand islets (top-left & top-right in reference) — no collision, no shadows
  const islets: [x: number, z: number, r: number, rockH: number][] = [
    [-29, -23, 2.8, 2.2],
    [29, -22, 2.3, 2.4],
  ]
  for (const [x, z, r, h] of islets) {
    add(new THREE.CylinderGeometry(r * 0.78, r * 1.1, 0.36, 12), 0xf4dca5, x, -0.18, z)
    add(new THREE.DodecahedronGeometry(r * 0.55, 0).scale(1.1, h * 0.65, 0.9), 0x8e9597, x - 0.2, h * 0.25, z - 0.1)
    add(new THREE.DodecahedronGeometry(r * 0.35, 0).scale(1.0, h * 0.42, 0.85), 0xa1a5a3, x + r * 0.32, h * 0.12, z + 0.25)
  }

  // Two small red harbour channel buoys outside Hanggar Kapal (bottom-right of reference)
  for (const [bx, bz] of [[29, 13], [32, 10]]) {
    add(new THREE.CylinderGeometry(0.28, 0.34, 0.34, 10), 0xe65d48, bx, -0.12, bz)
    add(new THREE.CylinderGeometry(0.18, 0.24, 0.28, 10), 0xfff3d4, bx, 0.16, bz)
    add(new THREE.SphereGeometry(0.12, 8, 6), 0xffe484, bx, 0.36, bz)
  }
}

export function createWorldStructures() {
  const root = new THREE.Group()
  root.name = 'WorldStructures'

  const main = makeBatch(root, 0.76)
  for (const b of bridges) buildArchedBridge(main.add, b)
  buildCliffStair(main.add)
  buildCliffRocks(main.add)
  main.finish(true)

  const outer = makeBatch(root, 0.84)
  buildOuterIsletsAndBuoys(outer.add)
  outer.finish(false)

  return { root }
}
