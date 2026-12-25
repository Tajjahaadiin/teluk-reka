import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

type Point = [number, number, number]

export function createBody(): THREE.Group {
  const body = new THREE.Group()
  body.name = 'Badan'
  function finish(name: string, color: number, roughness = .32, metalness = .05) {
    const material = new THREE.MeshStandardMaterial({ color, roughness, metalness })
    material.name = name
    return material
  }
  const suit = finish('Suit', 0x009995, .26)
  const navy = finish('Karet', 0x171c31, .38)
  const cream = finish('Gading', 0xffebce)
  const red = finish('Koral', 0xf04417, .25)
  const amber = finish('Kuningan', 0xe38b32, .27, .24)
  const gold = finish('Emas', 0xffce68, .28, .18)
  const needle = finish('Jarum', 0x731d29)

  function group(parent: THREE.Group, name: string, x: number, y: number, z: number) {
    const node = new THREE.Group()
    node.name = name
    node.position.set(x, y, z)
    parent.add(node)
    return node
  }
  function part(parent: THREE.Group, geometry: THREE.BufferGeometry, mat: THREE.Material, at: Point) {
    const mesh = new THREE.Mesh(geometry, mat)
    mesh.position.set(...at)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const sphere = new THREE.SphereGeometry(1, 32, 20)
  function oval(parent: THREE.Group, mat: THREE.Material, at: Point, radii: Point) {
    const mesh = part(parent, sphere, mat, at)
    mesh.scale.set(...radii)
    return mesh
  }
  function block(parent: THREE.Group, mat: THREE.Material, at: Point, size: Point, radius: number) {
    return part(parent, new RoundedBoxGeometry(...size, 3, radius), mat, at)
  }
  // Revolve a soft-edged profile, keeping the planar faces flat at the rim.
  function band(parent: THREE.Group, mat: THREE.Material, y: number, r: number, height: number, depth = r) {
    const h = height / 2, b = Math.min(h * .8, r * .13)
    const profile = [[0, -h], [r-b, -h], [r-.29*b, -h+.29*b], [r, -h+b],
      [r, h-b], [r-.29*b, h-.29*b], [r-b, h], [0, h]]
    const mesh = part(parent, new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 48), mat, [0, y, 0])
    mesh.scale.z = depth / r
    return mesh
  }

  const profile = [[0,.355], [.32,.39], [.455,.48], [.475,.61], [.5,1.08],
    [.49,1.21], [.405,1.31], [0,1.34]]
  const curve = new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y)))
  part(body, new THREE.LatheGeometry(curve.getPoints(40), 56), suit, [0,0,0]).scale.z = .82
  band(body, navy, .605, .538, .146, .447)
  block(body, gold, [0,.605,.455], [.31,.19,.074], .035)

  const collar = group(body, 'Kerah', 0, 1.4, 0)
  band(collar, navy, -.112, .68, .143)
  band(collar, amber, 0, .753, .166)

  const dial = group(body, 'Pengukur kedalaman', 0, .965, .403)
  dial.rotation.x = Math.PI / 2
  band(dial, amber, 0, .193, .099)
  band(dial, cream, .049, .152, .027)
  block(dial, needle, [0,.069,0], [.19,.022,.041], .011).rotation.y = .69

  for (const side of [1,-1]) {
    const suffix = side > 0 ? 'L' : 'R'
    const strap = block(body, navy, [side*.283,.982,.331], [.109,.543,.083], .041)
    strap.rotation.set(.045, side*.46, -side*.102)

    const leg = group(body, 'Leg'+suffix, side*.327, .492, 0)
    oval(leg, suit, [0,0,0], [.187,.155,.203])
    const boot = group(leg, 'Sepatu'+suffix, 0, -.105, 0)
    band(boot, red, -.074, .216, .247, .232)
    band(boot, cream, .018, .238, .128, .252)
    const foot = group(boot, 'Telapak'+suffix, 0, 0, 0)
    foot.rotation.y = side*.135
    block(foot, red, [0,-.174,.09], [.453,.27,.646], .131)
    block(foot, navy, [0,-.322,.09], [.46,.13,.66], .064)
  }

  // Bake the bent pose into the sleeve meshes, leaving the joint axes neutral.
  const up = new THREE.Vector3(0,1,0)
  function sleeve(parent: THREE.Group, end: Point, radius: number) {
    const axis = new THREE.Vector3(...end)
    const mesh = part(parent, new THREE.CapsuleGeometry(radius, axis.length(), 10, 32), suit, [0,0,0])
    mesh.position.copy(axis).multiplyScalar(.5)
    mesh.quaternion.setFromUnitVectors(up, axis.normalize())
  }
  function cuff(parent: THREE.Group, at: Point, direction: Point) {
    const mesh = band(parent, cream, 0, .177, .124)
    mesh.position.set(...at)
    mesh.quaternion.setFromUnitVectors(up, new THREE.Vector3(...direction).normalize())
  }

  const raised = group(body, 'ArmR', -.427, 1.126, 0)
  const bend: Point = [-.226,-.132,.108]
  sleeve(raised, bend, .161)
  const wave = group(raised, 'SikuR', ...bend)
  sleeve(wave, [-.132,.107,.15], .157)
  cuff(wave, [-.148,.137,.178], [-.21,.23,.28])
  oval(wave, red, [-.22,.226,.297], [.175,.18,.177])
  oval(wave, red, [-.128,.24,.412], [.079,.096,.083]).rotation.z = -.45

  const carrying = group(body, 'ArmL', .427, 1.126, 0)
  const elbow: Point = [.222,-.277,.101]
  sleeve(carrying, elbow, .164)
  const hold = group(carrying, 'SikuL', ...elbow)
  sleeve(hold, [.08,-.221,.308], .157)
  cuff(hold, [.085,-.25,.382], [0,-.23,.45])
  const ring = group(hold, 'Pelampung', .09, -.266, .492)
  const quarter = Math.PI / 2
  for (let i = 0; i < 4; i++) {
    const start = i * quarter - .29
    part(ring, new THREE.TorusGeometry(.31,.108,32,16,.46), red, [0,0,0]).rotation.z = start
    part(ring, new THREE.TorusGeometry(.31,.108,32,32,quarter-.46), cream, [0,0,0]).rotation.z = start + .46
  }
  oval(hold, red, [.09,-.23,.59], [.175,.173,.18])
  oval(hold, red, [-.009,-.158,.701], [.084,.1,.084]).rotation.z = .41
  return body
}
