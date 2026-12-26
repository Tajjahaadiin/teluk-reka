import * as THREE from 'three'
import { AIR } from './air.ts'
import type { Mood } from './moods.ts'

/**
 * The light of the whole sky on every surface. Three.js would photograph the sky as
 * a cube and blur it on the graphics card, which takes four more shaders and makes
 * every lit material a quarter slower to build. This sky is smooth, so the processor
 * finds the same light in a few milliseconds: nine colours for soft light from all
 * sides, and a small panorama, sharp to blurred, for reflections.
 */

/** Panorama sizes from a mirror to the roughest surface. */
const LEVELS = [[64, 32], [32, 16], [16, 8], [8, 4]] as const
/** Roughness between one panorama and the next. */
const STEP = 0.3
/** Soft light, shared by all materials the way `air.ts` shares the haze. */
const SOFT = new Float32Array(27)

let installed = false

/** Lets all lit materials read the light from here. Must run before the first one compiles. */
export function installSkylight() {
  if (installed) return
  installed = true
  const chunk = THREE.ShaderChunk as Record<string, string>
  chunk.envmap_common_pars_fragment = /* glsl */ `
#ifdef USE_ENVMAP
  uniform float envMapIntensity;
  uniform sampler2D envMap;
  uniform vec3 uSkyLight[9];
#endif`
  chunk.envmap_physical_pars_fragment = /* glsl */ `
#ifdef USE_ENVMAP
  vec3 getIBLIrradiance( const in vec3 normal ) {
    vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
    vec3 light = uSkyLight[0] + uSkyLight[1] * n.y + uSkyLight[2] * n.z + uSkyLight[3] * n.x
      + uSkyLight[4] * n.x * n.y + uSkyLight[5] * n.y * n.z + uSkyLight[6] * ( 3. * n.z * n.z - 1. )
      + uSkyLight[7] * n.x * n.z + uSkyLight[8] * ( n.x * n.x - n.y * n.y );
    return max( light, vec3( 0. ) ) * envMapIntensity;
  }
  vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
    #ifdef SKY_MIRROR
      if ( ! ( SKY_MIRROR ) ) return vec3( 0. );
    #endif
    // Rough surfaces gather light from around their normal, not from behind themselves.
    vec3 d = normalize( mix( reflect( - viewDir, normal ), normal, pow4( roughness ) ) );
    d = transformDirectionByInverseViewMatrix( d, viewMatrix );
    vec2 at = vec2( atan( d.z, d.x + 1e-6 ) * .15915494, asin( clamp( d.y, -1., 1. ) ) * .31830989 ) + .5;
    return textureLod( envMap, at, roughness * ${(1 / STEP).toFixed(4)} ).rgb * envMapIntensity;
  }
#endif`
  for (const shader of Object.values(THREE.ShaderLib)) {
    if (shader.uniforms && 'envMap' in shader.uniforms) shader.uniforms.uSkyLight = { value: SOFT }
  }
}

const smooth = THREE.MathUtils.smoothstep

/** Directions from which a surface of this roughness gathers light, seen from its mirror direction: x, y, z, weight. */
function lobe(roughness: number): number[] {
  if (roughness === 0) return [0, 0, 1, 1]
  const rays: number[] = []
  const rings = 7
  const spokes = 9
  const spread = roughness ** 4
  for (let i = 0; i < rings; i++) {
    const u = (i + 0.5) / rings
    // Light arrives at twice the angle of the little mirror that turns it.
    const up = (2 * (1 - u)) / (1 + (spread - 1) * u) - 1
    if (up <= 0) continue
    const out = Math.sqrt(1 - up * up)
    for (let k = 0; k < spokes; k++) {
      const a = ((k + (i % 2) * 0.5) / spokes) * Math.PI * 2
      rays.push(Math.cos(a) * out, Math.sin(a) * out, up, up)
    }
  }
  return rays
}

export interface Skylight {
  /** Goes into `scene.environment`. */
  readonly mirror: THREE.DataTexture
  paint(mood: Mood): void
}

export function createSkylight(): Skylight {
  const levels = LEVELS.map(([width, height]) => ({ width, height, data: new Uint16Array(width * height * 4) }))
  const mirror = new THREE.DataTexture(levels[0].data, levels[0].width, levels[0].height, THREE.RGBAFormat, THREE.HalfFloatType)
  mirror.mipmaps = levels
  mirror.wrapS = THREE.RepeatWrapping
  mirror.minFilter = THREE.LinearMipmapLinearFilter
  mirror.magFilter = THREE.LinearFilter
  // Already blurred by roughness: Three.js hands it to the materials as it is.
  mirror.isPMREMTexture = true

  const lobes = LEVELS.map((_, i) => lobe(i * STEP))
  const color = new THREE.Color()
  const sky = [0, 0, 0]
  const zenith = [0, 0, 0]
  const sun = [0, 0, 0]
  const ground = [0, 0, 0]
  const seen = [0, 0, 0]
  let painted: Mood | null = null

  /** Adds what lies in a direction: `SKY_GLSL` without clouds and stars, and sand below the horizon. */
  function look(x: number, y: number, z: number, weight: number) {
    const high = Math.max(y, 0)
    const flat = high * 0.35
    const towards = Math.max((x * AIR[8] + flat * AIR[9] + z * AIR[10]) / (Math.hypot(x, flat, z) || 1), 0)
    const glow = 0.68 * towards ** AIR[7] + 0.15 * towards * towards
    const up = smooth(high, 0.1, 0.78)
    const clear = smooth(high, 0, 0.34)
    const below = 1 - smooth(y, -0.25, 0.02)
    const beam = 0.5 * Math.max(x * AIR[8] + y * AIR[9] + z * AIR[10], 0) ** 26 * (1 - below)
    for (let i = 0; i < 3; i++) {
      const haze = AIR[i] + AIR[4 + i] * glow
      const open = haze + (sky[i] + (zenith[i] - sky[i]) * up - haze) * clear
      seen[i] += (open + (ground[i] - open) * below + sun[i] * beam) * weight
    }
  }

  /** Adds one patch of the sky to the soft light: spherical harmonics, spread over the half sphere each patch lights. */
  function gather(x: number, y: number, z: number, size: number) {
    const share = [
      1 / 4, y / 2, z / 2, x / 2,
      (15 / 16) * x * y, (15 / 16) * y * z, (5 / 64) * (3 * z * z - 1), (15 / 16) * x * z, (15 / 64) * (x * x - y * y),
    ]
    for (let k = 0; k < 9; k++) for (let i = 0; i < 3; i++) SOFT[k * 3 + i] += seen[i] * share[k] * size
  }

  function paint(mood: Mood) {
    if (mood === painted) return
    painted = mood
    color.setHex(mood.sky).toArray(sky)
    color.setHex(mood.zenith).toArray(zenith)
    color.setHex(mood.sun).toArray(sun)
    color.setHex(mood.sand).multiplyScalar(0.34).toArray(ground)
    SOFT.fill(0)
    levels.forEach(({ width, height, data }, level) => {
      const rays = lobes[level]
      const patch = ((Math.PI * 2) / width) * (Math.PI / height)
      for (let row = 0; row < height; row++) {
        const rise = ((row + 0.5) / height - 0.5) * Math.PI
        const y = Math.sin(rise)
        const flat = Math.cos(rise)
        for (let column = 0; column < width; column++) {
          const turn = ((column + 0.5) / width - 0.5) * Math.PI * 2
          const cos = Math.cos(turn)
          const sin = Math.sin(turn)
          const x = cos * flat
          const z = sin * flat
          let total = 0
          seen[0] = seen[1] = seen[2] = 0
          for (let i = 0; i < rays.length; i += 4) {
            const [a, b, c, weight] = [rays[i], rays[i + 1], rays[i + 2], rays[i + 3]]
            look(x * c - sin * a - cos * y * b, y * c + flat * b, z * c + cos * a - sin * y * b, weight)
            total += weight
          }
          const o = (row * width + column) * 4
          for (let i = 0; i < 3; i++) data[o + i] = THREE.DataUtils.toHalfFloat(seen[i] / total)
          if (level === 0) gather(x, y, z, flat * patch)
        }
      }
    })
    mirror.needsUpdate = true
  }

  return { mirror, paint }
}
