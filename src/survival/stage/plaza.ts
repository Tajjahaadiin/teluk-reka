import * as THREE from 'three'
import { RAW_SCREEN, type DetailTextures } from './bake.ts'
import type { Painter } from './painter.ts'

/**
 * The paving of the duelling ground. Its pattern never changes, so it is worked
 * out once at start-up instead of on every pixel of every frame. Lines are kept
 * as distances, which stay sharp however close the camera comes.
 */
export interface PlazaMaps {
  /** Brightness, warmth, distance to the joint, distance into the gold leaf. */
  readonly paving: THREE.Texture
  /** Slope in RG, wind-blown sand in B, hollows that hold water in A. */
  readonly relief: THREE.Texture
}

/** Half the side of the square that is drawn; beyond it there is only sand. */
export const PLAZA_HALF = 17.5

const SIZE = 2048

/** Packs and unpacks the values, shared by the drawing and the ground. */
export const PLAZA_CODE = /* glsl */ `
const float PLAZA_HALF = ${PLAZA_HALF.toFixed(2)};
const float TONE = 1.6;
const vec2 JOINT = vec2(.26, .06);
const vec2 LEAF = vec2(.12, .06);
const float SLOPE = 1.7;
const vec2 HOLLOW = vec2(.2, .46);
`

const DRAW = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 outPaving;
layout(location = 1) out vec4 outRelief;
uniform sampler2D uStone, uNoiseMap;
${PLAZA_CODE}
const float TAU = 6.2831853;
const float TEXEL = ${((2 * PLAZA_HALF) / SIZE).toFixed(6)};

float hash11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
vec3 hash32(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}

/** One blade of the compass rose: distance inside it, and which half. */
vec2 blade(vec2 p, float turn, float reach, float width) {
  vec2 d = vec2(cos(turn), sin(turn));
  float along = dot(p, d);
  float across = p.x * d.y - p.y * d.x;
  float w = width * (1. - along / reach) * smoothstep(0., .3 * reach, along + .02 * reach);
  return vec2(along > 0. ? w - abs(across) : -1., across);
}

/** Worn signs between the two rings: strokes on a small grid, one sign per cell. Returns the distance to a stroke. */
float strokes(vec2 q, vec2 id) {
  vec3 h = hash32(id), k = hash32(id + 31.7);
  float line = max(abs(q.x - (h.x > .5 ? .22 : -.22)), abs(q.y) - .34);
  if (h.y > .3) line = min(line, max(abs(q.y - (h.z - .5) * .5), abs(q.x) - .24));
  if (h.z > .45) line = min(line, abs(length(q - vec2(0., (k.x - .5) * .3)) - .14));
  if (k.y > .5) line = min(line, max(abs(q.x + q.y * (k.z > .5 ? 1. : -1.)) * .7, abs(q.y) - .3));
  return line;
}

vec4 stoneAt(vec2 at, float scale) {
  return textureGrad(uStone, at, vec2(TEXEL * scale, 0.), vec2(0., TEXEL * scale));
}

void main() {
  vec2 p = (vUv * 2. - 1.) * PLAZA_HALF;
  float r = length(p);
  vec2 er = p / max(r, 1e-3), et = vec2(-er.y, er.x);
  float turn = atan(p.y, p.x);
  vec4 broad = textureLod(uNoiseMap, p * .0173 + .31, 0.);
  vec4 mids = textureLod(uNoiseMap, p * .071, 0.);

  // Paving in rings around the middle, every ring turned by its own amount.
  const float RING = 1.86;
  float ringAt = r / RING;
  float ring = floor(ringAt), ringIn = fract(ringAt);
  float count = max(6., floor(TAU * (ring + .5) * RING / 2.15));
  float around = fract((turn + 3.14159265) / TAU + hash11(ring + 3.7)) * count;
  float slab = floor(around), slabIn = fract(around);
  vec3 dice = hash32(vec2(ring * 7.3 + 1., slab + 11.));
  float width = TAU * r / count;
  vec2 gap = vec2(min(slabIn, 1. - slabIn) * width, min(ringIn, 1. - ringIn) * RING);
  float rag = (mids.a - .5) * .07 + (broad.a - .5) * .03;
  float d = min(gap.x, gap.y) + rag;
  vec2 rise = gap.x < gap.y ? et * (slabIn < .5 ? 1. : -1.) : er * (ringIn < .5 ? 1. : -1.);

  // The middle is one round of finer marble with a compass rose.
  float rose = step(r, 4.64);
  d = mix(d, abs(r - 4.64), step(r, 5.1) * step(4.2, r));
  if (r < 4.64) { d = max(4.64 - r, 0.) + rag; rise = -er; dice = vec3(.5); }
  float body = smoothstep(.012, .07, d);
  float slope = (1. - smoothstep(0., .11, d - .012)) * step(0., d);

  vec2 shift = (dice.xy - .5) * 13.;
  vec4 stone = stoneAt(p * .31 + shift, .31);
  vec2 bump = (stone.xy * 2. - 1.) * .8 + (dice.xy - .5) * .1 * (1. - rose) + rise * slope * 1.25;

  float grey = mix(.62, 1.24, stone.z);
  float tone = grey * mix(.72, 1.16, dice.z);
  float warm = dice.x;

  // Long cracks run through several slabs.
  float crack = smoothstep(.905, .955, textureLod(uNoiseMap, p * .038 + .5, 0.).b);
  tone *= 1. - crack * .72;

  // Gold leaf: how far inside the nearest line, less where it has worn off.
  float leaf = -9.;
  if (r < 4.8) {
    vec2 best = vec2(-1., 0.);
    for (int i = 0; i < 4; i++) {
      vec2 long_ = blade(p, float(i) * TAU / 4. - TAU / 4., 3.85, .62);
      vec2 short_ = blade(p, (float(i) + .5) * TAU / 4., 2.7, .5);
      if (short_.x > best.x) best = short_;
      if (long_.x > 0.) best = long_;
    }
    float inside = smoothstep(0., .02, best.x);
    tone = mix(tone * .82, grey * (best.y > 0. ? .31 : 1.17), inside);
    warm = mix(warm, best.y > 0. ? 0. : .9, inside);
    leaf = .02 - abs(best.x - .014);
    leaf = max(leaf, .038 - min(abs(r - 4.42), abs(r - 4.02)));
    leaf = max(leaf, min(.026 - abs(fract(turn / TAU * 32.) - .5) * TAU * r / 32., min(r - 4.02, 4.42 - r)));
    leaf = max(leaf, .028 - abs(r - .52));
    leaf -= (1. - smoothstep(.28, .5, mids.g + stone.w * .35)) * .045;
  } else if (r > 11.8 && r < 13.2) {
    float cells = 108.;
    float a = (turn + 3.14159265) / TAU * cells;
    vec2 cell = vec2(fract(a) - .5, (r - 12.5) / .62);
    leaf = .036 - min(abs(r - 12.14), abs(r - 12.86));
    leaf = max(leaf, min((.036 - strokes(cell, vec2(floor(a), 5.))) * .66, .3 - abs(r - 12.5)));
    leaf -= (1. - smoothstep(.2, .42, mids.g + stone.w * .3)) * .045;
    tone = mix(tone, .42 * grey, smoothstep(.42, .36, abs(r - 12.5)) * .75);
  }

  // Wind has carried sand over the stone, thickest near the beach and in the joints.
  float drift = broad.r * .75 + mids.r * .4 + (r - 13.2) * .11 - .34 * (1. - smoothstep(4.4, 7., r));
  float cover = smoothstep(0., .2, drift - .53 - (stone.z - .5) * .3 - body * .16 + crack * .2);
  cover = max(cover, smoothstep(15.6, 17.4, r + (mids.r - .5) * 3.));

  // Hollows of the plaza where water stays behind.
  float hollow = textureLod(uNoiseMap, p * .0291 + vec2(.63, .11), 0.).r * .8 + (1. - stone.z) * .22 + (1. - body) * .1;
  hollow -= .12 * (1. - smoothstep(4.8, 7., r) * (1. - smoothstep(12.8, 15.4, r)));

  outPaving = vec4(tone / TONE, warm, (d + JOINT.y) / JOINT.x, (leaf + LEAF.y) / LEAF.x);
  outRelief = vec4(bump / SLOPE * .5 + .5, cover, (hollow - HOLLOW.y) / HOLLOW.x);
}`

/** Plans the painting; it reads the detail textures, so those have to be planned before. */
export function drawPlaza(renderer: THREE.WebGLRenderer, painter: Painter, textures: DetailTextures): PlazaMaps {
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, {
    count: 2,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()),
  })
  const material = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: RAW_SCREEN,
    fragmentShader: DRAW,
    uniforms: { uStone: { value: textures.stone }, uNoiseMap: { value: textures.noise } },
    depthTest: false,
    depthWrite: false,
  })
  painter.plan([{ material, target }])
  return { paving: target.textures[0], relief: target.textures[1] }
}
