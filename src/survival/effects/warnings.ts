import * as THREE from 'three'
import type { DetailTextures } from '../stage/bake.ts'
import type { TelegraphShape } from '../types.ts'

const SHAPES: Record<TelegraphShape, number> = {
  circle: 0,
  donut_ring: 1,
  line_lane: 2,
  cross_x: 3,
  cone_sector: 4,
  hex_zone: 5,
}

const CAPACITY = 20

const VERTEX = /* glsl */ `
attribute vec4 aSpot; // x, y, z, turn
attribute vec4 aSize; // half width, length or radius, shape, seed
attribute vec4 aTint; // colour, strength
attribute vec2 aStep; // share of the wind-up, seconds
varying vec2 vQ;
varying vec4 vSize;
varying vec4 vTint;
varying vec2 vStep;
void main() {
  if (aTint.w <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 q = position.xz;
  // Lanes start at their origin and run forward; everything else is centred.
  vec2 local = aSize.z == 2. ? vec2(q.x * aSize.x, (q.y * .5 + .5) * aSize.y) : q * aSize.y;
  float c = cos(aSpot.w), s = sin(aSpot.w);
  vec3 at = vec3(aSpot.x + local.x * c + local.y * s, aSpot.y, aSpot.z - local.x * s + local.y * c);
  vQ = local;
  vSize = aSize;
  vTint = aTint;
  vStep = aStep;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`

const FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec4 vSize;
varying vec4 vTint;
varying vec2 vStep;
uniform sampler2D uNoise, uWaves;

void main() {
  float shape = vSize.z, radius = vSize.y, step_ = vStep.x, time = vStep.y;
  float r = length(vQ);
  float inside; // metres to the nearest edge
  float front; // 0 where the danger starts, 1 where it arrives last
  if (shape == 0.) { inside = radius - r; front = r / radius; }
  else if (shape == 1.) { inside = min(radius - r, r - radius * .54); front = (r / radius - .54) / .46; }
  else if (shape == 2.) { inside = min(vSize.x - abs(vQ.x), min(vQ.y, radius - vQ.y)); front = vQ.y / radius; }
  else if (shape == 3.) {
    vec2 d = vec2(vQ.x + vQ.y, vQ.x - vQ.y) * .7071;
    float arm = radius * .14;
    float a = min(arm - abs(d.x), radius - abs(d.y)), b = min(arm - abs(d.y), radius - abs(d.x));
    inside = max(a, b);
    front = max(abs(d.x), abs(d.y)) / radius;
  } else if (shape == 4.) {
    float angle = abs(atan(vQ.x, vQ.y));
    inside = min(radius - r, r * sin(clamp(1.0996 - angle, -1.5, 1.5)));
    if (angle > 1.0996) inside = -1.;
    front = r / radius;
  } else {
    vec2 q = abs(vQ);
    inside = radius * .866 - max(q.x * .866 + q.y * .5, q.y);
    front = 1. - inside / (radius * .866);
  }
  float px = fwidth(r) + .004;
  if (inside < -.12) discard;
  float body = smoothstep(-px, px, inside);

  vec4 n = texture2D(uNoise, vQ * .085 + vSize.w + vec2(0., time * .03));
  float net = texture2D(uWaves, vQ * .11 + vSize.w).w;
  float now = smoothstep(.78, .86, step_);
  float beat = now * (.55 + .45 * sin(time * 40.));

  vec3 tint = vTint.rgb;
  vec3 gold = vec3(1.5, 1.08, .5);
  vec3 hot = mix(tint, vec3(1.), .35);

  // Rim: a burning line, with a softer glow falling inwards.
  float line = exp(-pow(inside * 15. + (n.a - .5) * 1.1, 2.));
  float falloff = exp(-max(inside, 0.) * 2.3) * body;
  // The blow gathers: heat spreads until it fills the shape.
  float reach = step_ * 1.04;
  float filled = smoothstep(reach + .015, reach - .1, front) * body;
  float wave = exp(-pow((front - reach) * radius * 2.6, 2.)) * body;
  float cracks = smoothstep(.5, .86, net) * body;

  vec3 light = hot * line * 1.9 + tint * falloff * .42;
  light += tint * (filled * (.16 + .34 * n.r) + cracks * filled * 1.1 + wave * .95);
  light = mix(light, gold * (line * 2.1 + falloff * .8 + filled * .3), beat * .85);
  float dark = body * (.3 + .28 * filled) * (1. - .4 * now);
  float show = vTint.w;
  gl_FragColor = vec4(light * show, dark * show);
}`

export interface WarningOptions {
  shape: TelegraphShape
  x: number
  y: number
  z: number
  turn: number
  /** Radius, or the length of a lane. */
  size: number
  /** Full width of a lane. */
  width?: number
  color: number
  duration: number
}

interface Slot extends WarningOptions {
  age: number
  seed: number
}

export interface Warnings {
  mesh: THREE.Mesh
  add(options: WarningOptions): void
  /** A warning that follows its owner; call it every frame while it shows. */
  hold(options: Omit<WarningOptions, 'duration'>, share: number): void
  update(dt: number): void
  clear(): void
}

/** Every danger zone on the floor, drawn in one go. */
export function createWarnings(textures: DetailTextures): Warnings {
  const quad = new THREE.PlaneGeometry(2.06, 2.06)
  quad.rotateX(-Math.PI / 2)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = quad.index
  geometry.setAttribute('position', quad.getAttribute('position'))
  const buffer = (name: string, size: number) => {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * size), size)
    attribute.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, attribute)
    return attribute
  }
  const spot = buffer('aSpot', 4)
  const size = buffer('aSize', 4)
  const tint = buffer('aTint', 4)
  const step = buffer('aStep', 2)
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { uNoise: { value: textures.noise }, uWaves: { value: textures.waves } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    }),
  )
  mesh.name = 'Warnings'
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  mesh.matrixAutoUpdate = false
  mesh.visible = false

  const slots: Slot[] = []
  const color = new THREE.Color()
  let held: { options: Omit<WarningOptions, 'duration'>; share: number } | null = null
  let now = 0

  function write(i: number, o: Omit<WarningOptions, 'duration'>, share: number, seed: number, strength: number) {
    color.setHex(o.color)
    spot.setXYZW(i, o.x, o.y, o.z, o.turn)
    size.setXYZW(i, (o.width ?? 0) / 2, o.size, SHAPES[o.shape], seed)
    tint.setXYZW(i, color.r, color.g, color.b, strength)
    step.setXY(i, share, now)
  }

  return {
    mesh,
    add(options) {
      if (slots.length >= CAPACITY - 1) slots.shift()
      slots.push({ ...options, age: 0, seed: Math.random() * 9 })
    },
    hold(options, share) {
      held = { options, share }
    },
    update(dt) {
      now += dt
      let count = 0
      if (held) {
        write(count, held.options, held.share, 0.37, Math.min(1, held.share * 7))
        count += 1
        held = null
      }
      for (let i = slots.length - 1; i >= 0; i--) {
        const slot = slots[i]
        slot.age += dt
        const t = slot.age / slot.duration
        if (t >= 1) {
          slots.splice(i, 1)
          continue
        }
        write(count, slot, t, slot.seed, Math.min(1, t * 8) * Math.min(1, (1 - t) * 9))
        count += 1
      }
      mesh.visible = count > 0
      geometry.instanceCount = count
      if (count === 0) return
      for (const attribute of [spot, size, tint, step]) attribute.needsUpdate = true
    },
    clear() {
      slots.length = 0
      held = null
      mesh.visible = false
    },
  }
}
