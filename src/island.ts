import * as THREE from 'three'
import { deck, dock, dunes, sandHeight, shoreDistance, smooth } from './terrain.ts'

const { sin, cos, PI } = Math
const V = THREE.Vector3

// Explicit beach palms are placed off the dunes and can stand in the walking lane.
// Each collider includes the player's body radius around the trunk base.
type TrunkCollider = { readonly x: number; readonly z: number; readonly radius: number }
const explicitPalms = [[-8,21,1],[-4.2,23.8,1],[7,22.4,-1],[3.2,14.1,-1],
  [-30,5.9,-1],[-30.7,-1.7,1],[-25,9.4,-1],[-14.8,-1,1],[-7.8,-23.6,-1],
  [8,-23.4,1],[10.7,-17.4,1],[16,4.3,-1],[29.6,-4,-1],[26.8,7.8,1]] as const
export const trunkColliders: readonly TrunkCollider[] = [
  ...dunes.map(([x, z]) => ({ x, z, radius: .62 })),
  ...explicitPalms.map(([x, z]) => ({ x, z, radius: .62 })),
]

/** True when a player-sized body at [x, z] overlaps a major palm trunk. */
export function blockedByTrunk(x: number, z: number) {
  return trunkColliders.some(t => Math.hypot(x - t.x, z - t.z) < t.radius)
}

// Signed distance to the paved promenade. The branches meet the four bridge axes.
function promenade(x: number, z: number) {
  const u = Math.abs(x)
  function lane(a: number, b: number, c: number, d: number, width: number) {
    const dx = c-a, dz = d-b
    const t = THREE.MathUtils.clamp(((u-a)*dx + (z-b)*dz)/(dx*dx + dz*dz), 0, 1)
    return Math.hypot(u-a-t*dx, z-b-t*dz)-width
  }
  if (u < 12) {
    if (z > 10) return Math.min(lane(0, 19.5, 0, 22, 2.2), lane(0, 20.4, 7, 16, 1.52), Math.hypot(u,z-20)-3.3)
    return lane(0, -13.75, 7, -15, 1.25)
  }
  const hub = x < 0 ? 19.9 : 20.8
  return Math.min(lane(19,8,hub,0,1.24), lane(hub,0,17.2,-5,1.1), lane(17.2,-5,19,-8,1.2),
    x < 0 ? lane(17.2,-5,26,-5.8,.92) : lane(21,1,28,4,1.04))
}

function sand(random: () => number) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const ochre = new THREE.Color(0xeeb979), cream = new THREE.Color(0xffe5ad)
  const wet = new THREE.Color(0xc88d61), grass = new THREE.Color(0x88bf4e)
  const cliffStone = new THREE.Color(0xa69f92), deepWater = new THREE.Color(0x167887)
  const bleached = new THREE.Color(0xffefc7), tint = new THREE.Color()
  const mortar = new THREE.Color(0xb79368)
  const step = .49
  const cols = Math.round((deck.right - deck.left + 1) / step)
  const rows = Math.round((deck.front - deck.back + 1) / step)
  const samples = new Map<number, number>()
  function vertex(i: number, j: number) {
    const key = 2*j*(2*cols+1) + 2*i
    const cached = samples.get(key)
    if (cached !== undefined) return cached
    const x = deck.left - .5 + i * step + (random() - .5) * .036
    const z = deck.back - .5 + j * step + (random() - .5) * .036
    const d = shoreDistance(x, z), y = sandHeight(x, z, d)
    // Height-band coloring: deep sea -> wet beach -> warm sand -> cliff stone -> grassy plateau
    const bank = sin(1.35*x + .8*sin(z*2)) * cos(2.2*z - x*.35)
    const wave = sin(20*z + 3*sin(1.8*x + z) + 1.3*cos(4*x - z))
    const streak = smooth(.64, 1, wave) * smooth(-.5, .8, cos(x*4 + z) + bank)
    tint.copy(ochre).lerp(cream, .68 + .21*bank + .09*sin(4*z + x*3))
      .lerp(bleached, .38*streak + .22*(1 - smooth(0, .1, Math.abs(d - .36))))
      .lerp(wet, 1 - smooth(.045, .32, d + .03*bank))
      .lerp(deepWater, 1 - smooth(-1.2, -.25, y))
      .lerp(grass, smooth(.025, .28, y) * .88)
      .lerp(cliffStone, smooth(.45, 1.35, y) * (1 - smooth(2.0, 2.35, y)))
      .lerp(grass, smooth(2.0, 2.35, y) * .92)
      .lerp(mortar, (1-smooth(-.05,.15,promenade(x,z)))*smooth(.4,.8,d)*(1-smooth(.02,.18,y)))
      .multiplyScalar(.95 + random()*.08)
    positions.push(x, Math.max(-1.8, y), z)
    colors.push(tint.r, tint.g, tint.b)
    const index = positions.length/3 - 1
    samples.set(key, index)
    return index
  }
  // Refine both sides of a shared edge together, avoiding cracks at density changes.
  function refine(a: number, b: number) {
    const ha = positions[3*a+1], hb = positions[3*b+1]
    return Math.abs(ha-hb) > .025 && Math.max(ha,hb) > -.4
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (shoreDistance(deck.left-.5+(i+.5)*step, deck.back-.5+(j+.5)*step) < -.85) continue
    const a = vertex(i,j), b = vertex(i,j+1), c = vertex(i+1,j+1), d = vertex(i+1,j)
    const rim = [a]
    if (refine(a,b)) rim.push(vertex(i,j+.5))
    rim.push(b)
    if (refine(b,c)) rim.push(vertex(i+.5,j+1))
    rim.push(c)
    if (refine(c,d)) rim.push(vertex(i+1,j+.5))
    rim.push(d)
    if (refine(d,a)) rim.push(vertex(i+.5,j))
    if (rim.length === 4) indices.push(a,b,c,a,c,d)
    else {
      const center = vertex(i+.5,j+.5)
      rim.forEach((v,k) => indices.push(center,v,rim[(k+1)%rim.length]))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }))
  mesh.receiveShadow = true
  return mesh
}

export function createIsland() {
  const root = new THREE.Group()
  let seed = 715
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  root.add(sand(rand))
  // Original crown and dressing seeds keep placement independent of tessellation.
  seed = 335555592
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .86 })

  // Bake the beach dressing; palm crowns share one instanced wind animation.
  function batch() {
    const xyz: number[] = [], rgb: number[] = []
    const color = new THREE.Color()
    function add(g: THREE.BufferGeometry, tint: number, x = 0, y = 0, z = 0) {
      const p = g.getAttribute('position')
      color.setHex(tint)
      for (let i = 0; i < (g.index?.count ?? p.count); i++) {
        const j = g.index?.getX(i) ?? i
        xyz.push(x+p.getX(j), y+p.getY(j), z+p.getZ(j))
        rgb.push(color.r, color.g, color.b)
      }
      g.dispose()
    }
    function finish() {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
      g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
      g.computeVertexNormals()
      const mesh = new THREE.Mesh(g, material)
      mesh.castShadow = mesh.receiveShadow = true
      root.add(mesh)
      return mesh
    }
    return { add, finish }
  }
  const props = batch(), { add } = props
  function branch(a: THREE.Vector3, b: THREE.Vector3, r: number, tip: number, tint: number) {
    const delta = b.clone().sub(a), mid = a.clone().lerp(b, .5)
    const g = new THREE.CylinderGeometry(tip, r, delta.length() + .008, 9)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), delta.normalize()))
    add(g, tint, mid.x, mid.y, mid.z)
  }
  function stone(x: number, y: number, z: number, r: number, h: number, tint: number) {
    const rock = r < .14 ? new THREE.OctahedronGeometry() : new THREE.IcosahedronGeometry()
    add(rock.scale(r, h, .74*r).rotateY(rand()*PI), tint, x, y, z)
  }

  // Fold along a curved central vein. Palm blades have slits between the pinnae;
  // the smaller understory plants use round, unbroken leaves.
  function blade(length: number, width: number, lift: number, palm: boolean) {
    const vertices: number[] = [], count = palm ? 7 : 3
    function point(t: number, side: number) {
      const arc = sin(PI*t), w = width * Math.pow(arc, .7) * Math.abs(side)
      return [w * Math.sign(side), length * (t*lift + (palm ? 1.32 : .95)*t*(1-t)) - .52*w,
        length*t + (palm ? .64*w : 0)]
    }
    for (const side of [-1, 1]) for (let j = 0; j < count; j++) {
      const a = j / count, b = (j+1) / count
      const split = palm && j > 1 && j < count-1 && rand() < .74
      const u = point(a, 0), v = point(b, 0), l = point(a, side)
      const r = point(split ? b-.012 : b, side * (split ? .87 : 1))
      if (j > 0) vertices.push(...u, ...l, ...v)
      if (j < count-1) vertices.push(...v, ...l, ...r)
      if (split) vertices.push(...v, ...r, ...point(b, side*.44))
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  }
  function shrub(x: number, z: number, size: number) {
    const y = sandHeight(x, z) - .04
    for (let i = 0; i < 12; i++) {
      const a = i*2.4 + x, s = size * (.78 + .3*rand())
      const tint = [0x087864, 0x149969, 0x34b657, 0x94d749][Math.floor(i / 3)]
      add(blade(s*(.82 - .04*i), s*.17, .23 + i*.17, false).rotateY(a), tint, x, y, z)
    }
    if (size > .46) for (let i = 0; i < 3; i++) {
      const a = i*2.4, h = size*(.72+rand()*.28)
      add(new THREE.OctahedronGeometry().scale(.051, .145, .047).rotateX(.45).rotateY(a),
        i === 1 ? 0xffbd31 : 0xff6241, x + .14*sin(a), y+h, z + .14*cos(a))
    }
  }
  const crowns: { top: THREE.Vector3, scale: number }[] = []
  const leaves = batch()
  for (let i = 0; i < 14; i++) {
    const length = (1.68 + rand()*.65) * (i > 10 ? .67 : 1)
    const lift = -.56 + .078*i + .13*rand()
    const g = blade(length, length*(.135+rand()*.046), lift, true).rotateY(i*2.4 + rand()*.27)
    leaves.add(g, [0x007e62, 0x0b9957, 0x35b84d, 0x79d33d, 0xacdc45][Math.floor(i/3)])
  }
  seed = 741581820
  function palm(x: number, z: number, height: number, leanX: number, leanZ: number) {
    const y = sandHeight(x, z) - .07
    const trunk = (t: number) => new V(x + leanX*t*t + leanZ*.2*sin(t*PI), y + height*t, z + leanZ*t*t)
    const rings = Math.ceil(height*2.5), scale = .74 + height*.072
    // Continuous tapered bark with dark ridges, without internal end caps.
    const radiusAt = (t: number) => (.195 - .098*t + .065*Math.exp(-t*14))*scale
    function band(a: number, b: number, ra: number, rb: number, tint: number) {
      const start = trunk(a), end = trunk(b)
      const g = new THREE.CylinderGeometry(rb, ra, end.y-start.y, 7, 1, true)
      const p = g.attributes.position
      for (let k = 0; k < p.count; k++) {
        const center = p.getY(k) > 0 ? end : start
        p.setXYZ(k, center.x+p.getX(k), center.y, center.z+p.getZ(k))
      }
      add(g, tint)
    }
    for (let i = 0; i < rings; i++) {
      const t = i/rings, next = (i+1)/rings, r = radiusAt(t)
      band(t, t+.014, r-.006, r+.024, 0x925139)
      band(t+.014, next, r+.024, radiusAt(next)-.006, [0xb67045, 0xd48c4c, 0xc47e4b][i%3])
    }
    const top = trunk(1)
    crowns.push({ top, scale })
    for (let i = 0; i < 4; i++) stone(top.x+.18*cos(i*2), top.y-.17, top.z+.18*sin(i*2), .17, .21, 0x864931)
  }
  for (const [x, z, r] of dunes) {
    for (let i = 0; i < 6; i++) {
      const a = i*2.4, dx = x+.56*r*cos(a), dz = z+.56*r*sin(a)
      if (i%2) shrub(dx, dz, r*(.52+rand()*.29))
      else stone(dx, sandHeight(dx, dz), dz, r*(.21+.14*rand()), .25*r, i ? 0x79999a : 0x526e80)
    }
  }
  for (const [x,z] of dunes) {
    palm(x,z,3.2+rand()*1.2,Math.sign(x)*(.55+.64*rand()),rand()-.5)
  }
  for (const [x,z,lean] of explicitPalms) {
    palm(x,z,2.75+rand()*.71,lean*.9,.6)
    shrub(x,z,.65)
  }

  // Wrack and smooth cobbles lie on the tidal slope, not in the walking lane.
  for (const [x, z, angle] of [[-7.2, 23.4, .31], [-31.4, 3, 1.37], [19, 9, -.56]]) {
    const at = (t: number, h = 0) => {
      const u = x + cos(angle)*t, v = z + sin(angle)*t
      return new V(u, sandHeight(u, v)+.046+h, v)
    }
    branch(at(-.51), at(.24), .092, .064, 0xb77349)
    branch(at(.24), at(.55, .06), .066, .039, 0xce935d)
    branch(at(-.19), at(.04, .17).add(new V(.05, 0, .15)), .047, .025, 0xd8a473)
  }
  for (let i = 0; i < 8500; i++) {
    const x = rand()*72-36, z = rand()*60-30, d = shoreDistance(x, z)
    if (d < -.13 || d > .37 || (Math.abs(x) < 1.8 && z > 23)) continue
    const r = (.045+.19*rand()) * (d > .22 ? .52 : 1)
    stone(x, sandHeight(x, z), z, r, r*.68, [0x759397, 0xa9b8a7, 0x597689, 0xe1b67a][i%4])
    if (d > .15 && i%12 === 0) shrub(x, z, .3)
    if (i%14 === 0 && promenade(x,z) > 1.2) {
      stone(x,-.21,z,.58,.65,0x67828b)
      stone(x+.48,-.19,z+.16,.34,.4,0x9ba6a0)
    }
  }
  for (let i = 0; i < 3700; i++) {
    const x = rand()*72-36, z = rand()*60-30, d = shoreDistance(x, z)
    if (d < .51 || d > 2.4 || sandHeight(x,z,d) > 0 || promenade(x,z) < .2) continue
    if (i%7 === 0) {
      for (let j = -2; j <= 2; j++) add(new THREE.OctahedronGeometry().scale(.024, .029, .069)
        .translate(0, 0, .055).rotateY(j*.36+i), i%2 ? 0xff9771 : 0xfff5d4, x, .009, z)
    } else {
      for (let j = 0; j < 4; j++) {
        const r = .012+rand()*.033
        add(new THREE.PlaneGeometry(1.5*r, 1.2*r).rotateX(-PI/2).rotateY(i+j), j ? 0xe4b274 : 0xfff1c0, x+rand()*.18, .004, z+rand()*.14)
      }
    }
  }

  // A staggered honeycomb of sandstone setts with pale edging and exposed mortar.
  const paving = batch()
  const radius = .253
  for (let row = -42; row <= 64; row++) for (let col = -67; col <= 67; col++) {
    const x = (col + (row & 1)*.5)*radius*Math.sqrt(3), z = row*radius*1.5
    const edge = promenade(x,z)
    if (edge > -.075 || shoreDistance(x,z) < .66 || sandHeight(x,z) !== 0) continue
    const color = edge > -.42 ? 0xffe5b5 : [0xe2bb89,0xefce9e,0xdcb686,0xe8c596][Math.floor(rand()*4)]
    const tile = new THREE.CircleGeometry(radius*(.9+rand()*.065),6,PI/6)
    tile.setIndex([1,2,3, 1,3,4, 1,4,5, 1,5,6])
    paving.add(tile.rotateX(-PI/2),color,x,.008,z)
  }
  // Enamel compass rose inlaid in the arrival court.
  for (const [r,y,tint] of [[1.49,.012,0xa8713e],[1.4,.014,0xffdd93],[1.31,.016,0x156573],[1.16,.018,0xffe6b3]]) {
    paving.add(new THREE.CircleGeometry(r,48).rotateX(-PI/2),tint,0,y,20)
  }
  for (let i=0; i<8; i++) for (const side of [-1,1]) {
    const face = new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([
      0,0,0, side*.21,0,-.29, 0,0,i%2 ? -.77 : -1.25,
    ],3)).rotateY(i*PI/4)
    paving.add(face,i === 0 ? (side>0 ? 0xff7542 : 0xc43e27) : (side>0 ? 0x36b9ac : 0x154859),0,.021,20)
  }
  paving.finish().castShadow = false

  function bench(x: number,z: number,yaw: number) {
    function slat(w: number,h: number,d: number,u: number,y: number,v: number,tint: number) {
      add(new THREE.BoxGeometry(w,h,d).translate(u,y,v).rotateY(yaw),tint,x,0,z)
    }
    for (const side of [-1,1]) {
      slat(.1,.86,.1,side*.64,.43,-.22,0x275058)
      slat(.1,.41,.1,side*.64,.205,.2,0x275058)
      slat(.12,.06,.6,side*.64,.39,0,0x275058)
    }
    for (let i=0;i<3;i++) slat(1.7,.07,.16,0,.45,i*.18-.18,0xcb7842)
    for (let i=0;i<2;i++) slat(1.7,.13,.068,0,.64+i*.17,-.16,0xf1a357)
  }
  bench(-4.9,20.45,2.57)
  bench(4.9,20.45,-2.57)
  bench(-2.15,15.2,.25)
  bench(-16.8,3.8,-1.57)
  bench(23.8,6.2,PI)
  for (const side of [-1,1]) {
    const x = side*3.3, z = 22.1
    for (let j=0;j<5;j++) shrub(x+side*(j-2)*.36,z+.14*sin(j*2),.5+rand()*.24)
    branch(new V(x,0,z),new V(x,3.18,z),.072,.046,0x1a5562)
    stone(x,3.22,z,.097,.103,0xffb736)
    // Twin swallowtails, bevelled brass lanterns and banded standards.
    for (let j=0;j<3;j++) {
      const y = 3.08-j*.23, u = side*(j===1 ? .7 : 1.07)
      const g = new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([
        0,y,0, u,y-.08,.1, side*.64,y-.29,.12,
        0,y,0, side*.64,y-.29,.12, 0,y-.23,0,
      ],3))
      add(g,j===1 ? 0xffefcb : (side<0 ? 0xed543e : 0x00b1aa),x,0,z)
    }
    for (const h of [.45,1.95,2.26]) add(new THREE.CylinderGeometry(.094,.094,.08,8),0xfabb58,x,h,z)
    add(new THREE.CylinderGeometry(.13,.105,.24,8),0xffefaa,x,2.1,z)
    add(new THREE.ConeGeometry(.18,.16,8),0x205465,x,2.34,z)
  }
  const { halfWidth, back, front } = dock
  const span = (front - back) / 2
  for (const side of [-1, 1]) {
    const x = halfWidth * side
    add(new THREE.BoxGeometry(.16, .17, span*2), 0x854832, x*.7, -.17, back+span)
    for (let i = 0; i < 3; i++) {
      const z = back + i*span
      add(new THREE.CylinderGeometry(.107, .14, 1.28, 10), 0x97563a, x, -.095, z)
      add(new THREE.CylinderGeometry(.092, .092, .018, 10), 0xf2bb75, x, .55, z)
      for (let j = 0; j < 3; j++) add(new THREE.TorusGeometry(.115, .022, 4, 9).rotateX(PI/2), 0xffdb94, x, .34+j*.04, z)
      if (i === 2) break
      const rope = new THREE.QuadraticBezierCurve3(new V(x, .38, z), new V(x, -.03, z+span/2), new V(x, .38, z+span))
      add(new THREE.TubeGeometry(rope, 9, .031, 5, false), 0xffe2a2)
    }
  }
  // Fan the boardwalk out into a wider landing where it meets the plaza.
  for (let i = -5; i < 20; i++) {
    const pitch = span/10, z = back + (i+.5)*pitch
    const w = i < 0 ? 2.35 : halfWidth
    add(new THREE.BoxGeometry(w*2+rand()*.04, .1, pitch-.012), [0xd9894f, 0xe6a45d, 0xd59356][(i+6)%3], 0, -.032, z)
    for (const x of [.84*w, -.84*w]) add(new THREE.CircleGeometry(.025, 7).rotateX(-PI/2), 0x684539, x, .0245, z)
    for (let j = 0; j < 4; j++) add(new THREE.PlaneGeometry(.18+rand()*.54, .006+rand()*.009).rotateX(-PI/2),
      j%2 ? 0xc37d4c : 0xeeb573, (rand()-.5)*w*1.4, .019, z+.17*rand()-.085)
  }
  props.finish()
  const template = leaves.finish()
  root.remove(template)
  const canopy = new THREE.InstancedMesh(template.geometry,material,crowns.length)
  canopy.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  canopy.castShadow = canopy.receiveShadow = true
  root.add(canopy)
  const pose = new THREE.Object3D()
  function update(timeSeconds: number) {
    crowns.forEach(({top,scale}, i) => {
      pose.position.copy(top)
      pose.scale.setScalar(scale)
      pose.rotation.set(.023*cos(timeSeconds*1.23+i),i*2.4,.043*sin(timeSeconds*1.6+i*1.2))
      pose.updateMatrix()
      canopy.setMatrixAt(i,pose.matrix)
    })
    canopy.instanceMatrix.needsUpdate = true
  }
  update(0)
  return { root, update }
}
