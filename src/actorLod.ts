import * as THREE from 'three'

// A zero cell keeps the original topology for animated NPC joints. At a
// distance weld subpixel features within each part, never across colours.
function batch(parent: THREE.Object3D, parts: THREE.Mesh[], cell: number, transparent = false) {
  const positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = []
  const inverse = parent.matrixWorld.clone().invert()
  const p = new THREE.Vector3(), n = new THREE.Vector3(), tint = new THREE.Color()
  let side: THREE.Side = THREE.FrontSide
  for (const mesh of parts) {
    const mat = mesh.material as THREE.MeshStandardMaterial
    if (mat.side !== THREE.FrontSide) side = THREE.DoubleSide
    const transform = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld)
    const normal = new THREE.Matrix3().getNormalMatrix(transform)
    const { position, normal: sourceNormal, color } = mesh.geometry.attributes
    const cells = new Map<number, number>()
    const remap = new Uint32Array(position.count)
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(transform)
      const id = positions.length / 3
      if (cell) {
        const key = Math.round(p.x / cell) + 65536 * (Math.round(p.y / cell) + 65536 * Math.round(p.z / cell))
        const existing = cells.get(key)
        if (existing !== undefined) {
          remap[i] = existing
          continue
        }
        cells.set(key, id)
      }
      remap[i] = id
      n.fromBufferAttribute(sourceNormal, i).applyNormalMatrix(normal)
      tint.copy(mat.color)
      if (mat.vertexColors && color) tint.multiply(new THREE.Color().fromBufferAttribute(color, i))
      positions.push(p.x, p.y, p.z)
      normals.push(n.x, n.y, n.z)
      colors.push(tint.r, tint.g, tint.b)
      if (transparent) colors.push(mat.opacity)
    }
    const index = mesh.geometry.index
    const count = index?.count ?? position.count
    for (let i = 0; i < count; i += 3) {
      const a = remap[index ? index.getX(i) : i]
      const b = remap[index ? index.getX(i + 1) : i + 1]
      const c = remap[index ? index.getX(i + 2) : i + 2]
      if (a !== b && b !== c && c !== a) indices.push(a, b, c)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, transparent ? 4 : 3))
  geometry.setIndex(indices)
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, side, transparent, depthWrite: !transparent, roughness: .6, metalness: .08,
  }))
  mesh.castShadow = !transparent && parts.some(part => part.castShadow)
  mesh.receiveShadow = parts.some(part => part.receiveShadow)
  return mesh
}

export function actorLod(root: THREE.Group, range: number, npc = false) {
  root.updateMatrixWorld(true)
  const opaque: THREE.Mesh[] = [], glass: THREE.Mesh[] = []
  const joints = new Map<THREE.Object3D, THREE.Mesh[]>()
  root.traverseVisible(obj => {
    if (!(obj instanceof THREE.Mesh)) return
    if (obj.material.transparent) glass.push(obj)
    else {
      opaque.push(obj)
      // Keep animated emissive materials (notably the droid's lights) live.
      if (!npc || obj.material.emissive?.getHex()) return
      const joint = obj.parent!
      if (!joints.has(joint)) joints.set(joint, [])
      joints.get(joint)!.push(obj)
    }
  })
  const far = new THREE.Group()
  const cell = range * .003 / root.scale.x
  far.add(batch(root, opaque, cell))
  if (glass.length) far.add(batch(root, glass, cell, true))
  for (const [joint, parts] of joints) {
    if (parts.length < 2) continue
    joint.add(batch(joint, parts, 0))
    joint.remove(...parts)
  }
  // Keep the placement transform outside both levels so swimming and NPC
  // collision offsets still move the proxy without updating the whole rig.
  const near = new THREE.Group()
  near.add(...root.children)
  root.add(near, far)
  far.visible = false
  return (distanceSquared: number) => {
    const threshold = range + (near.visible ? .5 : 0)
    near.visible = distanceSquared < threshold * threshold
    far.visible = !near.visible
    near.matrixWorldAutoUpdate = near.visible
    return near.visible
  }
}
