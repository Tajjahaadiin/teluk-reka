import * as THREE from 'three'
import { signals } from './expedition'

export function createCollectibles(parent: THREE.Group) {
  const core = new THREE.CapsuleGeometry(.19, .36, 6, 16)
  const cap = new THREE.CylinderGeometry(.21, .21, .11, 16)
  const ring = new THREE.RingGeometry(.43, .48, 40).rotateX(-Math.PI / 2)
  const brass = new THREE.MeshStandardMaterial({ color: 0xffb443, metalness: .45, roughness: .35 })
  const light = new THREE.MeshBasicMaterial({ color: 0x62fff3, toneMapped: false })
  const pixels = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < 64 * 64; i++) {
    const r = Math.hypot(i % 64 - 31.5, Math.floor(i / 64) - 31.5) / 32
    pixels.set([255, 255, 255, 255 * Math.max(0, 1 - r) ** 2], i * 4)
  }
  const texture = new THREE.DataTexture(pixels, 64, 64)
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  const glow = new THREE.MeshBasicMaterial({ map: texture, color: 0x24ffe4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  // Offset in view space so every quad faces the camera like a sprite.
  glow.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
      mvPosition.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
      gl_Position = projectionMatrix * mvPosition;
    `)
  }

  const bodies = new THREE.InstancedMesh(core, light, signals.length)
  const bands = new THREE.InstancedMesh(cap, brass, signals.length * 2)
  const halos = new THREE.InstancedMesh(ring, light, signals.length)
  const auras = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.9, 1.9), glow, signals.length)
  const batches = [bodies, bands, halos, auras]
  for (const mesh of batches) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false // Active instances change as signals are picked up or restored.
    parent.add(mesh)
  }

  const items = signals.map(({ id, target: [x, z], name }, phase) => {
    const root = new THREE.Group()
    root.name = `Signal:${id}`
    root.userData = { id, name }
    root.position.set(x, id === 'north' ? 2.4 : 0, z)
    parent.add(root)
    return { id, root, phase }
  })

  const body = new THREE.Object3D()
  const matrix = new THREE.Matrix4()
  const lower = new THREE.Matrix4().makeTranslation(0, -.235, 0)
  const upper = new THREE.Matrix4().makeTranslation(0, .235, 0)
  let lastTime = 0

  function update(time: number) {
    lastTime = time
    let count = 0
    for (const { root, phase } of items) {
      if (!root.visible) continue
      const pulse = Math.sin(time * 2.2 + phase)
      const { x, y, z } = root.position
      body.position.set(x, y + .88 + .1 * pulse, z)
      body.rotation.set(.23, time + phase, .15)
      body.updateMatrix()
      bodies.setMatrixAt(count, body.matrix)
      auras.setMatrixAt(count, body.matrix)
      bands.setMatrixAt(count * 2, matrix.multiplyMatrices(body.matrix, lower))
      bands.setMatrixAt(count * 2 + 1, matrix.multiplyMatrices(body.matrix, upper))
      const scale = 1 + .12 * pulse
      halos.setMatrixAt(count, matrix.makeScale(scale, scale, scale).setPosition(x, y + .055, z))
      count++
    }
    for (const mesh of batches) {
      mesh.count = mesh === bands ? count * 2 : count
      mesh.visible = count > 0
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  function setCollected(ids: readonly string[]) {
    for (const { id, root } of items) root.visible = !ids.includes(id)
    update(lastTime)
  }
  update(0)
  return { update, setCollected }
}
