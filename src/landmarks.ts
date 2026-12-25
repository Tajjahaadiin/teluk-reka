import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Station } from './sceneNavigation'

const navy = 0x153653, ink = 0x112640, teal = 0x008c89, mint = 0x60e3c3
const cream = 0xfff1cc, white = 0xfffcf1, gold = 0xffbf26, amber = 0xde7720
const coral = 0xff5142, red = 0xb42e36, blue = 0x227e9e, ice = 0xadfff4
const pi = Math.PI
type XYZ = [number, number, number]

// Bake local transforms and enamel colours, keeping only moving parts separate.
function kit(parent: THREE.Group) {
  const parts: THREE.BufferGeometry[] = []
  function add(shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
    const g = shape.index ? shape.toNonIndexed() : shape
    const rgb = new THREE.Color(color)
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.deleteAttribute('uv')
    parts.push(g.translate(x, y, z))
  }
  function box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, r = 0, tilt = 0, roll = 0) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d)
    add(g.rotateX(tilt).rotateZ(roll), c, x, y, z)
  }
  function drum(c: number, x: number, y: number, z: number, r: number, h: number, top = r, tilt = 0) {
    add(new THREE.CylinderGeometry(top, r, h, r > .3 ? 40 : r < .075 ? 10 : 20).rotateX(tilt), c, x, y, z)
  }
  function ring(c: number, x: number, y: number, z: number, r: number, tube: number, flat = false) {
    add(new THREE.TorusGeometry(r, tube, 6, r > .3 ? 36 : 20).rotateX(flat ? pi / 2 : 0), c, x, y, z)
  }
  function rod(c: number, a: XYZ, b: XYZ, r: number) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b)
    const mid = start.clone().lerp(end, .5)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize())
    add(new THREE.CylinderGeometry(r, r, 2 * mid.distanceTo(start), 8).applyQuaternion(q), c, mid.x, mid.y, mid.z)
  }
  function bake(material: THREE.Material) {
    const mesh = new THREE.Mesh(mergeGeometries(parts.splice(0)), material)
    mesh.castShadow = mesh.receiveShadow = !material.transparent
    parent.add(mesh)
    return mesh
  }
  return { add, box, drum, ring, rod, bake }
}

type Kit = ReturnType<typeof kit>

// Raised enamel lettering stays sharp at arm's length without a texture atlas.
function badge(box: Kit['box'], id: Station, x: number, y: number, z: number) {
  box(gold, x, y, z, .35, .36, .045, .02)
  box(navy, x, y, z + .024, .31, .32, .02)
  const stroke = (dx: number, dy: number, w: number, h: number, roll = 0) =>
    box(cream, x + dx, y + dy, z + .04, w, h, .019, 0, 0, roll)
  if (id === 'A') {
    for (const s of [-1, 1]) stroke(.042 * s, 0, .04, .223, s * .36)
    stroke(0, -.03, .109, .036)
  } else {
    stroke(-.07, 0, .04, .22)
    for (const s of [-1, 1]) {
      stroke(0, s * .09, .157, .04)
      if (id === 'B') stroke(.066, s * .046, .04, .089)
    }
    if (id === 'B') stroke(0, 0, .15, .033)
  }
}

function workshop({ add, box, drum, ring, rod, bake }: Kit, paint: THREE.Material, glass: THREE.Material) {
  box(teal, 0, 1.04, -.44, 2.97, 1.82, 1.44, .17)
  box(mint, 0, 1.1, -.42, 2.88, 1.68, 1.48, .15)
  box(navy, 0, 1.27, .31, 2.55, 1.08, .12, .06)
  for (let i = -2; i <= 2; i++) {
    box(blue, i * .48, 1.29, .38, .43, .85, .05, .025)
    box(ice, i * .48 - .1, 1.42, .411, .034, .29, .01, 0, 0, -.38)
  }
  box(cream, 0, 1.31, .42, 2.5, .045, .04)
  box(navy, 0, 1.97, -.43, 3.2, .18, 1.72, .085)
  box(teal, 0, 2.09, -.43, 3.17, .23, 1.7, .11)
  for (let i = -5; i <= 5; i++) {
    const x = i * .29, c = i % 2 ? mint : cream
    box(c, x, 2.005, .59, .292, .1, 1.02, .025, .31)
    box(c, x, 1.8, 1.055, .29, .16, .085, .025)
    drum(c, x, 1.74, 1.055, .144, .091, .144, pi / 2)
    box(mint, x, 2.202, -.53, .036, .03, 1.21)
  }
  // Rear pump cabinet, intake manifold and side inspection windows.
  box(navy, -.74, .94, -1.195, .82, 1.23, .14, .06)
  for (let i = 0; i < 6; i++) box(teal, -.74, .65 + i * .126, -1.28, .66, .067, .065, 0, -.32)
  for (const x of [.4, .98]) {
    drum(gold, x, 1.15, -1.24, .055, 1.52)
    for (const y of [.4, 1.78]) drum(navy, x, y, -1.21, .092, .22, .092, pi / 2)
  }
  ring(coral, .4, .89, -1.317, .155, .027)
  for (const s of [-1, 1]) {
    rod(red, [.4 - .11, .89 - s * .11, -1.317], [.4 + .11, .89 + s * .11, -1.317], .02)
    box(navy, s * 1.482, 1.26, -.45, .06, .76, 1.03)
    for (const z of [-.68, -.22]) box(blue, s * 1.52, 1.26, z, .023, .65, .411)
    box(cream, s * 1.53, .86, -.45, .15, .055, 1.11)
  }
  badge(box, 'A', -.96, 1.36, .455)
  // Twin mushroom vents and arching return pipe.
  for (const x of [-1.14, -.75]) {
    const y = x < -1 ? 2.66 : 2.49
    drum(navy, x, (2.19 + y) / 2, -.71, .112, y - 2.19)
    drum(gold, x, y - .105, -.71, .12, .06)
    drum(coral, x, y, -.71, .177, .105, .117)
  }
  add(new THREE.TorusGeometry(.29, .061, 8, 24, pi), gold, .69, 2.35, -.49)
  for (const x of [.4, .98]) drum(gold, x, 2.26, -.49, .061, .19)
  for (const s of [-1, 1]) {
    const x = s * 1.43
    rod(gold, [x, .23, .95], [x, 1.88, .95], .043)
    box(teal, x, .64, .82, .32, .96, .84, .095)
    box(cream, x, 1.1, .82, .35, .1, .85, .05)
    ring(gold, x, .87, 1.25, .101, .025)
    drum(white, x, .87, 1.25, .09, .04, .09, pi / 2)
    rod(red, [x, .87, 1.28], [x + s * .05, .92, 1.28], .012)
    for (let i = 0; i < 3; i++) box(navy, x, .42 + i * .08, 1.24, .19, .035, .027)
  }
  box(navy, 0, .29, .83, 2.75, .26, .93, .093)
  box(gold, 0, .436, .84, 2.65, .056, .88, .027)
  box(cream, 0, 1.088, 1.232, 2.63, .06, .08, .03)
  for (let i = 0; i < 9; i++) box(white, -1.2, .52 + .06 * i, 1.26, i % 2 ? .055 : .106, .015, .025)
  bake(paint)
  box(ice, 0, .76, 1.233, 2.59, .63, .024)
  bake(glass)

  // Joined water and foam layers share the same travelling displacement.
  add(new THREE.BoxGeometry(2.58, .41, .77, 48, 1, 5), 0x0bbad3, 0, .635, .818)
  add(new THREE.BoxGeometry(2.58, .035, .775, 48, 1, 5), ice, 0, .855, .818)
  const water = bake(paint).geometry
  const p = water.attributes.position, rest = p.array.slice()
  if (p instanceof THREE.BufferAttribute) p.setUsage(THREE.DynamicDrawUsage)
  return (t: number) => {
    for (let i = 0; i < p.count; i++) {
      const y = rest[3 * i + 1]
      if (y < .5) continue
      const phase = p.getX(i) * 6 - t * 3.4 + p.getZ(i) * 1.5
      p.setY(i, y + .11 * Math.sin(phase) + .025 * Math.sin(2 * phase - .8))
    }
    p.needsUpdate = true
    water.computeVertexNormals()
  }
}

function lighthouse({ add, box, drum, ring, rod, bake }: Kit, paint: THREE.Material, glass: THREE.Material) {
  drum(navy, 0, .26, 0, 1.07, .22, 1)
  drum(gold, 0, .39, 0, .99, .068)
  for (let i = 0; i < 5; i++) drum(i % 2 ? cream : coral, 0, .636 + .432 * i, 0, .92 - i * .08, .432, .84 - i * .08)
  ring(red, 0, .46, 0, .909, .047, true)
  box(cream, 0, .69, .854, .55, .57, .15, .072)
  drum(cream, 0, .955, .851, .275, .158, .275, pi / 2)
  box(teal, 0, .69, .929, .42, .56, .071, .035)
  drum(teal, 0, .95, .929, .21, .071, .21, pi / 2)
  drum(gold, .13, .69, .975, .039, .043, .039, pi / 2)
  for (let i = 0; i < 3; i++) box(i === 2 ? cream : navy, 0, .21 + i * .078, 1.15 - i * .103, .73 - i * .05, .085, .36, .04)
  for (const [y, z] of [[1.5, .726], [2.13, .61]]) {
    drum(navy, 0, y, z, .154, .114, .154, pi / 2)
    ring(gold, 0, y, z + .066, .136, .033)
    drum(blue, 0, y, z + .06, .109, .018, .109, pi / 2)
    box(ice, -.032, y + .034, z + .074, .031, .097, .01, 0, 0, -.56)
  }
  // Taper-following service ladder and a port-side signal locker.
  for (const x of [-.16, .16]) rod(navy, [x, .34, -1], [x, 2.64, -.59], .026)
  for (let i = 0; i < 11; i++) {
    const y = .51 + i * .194, z = -1 + (y - .34) * .178
    rod(cream, [-.16, y, z], [.16, y, z], .018)
    if (i % 5 === 0) for (const x of [-.16, .16]) rod(navy, [x, y, z], [x, y, z + .15], .025)
  }
  box(teal, -1.16, .507, .68, .53, .64, .43, .055)
  box(cream, -1.16, .835, .68, .58, .06, .48)
  badge(box, 'B', -1.16, .54, .9)
  for (const s of [-1, 1]) {
    const x = s * .72
    rod(navy, [x - .06, 1.56, 0], [x + .06, 1.56, 0], .178)
    add(new THREE.TorusGeometry(.134, .025, 6, 20).rotateY(pi / 2), gold, s * .785, 1.56, 0)
    rod(blue, [s * .77, 1.56, 0], [s * .79, 1.56, 0], .113)
  }
  drum(navy, 0, 2.61, 0, .58, .18, .83)
  drum(cream, 0, 2.724, 0, .846, .075)
  for (let i = 0; i < 16; i++) {
    const a = i * pi / 8, x = Math.sin(a), z = Math.cos(a)
    drum(navy, .8 * x, 2.882, .8 * z, .021, .3)
    if (i % 2) drum(navy, .46 * x, 3.116, .46 * z, .032, .69)
  }
  ring(gold, 0, 3.03, 0, .8, .032, true)
  ring(navy, 0, 2.883, 0, .8, .014, true)
  drum(teal, 0, 2.826, 0, .51, .14)
  drum(navy, 0, 3.46, 0, .61, .095)
  drum(coral, 0, 3.63, 0, .647, .3, .115)
  ring(red, 0, 3.5, 0, .607, .044, true)
  drum(gold, 0, 3.829, 0, .072, .17)
  add(new THREE.SphereGeometry(.08, 16, 10), gold, 0, 3.91, 0)
  // Signal bunting between the gallery and brass-tipped quay posts.
  for (const s of [-1, 1]) {
    drum(navy, s * 1.49, 1.015, -.14, .044, 1.71)
    drum(teal, s * 1.49, .34, -.14, .123, .36)
    add(new THREE.SphereGeometry(.078, 12, 8), gold, s * 1.49, 1.9, -.14)
    const line = (u: number): XYZ => [s * (.66 + .83 * u), 2.6 - .79 * u - .21 * Math.sin(pi * u), -.14]
    for (let i = 0; i < 5; i++) {
      const a = line(i / 5), b = line((i + 1) / 5)
      rod(navy, a, b, .013)
      const flag = new THREE.Shape()
      flag.moveTo(a[0], a[1]); flag.lineTo(b[0], b[1]); flag.lineTo(b[0] - s * .038, b[1] - .226)
      add(new THREE.ExtrudeGeometry(flag, { depth: .026, bevelEnabled: false }), [gold, teal, coral, cream][i % 4], 0, 0, -.153)
    }
  }
  bake(paint)
  drum(ice, 0, 3.151, 0, .464, .544)
  bake(glass)
  drum(gold, 0, 0, 0, .203, .46)
  for (let i = -2; i <= 2; i++) ring(cream, 0, .077 * i, 0, .213, .025, true)
  for (const s of [-1, 1]) drum(white, 0, 0, s * .225, .165, .139, .132, pi / 2)
  const lamp = bake(new THREE.MeshBasicMaterial({ vertexColors: true }))
  lamp.position.y = 3.156
  lamp.castShadow = false
  return (t: number) => { lamp.rotation.y = 1.3 * t }
}

function crane({ box, drum, rod, ring, bake }: Kit, paint: THREE.Material) {
  const mast = .72
  box(navy, mast, .329, 0, 1.45, .326, 1.84, .11)
  drum(amber, mast, .56, 0, .682, .145)
  drum(gold, mast, .648, 0, .622, .094)
  for (const s of [-1, 1]) {
    const z = s * .34
    for (const dx of [-.29, .29]) box(gold, mast + dx, 1.284, z, .126, 1.226, .124, .033)
    for (let i = 0; i < 3; i++) {
      const dx = i % 2 ? -.29 : .29
      rod(amber, [mast + dx, .69 + i * .39, z], [mast - dx, 1.08 + i * .39, z], .063)
    }
    for (const x of [.13, 1.31]) {
      drum(navy, x, .28, s * .895, .132, .227)
      drum(gold, x, .41, s * .895, .132, .055)
    }
    for (const y of [2.484, 2.863]) box(gold, 0, y, z, 3.245, .116, .107, .04)
    for (let i = 0; i < 8; i++) {
      const x = -1.56 + i * .39, dy = i % 2 ? .187 : -.187
      rod(gold, [x, 2.674 + dy, z], [x + .39, 2.674 - dy, z], .048)
      drum(amber, x, 2.674 + dy, z + s * .056, .042, .033, .042, pi / 2)
    }
    for (const x of [-1.56, -.78, 0, .78, 1.56]) rod(amber, [x, 2.86, z], [x, 2.86, 0], .038)
  }
  // Glazed operator cab, rear ballast and ladder.
  box(navy, .59, 1.79, .13, 1.41, .18, 1.28, .062)
  box(gold, .459, 2.106, .212, 1.007, .625, 1.045, .092)
  box(navy, .459, 2.13, .237, 1.028, .406, 1.065, .077)
  box(blue, .459, 2.13, .757, .861, .321, .052, .026)
  for (const x of [.15, .24, .62]) box(ice, x, 2.142, .786, .042, .231, .011, 0, 0, -.35)
  box(navy, .49, 2.129, .79, .061, .383, .031)
  box(gold, .459, 2.397, .208, 1.16, .126, 1.174, .056)
  for (let i = 0; i < 3; i++) box(i === 1 ? coral : navy, 1.344, 1.98 + i * .18, 0, .553, .179, .942, .047)
  for (const x of [.86, 1.12]) rod(navy, [x, .55, .56], [x, 1.8, .56], .023)
  for (let i = 0; i < 7; i++) rod(cream, [.86, .67 + i * .16, .56], [1.12, .67 + i * .16, .56], .019)
  for (let i = 0; i < 7; i++) box(i % 2 ? navy : gold, .27 + i * .15, .334, .924, .121, .215, .019, 0, 0, -.36)
  // Return-side cable reel and a clear sightline down to the load.
  box(blue, -.062, 2.13, .218, .038, .31, .88)
  box(navy, -.085, 2.13, .18, .023, .33, .048)
  box(blue, .459, 2.13, -.301, .87, .31, .046)
  box(navy, .459, 2.13, -.332, .05, .34, .029)
  badge(box, 'C', 1.342, 2.15, .48)
  rod(ink, [.34, .77, -.68], [1.1, .77, -.68], .221)
  for (const x of [.39, 1.05]) {
    box(amber, x, .618, -.68, .065, .32, .33)
    rod(gold, [x - .035, .77, -.68], [x + .035, .77, -.68], .263)
  }
  for (let i = 0; i < 7; i++) {
    const x = .46 + i * .08
    rod(navy, [x, .77, -.68], [x + .065, .77, -.68], .238)
  }
  const hook = -.937
  box(navy, hook, 2.43, 0, .596, .208, .896, .067)
  for (const z of [-.458, .458]) {
    drum(coral, hook, 2.45, z, .178, .066, .178, pi / 2)
    ring(gold, hook, 2.45, z * 1.08, .093, .027)
  }
  bake(paint)
  for (const dx of [-.089, .089]) rod(ink, [dx, 0, 0], [dx, -1, 0], .019)
  const cable = bake(paint)
  cable.position.set(hook, 2.39, 0)
  box(gold, 0, 0, 0, .307, .244, .235, .065)
  drum(navy, 0, 0, .12, .071, .035, .071, pi / 2)
  ring(amber, 0, -.163, 0, .081, .031)
  for (const s of [-1, 1]) {
    for (const z of [-.344, .344]) rod(navy, [0, -.183, 0], [s * .437, -.489, z], .021)
    box(cream, s * .37, -.781, 0, .078, .673, .886, .029)
  }
  box(teal, 0, -.783, 0, 1.116, .647, .846, .074)
  for (const s of [-1, 1]) {
    for (let i = -2; i <= 2; i++) box(mint, .115 * i, -.78, s * .42, .055, .496, .04)
    box(navy, s * .56, -.73, 0, .024, .138, .42)
    box(cream, s * .575, -.73, 0, .022, .04, .31)
  }
  for (const y of [-.49, -1.07]) box(mint, 0, y, 0, 1.148, .082, .86, .036)
  const cargo = bake(paint)
  return (t: number) => {
    cable.scale.y = .763 + .147 * Math.sin(1.17 * t)
    cargo.position.set(hook, cable.position.y - cable.scale.y, 0)
    cargo.rotation.y = .093 * Math.sin(1.44 * t)
  }
}

export function createLandmarks() {
  const root = new THREE.Group()
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .51, metalness: .055 })
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .14, transparent: true, opacity: .28, depthWrite: false })
  function site(x: number, z: number, y = 0) {
    const group = new THREE.Group()
    group.position.set(x, y, z)
    root.add(group)
    const parts = kit(group)
    const { box, drum } = parts
    box(0x694435, 0, .038, 0, 3.4, .15, 2.7, .05)
    const timber = [0xd99a60, 0xe7ac72, 0xdfa369]
    for (let i = 0; i < 12; i++) {
      box(timber[i % 3], 0, .15, (i - 5.5) * .225, 3.39, .084, .215)
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = sx * 1.59, pz = sz * 1.235
      drum(0x895137, px, -.09, pz, .117, .61)
      drum(navy, px, .175, pz, .126, .052)
      drum(gold, px, .218, pz, .042, .019)
    }
    return parts
  }
  const wave = workshop(site(-20, -3), paint, glass)
  const beacon = lighthouse(site(-4, -22, 2.4), paint, glass)
  const hoist = crane(site(21, -2), paint)
  function update(timeSeconds: number) {
    wave(timeSeconds)
    beacon(timeSeconds)
    hoist(timeSeconds)
  }
  update(0)
  return { root, update }
}
