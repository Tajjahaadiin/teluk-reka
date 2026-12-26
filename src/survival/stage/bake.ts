import * as THREE from 'three'
import type { Painter } from './painter.ts'

/**
 * Tileable detail textures painted once by the graphics card at start-up, so the
 * game ships without image files. Every texture repeats seamlessly.
 */
export interface DetailTextures {
  /** Soft noise, cell noise, ridged noise and fine noise in R, G, B and A. */
  readonly noise: THREE.Texture
  /** Weathered stone: slope in RG, height in B, wear in A. */
  readonly stone: THREE.Texture
  /** Wind-rippled sand: slope in RG, height in B, grain in A. */
  readonly sand: THREE.Texture
  /** Water: slope in RG, height in B, foam in A. */
  readonly waves: THREE.Texture
}

const SIZE = 512

/** Vertex shader for pictures that need whole numbers, which older shaders do not have. */
export const RAW_SCREEN = /* glsl */ `
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0., 1.);
}`

const Picture = { Noise: 0, Stone: 1, Sand: 2, Water: 3 } as const

/** Layers of noise in one recipe: the first two can push others aside. */
const LAYERS = 6

/** Cells across, octaves, seed, and 1 if the noise folds into ridges. */
type Layer = readonly [across: number, octaves: number, seed: number, ridges?: 0 | 1]

/** What one number of a picture is made of. */
interface Recipe {
  layers?: Readonly<Record<number, Layer>>
  /** Two patterns of rounded cells: cells across and seed. */
  cells?: readonly (readonly [across: number, seed: number])[]
  /** How far the last layer and the first cells are pushed aside, and a fixed shift of that layer. */
  push?: number
  shift?: number
}

/**
 * All pictures come from one shader that holds every kind of noise only once and gets
 * the recipes as numbers. A shader for each picture takes the graphics card three times
 * as long, nearly all of it for getting to know them.
 */
const PAINT = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 outColor;
uniform int uPicture;
uniform float uSteepness;
uniform ivec4 uLayers[${LAYERS * 4}];
uniform ivec4 uCells[4];
uniform vec2 uPush[4];

uvec2 pcg(uvec2 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u;
  v.y += v.x * 1664525u;
  v ^= v >> 16u;
  v.x += v.y * 1664525u;
  v.y += v.x * 1664525u;
  v ^= v >> 16u;
  return v;
}
vec2 hash(ivec2 p, int seed) {
  return vec2(pcg(uvec2(p.x + seed * 131, p.y + seed * 577))) / 4294967295.;
}
// Gradient noise that repeats every \`period\` cells, about -1..1.
float perlin(vec2 x, int period, int seed) {
  ivec2 i = ivec2(floor(x));
  vec2 f = fract(x);
  vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.);
  float sum = 0.;
  for (int k = 0; k < 4; k++) {
    ivec2 o = ivec2(k & 1, k >> 1);
    float a = hash((i + o) % period, seed).x * 6.2831853;
    vec2 near = mix(1. - u, u, vec2(o));
    sum += near.x * near.y * dot(vec2(cos(a), sin(a)), f - vec2(o));
  }
  return 1.42 * sum;
}
// Distance to the nearest and second nearest cell point.
vec2 cells(vec2 uv, int period, int seed) {
  vec2 x = uv * float(period);
  ivec2 i = ivec2(floor(x));
  vec2 f = fract(x);
  float d1 = 9., d2 = 9.;
  for (int k = 0; k < 9; k++) {
    ivec2 o = ivec2(k % 3, k / 3) - 1;
    vec2 r = vec2(o) + hash((i + o + period) % period, seed) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return sqrt(vec2(d1, d2));
}

float cook(int recipe, vec2 uv) {
  float n[${LAYERS}];
  for (int k = 0; k < ${LAYERS}; k++) {
    ivec4 layer = uLayers[recipe * ${LAYERS} + k];
    vec2 at = k == ${LAYERS - 1} ? uv + uPush[recipe].x * vec2(n[0], n[1]) + uPush[recipe].y : uv;
    float sum = 0., amp = .5, carry = 1.;
    for (int i = 0; i < layer.y; i++) {
      float p = perlin(at * float(layer.x), layer.x, layer.z + i);
      if (layer.w == 1) {
        p = (1. - abs(p)) * (1. - abs(p));
        sum += amp * p * carry;
        carry = clamp(p * 1.6, 0., 1.);
      } else sum += amp * p;
      layer.x *= 2;
      amp *= .5;
    }
    n[k] = sum;
  }
  vec2 c[2];
  for (int k = 0; k < 2; k++) {
    ivec2 cell = k == 0 ? uCells[recipe].xy : uCells[recipe].zw;
    c[k] = cells(k == 0 ? uv + uPush[recipe].x * vec2(n[0], n[1]) : uv, cell.x, cell.y);
  }

  if (uPicture == ${Picture.Noise}) {
    if (recipe == 1) return 1. - clamp(c[0].x * .75 + c[1].x * .3, 0., 1.);
    return recipe == 2 ? clamp(n[5], 0., 1.) : .5 + .5 * n[5];
  }
  if (recipe == 3) {
    if (uPicture == ${Picture.Stone}) return clamp(.5 + .7 * n[2], 0., 1.);
    if (uPicture == ${Picture.Sand}) return .5 + .5 * n[2];
    return clamp(1.25 * (1. - smoothstep(0., .34, c[0].y - c[0].x)) + .35 * n[2], 0., 1.);
  }
  if (uPicture == ${Picture.Stone}) {
    // Flakes: flat chips that broke off at different depths.
    float flake = smoothstep(.0, .5, c[0].y - c[0].x) * hash(ivec2(floor(uv * 11.)), 5).x;
    float scar = smoothstep(.78, .97, n[5]);
    // A few holes gathered in patches.
    float hole = (1. - smoothstep(.06, .22, c[1].x)) * smoothstep(.08, .4, n[4]);
    return clamp(.52 * (.5 + .5 * n[2]) + .3 * (.5 + .5 * n[3]) + .1 * flake - .2 * scar - .22 * hole + .08, 0., 1.);
  }
  if (uPicture == ${Picture.Sand}) {
    float wave = sin(6.2831853 * (uv.y * 22. + 5. * n[0] + 2. * uv.x));
    float ripple = pow(.5 + .5 * wave, 1.4) * smoothstep(-.35, .45, n[1] + .25 * n[2]);
    return clamp(.42 * ripple + .3 * (.5 + .5 * n[4]) + .2 * (.5 + .5 * n[3]), 0., 1.);
  }
  float swell = 1. - abs(n[2]), chop = 1. - abs(n[5]);
  return clamp(.62 * swell * swell + .38 * chop * chop, 0., 1.);
}

void main() {
  // Stone, sand and water: the height here and one step to either side, and one thing more.
  vec4 value;
  for (int i = 0; i < 4; i++) {
    vec2 step_ = uPicture == ${Picture.Noise} ? vec2(0.) : vec2(i == 1, i == 2) / ${SIZE}.;
    value[i] = cook(i, fract(vUv + step_));
  }
  if (uPicture == ${Picture.Noise}) outColor = value;
  else outColor = vec4(clamp((value.yz - value.x) * uSteepness, -1., 1.) * .5 + .5, value.x, value.w);
}`

/** The height of a surface three times, for its slope, and one thing more. */
const relief = (height: Recipe, extra: Recipe): Recipe[] => [height, height, height, extra]

const NOISE: Recipe[] = [
  { layers: { 5: [4, 6, 1] } },
  { cells: [[9, 21], [19, 27]] },
  { layers: { 5: [5, 5, 41, 1] } },
  { layers: { 5: [24, 4, 61] } },
]
const STONE = relief(
  {
    layers: { 0: [7, 3, 71], 1: [7, 3, 73], 2: [3, 6, 3], 3: [36, 4, 11], 4: [5, 3, 19], 5: [4, 5, 31, 1] },
    cells: [[11, 23], [27, 17]],
    push: 0.035,
  },
  { layers: { 2: [6, 5, 91] } },
)
const SAND = relief(
  { layers: { 0: [3, 4, 5], 1: [3, 4, 6], 2: [7, 3, 8], 3: [90, 2, 12], 4: [5, 4, 14] } },
  { layers: { 2: [128, 2, 31] } },
)
const WATER = relief(
  { layers: { 2: [3, 3, 7], 5: [9, 4, 9] }, shift: 0.03 },
  { layers: { 0: [6, 3, 51], 1: [6, 3, 53], 2: [16, 3, 57] }, cells: [[11, 55]], push: 0.03 },
)

export function bakeDetailTextures(renderer: THREE.WebGLRenderer, painter: Painter): DetailTextures {
  const bake = (picture: number, recipes: readonly Recipe[], steepness: number, anisotropy: number) => {
    const target = new THREE.WebGLRenderTarget(SIZE, SIZE, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: Math.min(anisotropy, renderer.capabilities.getMaxAnisotropy()),
    })
    const layers = recipes.flatMap(({ layers = {} }) =>
      Array.from({ length: LAYERS }, (_, k) => {
        const [across, octaves, seed, ridges = 0] = layers[k] ?? [1, 0, 0]
        return [across, octaves, seed, ridges]
      }).flat(),
    )
    const cells = recipes.flatMap(({ cells: [a = [1, 0], b = [1, 0]] = [] }) => [...a, ...b])
    const material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: RAW_SCREEN,
      fragmentShader: PAINT,
      uniforms: {
        uPicture: { value: picture },
        uSteepness: { value: steepness },
        uLayers: { value: layers },
        uCells: { value: cells },
        uPush: { value: recipes.map(({ push = 0, shift = 0 }) => new THREE.Vector2(push, shift)) },
      },
      depthTest: false,
      depthWrite: false,
    })
    return { material, target }
  }

  // Soft clouds need no help at flat angles.
  const noise = bake(Picture.Noise, NOISE, 0, 1)
  const stone = bake(Picture.Stone, STONE, 13, 4)
  const sand = bake(Picture.Sand, SAND, 9, 4)
  const waves = bake(Picture.Water, WATER, 11, 4)
  painter.plan([noise, stone, sand, waves])
  return { noise: noise.target.texture, stone: stone.target.texture, sand: sand.target.texture, waves: waves.target.texture }
}
