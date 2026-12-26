import * as THREE from 'three'
import { AIR, installAir } from './air.ts'
import { bakeDetailTextures, type DetailTextures } from './bake.ts'
import { installLights } from './light.ts'
import { moodOf, sunDirection, type Mood } from './moods.ts'
import { createPainter, type Batch, type Painter } from './painter.ts'
import { drawPlaza, type PlazaMaps } from './plaza.ts'
import { createPost, type Post, type PostLook, type ScreenFx } from './post.ts'
import { createSky } from './sky.ts'
import { createSkylight, installSkylight } from './skylight.ts'

export type Quality = 'high' | 'medium' | 'low'

interface QualityPlan {
  /** Upper limit for device pixels per CSS pixel. */
  ratio: number
  /** Extra edge smoothing on screens with large pixels; fine screens do without. */
  samples: number
  shadow: number
  /** The picture never gets rougher than this share of the full resolution. */
  lowest: number
}

const PLANS: Record<Quality, QualityPlan> = {
  high: { ratio: 1.5, samples: 4, shadow: 2048, lowest: 0.6 },
  medium: { ratio: 1.25, samples: 0, shadow: 1536, lowest: 0.6 },
  low: { ratio: 1, samples: 0, shadow: 1024, lowest: 0.5 },
}

const FLASHES = 2

export interface Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene: THREE.Scene
  readonly textures: DetailTextures
  readonly plaza: PlazaMaps
  readonly painter: Painter
  readonly post: Post
  readonly fx: ScreenFx
  readonly mood: Mood
  /** Light, sky, haze and picture colours of a territory (index from 0). */
  setMood(mapIndex: number): void
  /** Darkens the day while a boss rages. */
  setStorm(on: boolean): void
  /** A short burst of light in the world. */
  flash(color: THREE.ColorRepresentation, x: number, y: number, z: number, power: number, seconds: number, reach?: number): void
  setQuality(quality: Quality): void
  resize(width: number, height: number): void
  update(dt: number, time: number, focusX: number, focusZ: number): void
  /** Makes a part of the world known to the graphics card. Call it as soon as the part exists. */
  begin(part: THREE.Object3D): void
  /** Resolves once the graphics card has finished everything it was given. */
  settle(): Promise<void>
  /** The same for something that is only needed later, little by little while the game goes on. */
  warm(part: THREE.Object3D): Promise<void>
  render(camera: THREE.PerspectiveCamera, time: number): void
  /** Resolution share currently in use, 1 = full. */
  readonly scale: number
}

export function createStage(canvas: HTMLCanvasElement): Stage {
  const context = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' })
  if (!context) throw new Error('WebGL tidak tersedia.')
  installAir()
  installLights()
  installSkylight()

  const renderer = new THREE.WebGLRenderer({ canvas, context: context as WebGL2RenderingContext })
  // Asking for errors makes the page wait for every single shader.
  renderer.debug.checkShaderErrors = import.meta.env.DEV
  renderer.toneMapping = THREE.NoToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.info.autoReset = false

  const scene = new THREE.Scene()
  // The colour is not used: air.ts replaces the fog in every shader.
  scene.fog = new THREE.Fog(0xffffff)

  const skylight = createSkylight()
  scene.environment = skylight.mirror

  const sun = new THREE.DirectionalLight(0xffffff, 1)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: 4, far: 130 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.035
  sun.shadow.radius = 2.4
  // Light that leaks around the edges of whoever stands against the sun.
  const rim = new THREE.DirectionalLight(0xffffff, 0.5)
  const bounce = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.3)
  const lamps = new THREE.Group()
  lamps.add(sun, sun.target, rim, rim.target, bounce)
  scene.add(lamps)

  const flashes = Array.from({ length: FLASHES }, () => {
    const light = new THREE.PointLight(0xffffff, 0, 14, 1.7)
    lamps.add(light)
    return { light, power: 0, age: 1, life: 1 }
  })

  const painter = createPainter(renderer)
  const textures = bakeDetailTextures(renderer, painter)
  const plaza = drawPlaza(renderer, painter, textures)
  const post = createPost(renderer, painter)
  /** Looks at the arena like the title does, for pictures nobody sees. */
  const lens = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 400)
  lens.position.set(0, 1.9, 16.4)
  lens.lookAt(0, 1, 0)
  /** Shadow materials that are known, and a thing to try them on. */
  const shades = new Set<THREE.Material | undefined>()
  const twin = new THREE.Mesh()
  const sky = createSky(textures.noise)
  scene.add(sky.dome)
  begin(sky.dome)

  const fx: ScreenFx = { aberration: 0, damage: 0, grey: 0, black: 0, gold: 0 }
  const direction = new THREE.Vector3()
  const look: PostLook = {
    exposure: 1,
    shadow: new THREE.Color(),
    light: new THREE.Color(),
    saturation: 1,
    sunColor: new THREE.Color(),
    sunDirection: direction,
    shafts: 0.5,
    bloom: 0.5,
  }
  post.setLook(look)

  let mood = moodOf(0)
  let plan = PLANS.high
  let width = 2
  let height = 2
  let storm = 0
  let stormGoal = 0
  let scale = 1
  /** Set once the machine turned out too slow for the extra smoothing. */
  let lean = false
  let slowTime = 0
  let fastTime = 0
  let lastFrame = 0
  const haze = new THREE.Color()
  const glow = new THREE.Color()
  const dusk = new THREE.Color()

  /** Writes the haze; a storm pulls it closer and drains the sunlight. */
  function applyAir() {
    haze.setHex(mood.haze)
    glow.setHex(mood.glow).multiplyScalar(mood.glowPower)
    const dark = 1 - storm * 0.34
    AIR[0] = haze.r * dark
    AIR[1] = haze.g * dark
    AIR[2] = haze.b * dark
    AIR[3] = mood.density * (1 + storm * 0.35)
    AIR[4] = glow.r
    AIR[5] = glow.g
    AIR[6] = glow.b
    AIR[7] = 9
    AIR[8] = direction.x
    AIR[9] = direction.y
    AIR[10] = direction.z
    AIR[11] = 0.062
    AIR[12] = -0.26
    AIR[13] = 9
    AIR[14] = 0.93
    sun.intensity = mood.sunPower * (1 - storm * 0.22)
    look.exposure = mood.exposure * (1 - storm * 0.05)
    dusk.setHex(mood.shadow)
    look.shadow.copy(dusk)
  }

  function setMood(mapIndex: number) {
    mood = moodOf(mapIndex)
    direction.set(...sunDirection(mood))
    storm = stormGoal = 0
    sky.setMood(mood)
    sun.color.setHex(mood.sun)
    rim.color.setHex(mood.sky)
    rim.intensity = 0.55
    rim.position.set(-direction.x * 30, 16, -direction.z * 30)
    bounce.color.setHex(mood.sky)
    bounce.groundColor.setHex(mood.sand)
    bounce.intensity = 0.35 * mood.ambient
    look.sunColor.setHex(mood.sun)
    look.light.setHex(mood.light)
    look.saturation = mood.saturation
    look.shafts = mood.eclipse > 0 ? 0.3 : 0.52
    look.bloom = 0.42
    applyAir()
    skylight.paint(mood)
    scene.environmentIntensity = 0.85 * mood.ambient
  }

  function flash(color: THREE.ColorRepresentation, x: number, y: number, z: number, power: number, seconds: number, reach = 14) {
    // The light closest to going out makes way for the new one.
    let slot = flashes[0]
    for (const other of flashes) {
      if (other.power * (1 - other.age / other.life) < slot.power * (1 - slot.age / slot.life)) slot = other
    }
    slot.light.color.set(color)
    slot.light.position.set(x, y, z)
    slot.light.distance = reach
    slot.power = power
    slot.life = seconds
    slot.age = 0
  }

  function applySize() {
    const ratio = Math.min(devicePixelRatio, plan.ratio)
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    post.setSamples(lean || ratio >= 1.25 ? 0 : plan.samples)
    post.setSize(width * ratio, height * ratio, scale)
  }

  function resize(nextWidth: number, nextHeight: number) {
    width = nextWidth
    height = nextHeight
    applySize()
  }

  function setQuality(quality: Quality) {
    plan = PLANS[quality]
    scale = 1
    lean = false
    if (sun.shadow.mapSize.x !== plan.shadow) {
      sun.shadow.mapSize.set(plan.shadow, plan.shadow)
      sun.shadow.map?.dispose()
      sun.shadow.map = null
    }
    applySize()
  }

  /** Trades sharpness for smoothness, and back once there is time to spare. */
  function watchFrameTime(now: number) {
    const spent = now - lastFrame
    lastFrame = now
    if (spent <= 0 || spent > 120) return
    slowTime = spent > 19.5 ? slowTime + spent : Math.max(0, slowTime - spent * 0.6)
    fastTime = spent < 17.8 ? fastTime + spent : 0
    if (slowTime > 420 && (scale > plan.lowest || !lean)) {
      if (lean || post.target.samples === 0) scale = Math.max(plan.lowest, scale - 0.1)
      lean = true
      slowTime = fastTime = 0
      applySize()
    } else if (fastTime > 9000 && scale < 1) {
      scale = Math.min(1, scale + 0.1)
      fastTime = 0
      applySize()
    }
  }

  function update(dt: number, time: number, focusX: number, focusZ: number) {
    AIR[15] = time
    const goal = stormGoal
    if (Math.abs(goal - storm) > 0.001) {
      storm += (goal - storm) * Math.min(1, dt * 1.6)
      applyAir()
    }
    // The shadow map follows in whole texels, so its edges do not crawl.
    const texel = 54 / plan.shadow
    const x = Math.round((focusX * 0.4) / texel) * texel
    const z = Math.round((focusZ * 0.4) / texel) * texel
    sun.target.position.set(x, 0, z)
    sun.position.set(x + direction.x * 70, direction.y * 70, z + direction.z * 70)
    for (const slot of flashes) {
      if (slot.age >= slot.life) {
        slot.light.intensity = 0
        continue
      }
      slot.age += dt
      const left = Math.max(0, 1 - slot.age / slot.life)
      slot.light.intensity = slot.power * left * left
    }
  }

  /** Shadows have shaders of their own, which the library only builds when the first one falls. */
  function shade({ geometry, material, customDepthMaterial }: THREE.Mesh) {
    if (shades.has(customDepthMaterial) || Array.isArray(material)) return
    shades.add(customDepthMaterial)
    // The same settings as in the shadow pass, so that it finds this shader again: no haze, no sky, only lamps.
    twin.geometry = geometry
    twin.material = Object.assign(customDepthMaterial ?? new THREE.MeshDepthMaterial(), {
      side: THREE.BackSide,
      map: (material as THREE.MeshStandardMaterial).map,
    })
    renderer.compile(twin, lens, lamps as unknown as THREE.Scene)
  }

  /** The lamps are part of every recipe, so they have to be on stage by now. */
  function build(part: THREE.Object3D): Batch {
    renderer.setRenderTarget(post.target)
    part.traverse(node => {
      if (node instanceof THREE.Mesh && node.castShadow) shade(node)
    })
    const batch = renderer.compile(part, lens, scene)
    renderer.setRenderTarget(null)
    // Off to the graphics card now, not with the next picture.
    renderer.getContext().flush()
    return batch
  }

  function begin(part: THREE.Object3D) {
    painter.queue(build(part), () => solo(part))
    painter.advance()
  }

  /** Draws one thing alone, without shadows, into a picture that is painted over later. */
  function solo(node: THREE.Object3D) {
    const before: [THREE.Object3D, boolean][] = []
    const show = (object: THREE.Object3D, visible: boolean) => {
      before.push([object, object.visible])
      object.visible = visible
    }
    for (let at = node; at.parent; at = at.parent) {
      show(at, true)
      for (const other of at.parent.children) if (other !== at && other !== lamps) show(other, false)
    }
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(post.target)
    renderer.render(scene, lens)
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate = true
    for (const [object, visible] of before.reverse()) object.visible = visible
  }

  async function settle() {
    const gl = renderer.getContext() as WebGL2RenderingContext
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!done) return
    gl.flush()
    while (!gl.isContextLost() && gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise(resolve => setTimeout(resolve, 4))
    gl.deleteSync(done)
  }

  async function warm(part: THREE.Object3D) {
    const guest = !part.parent
    if (guest) {
      part.visible = false
      scene.add(part)
    }
    await painter.ready(build(part))
    const things: (THREE.Mesh | THREE.Points | THREE.Sprite)[] = []
    part.traverse(node => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Points || node instanceof THREE.Sprite) things.push(node)
    })
    const known = new Set<THREE.BufferGeometry>()
    for (const thing of things) {
      const { geometry, frustumCulled } = thing
      // What shares its shape is the same thing several times.
      if (known.has(geometry)) continue
      known.add(geometry)
      await new Promise(requestAnimationFrame)
      const crowd = geometry instanceof THREE.InstancedBufferGeometry ? geometry : null
      const count = crowd?.instanceCount ?? 1
      const range = geometry.drawRange.count
      // Nothing may be flying around yet; one of it is enough.
      if (crowd && count === 0) crowd.instanceCount = 1
      if (range === 0) geometry.drawRange.count = 6
      thing.frustumCulled = false
      solo(thing)
      thing.frustumCulled = frustumCulled
      if (crowd) crowd.instanceCount = count
      geometry.drawRange.count = range
    }
    if (guest) part.removeFromParent()
  }

  return {
    renderer,
    scene,
    textures,
    plaza,
    painter,
    post,
    fx,
    get mood() {
      return mood
    },
    get scale() {
      return scale
    },
    setMood,
    setStorm(on) {
      stormGoal = on ? 1 : 0
    },
    flash,
    setQuality,
    resize,
    update,
    begin,
    settle,
    warm,
    render(camera, time) {
      watchFrameTime(performance.now())
      renderer.info.reset()
      post.render(scene, camera, fx, time)
    },
  }
}
