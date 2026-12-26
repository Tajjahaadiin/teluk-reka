import * as THREE from 'three'

/**
 * One shader for everybody in the arena: hero, clothes, weapons and all bosses. A
 * graphics card needs about a quarter of a second to build a lit shader, and the cast
 * would ask for more than twenty of them, some again in every territory. So whatever a
 * material does without, such as a picture or flat faces, is switched off by a number
 * and not by another shader.
 */

/** Stands in for the pictures a material does not have. */
const BLANK = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
BLANK.needsUpdate = true

const VERTEX_HEAD = /* glsl */ `
attribute vec4 finish; // metal, roughness, glow, flex; on cloth 1 for the inside
uniform vec4 uMake; // flat faces, coloured corners, crafted (2 glass), cloth
uniform vec4 uBodyOrigin; // where the body stands, how finely it burns away
uniform vec2 uCraftLight;
uniform vec3 uCraftBend, uCraftRipple;
uniform vec2 uCraftWave;
varying vec4 vFinish;
varying vec3 vCraftAt, vBodyAt;
`

const FRAGMENT_HEAD = /* glsl */ `
uniform vec4 uMake;
uniform vec4 uBodyState; // flash, dissolve, rim strength, seconds
uniform vec3 uBodyRim, uBodyFlash, uLining;
uniform vec2 uCraftLight;
varying vec4 vFinish;
varying vec3 vCraftAt, vBodyAt;
float bodyHash(vec3 p) {
  p = fract(p * .3183099 + .1);
  p *= 17.;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float bodyNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3. - 2. * f);
  return mix(mix(mix(bodyHash(i), bodyHash(i + vec3(1, 0, 0)), f.x), mix(bodyHash(i + vec3(0, 1, 0)), bodyHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(bodyHash(i + vec3(0, 0, 1)), bodyHash(i + vec3(1, 0, 1)), f.x), mix(bodyHash(i + vec3(0, 1, 1)), bodyHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`

/** What is added after each of Three.js's own steps. */
const VERTEX_STEPS: Record<string, string> = {
  color_vertex: /* glsl */ `
    if (uMake.y < .5) vColor = vec4(1.);`,
  begin_vertex: /* glsl */ `
    vFinish = finish;
    vCraftAt = position;
    if (uMake.z > .5) {
      transformed += finish.w * finish.w * (uCraftBend + uCraftRipple * sin(uCraftLight.y * uCraftWave.y - finish.w * uCraftWave.x + position.y * 2.));
    }`,
  project_vertex: /* glsl */ `
    vBodyAt = ((modelMatrix * vec4(transformed, 1.)).xyz - uBodyOrigin.xyz) * uBodyOrigin.w;`,
}

const FRAGMENT_STEPS: Record<string, string> = {
  clipping_planes_fragment: /* glsl */ `
    float bodyBurn = 0.;
    if (uBodyState.y > .001) {
      // Leaves from the top, a little sooner on the side the wind comes from.
      float keep = bodyNoise(vBodyAt * 3.1) * .55 + bodyNoise(vBodyAt * 9.7 + 4.) * .3 + clamp(.42 - vBodyAt.y * .12 - vBodyAt.z * .05, 0., .5) * .5;
      float edge = keep - uBodyState.y * 1.16;
      if (edge < 0.) discard;
      bodyBurn = smoothstep(.13, 0., edge) * smoothstep(0., .06, uBodyState.y);
    }`,
  color_fragment: /* glsl */ `
    if (uMake.w > .5) {
      // Cloth ends where its picture does, and its inside has a colour of its own.
      if (diffuseColor.a < .5) discard;
      if (vFinish.x > .5) diffuseColor.rgb = uLining * (.62 + .8 * dot(diffuseColor.rgb, vec3(.3, .5, .2)));
    }
    float craftWear = 0., craftMetal = 0., craftAge = 0.;
    if (uMake.z > .5) {
      // Old metal: darker, duller patches where hands and salt have been.
      craftWear = bodyNoise(vCraftAt * 11.) * .6 + bodyNoise(vCraftAt * 37. + 5.) * .4;
      craftMetal = clamp(vFinish.x, 0., 1.);
      // Polished pieces are cared for and stay clean.
      craftAge = craftMetal * smoothstep(.2, .34, vFinish.y);
      diffuseColor.rgb *= 1. - craftAge * .4 * smoothstep(.46, .78, craftWear);
    }`,
  roughnessmap_fragment: /* glsl */ `
    if (uMake.z > .5) roughnessFactor = clamp(vFinish.y + (.1 * craftMetal + .4 * craftAge) * (craftWear - .42), .06, 1.);`,
  metalnessmap_fragment: /* glsl */ `
    if (uMake.z > .5) metalnessFactor = craftMetal;`,
  normal_fragment_begin: /* glsl */ `
    if (uMake.x > .5) normal = nonPerturbedNormal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));`,
  normal_fragment_maps: /* glsl */ `
    if (bumpScale == 0.) normal = nonPerturbedNormal;`,
  emissivemap_fragment: /* glsl */ `
    if (uMake.z > .5) {
      totalEmissiveRadiance += vColor.rgb * max(vFinish.z, 0.) * uCraftLight.x * (.88 + .12 * sin(uCraftLight.y * 2.3 + vCraftAt.y * 5. + vCraftAt.x * 3.));
    }
    float bodyRim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.6);
    if (uMake.z > 1.5) {
      // Glass thickens towards its outline and wherever it glows.
      float brink = 1. - abs(dot(normal, normalize(vViewPosition)));
      diffuseColor.a = clamp(diffuseColor.a * (.55 + .9 * vFinish.z) + brink * brink * .75, 0., .96);
      totalEmissiveRadiance += vColor.rgb * brink * brink * .5 * uCraftLight.x;
    }
    totalEmissiveRadiance += uBodyFlash * uBodyState.x * (.16 + bodyRim * 1.5);
    totalEmissiveRadiance += uBodyRim * uBodyState.z * bodyRim * (.75 + .25 * sin(uBodyState.w * 7. - vBodyAt.y * 5.));
    totalEmissiveRadiance += vec3(3.2, 1.75, .5) * bodyBurn * bodyBurn;
    diffuseColor.rgb *= 1. - bodyBurn * .8;`,
}

function extend(shader: string, head: string, steps: Record<string, string>): string {
  for (const [name, code] of Object.entries(steps)) shader = shader.replace(`#include <${name}>`, `#include <${name}>${code}`)
  return head + shader
}

/** Values that all materials of one character share. */
interface Shared {
  uBodyState: THREE.Vector4
  uBodyRim: THREE.Color
  uBodyFlash: THREE.Color
  uBodyOrigin: THREE.Vector4
}

/** What only some materials have. */
export interface Traits {
  /** Metal, roughness, glow and flex come from the corners of the mesh: see `gear/craft.ts`. */
  craft?: { light: THREE.Vector2; bend: THREE.Vector3; ripple: THREE.Vector3; wave: THREE.Vector2 }
  /** See-through where it is looked at squarely, denser towards the outline. */
  glass?: boolean
  /** Cloth of `gear/cloth.ts`, with this colour on its inside. */
  lining?: THREE.Color
}

const still = (): Shared => ({
  uBodyState: new THREE.Vector4(),
  uBodyRim: new THREE.Color(),
  uBodyFlash: new THREE.Color(),
  uBodyOrigin: new THREE.Vector4(0, 0, 0, 1),
})
const STILL = still()
const NO_CRAFT = { light: new THREE.Vector2(), bend: new THREE.Vector3(), ripple: new THREE.Vector3(), wave: new THREE.Vector2() }
const NO_LINING = new THREE.Color()

/** Materials that use the shared shader, with the values each of them points at. */
const cast = new WeakMap<THREE.Material, { [K in keyof Shared]: THREE.IUniform<Shared[K]> }>()

/** Moves a lit material over to the shared shader. */
export function joinCast(material: THREE.MeshStandardMaterial, { craft, lining, glass }: Traits = {}) {
  if (cast.has(material)) return
  const make = new THREE.Vector4(material.flatShading ? 1 : 0, material.vertexColors ? 1 : 0, craft ? (glass ? 2 : 1) : 0, lining ? 1 : 0)
  material.flatShading = false
  material.vertexColors = true
  material.map ??= BLANK
  material.roughnessMap ??= BLANK
  material.emissiveMap ??= BLANK
  if (!material.bumpMap) {
    material.bumpMap = BLANK
    material.bumpScale = 0
  }
  const { light, bend, ripple, wave } = craft ?? NO_CRAFT
  const shared = {
    uBodyState: { value: STILL.uBodyState },
    uBodyRim: { value: STILL.uBodyRim },
    uBodyFlash: { value: STILL.uBodyFlash },
    uBodyOrigin: { value: STILL.uBodyOrigin },
  }
  const own = {
    uMake: { value: make },
    uLining: { value: lining ?? NO_LINING },
    uCraftLight: { value: light },
    uCraftBend: { value: bend },
    uCraftRipple: { value: ripple },
    uCraftWave: { value: wave },
  }
  cast.set(material, shared)
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared, own)
    shader.vertexShader = extend(shader.vertexShader, VERTEX_HEAD, VERTEX_STEPS)
    shader.fragmentShader = extend(shader.fragmentShader, FRAGMENT_HEAD, FRAGMENT_STEPS)
  }
  material.customProgramCacheKey = () => 'cast'
  material.needsUpdate = true
}

/** Light and dissolve shared by every part of one character. */
export interface BodyLook {
  /** Flash after a blow, 0..1. */
  flash: number
  /** 0 whole, 1 gone. */
  fade: number
  /** Glow around the outline. */
  rim: number
  readonly rimColor: THREE.Color
  /** Where the body stands, so the dissolve sticks to it. */
  readonly origin: THREE.Vector3
  /** Prepares all lit materials below a node. */
  patch(node: THREE.Object3D): void
  /** Copies the values above to the graphics card. */
  apply(time: number): void
}

/** `detail` makes the dissolve finer, for bodies smaller than a boss. */
export function createBodyLook({ flash = 0xffe9c8, detail = 1 }: { flash?: number; detail?: number } = {}): BodyLook {
  const shared = still()
  shared.uBodyFlash.setHex(flash)
  shared.uBodyRim.setRGB(1, 1, 1)
  const look: BodyLook = {
    flash: 0,
    fade: 0,
    rim: 0,
    rimColor: shared.uBodyRim,
    origin: new THREE.Vector3(),
    patch(node) {
      node.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          if (!(material instanceof THREE.MeshStandardMaterial)) continue
          joinCast(material)
          const uniforms = cast.get(material)!
          uniforms.uBodyState.value = shared.uBodyState
          uniforms.uBodyRim.value = shared.uBodyRim
          uniforms.uBodyFlash.value = shared.uBodyFlash
          uniforms.uBodyOrigin.value = shared.uBodyOrigin
        }
      })
    },
    apply(time) {
      shared.uBodyState.set(look.flash, look.fade, look.rim, time)
      shared.uBodyOrigin.set(look.origin.x, look.origin.y, look.origin.z, detail)
    },
  }
  return look
}
