import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createBody } from './body'
import { createHelmet } from './helmet'

// Bake a detached studio joint in its own coordinates, retaining its pivot.
function batch(source: THREE.Group) {
  const joint = new THREE.Group()
  joint.name = source.name
  joint.position.copy(source.position)
  source.position.setScalar(0)
  source.updateMatrixWorld(true)
  const batches = new Map<string, { material: THREE.MeshStandardMaterial, parts: THREE.BufferGeometry[] }>()
  source.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshStandardMaterial)) return
    const mat = mesh.material
    // Keep the matte visor, luminous features and metallic trim distinct.
    const finish = mat.metalness > .1 ? 'metal' : mat.roughness > .4 ? mat.name : 'paint'
    let bucket = batches.get(finish)
    if (!bucket) {
      const material = mat.clone()
      material.color.setScalar(1)
      material.vertexColors = true
      if (finish === 'paint') material.roughness = .3
      bucket = { material, parts: [] }
      batches.set(finish, bucket)
    }
    const geometry: THREE.BufferGeometry = mesh.geometry.clone()
    geometry.applyMatrix4(mesh.matrixWorld)
    geometry.deleteAttribute('uv')
    const count = geometry.getAttribute('position').count
    // Rounded boxes are unindexed; keep the other shapes indexed.
    if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i))
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) mat.color.toArray(colors, i * 3)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    bucket.parts.push(geometry)
  })
  for (const { material, parts } of batches.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material)
    mesh.castShadow = mesh.receiveShadow = true
    joint.add(mesh)
  }
  return joint
}

export function createPlayer() {
  const root = new THREE.Group()
  root.name = 'Aquanaut'
  const model = new THREE.Group()
  model.scale.setScalar(1.62 / 3.25)
  root.add(model)

  const body = createBody()
  const helmet = createHelmet()
  const eyes = new THREE.Group()
  eyes.name = 'Mata'
  eyes.position.y = helmet.getObjectByName('Mata')!.position.y
  for (const eye of helmet.children.filter(child => child.name === 'Mata')) {
    eye.position.y -= eyes.position.y
    eyes.add(eye)
  }
  const gaze = batch(eyes)
  const head = batch(helmet)
  head.add(gaze)
  const chest = new THREE.Group()
  const sides = ['L', 'R'].map(suffix => {
    const arm = batch(body.getObjectByName('Arm' + suffix)!.removeFromParent() as THREE.Group)
    const leg = batch(body.getObjectByName('Leg' + suffix)!.removeFromParent() as THREE.Group)
    chest.add(arm)
    model.add(leg)
    return { arm, leg, hip: leg.position.y, side: Math.sign(leg.position.x) }
  })
  chest.add(batch(body), head)
  model.add(chest)

  // Anti-clipping cosmetic sockets (rig local space; front is +Z, ArmR holds weapons)
  const socketHead = new THREE.Group()
  socketHead.name = 'SocketHead'
  socketHead.position.set(0, 0.86, 0.04)
  head.add(socketHead)

  const socketBack = new THREE.Group()
  socketBack.name = 'SocketBack'
  socketBack.position.set(0, 1.05, -0.52)
  chest.add(socketBack)

  const socketEmblem = new THREE.Group()
  socketEmblem.name = 'SocketEmblem'
  socketEmblem.position.set(0, 1.08, 0.48)
  chest.add(socketEmblem)

  const socketAura = new THREE.Group()
  socketAura.name = 'SocketAura'
  socketAura.position.set(0, 2.35, -0.18)
  chest.add(socketAura)

  const armL = sides[0]?.arm
  if (armL) {
    const socketShoulderL = new THREE.Group()
    socketShoulderL.name = 'SocketShoulderL'
    socketShoulderL.position.set(0.26, 0.14, 0.06)
    armL.add(socketShoulderL)
  }

  const neck = head.position.y
  let lastTime = 0, walk = 0

  function update(timeSeconds: number, moving: boolean) {
    const t = timeSeconds
    const dt = Math.max(0, t - lastTime)
    lastTime = t
    walk = t === 0 ? 0 : THREE.MathUtils.damp(walk, moving ? 1 : 0, 16, dt)
    const phase = t * 11
    const swing = Math.sin(phase) * walk
    const passing = Math.cos(phase)
    const bounce = passing * passing * walk
    const breath = Math.sin(t * 2.6) * (1 - walk)
    chest.position.set(-.045 * passing * walk, .055 * bounce + .012 * breath, 0)
    chest.rotation.y = .09 * swing
    head.position.y = neck + .012 * breath
    head.rotation.set(.025 * breath + .045 * bounce, .09 * Math.sin(t * 1.5) - .13 * swing, .04 * breath + .045 * swing)

    // A quick single blink, then an occasional double blink.
    const cycle = t % 7.6
    const distance = Math.min(Math.abs(cycle - 2.2), Math.abs(cycle - 5.9), Math.abs(cycle - 6.19))
    gaze.scale.y = .08 + .92 * THREE.MathUtils.smoothstep(distance, .014, .105)

    for (const { arm, leg, hip, side } of sides) {
      // Flat stance foot; lift and roll only the returning boot.
      const lift = Math.max(0, passing * side) ** 2 * walk
      leg.position.y = hip + .17 * lift
      leg.position.z = side * .26 * swing
      leg.rotation.x = -.21 * lift * side * Math.sin(phase)
      // Shorter arc on the side carrying the lifebuoy.
      arm.rotation.x = side * swing * (side > 0 ? .13 : .38)
      arm.rotation.z = side * (.035 * breath + .07 * bounce)
    }
  }
  return { root, update }
}
