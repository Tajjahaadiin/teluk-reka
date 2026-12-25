import * as THREE from 'three'

/**
 * Camera-to-player cutaway for scene objects.
 *
 * A shader-side discard removes fragments of intervening scenery that sit close
 * to the segment between the camera and the player. It patches render
 * materials only; shadow depth materials are untouched, so cast shadows stay
 * intact. Instanced meshes work through USE_INSTANCING in the injected vertex
 * code. Large flat ground meshes are skipped by the caller's `skip` predicate.
 */
export interface OcclusionOptions {
  /** Return true for meshes that must never be cut away (ground, water...). */
  skip?: (mesh: THREE.Mesh) => boolean
  /** Radius around the camera-to-player segment, in world units. */
  radius?: number
}

const UNIFORM_KEYS = ['uOcclusionCam', 'uOcclusionPlayer', 'uOcclusionRadius'] as const

const VERTEX_PARS = `
varying vec3 vOcclusionWorld;
`

const VERTEX_PROJECT = `
vec4 occlusionLocal = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
occlusionLocal = instanceMatrix * occlusionLocal;
#endif
vOcclusionWorld = (modelMatrix * occlusionLocal).xyz;
`

const FRAGMENT_PARS = `
varying vec3 vOcclusionWorld;
uniform vec3 uOcclusionCam;
uniform vec3 uOcclusionPlayer;
uniform float uOcclusionRadius;
`

const FRAGMENT_DISCARD = `
{
  vec3 occlusionSeg = uOcclusionPlayer - uOcclusionCam;
  float occlusionLen2 = max(dot(occlusionSeg, occlusionSeg), 1e-6);
  float occlusionT = clamp(dot(vOcclusionWorld - uOcclusionCam, occlusionSeg) / occlusionLen2, 0.0, 1.0);
  vec3 occlusionClosest = uOcclusionCam + occlusionSeg * occlusionT;
  float occlusionDist = distance(vOcclusionWorld, occlusionClosest);
  float occlusionRadius = uOcclusionRadius * (1.0 - 0.45 * occlusionT);
  if (occlusionDist < occlusionRadius) discard;
}
`

export function createOcclusion(scene: THREE.Scene, options: OcclusionOptions = {}) {
  const radius = options.radius ?? 1.25
  const skip = options.skip
  const uniforms = {
    uOcclusionCam: { value: new THREE.Vector3() },
    uOcclusionPlayer: { value: new THREE.Vector3() },
    uOcclusionRadius: { value: radius },
  }
  const patched = new WeakSet<THREE.Material>()

  function patch(material: THREE.Material) {
    if (patched.has(material)) return
    // Custom shaders (sky, sea surface, ripples) and sprites are left alone.
    if (
      !(material instanceof THREE.MeshStandardMaterial) &&
      !(material instanceof THREE.MeshLambertMaterial) &&
      !(material instanceof THREE.MeshPhongMaterial) &&
      !(material instanceof THREE.MeshBasicMaterial)
    ) return
    // Respect existing hooks (collectible glow billboards) instead of clobbering them.
    if (material.onBeforeCompile && material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return
    patched.add(material)

    material.onBeforeCompile = shader => {
      for (const key of UNIFORM_KEYS) shader.uniforms[key] = uniforms[key]
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_PROJECT}`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
        .replace('void main() {', `void main() {\n${FRAGMENT_DISCARD}`)
    }
    material.customProgramCacheKey = () => 'adventure-occlusion-v1'
    material.needsUpdate = true
  }

  scene.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !mesh.material) return
    if (skip?.(mesh)) return
    if (Array.isArray(mesh.material)) mesh.material.forEach(patch)
    else patch(mesh.material)
  })

  const cam = uniforms.uOcclusionCam.value
  const player = uniforms.uOcclusionPlayer.value

  return {
    uniforms,
    update(camera: THREE.Camera, playerPoint: THREE.Vector3) {
      cam.copy(camera.position)
      player.copy(playerPoint)
    },
  }
}
