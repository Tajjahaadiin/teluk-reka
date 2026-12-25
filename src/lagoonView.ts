import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sites } from './lagoonQuest.ts'

const WATER_LEVEL = -0.22
const LAGOON_CENTER: readonly [number, number] = [-26, 1]
const OFFSET = 1.7

const navy = 0x153653, coral = 0xff5142, cream = 0xfff1cc, gold = 0xffbf26
const rockDark = 0x517891, rockLight = 0x7a9daa, teal = 0x0bada9
const pi = Math.PI
type XYZ = [number, number, number]

function kit() {
  const parts: THREE.BufferGeometry[] = []
  function add(shape: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape
    const rgb = new THREE.Color(color)
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.deleteAttribute('uv')
    parts.push(g.translate(x, y, z))
  }
  function box(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    add(new THREE.BoxGeometry(w, h, d), c, x, y, z)
  }
  function drum(c: number, x: number, y: number, z: number, r: number, h: number, top = r, seg = 18) {
    add(new THREE.CylinderGeometry(top, r, h, seg), c, x, y, z)
  }
  function ring(c: number, x: number, y: number, z: number, r: number, tube: number) {
    add(new THREE.TorusGeometry(r, tube, 7, 24).rotateX(pi / 2), c, x, y, z)
  }
  function ball(c: number, x: number, y: number, z: number, r: number) {
    add(new THREE.SphereGeometry(r, 14, 9), c, x, y, z)
  }
  function rod(c: number, a: XYZ, b: XYZ, r: number) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b)
    const mid = start.clone().lerp(end, 0.5)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize())
    add(new THREE.CylinderGeometry(r, r, 2 * mid.distanceTo(start), 8).applyQuaternion(q), c, mid.x, mid.y, mid.z)
  }
  function bake() {
    const merged = mergeGeometries(parts)
    if (!merged) throw new Error('Pelampung gagal digabung.')
    return new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }))
  }
  return { add, box, drum, ring, ball, rod, bake }
}

type Buoy = {
  group: THREE.Group
  light: THREE.MeshBasicMaterial
  lightMesh: THREE.Mesh
  phase: number
  bob: number
  tilt: number
  speed: number
  top: number
}

function createBuoy(site: 'utara' | 'selatan'): Buoy {
  const rough = site === 'utara'
  const k = kit()
  if (rough) {
    // Rocky reef break at the rough north lookout.
    k.add(new THREE.DodecahedronGeometry(0.52).scale(1.1, 0.6, 0.95), rockDark, -0.12, 0.04, 0.06)
    k.add(new THREE.DodecahedronGeometry(0.34).scale(1.05, 0.72, 0.9), rockLight, 0.34, 0.1, -0.2)
    k.add(new THREE.DodecahedronGeometry(0.24).scale(1.1, 0.7, 1), rockDark, -0.36, 0.16, -0.22)
  }
  const hull = rough ? 0.4 : 0.32
  const floatH = rough ? 0.4 : 0.22
  const floatY = rough ? 0.12 : 0.04
  k.drum(navy, 0, floatY - floatH * 0.42, 0, hull * 0.86, floatH * 0.36, hull * 0.98)
  k.drum(coral, 0, floatY, 0, hull, floatH * 0.62, hull)
  k.ring(gold, 0, floatY + floatH * 0.5, 0, hull * 0.98, 0.04)
  k.drum(cream, 0, floatY + floatH * 0.56, 0, hull * 0.86, 0.08, hull * 0.9)
  const top = floatY + floatH * 0.6
  if (rough) {
    // Tall rough-water marker: long mast, life ring, twin reflector vanes.
    k.drum(navy, 0, top + 0.62, 0, 0.055, 1.24, 0.04, 10)
    k.ring(coral, 0, top + 0.34, 0, 0.24, 0.065)
    k.ring(cream, 0, top + 0.34, 0, 0.24, 0.032)
    k.box(gold, 0, top + 1.12, 0, 0.5, 0.06, 0.06)
    k.box(cream, -0.22, top + 1.03, 0, 0.1, 0.18, 0.05)
    k.box(cream, 0.22, top + 1.03, 0, 0.1, 0.18, 0.05)
    k.drum(gold, 0, top + 1.24, 0, 0.17, 0.09, 0.12)
    k.ball(teal, 0, top + 0.76, 0, 0.08)
  } else {
    // Low, calm-water buoy.
    k.drum(navy, 0, top + 0.3, 0, 0.045, 0.6, 0.035, 10)
    k.ring(gold, 0, top + 0.17, 0, 0.18, 0.05)
    k.ring(cream, 0, top + 0.17, 0, 0.18, 0.024)
    k.drum(gold, 0, top + 0.58, 0, 0.14, 0.07, 0.1)
  }
  const body = k.bake()
  body.castShadow = true
  const group = new THREE.Group()
  group.add(body)
  const lightY = rough ? top + 1.36 : top + 0.66
  const light = new THREE.MeshBasicMaterial({ color: 0xffb23a, toneMapped: false })
  const lightMesh = new THREE.Mesh(new THREE.SphereGeometry(rough ? 0.13 : 0.1, 14, 10), light)
  lightMesh.position.y = lightY
  group.add(lightMesh)
  return {
    group,
    light,
    lightMesh,
    phase: rough ? 0.4 : 2.1,
    bob: rough ? 0.085 : 0.026,
    tilt: rough ? 0.12 : 0.035,
    speed: rough ? 1.65 : 1.05,
    top: lightY,
  }
}

function createRipples(centers: readonly [number, number][]) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSolved: { value: 0 },
      uCenters: { value: centers.map(([x, z]) => new THREE.Vector2(x, z)) },
    },
    vertexShader: `
      varying vec2 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSolved;
      uniform vec2 uCenters[2];
      varying vec2 vWorld;
      float band(float d, float spacing, float speed, float offset) {
        float r = fract(d / spacing - uTime * speed + offset);
        float line = smoothstep(0.09, 0.0, abs(r - 0.5));
        return line;
      }
      void main() {
        float alpha = 0.0;
        for (int i = 0; i < 2; i++) {
          float d = distance(vWorld, uCenters[i]);
          float rough = i == 0 ? 1.0 : 0.5;
          float reach = smoothstep(3.4, 0.35, d) * smoothstep(0.05, 0.5, d);
          float rings = band(d, 0.62, i == 0 ? 0.34 : 0.2, 0.1);
          float halo = smoothstep(0.95, 0.4, d) * 0.22;
          float calm = mix(1.0, 0.32, uSolved);
          alpha += (rings * 0.72 + halo) * reach * rough * calm;
        }
        alpha = clamp(alpha, 0.0, 0.85);
        if (alpha < 0.005) discard;
        vec3 tint = mix(vec3(0.88, 0.98, 1.0), vec3(0.66, 1.0, 0.82), uSolved);
        gl_FragColor = vec4(tint, alpha);
      }
    `,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(13, 15).rotateX(-pi / 2), material)
  mesh.position.set(LAGOON_CENTER[0], WATER_LEVEL + 0.02, LAGOON_CENTER[1])
  mesh.renderOrder = 1
  return { mesh, material }
}

function buoySpot(site: 'utara' | 'selatan'): [number, number] {
  const [sx, sz] = sites[site]
  const dx = LAGOON_CENTER[0] - sx, dz = LAGOON_CENTER[1] - sz
  const len = Math.hypot(dx, dz) || 1
  return [sx + (dx / len) * OFFSET, sz + (dz / len) * OFFSET]
}

export function createLagoonView() {
  const root = new THREE.Group()
  const northSpot = buoySpot('utara')
  const southSpot = buoySpot('selatan')
  const north = createBuoy('utara')
  const south = createBuoy('selatan')
  north.group.position.set(northSpot[0], WATER_LEVEL, northSpot[1])
  south.group.position.set(southSpot[0], WATER_LEVEL, southSpot[1])
  const ripples = createRipples([northSpot, southSpot])
  root.add(north.group, south.group, ripples.mesh)

  const warm = new THREE.Color(0xffb23a)
  const green = new THREE.Color(0x55ff9e)
  let lastTime = 0
  let settle = 0

  function pose(buoy: Buoy, time: number, calm: number) {
    const amp = 1 - calm
    const t = time * buoy.speed + buoy.phase
    buoy.group.position.y = WATER_LEVEL + buoy.bob * amp * Math.sin(t)
    buoy.group.rotation.z = buoy.tilt * amp * Math.sin(t * 0.82 + 0.6)
    buoy.group.rotation.x = buoy.tilt * 0.62 * amp * Math.cos(t * 1.07)
  }

  function light(buoy: Buoy, calm: number, glow: number) {
    buoy.light.color.copy(warm).lerp(green, calm)
    if (calm < 1) buoy.light.color.multiplyScalar(glow)
    buoy.lightMesh.scale.setScalar(1 + 0.1 * (1 - calm) * Math.sin(lastTime * 2.2 + buoy.phase))
  }

  function update(time: number, solved: boolean) {
    const dt = Math.min(0.1, Math.max(0, time - lastTime))
    lastTime = time
    const target = solved ? 1 : 0
    if (dt > 0) settle += (target - settle) * (1 - Math.exp(-4 * dt))
    else settle = target

    pose(north, time, settle)
    pose(south, time, settle)

    const glow = 0.82 + 0.18 * Math.sin(time * 2.2) * (1 - settle)
    light(north, settle, glow)
    light(south, settle, glow)

    ripples.material.uniforms.uTime.value = time
    ripples.material.uniforms.uSolved.value = settle
  }

  update(0, false)
  return { root, update }
}
