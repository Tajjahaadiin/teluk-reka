import * as THREE from 'three'
import { airUniform } from './air.ts'
import type { DetailTextures } from './bake.ts'
import { PLAZA_CODE, type PlazaMaps } from './plaza.ts'
import { SIEVE_GLSL, SIGHT_GLSL, sightUniforms } from './sight.ts'

/**
 * One shader for everything the island is made of: ground, stone, metal and grass. A
 * graphics card needs about a third of a second to get to know a lit shader, nearly all
 * of it for light and shadow, which are the same for all four.
 */
export const Land = { Ground: 0, Stone: 1, Grass: 2 } as const
type Kind = (typeof Land)[keyof typeof Land]

/** The pictures all of them read. */
export type LandPictures = Record<'uStone' | 'uSandMap' | 'uNoiseMap' | 'uWaves' | 'uPaving' | 'uRelief', THREE.IUniform<THREE.Texture>>

export const landPictures = (textures: DetailTextures, plaza: PlazaMaps): LandPictures => ({
  uStone: { value: textures.stone },
  uSandMap: { value: textures.sand },
  uNoiseMap: { value: textures.noise },
  uWaves: { value: textures.waves },
  uPaving: { value: plaza.paving },
  uRelief: { value: plaza.relief },
})

export interface LandMaterial extends THREE.MeshStandardMaterial {
  userData: { uniforms: Record<string, THREE.IUniform> }
}

const VERTEX_HEAD = /* glsl */ `
/** Distance to the shore, on the ground. */
attribute float aShore;
/** Place on a blade of grass; place, direction and size of its tuft. */
attribute vec2 aSway;
attribute vec4 aTuft;
attribute float aBulk;
uniform sampler2D uNoiseMap;
uniform vec4 uPress[2];
uniform vec4 uAir[4];
/** Ground: distance to the shore. Grass: height on the blade, gust, dice. */
varying vec3 vLand;
`

const VERTEX_STEP = /* glsl */ `
vLand = vec3(aShore, 0., 0.);
if (LAND == ${Land.Grass}) {
  float time = uAir[3].w;
  vec3 root = aTuft.xyz;
  float gust = textureLod(uNoiseMap, root.xz * .02 + time * vec2(-.021, .012), 0.).r;
  float quick = sin(time * 3.1 + root.x * 1.7 + root.z * 1.3 + aSway.y * 9.);
  float h = aSway.x * aSway.x;
  vec2 push = vec2(-.8, .45) * (gust - .32) * 1.05 + vec2(.05, .035) * quick;
  float flat_ = 0.;
  for (int i = 0; i < 2; i++) {
    vec2 away = root.xz - uPress[i].xy;
    float d = length(away);
    float force = (1. - smoothstep(uPress[i].w * .35, uPress[i].w, d)) * uPress[i].z;
    push += away / max(d, .05) * force * .9;
    flat_ = max(flat_, force);
  }
  float c = cos(aTuft.w), s = sin(aTuft.w);
  vec3 blade = vec3(c * position.x + s * position.z, position.y, c * position.z - s * position.x);
  blade.xz = (blade.xz + push * h * .62) * 1.15;
  blade.y *= 1. - .22 * dot(push, push) * h - flat_ * .5 * aSway.x;
  // Ducks out of the way of a camera close to the ground.
  transformed = root + blade * aBulk * smoothstep(.9, 3.2, distance(root + vec3(0., .5, 0.), cameraPosition));
  vLand = vec3(aSway.x, gust, fract(root.x * 3.7 + root.z * 5.1 + aSway.y));
}
`

const FRAGMENT_HEAD = /* glsl */ `
varying vec3 vLand;
uniform sampler2D uStone, uNoiseMap;
vec3 landColor, landNormal, landGlow = vec3(0.);
float landRough, landMetal = 0., landShade = 0.;
`

/** Stone without texture coordinates: the detail is projected from three sides in world space. */
const STONE = /* glsl */ `
/** Repeats per metre, growth, waterline, relief. */
uniform vec4 uStoneSet;
uniform vec3 uMoss;
void stone(vec3 at, vec3 n) {
  vec3 w = pow(abs(n), vec3(5.));
  w /= w.x + w.y + w.z;
  vec3 q = at * uStoneSet.x;
  vec4 a = texture2D(uStone, q.zy + 3.1), b = texture2D(uStone, q.xz), c = texture2D(uStone, q.xy + 7.7);
  vec2 sa = a.xy * 2. - 1., sb = b.xy * 2. - 1., sc = c.xy * 2. - 1.;
  vec3 bump = vec3(0., sa.y, sa.x) * w.x + vec3(sb.x, 0., sb.y) * w.y + vec3(sc.x, sc.y, 0.) * w.z;
  float height = a.z * w.x + b.z * w.y + c.z * w.z;
  float wear = a.w * w.x + b.w * w.y + c.w * w.z;
  vec4 far = texture2D(uNoiseMap, (at.xz + at.y * .37) * .031);
  landNormal = normalize(n - bump * .85 * uStoneSet.w);
  landColor *= mix(.58, 1.28, smoothstep(.2, .85, height)) * mix(.8, 1.16, far.r);
  landColor *= mix(vec3(1.), vec3(1.07, .98, .86), wear);
  // Streaks where rain runs down the walls.
  float runs = texture2D(uNoiseMap, vec2((at.x + at.z) * .11, at.y * .012)).a;
  landColor *= 1. - .34 * smoothstep(.45, .75, runs) * (1. - w.y);
  float growth = smoothstep(.32, .78, landNormal.y * .72 + (far.g - .5) * .8 + (height - .5) * .35) * uStoneSet.y;
  landColor = mix(landColor, uMoss * (.55 + .8 * height), growth);
  float wet = 1. - smoothstep(uStoneSet.z - .3, uStoneSet.z + .35, at.y + (wear - .5) * .7);
  landColor *= mix(1., .42, wet);
  landRough = clamp(roughness + (height - .5) * .25 - wet * .5, .12, 1.);
  landMetal = metalness;
}
`

const GRASS = /* glsl */ `
uniform vec3 uGrassRoot, uGrassTip, uGrassSun;
void grass(vec3 at) {
  landColor = mix(uGrassRoot, uGrassTip, smoothstep(.05, .95, vLand.x)) * (.72 + .5 * vLand.z) * (.8 + .45 * vLand.y);
  landNormal = vec3(0., 1., 0.);
  landRough = roughness;
  // Blades between you and the sun light up.
  float through = pow(max(dot(normalize(at - cameraPosition), uAir[2].xyz), 0.), 5.);
  landGlow = uGrassTip * uGrassSun * (through * 1.1 + .05) * vLand.x * vLand.x;
}
`

const GROUND = /* glsl */ `
uniform sampler2D uPaving, uRelief, uSandMap, uWaves;
uniform vec3 uSandColor, uStoneColor, uSoil, uAccent;
/** Inlay glow and rage. */
uniform vec2 uRing;
/** Where the hero stands, and how large the spot under the feet is. */
uniform vec3 uFeet;
${PLAZA_CODE}
void ground(vec3 at, vec3 up) {
  vec2 p = at.xz;
  vec2 gx = dFdx(p), gy = dFdy(p);
  float px = max(length(gx), length(gy));
  float r = length(p);
  float time = uAir[3].w;

  vec3 albedo = vec3(0.), glow = vec3(0.);
  vec2 bump = vec2(0.);
  float rough = .95, metal = 0., cover = 1., hollow = 0.;

  // Paving, only where the beach leaves it free.
  if (r < PLAZA_HALF) {
    float k = .5 / PLAZA_HALF;
    vec4 paving = textureGrad(uPaving, p * k + .5, gx * k, gy * k);
    vec4 relief = textureGrad(uRelief, p * k + .5, gx * k, gy * k);
    float soft = clamp(px * 1.4, .012, .06);
    // Close by the distance draws a sharp edge, far away its average says how much of a line is in the pixel.
    float far = smoothstep(.025, .1, px);
    float gap = paving.b * JOINT.x - JOINT.y;
    float body = mix(smoothstep(.012, .062 + soft, gap), 1. - clamp((JOINT.x - JOINT.y - gap) * 3., 0., 1.), far);
    cover = max(relief.b, (1. - body) * .55);
    if (cover < .996) {
      vec4 grain = textureGrad(uStone, p * 1.13, gx * 1.13, gy * 1.13);
      albedo = uStoneColor * mix(vec3(1.), vec3(1.064, .984, .872), paving.g);
      albedo *= paving.r * TONE * mix(.86, 1.12, grain.z) * mix(.3, 1., body);
      rough = mix(.62, .9, grain.w) - .12 * step(r, 4.64);
      bump = (relief.xy * 2. - 1.) * SLOPE + (grain.xy * 2. - 1.) * .3;
      float gold = paving.a * LEAF.x;
      float leaf = min(gold * 7.8, 1.);
      // The great rings stay in sight from across the arena.
      if (r < 4.7) leaf = max(leaf, .8 - .8 * smoothstep(.03, .03 + px * 1.4, min(abs(r - 4.42), abs(r - 4.02))));
      else if (r > 11.9 && r < 13.1) leaf = max(leaf, 1. - smoothstep(.028, .028 + px * 1.4, min(abs(r - 12.14), abs(r - 12.86))));
      leaf = mix(smoothstep(LEAF.y - .6 * soft, LEAF.y + .6 * soft, gold), leaf, far);
      if (leaf > .002) {
        albedo = mix(albedo, vec3(.93, .63, .24), leaf);
        metal = leaf;
        rough = mix(rough, .31, leaf);
        // The compass wakes up with the rage, the ring of signs always glimmers.
        float run = .65 + .35 * sin(atan(p.y, p.x) * 3. - time * 1.1);
        glow = uAccent * leaf * (r < 8. ? uRing.y * .8 : uRing.x * mix(run, 1., uRing.y));
      }
    }
    hollow = relief.a * HOLLOW.x + HOLLOW.y;
  }

  if (cover > .004) {
    vec4 broad = textureGrad(uNoiseMap, p * .0173 + .31, gx * .0173, gy * .0173);
    vec4 mids = textureGrad(uNoiseMap, p * .071, gx * .071, gy * .071);
    vec4 sand = textureGrad(uSandMap, p * .135, gx * .135, gy * .135);
    vec4 sandFine = textureGrad(uSandMap, p.yx * .47 + .2, gx.yx * .47, gy.yx * .47);
    vec3 dune = uSandColor * mix(.72, 1.14, sand.z) * mix(.92, 1.08, sandFine.w) * mix(.88, 1.1, broad.g);
    vec2 duneBump = (sand.xy * 2. - 1.) * .8 + (sandFine.xy * 2. - 1.) * .32;
    // Soil under the grass.
    float soil = smoothstep(13.6, 16., r) * (1. - smoothstep(19.4, 20.8, r)) * smoothstep(.42, .62, mids.r * .6 + broad.g * .5);
    dune = mix(dune, uSoil * mix(.55, 1.1, sandFine.z), soil * .8);
    // A darker, damp rim where the drift meets the stone.
    float seam = cover * (1. - cover) * 4.;
    albedo = mix(albedo, dune, cover) * (1. - seam * .16);
    rough = mix(rough, .95, cover);
    metal *= 1. - cover;
    glow *= 1. - cover * .85;
    bump = mix(bump, duneBump, cover);

    // The surf: wet sand, a thin sheet that comes and goes, and its line of foam.
    if (vLand.x < 2.5) {
      float swell = sin(time * .55 + broad.r * 9.) * .34 + sin(time * .23 + 1.) * .16;
      float reach = vLand.x - .52 - swell - (mids.r - .5) * .7;
      float wet = 1. - smoothstep(.5, 1.9, vLand.x + (mids.r - .5) * 1.1);
      float sheet = 1. - smoothstep(-.05, .1, reach);
      albedo *= mix(1., .52, wet);
      rough = mix(rough, .42, wet);
      rough = mix(rough, .1, sheet);
      vec2 ripple = (textureGrad(uWaves, p * .23 + time * .012, gx * .23, gy * .23).xy * 2. - 1.) * .07;
      bump = mix(bump, ripple, sheet * .85);
      float lace = textureGrad(uWaves, p * .31 - p / max(r, 1.) * time * .02, gx * .31, gy * .31).w;
      float foam = smoothstep(.16, .0, abs(reach - .03)) * smoothstep(.12, .55, lace + .28);
      foam = max(foam, sheet * smoothstep(.5, .85, lace) * smoothstep(-.9, 0., reach) * .8);
      albedo = mix(albedo, vec3(.86, .9, .88), foam * .9);
      rough = mix(rough, .7, foam);
    }
  }

  // Still water in the hollows of the plaza mirrors the sky.
  float damp = smoothstep(.49, .59, hollow) * (1. - cover * .6);
  if (damp > .002) {
    float pool = smoothstep(.565, .6, hollow) * (1. - cover * .9);
    albedo *= 1. - damp * .42;
    rough = mix(rough, .34, damp * .7);
    vec2 ripple = (textureGrad(uWaves, p * .23 + time * .012, gx * .23, gy * .23).xy * 2. - 1.) * .035;
    bump = mix(bump, ripple, pool);
    rough = mix(rough, .045, pool);
    albedo *= 1. - pool * .55;
    metal *= 1. - pool;
  }

  landColor = max(albedo, vec3(0.));
  landRough = clamp(rough, .04, 1.);
  landMetal = metal;
  landGlow = glow;
  bump *= 1. - smoothstep(.05, .35, px) * .8;
  landNormal = normalize(up - vec3(bump.x, 0., bump.y) * .62);

  // A soft dark spot keeps the hero's feet on the ground.
  float near = length((p - uFeet.xy) / (vec2(.59, .48) * max(uFeet.z, .01)));
  if (near < 1.) landShade = .38 * (1. - near) * (1. - near * .35);
}
`

const LIT = /* glsl */ `const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight`
const LIT_BY = 'geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight'

/**
 * Cheaper light. The standard material works out a shiny highlight for every lamp on
 * every pixel, also on dry sand. Here the sun always shines back, the other lamps only
 * from what is wet or made of metal, and grass and dry rock do not mirror the sky.
 */
const LIGHT = /* glsl */ `
void RE_Direct_Land( const in IncidentLight directLight, ${LIT} ) {
  float lit = saturate( dot( geometryNormal, directLight.direction ) );
  if ( lit <= 0.0 ) return;
  vec3 falling = lit * directLight.color;
  reflectedLight.directDiffuse += falling * BRDF_Lambert( material.diffuseContribution );
  if ( lampAt == 0 || material.roughness < 0.6 || metalness > 0. ) {
    reflectedLight.directSpecular += falling * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ) * material.multiScatteringCompensation;
  }
}
void RE_IndirectDiffuse_Land( const in vec3 irradiance, ${LIT} ) {
  if ( SKY_MIRROR ) RE_IndirectDiffuse_Physical( irradiance, ${LIT_BY} );
  else reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );
}
void RE_IndirectSpecular_Land( const in vec3 radiance, const in vec3 clearcoatRadiance, ${LIT} ) {
  if ( SKY_MIRROR ) RE_IndirectSpecular_Physical( radiance, clearcoatRadiance, ${LIT_BY} );
}
#undef RE_Direct
#undef RE_IndirectDiffuse
#undef RE_IndirectSpecular
#define RE_Direct RE_Direct_Land
#define RE_IndirectDiffuse RE_IndirectDiffuse_Land
#define RE_IndirectSpecular RE_IndirectSpecular_Land
`

/** `sieved` is for ruins only: it thins them out where they hide the fight. */
export function createLandMaterial(
  kind: Kind,
  pictures: LandPictures,
  own: Record<string, THREE.IUniform>,
  settings: { roughness?: number; metalness?: number } = {},
  sieved = false,
): LandMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...settings }) as LandMaterial
  const uniforms = { ...pictures, ...own, ...(sieved ? sightUniforms : {}), uAir: airUniform, uLand: { value: kind } }
  material.userData = { uniforms }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    const which = sieved ? `#define LAND ${Land.Stone}` : 'uniform int uLand;\n#define LAND uLand'
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${which}${VERTEX_HEAD}${sieved ? `attribute vec3 aHome;\nvarying float vKeep;${SIGHT_GLSL}` : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX_STEP}${sieved ? 'vKeep = aHome.z > 0. ? inSight(aHome.xy, aHome.z) : 1.;' : ''}`)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        // `skylight.ts` does not look for a reflection nobody sees.
        `#include <common>\n${which}\n#define SKY_MIRROR ( LAND == ${Land.Ground} || metalness > 0. )${FRAGMENT_HEAD}${sieved ? `varying float vKeep;${SIEVE_GLSL}` : ''}`,
      )
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>${LIGHT}`)
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>${STONE}${sieved ? '' : GRASS + GROUND}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        ${sieved ? 'sieve(vKeep);' : ''}
        {
          // Place and direction in the world, worked back from what every material has.
          vec3 at = cameraPosition + (vec4(-vViewPosition, 0.) * viewMatrix).xyz;
          vec3 up = normalize((vec4(vNormal, 0.) * viewMatrix).xyz);
          landColor = diffuseColor.rgb;
          ${sieved ? 'stone(at, up);' : `if (LAND == ${Land.Stone}) stone(at, up);
          else if (LAND == ${Land.Grass}) grass(at);
          else ground(at, up);`}
          diffuseColor.rgb = landColor;
        }`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = landRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = landMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(landNormal, 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += landGlow;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(.004, .016, .03), landShade);\n#include <opaque_fragment>')
  }
  material.customProgramCacheKey = () => (sieved ? 'land-sieved' : 'land')
  return material
}

export interface StoneOptions {
  /** Repeats of the stone texture per metre. */
  scale?: number
  /** Growth on surfaces that face up, 0..1. */
  moss?: number
  mossColor?: THREE.ColorRepresentation
  /** Height up to which the sea keeps the stone wet. */
  waterline?: number
  roughness?: number
  /** Anything above 0 shines and mirrors the sky; plain rock does not and is cheaper to light. */
  metalness?: number
  relief?: number
}

/** Weathered stone or, with `metalness`, old bronze. Vertex colours carry the tint. */
export function createStoneMaterial(pictures: LandPictures, options: StoneOptions = {}): LandMaterial {
  const { scale = 0.42, moss = 0.35, waterline = 0.35, relief = 1, roughness = 0.88, metalness = 0 } = options
  const own = {
    uStoneSet: { value: new THREE.Vector4(scale, moss, waterline, relief) },
    uMoss: { value: new THREE.Color(options.mossColor ?? 0x7c7434) },
  }
  return createLandMaterial(Land.Stone, pictures, own, { roughness, metalness })
}

/** The same stone, in the same colours, that thins out where it hides the fight. */
export function createSievedTwin(pictures: LandPictures, whole: LandMaterial): LandMaterial {
  const { roughness, metalness, userData } = whole
  const { uStoneSet, uMoss } = userData.uniforms
  const twin = createLandMaterial(Land.Stone, pictures, { uStoneSet, uMoss }, { roughness, metalness }, true)
  twin.color = whole.color
  return twin
}
