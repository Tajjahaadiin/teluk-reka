import * as THREE from 'three'
import { SCREEN, type Painter } from './painter.ts'

/** Everything the finished picture reacts to, set by the game every frame. */
export interface ScreenFx {
  /** Colour fringes and radial blur, 0..1. */
  aberration: number
  /** Red edges after a hit, 0..1. */
  damage: number
  /** Drains the colour, 0..1. */
  grey: number
  /** Fades to black, 0..1. */
  black: number
  /** Golden veil of a critical blow, 0..1. */
  gold: number
}

export interface Post {
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, fx: ScreenFx, time: number): void
  setSize(width: number, height: number, scale: number): void
  setSamples(samples: number): void
  setLook(look: PostLook): void
  readonly target: THREE.WebGLRenderTarget
}

export interface PostLook {
  exposure: number
  shadow: THREE.Color
  light: THREE.Color
  saturation: number
  sunColor: THREE.Color
  sunDirection: THREE.Vector3
  shafts: number
  bloom: number
}

/** Halvings of the glow; the first one is already a quarter of the picture. */
const LEVELS = 5

const Step = { Bright: 0, Shrink: 1, Grow: 2, Beam: 3, SoftBeam: 4 } as const

/** Brightness curve of the finished picture. */
export const FILM = /* glsl */ `
vec3 film(vec3 x) {
  return clamp((x * (2.35 * x + .06)) / (x * (2.2 * x + .62) + .16), 0., 1.);
}`

/**
 * Glow and sunbeams in small steps. Every shader that reads a picture costs the graphics
 * card a fixed time to build, however short it is, so these four share one.
 */
const GLOW = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap, tBase;
uniform vec2 uTexel;
uniform int uStep;
/** Place of the sun in the picture, reach, aspect. */
uniform vec4 uBeam;

vec4 at(float x, float y) { return texture2D(tMap, vUv + vec2(x, y) * uTexel); }

vec4 glare(float x, float y) {
  vec4 c = at(x, y);
  c.rgb = min(c.rgb, vec3(40.));
  float l = max(c.r, max(c.g, c.b));
  float soft = clamp(l - .55, 0., 1.);
  float keep = max(soft * soft * .5, l - 1.05) / max(l, 1e-4);
  return vec4(c.rgb * max(keep, 0.) / (1. + l * .7), 1. - clamp(c.a, 0., 1.));
}

void main() {
  if (uStep == ${Step.Bright}) {
    // Down to a quarter in one go: keeps what is bright, tames single hot pixels, remembers the open sky in alpha.
    gl_FragColor = (glare(-1., -1.) + glare(1., -1.) + glare(-1., 1.) + glare(1., 1.)) * .25;
  } else if (uStep == ${Step.Shrink}) {
    gl_FragColor = at(0., 0.) * .5 + (at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.)) * .125;
  } else if (uStep == ${Step.Grow}) {
    vec3 s = at(-1., -1.).rgb + at(1., -1.).rgb + at(-1., 1.).rgb + at(1., 1.).rgb;
    s += 2. * (at(-1., 0.).rgb + at(1., 0.).rgb + at(0., -1.).rgb + at(0., 1.).rgb);
    s += 4. * at(0., 0.).rgb;
    gl_FragColor = vec4(texture2D(tBase, vUv).rgb + s / 16. * .85, 1.);
  } else {
    // Light that streams past everything standing in front of the sun.
    vec2 stride = (uBeam.xy - vUv) * uBeam.z / 12.;
    vec2 p = vUv + stride * .5;
    float sum = 0., weight = 1., total = 0.;
    for (int i = 0; i < 12; i++) {
      float open = texture2D(tMap, clamp(p, .002, .998)).a;
      if (uStep == ${Step.Beam}) {
        vec2 d = (p - uBeam.xy) * vec2(uBeam.w, 1.);
        open *= exp(-dot(d, d) * 5.5);
      }
      sum += open * weight;
      total += weight;
      weight *= .93;
      p += stride;
    }
    gl_FragColor = vec4(0., 0., 0., sum / total);
  }
}`

const FINISH = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap;
uniform sampler2D tBloom;
uniform sampler2D tShafts;
uniform vec3 uShaftColor;
uniform vec3 uShadow;
uniform vec3 uLight;
uniform vec4 uLook; // exposure, saturation, bloom, aspect
uniform vec4 uFx; // aberration, damage, grey, black
uniform vec2 uGold; // gold veil, time
uniform vec2 uTexel;

/** Brightness the way the eye will see it. */
float seen(vec2 at) {
  float l = dot(texture2D(tMap, at).rgb, vec3(.3, .59, .11)) * uLook.x;
  return sqrt(l / (1. + l));
}

/**
 * Smooths the stair-steps of edges. Follows an edge to both of its ends and moves
 * the reading point a little towards the other side, more so close to a step.
 */
vec2 smoothed(vec2 at) {
  vec2 t = uTexel;
  float m = seen(at);
  float n = seen(at + vec2(0., t.y)), s = seen(at - vec2(0., t.y));
  float e = seen(at + vec2(t.x, 0.)), w = seen(at - vec2(t.x, 0.));
  float high = max(m, max(max(n, s), max(e, w)));
  float range = high - min(m, min(min(n, s), min(e, w)));
  if (range < max(.032, high * .11)) return at;
  float ne = seen(at + t), sw = seen(at - t);
  float nw = seen(at + vec2(-t.x, t.y)), se = seen(at + vec2(t.x, -t.y));
  float lying = abs(n + s - 2. * m) * 2. + abs(ne + se - 2. * e) + abs(nw + sw - 2. * w);
  float standing = abs(e + w - 2. * m) * 2. + abs(ne + nw - 2. * n) + abs(se + sw - 2. * s);
  bool flat_ = lying >= standing;
  float a = flat_ ? s : w, b = flat_ ? n : e;
  float side = abs(b - m) >= abs(a - m) ? 1. : -1.;
  float mid = (m + (side > 0. ? b : a)) * .5;
  float limit = max(abs(a - m), abs(b - m)) * .25;
  vec2 along = flat_ ? vec2(t.x, 0.) : vec2(0., t.y);
  vec2 over = (flat_ ? vec2(0., t.y) : vec2(t.x, 0.)) * side;
  vec2 back = at + over * .5 - along, ahead = at + over * .5 + along;
  float d1 = seen(back) - mid, d2 = seen(ahead) - mid;
  float steps = 1.5;
  for (int i = 0; i < 5; i++) {
    bool more1 = abs(d1) < limit, more2 = abs(d2) < limit;
    if (!more1 && !more2) break;
    if (more1) { back -= along * steps; d1 = seen(back) - mid; }
    if (more2) { ahead += along * steps; d2 = seen(ahead) - mid; }
    steps = i < 2 ? 2. : i < 3 ? 4. : 8.;
  }
  float left = flat_ ? at.x - back.x : at.y - back.y;
  float right = flat_ ? ahead.x - at.x : ahead.y - at.y;
  float push = ((left < right ? d1 : d2) < 0.) != (m < mid) ? .5 - min(left, right) / (left + right) : 0.;
  // Single bright dots and hair-thin lines.
  float speck = abs((2. * (n + s + e + w) + ne + nw + se + sw) / 12. - m) / range;
  speck = smoothstep(0., 1., min(speck, 1.));
  return at + over * max(push, speck * speck * .6);
}

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
${FILM}
void main() {
  vec2 mid = vUv - .5;
  float edge = dot(mid, mid) * 2.;
  vec3 color;
  if (uFx.x > .004) {
    // A blow that lands pulls the picture apart from the centre.
    vec3 sum = vec3(0.);
    for (int i = 0; i < 5; i++) {
      float t = float(i) * .25;
      float reach = uFx.x * (.012 + .05 * edge) * t;
      float split = uFx.x * .008 * (.25 + edge);
      sum.r += texture2D(tMap, vUv - mid * (reach + split)).r;
      sum.g += texture2D(tMap, vUv - mid * reach).g;
      sum.b += texture2D(tMap, vUv - mid * (reach - split)).b;
    }
    color = sum * .2;
  } else {
    color = texture2D(tMap, smoothed(vUv)).rgb;
  }
  color += texture2D(tBloom, vUv).rgb * uLook.z;
  color += uShaftColor * texture2D(tShafts, vUv).a;

  // Grace: the world steps back a little and gold creeps in from the edges.
  color = color * (1. - uGold.x * .16) + vec3(1., .56, .13) * uGold.x * smoothstep(.04, .9, edge) * .24;

  color *= uLook.x;
  float luma = dot(color, vec3(.2126, .7152, .0722));
  // Even a drained picture keeps the colour of its golden light.
  float ember = smoothstep(.4, .68, (color.r - color.b) / max(color.r, .01)) * smoothstep(.3, .8, color.r);
  float drained = uFx.z * (1. - .94 * ember);
  color = mix(vec3(luma), color, uLook.y * (1. - drained));

  // Curve the brightness and the channels, so strong colours keep their hue.
  vec3 each = film(color);
  luma = max(dot(color, vec3(.2126, .7152, .0722)), 1e-5);
  float curved = film(vec3(luma)).r;
  vec3 whole = color * curved / luma;
  whole = mix(whole, vec3(curved), smoothstep(.75, 1.7, max(whole.r, max(whole.g, whole.b))) * .65);
  color = clamp(mix(each, whole, .38), 0., 1.);

  // Cool shadows, warm lights.
  float tone = dot(color, vec3(.2126, .7152, .0722));
  color += uShadow * (1. - smoothstep(0., .42, tone)) * .16;
  color *= mix(vec3(1.), uLight, smoothstep(.2, .85, tone) * .55);

  float dim = smoothstep(.16, 1.15, edge);
  color *= 1. - dim * .52;
  float hurt = uFx.y * smoothstep(.05, .75, edge);
  color = mix(color, vec3(.34, .012, .016) + color * vec3(.42, .05, .05), hurt * .74);
  color *= 1. - uFx.w;

  color = mix(color * 12.92, 1.055 * pow(max(color, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, color));
  float grain = hash(gl_FragCoord.xy + fract(uGold.y) * 311.) - .5;
  color += grain * (.02 + 1.5 / 255.) * (1. - .55 * tone);
  gl_FragColor = vec4(color, 1.);
}`

export function createPost(renderer: THREE.WebGLRenderer, { begin, paint, queue }: Painter): Post {
  const half = { type: THREE.HalfFloatType, depthBuffer: false } as const
  let hdr = createHdr(4)
  const down = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, half))
  const up = Array.from({ length: LEVELS - 1 }, () => new THREE.WebGLRenderTarget(1, 1, half))
  const shafts = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, half))

  const batch = new Set<THREE.Material>()
  const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, target: THREE.WebGLRenderTarget | null = down[0]) => {
    const material = new THREE.ShaderMaterial({
      vertexShader: SCREEN,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
      toneMapped: false,
    })
    for (const each of begin(material, target)) batch.add(each)
    return material
  }

  const texel = () => ({ value: new THREE.Vector2() })
  const glow = pass(GLOW, { tMap: { value: null }, tBase: { value: null }, uTexel: texel(), uStep: { value: 0 }, uBeam: { value: new THREE.Vector4() } })
  const finish = pass(FINISH, {
    tMap: { value: null },
    tBloom: { value: up[0].texture },
    tShafts: { value: shafts[1].texture },
    uShaftColor: { value: new THREE.Vector3() },
    uShadow: { value: new THREE.Color() },
    uLight: { value: new THREE.Color(1, 1, 1) },
    uLook: { value: new THREE.Vector4(1, 1, 0.5, 1) },
    uFx: { value: new THREE.Vector4() },
    uGold: { value: new THREE.Vector2() },
    uTexel: texel(),
  }, null)

  let look: PostLook | null = null
  let aspect = 1
  const ahead = new THREE.Vector3()
  const spot = new THREE.Vector3()

  function createHdr(samples: number) {
    // Nobody reads the depth afterwards, so it need not be smoothed.
    return new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, stencilBuffer: false, resolveDepthBuffer: false })
  }

  function setSize(width: number, height: number, scale: number) {
    const w = Math.max(2, Math.round(width * scale))
    const h = Math.max(2, Math.round(height * scale))
    aspect = width / height
    if (hdr.width === w && hdr.height === h) return
    hdr.setSize(w, h)
    for (let i = 0; i < LEVELS; i++) {
      const lw = Math.max(2, w >> (i + 2))
      const lh = Math.max(2, h >> (i + 2))
      down[i].setSize(lw, lh)
      up[i]?.setSize(lw, lh)
    }
    for (const target of shafts) target.setSize(Math.max(2, w >> 3), Math.max(2, h >> 3))
  }

  function setSamples(samples: number) {
    if (hdr.samples === samples) return
    const { width, height } = hdr
    hdr.dispose()
    hdr = createHdr(samples)
    hdr.setSize(width, height)
  }

  function step(kind: number, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, base: THREE.WebGLRenderTarget | null = null) {
    const { uniforms } = glow
    uniforms.uStep.value = kind
    uniforms.tMap.value = from.texture
    uniforms.tBase.value = base && base.texture
    uniforms.uTexel.value.set(1 / from.width, 1 / from.height)
    paint(glow, to)
  }

  function render(world: THREE.Scene, view: THREE.PerspectiveCamera, fx: ScreenFx, time: number) {
    renderer.setRenderTarget(hdr)
    renderer.render(world, view)

    step(Step.Bright, hdr, down[0])
    for (let i = 1; i < LEVELS; i++) step(Step.Shrink, down[i - 1], down[i])
    for (let i = LEVELS - 2; i >= 0; i--) step(Step.Grow, i === LEVELS - 2 ? down[i + 1] : up[i + 1], up[i], down[i])

    const u = finish.uniforms
    let strength = 0
    if (look && look.shafts > 0) {
      view.getWorldDirection(ahead)
      const facing = ahead.dot(look.sunDirection)
      if (facing > 0.05) {
        spot.copy(view.position).addScaledVector(look.sunDirection, 100).project(view)
        // Fades as the sun leaves the picture.
        const off = Math.max(Math.abs(spot.x), Math.abs(spot.y))
        strength = look.shafts * THREE.MathUtils.smoothstep(facing, 0.05, 0.6) * (1 - THREE.MathUtils.smoothstep(off, 1, 2.1))
      }
    }
    if (strength > 0.002) {
      const beam = glow.uniforms.uBeam.value as THREE.Vector4
      beam.set(spot.x * 0.5 + 0.5, spot.y * 0.5 + 0.5, 0.9, aspect)
      step(Step.Beam, down[0], shafts[0])
      beam.z = 0.09
      step(Step.SoftBeam, shafts[0], shafts[1])
    }

    u.tMap.value = hdr.texture
    u.uTexel.value.set(1 / hdr.width, 1 / hdr.height)
    if (look) {
      u.uShaftColor.value.set(look.sunColor.r, look.sunColor.g, look.sunColor.b).multiplyScalar(strength)
      u.uLook.value.set(look.exposure, look.saturation, look.bloom * 1.25, aspect)
      u.uShadow.value.copy(look.shadow)
      u.uLight.value.copy(look.light)
    }
    u.uFx.value.set(fx.aberration, fx.damage, fx.grey, fx.black)
    u.uGold.value.set(fx.gold, time)
    paint(finish, null)
  }

  // An empty world goes through every step once.
  const nothing = new THREE.Scene()
  const calm: ScreenFx = { aberration: 0, damage: 0, grey: 0, black: 0, gold: 0 }
  queue(batch, () => render(nothing, new THREE.PerspectiveCamera(), calm, 0))

  return {
    render,
    setSize,
    setSamples,
    setLook(next) {
      look = next
    },
    get target() {
      return hdr
    },
  }
}
