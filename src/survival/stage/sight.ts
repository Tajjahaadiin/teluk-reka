import * as THREE from 'three'

/**
 * Keeps the fight in view at the edge of the arena: a pillar or brazier between
 * the camera and the fighters, or right in front of the camera, thins out as a
 * whole. Seen from above this is a question of circles and lines.
 */

/** Closer to the middle than this nothing can stand in the way (metres). */
const EDGE = 18.5
const FADE_RATE = 7

const goals = [new THREE.Vector3(), new THREE.Vector3()]
const strength = { value: 0 }

export const sightUniforms: Record<string, THREE.IUniform> = {
  uGoals: { value: goals },
  uSieve: strength,
}

/** `inSight(place, size)`: 1 for what may stay, 0 for what hides the fight. `place` is x and z of its axis. */
export const SIGHT_GLSL = /* glsl */ `
uniform vec3 uGoals[2];
uniform float uSieve;
float inSight(vec2 place, float size) {
  vec2 p = place - cameraPosition.xz;
  float keep = smoothstep(.5, 2.2, length(p) - size);
  for (int i = 0; i < 2; i++) {
    float wide = uGoals[i].z;
    if (wide <= 0.) continue;
    vec2 to = uGoals[i].xy - cameraPosition.xz;
    float away = max(length(to), .01);
    float along = dot(p, to) / away;
    float aside = length(p - to * along / away) - size;
    float hides = (1. - smoothstep(wide * .55, wide * 1.3, aside)) * step(0., along + size) * (1. - smoothstep(-.5, .5, along - away + size));
    keep = min(keep, 1. - hides);
  }
  return mix(1., keep, uSieve);
}`

/** `sieve(share)` throws away the rest of the pixels, evenly spread. */
export const SIEVE_GLSL = /* glsl */ `
void sieve(float keep) {
  if (keep < .002 + .996 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
}`

export interface Fighter {
  x: number
  z: number
  radius: number
}

/** Call once a frame after the camera has moved. Returns whether anything has to thin out. */
export function followSight(dt: number, camera: THREE.Camera | null, hero?: Fighter, foe?: Fighter | null): boolean {
  const wanted = camera && hero && Math.hypot(camera.position.x, camera.position.z) > EDGE ? 1 : 0
  strength.value += (wanted - strength.value) * (1 - Math.exp(-FADE_RATE * dt))
  if (hero) goals[0].set(hero.x, hero.z, hero.radius)
  if (foe) goals[1].set(foe.x, foe.z, foe.radius)
  else goals[1].z = 0
  if (strength.value < 0.004) strength.value = 0
  return strength.value > 0
}
