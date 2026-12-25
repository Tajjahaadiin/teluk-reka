import * as THREE from 'three'
import { sandHeight } from './terrain'

type Actor = { root: THREE.Group }

// Grid spacing in prototype units, before applying the individual island scales.
const spacing: Record<string, number> = {
  'Pohon Bunga': .15,
  'Pohon Pisang': .11,
  'Semak Bunga': .09,
  'Semak Pakis': .08,
  'Batu Karang': .14,
}

export function plant(parent: THREE.Group, maker: () => Actor, specs: [number, number, number, number][], shadow = false) {
  const proto = maker().root
  proto.updateMatrixWorld(true)
  const cell = spacing[proto.name] ?? .06
  const positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = []
  const p = new THREE.Vector3(), n = new THREE.Vector3(), tint = new THREE.Color()
  let side: THREE.Side = THREE.FrontSide

  // Cluster each part separately so nearby petals and stems don't share a palette.
  proto.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return
    const mat: THREE.MeshStandardMaterial = obj.material
    if (mat.side === THREE.DoubleSide) side = THREE.DoubleSide
    const g: THREE.BufferGeometry = obj.geometry
    const { position, normal, color } = g.attributes
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(obj.matrixWorld)
    const cells = new Map<number, number>()
    const remap = new Uint32Array(position.count)
    const counts: number[] = []
    const base = positions.length / 3
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(obj.matrixWorld)
      // Pack three grid coordinates (well under 1024 cells per axis).
      const key = (Math.round(p.x / cell) * 1024 + Math.round(p.y / cell)) * 1024 + Math.round(p.z / cell)
      let id = cells.get(key)
      if (id === undefined) {
        id = base + cells.size
        cells.set(key, id)
        positions.push(0, 0, 0)
        normals.push(0, 0, 0)
        colors.push(0, 0, 0)
        counts.push(0)
      }
      remap[i] = id
      counts[id - base]++
      n.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix)
      if (mat.vertexColors && color) tint.fromBufferAttribute(color, i).multiply(mat.color)
      else tint.copy(mat.color)
      const j = id * 3
      positions[j] += p.x; positions[j + 1] += p.y; positions[j + 2] += p.z
      normals[j] += n.x; normals[j + 1] += n.y; normals[j + 2] += n.z
      colors[j] += tint.r; colors[j + 1] += tint.g; colors[j + 2] += tint.b
    }
    counts.forEach((count, i) => {
      const j = (base + i) * 3
      p.fromArray(positions, j).divideScalar(count).toArray(positions, j)
      n.fromArray(normals, j).normalize().toArray(normals, j)
      tint.fromArray(colors, j).multiplyScalar(1 / count).toArray(colors, j)
    })

    const source = g.index?.array
    const seen = new Set<number>()
    for (let i = 0; i < (source?.length ?? position.count); i += 3) {
      const a = remap[source ? source[i] : i]
      const b = remap[source ? source[i + 1] : i + 1]
      const c = remap[source ? source[i + 2] : i + 2]
      if (a === b || b === c || c === a) continue
      // Thin surfaces may collapse onto the same face in either winding.
      const lo = Math.min(a, b, c), hi = Math.max(a, b, c)
      const key = (lo * 65536 + (a + b + c - lo - hi)) * 65536 + hi
      if (seen.has(key)) continue
      seen.add(key)
      indices.push(a, b, c)
    }
  })

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  const material = new THREE.MeshStandardMaterial({ side, vertexColors: true, roughness: .64, metalness: .02 })
  const mesh = new THREE.InstancedMesh(geometry, material, specs.length)
  mesh.name = proto.name
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  const transform = new THREE.Object3D()
  specs.forEach(([x, z, yaw, scale], i) => {
    transform.position.set(x, sandHeight(x, z) - .035, z)
    transform.rotation.y = yaw
    transform.scale.setScalar(scale)
    transform.updateMatrix()
    mesh.setMatrixAt(i, transform.matrix)
  })
  parent.add(mesh)
}
