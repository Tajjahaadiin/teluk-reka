import * as THREE from 'three'
import { shoreDistance } from './terrain'

const level = -0.22
const navy = 0x173859, coral = 0xff604f, cream = 0xfff4cf, gold = 0xffbc39

// Bake the little painted parts into one triangle stream per moving assembly.
function batch() {
  const positions: number[] = [], colors: number[] = []
  function add(shape: THREE.BufferGeometry, tint: number, x = 0, y = 0, z = 0) {
    const p = shape.getAttribute('position'), index = shape.index
    const color = new THREE.Color(tint)
    for (let i = 0; i < (index?.count ?? p.count); i++) {
      const j = index ? index.getX(i) : i
      positions.push(p.getX(j) + x, p.getY(j) + y, p.getZ(j) + z)
      colors.push(color.r, color.g, color.b)
    }
    shape.dispose()
  }
  function mesh(distant = false) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    if (distant) {
      // Keep distant silhouettes low contrast even when the sun is behind them.
      const n = g.getAttribute('normal'), c = g.getAttribute('color')
      for (let i = 0; i < n.count; i++) {
        const light = 0.9 + 0.085*n.getY(i) - 0.05*n.getX(i)
        c.setXYZ(i, c.getX(i)*light, c.getY(i)*light, c.getZ(i)*light)
      }
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))
    }
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.82 }))
  }
  return { add, mesh }
}

function sailboat() {
  const { add, mesh } = batch()
  function hull(top: number, bottom: number, height: number, y: number, color: number) {
    add(new THREE.CylinderGeometry(top, bottom, height, 12).scale(1, 1, 0.41), color, 0, y)
  }
  hull(0.92, 0.67, 0.28, 0.04, navy)
  hull(0.96, 0.92, 0.055, 0.2075, gold)
  hull(1, 0.96, 0.09, 0.28, coral)
  hull(0.94, 0.94, 0.025, 0.335, cream)
  for (const x of [-0.52, -0.28, 0, 0.28, 0.52]) {
    add(new THREE.SphereGeometry(0.038, 8, 5), cream, x, 0.105, 0.35 - x * x * 0.24)
  }
  add(new THREE.CylinderGeometry(0.018, 0.032, 1.73, 8), navy, 0, 1.2)
  add(new THREE.SphereGeometry(0.05, 8, 6), gold, 0, 2.08)
  // Curved cloth panels with horizontal bands that narrow toward the masthead.
  function sail(width: number, base: number, height: number, bands: number[]) {
    function point(i: number, j: number) {
      const u = i / 8, v = j / bands.length
      return [Math.sign(width) * 0.045 + width * u * (1 - v), base + height * v + 0.075 * u * (1 - v),
        0.18 * Math.sin(Math.PI * u) * (1 - v) - 0.08 * u * (1 - v)]
    }
    bands.forEach((color, j) => {
      const vertices: number[] = []
      for (let i = 0; i < 8; i++) {
        const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1)
        vertices.push(...a, ...b, ...c)
        if (j + 1 < bands.length) vertices.push(...a, ...c, ...d)
      }
      add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)), color)
    })
  }
  sail(-0.88, 0.46, 1.39, [coral, cream, cream, gold, cream, cream, coral])
  sail(0.73, 0.48, 1.14, [0x0bada9, cream, cream, cream, cream])
  add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([
    0, 2.03, 0, -0.44, 1.99, 0.06, 0, 1.85, 0,
  ], 3)), coral)
  return mesh()
}

function horizon(root: THREE.Group) {
  const land = batch(), clouds = [batch(), batch()]
  const tau = Math.PI*2
  let seed = 217
  const rand = () => (seed = seed*16807 % 2147483647) / 2147483647
  // Stagger blue karst ridges behind smaller palm cays, leaving open sea between groups.
  for (let i = 0; i < 17; i++) {
    const far = i%2 === 0, angle = i*tau/17 + rand()*0.2
    const radius = far ? 74 + rand()*12 : 46 + rand()*10
    const scale = far ? 1.9 + rand() : 0.7 + rand()*0.56
    const x = Math.sin(angle)*radius, z = Math.cos(angle)*radius
    const sideX = Math.cos(angle)*scale, sideZ = -Math.sin(angle)*scale
    land.add(new THREE.DodecahedronGeometry(scale, 1).scale(4, 0.55, 2.2).rotateY(angle),
      far ? 0x94c6cf : 0xffdaa2, x, level, z)
    for (let j = -2; j <= 2; j++) {
      const h = (0.85 + rand()*2.6)*(1 - Math.abs(j)*0.28)
      const shape = new THREE.DodecahedronGeometry(scale).scale(1.35, h, 1.2).rotateZ(rand()*0.6-0.3).rotateY(angle)
      land.add(shape, far ? 0x88bbc9 : 0x549a98, x+j*sideX, level, z+j*sideZ)
      if (!far) land.add(new THREE.IcosahedronGeometry(scale, 1).scale(1.22, 0.55, 1.12),
        j%2 ? 0x64b486 : 0x78c68d, x+j*sideX, level+h*scale*0.74, z+j*sideZ)
    }
    if (far) continue
    for (const offset of [-3, 2.7, 3.3]) {
      const px = x + offset*sideX, pz = z + offset*sideZ, h = scale*(1.38+rand())
      const lean = Math.sign(offset)*0.21
      land.add(new THREE.CylinderGeometry(0.045, 0.09, h, 5).rotateZ(-lean).rotateY(angle),
        0x597874, px, level+h*0.5, pz)
      for (let k = 0; k < 7; k++) {
        land.add(new THREE.OctahedronGeometry(scale).scale(0.53, 0.095, 0.19).translate(0.43*scale, 0, 0)
          .rotateZ(rand()*0.9-0.55).rotateY(k*tau/7), k%2 ? 0x388b79 : 0x57a978,
          px+lean*h*0.5*Math.cos(angle), level+h*0.98, pz-lean*h*0.5*Math.sin(angle))
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    const angle = (i+rand()*0.65)*tau/16, radius = 51+rand()*17
    const height = 8+rand()*11, size = 1+rand()*1.1
    for (let j = -3; j <= 3; j++) {
      const a = angle + j*size*0.045, puff = size*(1.3+rand())*(1-Math.abs(j)*0.18)
      clouds[i%2].add(new THREE.IcosahedronGeometry(1, 1).scale(puff*1.6, puff, puff),
        0xfffdf4, radius*Math.sin(a), height+puff*0.67, radius*Math.cos(a))
    }
  }
  const banks = clouds.map(b => b.mesh(true))
  root.add(land.mesh(true), ...banks)

  // Two triangles per wing, all flocks in one draw.
  const wings = new THREE.BufferAttribute(new Float32Array(12*12*3), 3).setUsage(THREE.DynamicDrawUsage)
  const gulls = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', wings),
    new THREE.MeshBasicMaterial({ color: 0x375e76, side: THREE.DoubleSide }))
  gulls.frustumCulled = false
  root.add(gulls)
  return (t: number) => {
    banks[0].rotation.y = t*0.004
    banks[1].rotation.y = t*0.007
    let v = 0
    for (let i = 0; i < 12; i++) {
      const a = Math.floor(i/3)*1.57 + (i%3)*0.085 + t*0.097
      const s = Math.sin(a), c = Math.cos(a), r = (i < 6 ? 6 : 34) + (i%3)*1.1 + Math.sin(i*13+t*0.33)
      const y = (i < 6 ? 3.1 : 7.8) + Math.sin(i*4+t*0.59)*0.58 + (i%3)*0.4
      const flap = 0.15*Math.sin(t*5+i)*Math.max(0, Math.sin(t*1.2+i))
      for (let side = -1; side <= 1; side += 2) {
        const mid = r + side*0.19, tip = r + side*0.42
        wings.setXYZ(v++, r*s+c*0.09, y, r*c-s*0.09)
        wings.setXYZ(v++, mid*s, y+0.11+flap*0.4, mid*c)
        wings.setXYZ(v++, r*s-c*0.12, y, r*c+s*0.12)
        wings.setXYZ(v++, mid*s, y+0.11+flap*0.4, mid*c)
        wings.setXYZ(v++, tip*s-c*0.16, y+flap, tip*c+s*0.16)
        wings.setXYZ(v++, r*s-c*0.12, y, r*c+s*0.12)
      }
    }
    wings.needsUpdate = true
  }
}

const fragmentShader = `
  varying vec2 seaPoint;
  uniform float t;
  uniform sampler2D coast;
  uniform vec3 reefs[6];
  uniform vec4 school[5];
  uniform vec3 anchors[4];

  float stroke(float d, float w) {
    return 1.0 - smoothstep(w * 0.45, w, abs(d));
  }
  // A drifting field of tapered brush strokes with staggered glints.
  float glints(vec2 p) {
    vec2 cell = floor(p);
    float seed = fract(sin(dot(cell,vec2(41.7,83.1))) * 4375.3);
    vec2 q = fract(p) - 0.5;
    q.y += 0.24 * sin(seed * 29.0 + t * 0.8) + q.x*q.x * 0.65;
    q.x += 0.12 * cos(seed * 35.0 + t);
    float shine = smoothstep(0.1,1.0,sin(t * 1.55 + seed * 48.0));
    return shine * stroke(length(q * vec2(3.4,13.0)), 0.55 + 0.45 * seed);
  }
  vec3 fish(vec3 water, vec4 pose, float id) {
    vec2 q = seaPoint - pose.xy;
    q = vec2(dot(q,pose.zw), dot(q,vec2(-pose.w,pose.z))) / (0.15 + id * 0.012);
    q.y += min(q.x,0.0) * 0.16 * sin(t * 7.0 + id);
    float body = length(q * vec2(1.0,2.25));
    float tail = max(abs(q.y) + 0.68 * (q.x + 0.66), -q.x - 1.43);
    vec3 paint = mix(vec3(1.0,0.22,0.12),vec3(1.0,0.68,0.08),mod(id,2.0));
    paint = mix(paint,vec3(1.0,0.96,0.75),stroke(q.x + 0.28,0.18));
    paint = mix(paint,vec3(0.01,0.09,0.15),stroke(length(q-vec2(0.54,0.14)),0.13));
    return mix(water, paint, 0.82 * (1.0-smoothstep(-0.04,0.06,min(body-1.0,tail))));
  }
  void main() {
    vec2 p = seaPoint;
    float inner = length(p - vec2(-26.0,1.0))/3.0;
    float shelf = texture2D(coast,p/96.0+0.5).r*15.0-1.0;
    float range = length(cameraPosition.xz-p);
    float detail = 1.0 - smoothstep(0.08,0.38,length(fwidth(p)));
    float swell = sin(p.x*2.2 + sin(p.y*3.0+t) + t*0.7) + sin(p.y*4.2 - t + p.x);
    float lace = 0.06*swell + 0.024*sin(14.0*p.x + 12.0*p.y + t*1.8);
    float depth = shelf + smoothstep(0.0,3.0,shelf)*(swell*0.17 + 0.53*sin(p.x*0.61 + sin(p.y)));
    vec3 water = mix(vec3(0.51,0.93,0.76),vec3(0.045,0.69,0.65),smoothstep(0.0,2.8,depth));
    water = mix(water,vec3(0.006,0.36,0.52),smoothstep(2.3,8.5,depth));
    water = mix(water,vec3(0.012,0.20,0.39),smoothstep(7.0,14.0,depth));
    // Clusters of submerged plate corals, with lighter rims facing the surface.
    if (shelf < 6.0 && shelf > 0.5) {
      vec2 q = p*2.3 + vec2(lace,0.07*swell);
      float patchiness = sin(p.x*1.36+sin(p.y))+cos(p.y*2.1-p.x);
      float plate = length(fract(q)-0.5) + 0.09*sin(dot(floor(q),vec2(21.3,53.4)));
      float cover = smoothstep(1.1,1.8,patchiness)*smoothstep(0.5,1.6,shelf)*(1.0-smoothstep(4.0,6.0,shelf));
      vec3 coral = mix(vec3(0.02,0.31,0.36), vec3(0.56,0.68,0.43), smoothstep(0.26,0.41,plate));
      water = mix(water,coral,cover*0.59*(1.0-smoothstep(0.37,0.45,plate)));
    }
    if (inner < 1.45) {
      water = mix(water,vec3(0.0,0.43,0.5),1.0-smoothstep(0.22,1.35,inner+lace));
      for(int i=0;i<5;i++) water = fish(water,school[i],float(i));
    }
    float foam = 0.84*stroke(shelf-0.075+0.47*lace,0.13);
    foam += stroke(shelf-0.39+lace,0.064)*(0.23+0.11*swell);
    if (shelf > 1.0 && length(p) < 45.0) {
      float reef = 10.0;
      for(int i=0;i<6;i++) reef = min(reef, length((p-reefs[i].xy)*vec2(0.9,1.25))-reefs[i].z);
      water = mix(water,vec3(0.08,0.76,0.69),0.64*(1.0-smoothstep(0.0,2.3,reef+lace)));
      foam += (1.0-smoothstep(-0.16,0.18,reef+lace))*0.73;
      foam += stroke(reef+lace-0.26,0.07)*(0.34+0.16*swell);
      for(int i=0;i<4;i++) {
        vec2 b = p-anchors[i].xy;
        vec2 axis = vec2(cos(anchors[i].z),-sin(anchors[i].z));
        float hull = length(vec2(dot(b,axis),dot(b,vec2(-axis.y,axis.x))*2.25));
        water *= 0.48 + 0.52*smoothstep(0.66,1.5,hull);
        foam += stroke(hull-0.94-lace,0.1)*0.64;
      }
    }
    water *= 1.0 + 0.052*swell*(0.22+detail);
    vec2 uv = vec2(p.x*0.75+t*0.048, p.y*2.4+0.07*swell);
    float light = glints(uv)*0.68 + glints(uv.yx*vec2(0.42,3.2)+vec2(-t*0.13,5.7))*0.37;
    water = mix(water,vec3(0.94,1.0,0.97),clamp(foam+light*detail,0.0,1.0));
    water = mix(water,vec3(0.27,0.7,0.84),smoothstep(22.0,68.0,range));
    gl_FragColor = vec4(mix(water,vec3(0.64,0.88,0.93),smoothstep(55.0,112.0,range)),1.0);
    #include <colorspace_fragment>
  }
`

// Sample the actual irregular coastline once, including the landlocked lagoon.
function coastMap() {
  const size = 512, pixels = new Uint8Array(size*size)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const d = shoreDistance((i+.5)*96/size-48, (j+.5)*96/size-48)
    pixels[j*size+i] = Math.round(THREE.MathUtils.clamp(1-d, 0, 15)*17)
  }
  const map = new THREE.DataTexture(pixels, size, size, THREE.RedFormat)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export function createSea() {
  const root = new THREE.Group()
  const reefs = [[-34, -11, 1.3], [35, 9, 0.95], [15, -24, 1.4],
    [-15, 23, 1.1], [28, -16, 1.45], [11, 27, 0.85]].map(v => new THREE.Vector3(...v))
  const rocks = batch()
  for (const { x, y: z, z: r } of reefs) {
    for (const [dx, dz, size, height, tint] of [
      [-0.22, 0, 0.83, 1.03, 0x517891], [0.54, 0.1, 0.55, 0.62, 0x7496a1],
      [-0.77, 0.31, 0.41, 0.33, 0x99b5b3], [0.17, 0.6, 0.25, 0.22, 0x42617b],
    ]) {
      rocks.add(new THREE.DodecahedronGeometry(r).scale(size, height, size*0.82).rotateZ(dx*0.42).rotateY(z),
        tint, x + dx*r, level, z + dz*r)
    }
  }
  const boats = [[-19, -22, 0.52], [37, -3, 1.24], [4, 28, -1.17], [-24, 17, -1.1]]
    .map(([x, z, yaw]) => ({ x, z, yaw, anchor: new THREE.Vector3(), mesh: sailboat() }))
  const school = Array.from({ length: 5 }, () => new THREE.Vector4())
  const clock = { value: 0 }
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { t: clock, coast: { value: coastMap() }, anchors: { value: boats.map(b => b.anchor) },
      reefs: { value: reefs }, school: { value: school } },
    vertexShader: `varying vec2 seaPoint;
      void main() {
        seaPoint = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }`,
    fragmentShader,
  }))
  surface.position.y = level
  root.add(surface, rocks.mesh(), ...boats.map(b => b.mesh))

  const drift = horizon(root)
  function update(timeSeconds: number) {
    const t = clock.value = timeSeconds
    drift(t)
    boats.forEach(({ x, z, yaw, anchor, mesh }, i) => {
      const phase = t + i*3.52
      anchor.set(x + 0.4*Math.sin(phase*0.32), z + 0.25*Math.cos(phase*0.45), yaw + 0.08*Math.cos(phase*0.52))
      mesh.position.set(anchor.x, level + 0.035*Math.sin(phase*1.9), anchor.y)
      mesh.rotation.set(0.055*Math.sin(phase*1.6), anchor.z, 0.045*Math.cos(phase*1.9))
    })
    school.forEach((pose, i) => {
      const a = t * (0.38 + i*0.014) + i*1.23
      const rx = 2.05 - 0.32*(i%3), rz = 1.35 + 0.48*(i%2)
      const dx = -rx*Math.sin(a), dz = rz*Math.cos(a), speed = Math.hypot(dx,dz)
      pose.set(-26 + rx*Math.cos(a), 1 + rz*Math.sin(a), dx/speed, dz/speed)
    })
  }
  update(0)
  return { root, update }
}
