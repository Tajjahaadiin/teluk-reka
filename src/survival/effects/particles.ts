import * as THREE from 'three'

/** What a particle looks like and how it moves. */
export const SPARK = 0
export const GLOW = 1
export const DUST = 2
export const CHIP = 3
export const PETAL = 4
export const DROP = 5
export const STAR = 6
export const RING = 7
export const WISP = 8

export type ParticleKind = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

type Range = number | readonly [number, number]

export interface Burst {
  kind: ParticleKind
  count: number
  x: number
  y: number
  z: number
  /** Random offset around the start, in metres. */
  spread?: number
  /** Flattens the random offset to a disc on the ground. */
  flat?: boolean
  /** Main direction; 0,0,0 flies everywhere. */
  dirX?: number
  dirY?: number
  dirZ?: number
  /** 0 follows the direction exactly, 1 is a half sphere, 2 a full one. */
  cone?: number
  speed: Range
  /** Extra speed straight up. */
  lift?: Range
  life: Range
  size: Range
  color: number
  /** A share of the particles takes this colour instead. */
  color2?: number
  /** Brightness; above 1 the picture starts to glow. */
  power?: number
  gravity?: number
  drag?: number
  /** Seconds between the first and the last particle. */
  stagger?: number
}

const CAPACITY = 3200
const GROUND = 0.03

const VERTEX = /* glsl */ `
attribute vec4 aBorn;
attribute vec4 aMove;
attribute vec4 aLook;
attribute vec4 aKind;
uniform float uNow;
varying vec2 vQ;
varying vec3 vColor;
varying vec4 vState; // kind, share of life, seed, height above the ground
varying float vNear;

void main() {
  float age = uNow - aBorn.w;
  float life = aMove.w;
  float t = age / life;
  float kind = aKind.x;
  if (t < 0. || t >= 1.) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  float gravity = aKind.y, drag = aKind.z, seed = aKind.w;
  float slow = exp(-drag * age);
  float run = drag > .01 ? (1. - slow) / drag : age;
  float fall = drag > .01 ? (age - run) / drag : .5 * age * age;
  vec3 v = aMove.xyz * slow;
  vec3 p = aBorn.xyz + aMove.xyz * run;
  p.y -= gravity * fall;
  v.y -= gravity * (drag > .01 ? run : age);

  if (kind == 3. || kind == 5.) {
    // Solid bits land once, hop, and stay down.
    float ground = ${GROUND};
    float g = max(gravity, .01);
    float up = aMove.y;
    float land = (up + sqrt(max(up * up + 2. * g * max(aBorn.y - ground, 0.), 0.))) / g;
    if (age > land) {
      float hop = age - land;
      float speed = (g * land - up) * (kind == 3. ? .34 : .16);
      float rest = 2. * speed / g;
      vec3 at = aBorn.xyz + aMove.xyz * land;
      float slide = min(hop, rest) * .4;
      p = vec3(at.x + aMove.x * slide, ground + max(speed * min(hop, rest) - .5 * g * min(hop, rest) * min(hop, rest), 0.), at.z + aMove.z * slide);
      v *= hop > rest ? 0. : .4;
    }
  } else if (kind == 4.) {
    p.x += sin(age * (2. + seed * 3.) + seed * 30.) * .22;
    p.z += cos(age * (1.7 + seed * 3.) + seed * 50.) * .22;
    p.y = max(p.y, ${GROUND} + .01);
  } else if (kind == 8.) {
    p.x += sin(age * 5. + seed * 40.) * .16;
    p.z += cos(age * 4.3 + seed * 20.) * .16;
  }

  float size = aLook.w;
  vec4 eye = viewMatrix * vec4(p, 1.);
  vec2 q = position.xy;
  vec2 corner;
  if (kind == 0. || kind == 5.) {
    // Streaks along the flight path as seen from the camera.
    vec3 flow = (viewMatrix * vec4(v, 0.)).xyz;
    float fast = length(flow.xy);
    vec2 along = fast > .05 ? flow.xy / fast : vec2(0., 1.);
    float shrink = kind == 0. ? 1. - t * t : 1.;
    float reach = size * shrink * (kind == 0. ? 1. + min(fast * 1.15, 13.) : 1. + min(fast * .32, 3.));
    corner = along * q.y * reach + vec2(along.y, -along.x) * q.x * size * shrink;
    eye.xy -= along * reach * .7;
  } else {
    float spin = seed * 6.2831853 + age * (seed - .5) * (kind == 3. ? 22. : kind == 4. ? 7. : 1.4);
    float grow = 1.;
    if (kind == 1.) grow = 1. - t * t;
    else if (kind == 2.) grow = .42 + 1.05 * (1. - pow(1. - t, 2.4));
    else if (kind == 6.) { grow = 1.25 - t * .9; spin = seed * .5; }
    else if (kind == 7.) { grow = .12 + .92 * (1. - pow(1. - t, 3.)); spin = 0.; }
    else if (kind == 8.) grow = .5 + .9 * t;
    if (kind == 3. ) grow = 1. - smoothstep(.8, 1., t);
    float c = cos(spin), s = sin(spin);
    corner = mat2(c, s, -s, c) * q * size * grow;
    if (kind == 4.) corner.x *= .25 + .75 * abs(cos(age * (3. + seed * 5.) + seed * 9.));
  }
  eye.xy += corner;
  gl_Position = projectionMatrix * eye;
  vQ = q;
  vColor = aLook.rgb;
  vState = vec4(kind, t, seed, (inverse(viewMatrix) * eye).y - ${GROUND});
  vNear = smoothstep(.35, 1.3, -eye.z);
}`

const FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec3 vColor;
varying vec4 vState;
varying float vNear;
uniform sampler2D uNoise;
uniform vec3 uLit;

void main() {
  float kind = vState.x, t = vState.y, seed = vState.z;
  float d = length(vQ);
  vec3 color = vColor;
  float a = 0.;
  float cover = 0.; // 0 adds light, 1 hides what is behind
  if (kind == 0.) {
    float core = exp(-vQ.x * vQ.x * 9.);
    float ends = smoothstep(1., .55, vQ.y) * smoothstep(-1., .7, vQ.y);
    a = core * ends * (1. - t * t);
    color = mix(color, color + vec3(length(color) * .4), core * ends * (1. - t));
  } else if (kind == 1.) {
    float soft = max(1. - d, 0.);
    a = (soft * soft * .5 + pow(soft, 6.) * 1.6) * smoothstep(0., .08, t);
  } else if (kind == 2.) {
    if (d > 1.) discard;
    vec4 n = texture2D(uNoise, vQ * .17 + seed * 7.3 + t * .03);
    vec4 m = texture2D(uNoise, vQ * .43 - seed * 3.1);
    float body = smoothstep(1., .1, d + (.5 - n.r) * .95 + (m.a - .5) * .3);
    a = body * smoothstep(0., .1, t) * pow(1. - t, 1.4) * .72;
    // Lit from above, darker in the folds.
    color *= uLit * (.5 + .62 * n.r + .36 * vQ.y);
    a *= smoothstep(-.02, .34, vState.w);
    cover = 1.;
  } else if (kind == 3.) {
    float angle = atan(vQ.y, vQ.x);
    float shape = .62 + .16 * sin(angle * 3. + seed * 20.) + .1 * sin(angle * 5. - seed * 40.);
    if (d > shape) discard;
    a = 1.;
    color *= uLit * (.55 + .6 * smoothstep(-.4, .6, vQ.y + vQ.x * .4 + sin(seed * 60.) * .3));
    cover = 1.;
  } else if (kind == 4.) {
    float leaf = 1. - smoothstep(.75, .95, length(vQ * vec2(1.55 + .5 * vQ.y, 1.)));
    a = leaf * (1. - smoothstep(.7, 1., t)) * smoothstep(0., .06, t);
    color *= .75 + .5 * vQ.y;
    cover = .55;
  } else if (kind == 5.) {
    float body = smoothstep(1., .5, d);
    a = body * (1. - smoothstep(.75, 1., t)) * .85;
    color *= .7 + .9 * smoothstep(.2, .9, vQ.y);
    cover = .5;
  } else if (kind == 6.) {
    vec2 q = abs(vQ);
    float rays = max(0., 1. - q.x * 9. * (.25 + q.y)) * (1. - q.y) + max(0., 1. - q.y * 9. * (.25 + q.x)) * (1. - q.x);
    float core = pow(max(1. - d, 0.), 4.);
    a = (rays * rays * .8 + core * 1.8) * (1. - t) * (1. - t);
  } else if (kind == 7.) {
    // A thin, torn ring: pressure, not a rainbow.
    float n = texture2D(uNoise, vQ * .26 + seed).r - .5;
    float r = d + n * .1;
    float line = exp(-pow((r - .9) * mix(16., 46., t), 2.));
    float veil = smoothstep(.45, .9, r) * smoothstep(.94, .88, r) * .16;
    float broken = smoothstep(t * .8, t * .8 + .45, texture2D(uNoise, vQ * .5 - seed).a + .28);
    a = (line * broken + veil) * (1. - t) * (1. - t);
  } else {
    if (d > 1.) discard;
    vec4 n = texture2D(uNoise, vQ * vec2(.22, .13) + vec2(seed * 5., seed * 3. - t * .35));
    float body = smoothstep(1., 0., d + (.5 - n.r) * 1.2);
    a = body * body * smoothstep(0., .14, t) * (1. - t) * (.5 + n.b * .9);
  }
  a *= vNear;
  if (a < .003) discard;
  gl_FragColor = vec4(color * a, a * cover);
}`

export interface Particles {
  mesh: THREE.Mesh
  burst(burst: Burst): void
  setLight(noise: THREE.Texture | null, light: THREE.Color): void
  update(dt: number): void
  clear(): void
}

const pick = (range: Range) => (typeof range === 'number' ? range : range[0] + Math.random() * (range[1] - range[0]))

/**
 * One draw call for every spark, dust cloud and splinter. A particle is written
 * once when it is born; the graphics card works out its whole flight.
 */
export function createParticles(): Particles {
  const quad = new THREE.PlaneGeometry(2, 2)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = quad.index
  geometry.setAttribute('position', quad.getAttribute('position'))
  geometry.instanceCount = CAPACITY
  const buffer = (name: string) => {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4)
    attribute.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, attribute)
    return attribute
  }
  const born = buffer('aBorn')
  const move = buffer('aMove')
  const look = buffer('aLook')
  const kinds = buffer('aKind')
  const buffers = [born, move, look, kinds]
  born.array.fill(-1e3)
  move.array.fill(0.001)

  const uniforms = {
    uNow: { value: 0 },
    uNoise: { value: null as THREE.Texture | null },
    uLit: { value: new THREE.Color(1, 1, 1) },
  }
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: false,
      // Colours arrive multiplied, so light and smoke share one draw call.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    }),
  )
  mesh.name = 'Particles'
  mesh.frustumCulled = false
  mesh.renderOrder = 20
  mesh.matrixAutoUpdate = false

  let now = 0
  let cursor = 0
  /** Latest moment at which something is still flying; nothing is drawn after it. */
  let busyUntil = -1
  const tint = new THREE.Color()

  function burst(options: Burst) {
    const { kind, count, spread = 0, cone = 2, power = 1, gravity = 0, drag = 0, stagger = 0 } = options
    let { dirX = 0, dirY = 0, dirZ = 0 } = options
    const aimed = Math.hypot(dirX, dirY, dirZ)
    if (aimed > 1e-4) {
      dirX /= aimed
      dirY /= aimed
      dirZ /= aimed
    }
    const start = cursor
    for (let i = 0; i < count; i++) {
      const o = cursor * 4
      // Random direction on a sphere, pulled towards the main direction.
      const h = Math.random() * 2 - 1
      const a = Math.random() * Math.PI * 2
      const flat = Math.sqrt(1 - h * h)
      let vx = Math.cos(a) * flat
      let vy = h
      let vz = Math.sin(a) * flat
      if (aimed > 1e-4) {
        const wide = Math.min(cone, 2) * 0.5
        vx = dirX * (1 - wide) + vx * wide
        vy = dirY * (1 - wide) + vy * wide
        vz = dirZ * (1 - wide) + vz * wide
        const length = Math.hypot(vx, vy, vz) || 1
        vx /= length
        vy /= length
        vz /= length
      }
      const speed = pick(options.speed)
      const reach = spread * Math.cbrt(Math.random())
      const oa = Math.random() * Math.PI * 2
      const oh = options.flat ? 0 : Math.random() * 2 - 1
      const or = Math.sqrt(1 - oh * oh) * reach
      born.array[o] = options.x + Math.cos(oa) * or
      born.array[o + 1] = Math.max(GROUND, options.y + oh * reach)
      born.array[o + 2] = options.z + Math.sin(oa) * or
      born.array[o + 3] = now + (stagger > 0 ? (i / count) * stagger : 0)
      const life = pick(options.life)
      move.array[o] = vx * speed
      move.array[o + 1] = vy * speed + (options.lift === undefined ? 0 : pick(options.lift))
      move.array[o + 2] = vz * speed
      move.array[o + 3] = life
      tint.setHex(options.color2 !== undefined && Math.random() < 0.4 ? options.color2 : options.color)
      const bright = power * (0.75 + Math.random() * 0.5)
      look.array[o] = tint.r * bright
      look.array[o + 1] = tint.g * bright
      look.array[o + 2] = tint.b * bright
      look.array[o + 3] = pick(options.size)
      kinds.array[o] = kind
      kinds.array[o + 1] = gravity
      kinds.array[o + 2] = drag
      kinds.array[o + 3] = Math.random()
      busyUntil = Math.max(busyUntil, born.array[o + 3] + life)
      cursor = (cursor + 1) % CAPACITY
    }
    for (const attribute of buffers) {
      if (cursor > start) attribute.addUpdateRange(start * 4, (cursor - start) * 4)
      else {
        attribute.addUpdateRange(start * 4, (CAPACITY - start) * 4)
        if (cursor > 0) attribute.addUpdateRange(0, cursor * 4)
      }
      attribute.needsUpdate = true
    }
  }

  return {
    mesh,
    burst,
    setLight(noise, light) {
      uniforms.uNoise.value = noise
      uniforms.uLit.value.copy(light)
    },
    update(dt) {
      now += dt
      uniforms.uNow.value = now
      mesh.visible = busyUntil > now
    },
    clear() {
      born.array.fill(-1e3)
      for (const attribute of buffers) attribute.clearUpdateRanges()
      // Named in full: a burst in the same picture would otherwise send only its own part.
      born.addUpdateRange(0, CAPACITY * 4)
      born.needsUpdate = true
      busyUntil = -1
    },
  }
}
