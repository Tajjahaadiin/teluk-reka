import * as THREE from 'three'
import { getCosmeticById, getWeaponSkinById } from '../cosmetics.ts'
import { makeWeapon } from '../heldWeapon.ts'
import { SCREEN } from '../stage/painter.ts'
import { FILM } from '../stage/post.ts'
import type { Stage } from '../stage/stage.ts'
import type { CosmeticId, CosmeticSlot, WeaponId, WeaponSkinId } from '../types.ts'
import { makePiece } from '../wearables.ts'
import type { Rig } from './piece.ts'

export type PortraitId = CosmeticId | WeaponSkinId

export interface Portraits {
  /** Puts the picture of an item on a canvas, at once or as soon as it is ready. */
  paint(canvas: HTMLCanvasElement, id: PortraitId): void
  /** Takes at most one new picture. Call once per frame while nobody is fighting. */
  step(): void
}

/** Where the photographer stands. */
interface View {
  readonly from: readonly [number, number, number]
  readonly up?: readonly [number, number, number]
  /** Only what lies in front of this length counts; long shafts leave the picture. */
  readonly beyond?: number
}

const WIDTH = 344
const HEIGHT = 240
/** Size of the hero's model in the world; cloth is cut for it. */
const BODY = 0.498

const SLOT_VIEWS: Record<CosmeticSlot, View> = {
  head: { from: [0.62, 0.32, 1] },
  back: { from: [-0.55, 0.22, -1] },
  emblem: { from: [0.62, 0.3, 1] },
  aura: { from: [0.34, 0.3, 1] },
}

const WEAPON_VIEWS: Record<WeaponId, View> = {
  fists: { from: [-0.75, 0.42, 0.9] },
  // Blades lie flat, so they are seen from above, tip towards the upper right.
  pulse_spear: { from: [0.12, 1, -0.1], up: [0.62, 0, 1], beyond: 0.86 },
  pulse_blaster: { from: [-1, 0.32, 0.55] },
  tide_blades: { from: [0.05, 1, 0.15], up: [0.75, 0, 1] },
  abyss_sword: { from: [0.12, 1, -0.1], up: [0.62, 0, 1], beyond: 0.3 },
  anchor_hammer: { from: [-0.9, 0.42, 0.25], up: [0, 1, -0.45], beyond: 0.95 },
}

const OWN_VIEWS: Partial<Record<PortraitId, View>> = {
  skin_rage_koiorg_spear: { from: [-1, 0.12, 0.12], up: [0, 1, -0.55], beyond: 0.8 },
  skin_gurtorg_spear: { from: [-0.35, 1, 0.1], up: [0.62, 0, 1], beyond: 0.8 },
  penyorg_shell: { from: [-0.5, 0.34, -1] },
  rage_storg_halo: { from: [-0.42, 0.12, -1] },
}

const FINISH = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap;
uniform vec2 uTexel;
${FILM}
void main() {
  vec4 c = texture2D(tMap, vUv);
  // What glows spills over its outline.
  vec3 spill = vec3(0.);
  for (int i = 0; i < 28; i++) {
    float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 28.) * 19.;
    vec3 s = min(texture2D(tMap, vUv + vec2(cos(a), sin(a)) * r * uTexel).rgb, vec3(6.));
    spill += max(s - .95, 0.) * (1.2 - r / 24.);
  }
  c.rgb += spill / 28. * .8;
  vec3 color = film(c.rgb * 1.12);
  float solid = clamp(max(c.a, max(color.r, max(color.g, color.b))), 0., 1.);
  color = clamp(color / max(solid, 1e-3), 0., 1.);
  color = mix(color * 12.92, 1.055 * pow(color, vec3(1. / 2.4)) - .055, step(.0031308, color));
  gl_FragColor = vec4(color, solid);
}`

/**
 * Photographs costumes and weapons for the wardrobe and the result card. The
 * pictures come from the very models the hero wears, one per frame, and are kept.
 */
export function createPortraits({ renderer, painter, scene: world }: Pick<Stage, 'renderer' | 'painter' | 'scene'>): Portraits {
  const scene = new THREE.Scene()
  scene.fog = world.fog
  // The same kinds of light as in the arena, so no shader has to be built twice.
  const key = new THREE.DirectionalLight(0xfff1dc, 3.1)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.bias = -0.0006
  key.shadow.normalBias = 0.012
  const rim = new THREE.DirectionalLight(0xffffff, 3.4)
  const bounce = new THREE.HemisphereLight(0xcfe0ff, 0x6b5a44, 0.9)
  const spots = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 4))
  scene.add(key, key.target, rim, rim.target, bounce, ...spots)

  const table = new THREE.Group()
  scene.add(table)
  const camera = new THREE.PerspectiveCamera(20, WIDTH / HEIGHT, 0.05, 60)
  const film = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, { type: THREE.HalfFloatType, samples: 4 })
  const print = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, { depthBuffer: false })

  const develop = new THREE.ShaderMaterial({
    vertexShader: SCREEN,
    fragmentShader: FINISH,
    uniforms: { tMap: { value: film.texture }, uTexel: { value: new THREE.Vector2(1 / WIDTH, 1 / HEIGHT) } },
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    toneMapped: false,
  })

  const ready = new Map<PortraitId, HTMLCanvasElement>()
  /** Cards without a picture yet, and those whose picture is on its way from the graphics card. */
  const waiting = new Map<PortraitId, Set<HTMLCanvasElement>>()
  const developing = new Map<PortraitId, Set<HTMLCanvasElement>>()

  function show(canvas: HTMLCanvasElement, picture: HTMLCanvasElement) {
    canvas.width = WIDTH
    canvas.height = HEIGHT
    canvas.getContext('2d')?.drawImage(picture, 0, 0)
    canvas.classList.add('ready')
  }

  /** Puts the item on the table and returns how to clear it again. */
  function lay(id: PortraitId): { view: View; clear(): void } | null {
    const skin = getWeaponSkinById(id as WeaponSkinId)
    if (skin) {
      const held = makeWeapon(skin.weapon, skin.id)
      table.add(held.root)
      for (let i = 0; i < 3; i++) held.update(1 / 60, 2.35, 1.35)
      return { view: OWN_VIEWS[id] ?? WEAPON_VIEWS[skin.weapon], clear: () => held.root.removeFromParent() }
    }
    const item = getCosmeticById(id as CosmeticId)
    if (!item) return null
    // A body without a body: only the joints a costume holds on to.
    const body = new THREE.Group()
    body.scale.setScalar(BODY)
    const chest = new THREE.Group()
    const head = new THREE.Group()
    head.position.y = 2.17
    chest.add(head)
    body.add(chest)
    table.add(body)
    const rig: Rig = { chest, head }
    const piece = makePiece(item.id, rig)
    const place = new THREE.Group()
    if (piece.shoulder) place.position.set(0.687, 1.266, 0.06)
    else if (item.slot === 'head') place.position.set(0, 0.86, 0.04)
    else if (item.slot === 'back') place.position.set(0, 1.05, -0.52)
    else if (item.slot === 'emblem') place.position.set(0, 1.08, 0.48)
    else place.position.set(0, 2.35, -0.18)
    ;(item.slot === 'head' ? head : chest).add(place)
    place.add(piece.root)
    scene.updateMatrixWorld(true)
    for (let i = 0; i < 6; i++) piece.update?.({ dt: 1 / 60, time: 2.35 + i / 60, ahead: 0, aside: 0, rise: 0, tumble: 0 })
    return {
      view: OWN_VIEWS[id] ?? SLOT_VIEWS[item.slot],
      clear() {
        piece.dispose?.()
        body.removeFromParent()
      },
    }
  }

  const at = new THREE.Vector3()
  const side = new THREE.Vector3()
  const above = new THREE.Vector3()
  const towards = new THREE.Vector3()
  const box = new THREE.Box3()
  const middle = new THREE.Vector3()

  function everyPoint(beyond: number, visit: (point: THREE.Vector3) => void) {
    table.traverse(node => {
      if (!(node instanceof THREE.Mesh) || node.userData.loose) return
      const position = node.geometry.getAttribute('position')
      const step = Math.max(1, Math.floor(position.count / 4000))
      for (let i = 0; i < position.count; i += step) {
        at.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld)
        if (at.z >= beyond) visit(at)
      }
    })
  }

  /** Frames the item tightly, whatever its shape. */
  function aim({ from, up = [0, 1, 0], beyond = -Infinity }: View) {
    scene.updateMatrixWorld(true)
    box.makeEmpty()
    everyPoint(beyond, point => box.expandByPoint(point))
    box.getCenter(middle)
    const reach = Math.max(0.2, box.getSize(side).length())
    camera.up.set(...up)
    camera.position.set(...from).normalize().multiplyScalar(reach * 3.4).add(middle)
    camera.lookAt(middle)
    camera.updateMatrixWorld(true)
    let left = Infinity
    let right = -Infinity
    let low = Infinity
    let high = -Infinity
    everyPoint(beyond, point => {
      point.applyMatrix4(camera.matrixWorldInverse)
      const x = point.x / -point.z
      const y = point.y / -point.z
      left = Math.min(left, x)
      right = Math.max(right, x)
      low = Math.min(low, y)
      high = Math.max(high, y)
    })
    const tall = Math.max((right - left) * (HEIGHT / WIDTH), high - low) * 0.56
    const wide = tall * (WIDTH / HEIGHT)
    const x = (left + right) / 2
    const y = (low + high) / 2
    const near = reach * 1.6
    camera.projectionMatrix.makePerspective((x - wide) * near, (x + wide) * near, (y + tall) * near, (y - tall) * near, near, reach * 6)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()

    // Lamps stand around the camera: key from the upper left, rim from behind.
    camera.matrixWorld.extractBasis(side, above, towards)
    const lamp = (light: THREE.DirectionalLight, a: number, b: number, c: number) => {
      light.target.position.copy(middle)
      light.position.copy(middle).addScaledVector(side, a * reach).addScaledVector(above, b * reach).addScaledVector(towards, c * reach)
    }
    lamp(key, -1.5, 2, 2.1)
    lamp(rim, 1.6, 1.1, -2)
    const shadow = key.shadow.camera
    shadow.left = shadow.bottom = -reach * 0.7
    shadow.right = shadow.top = reach * 0.7
    shadow.near = reach
    shadow.far = reach * 6
    shadow.updateProjectionMatrix()
  }

  function sweepTable() {
    table.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return
      node.geometry.dispose()
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) material.dispose()
    })
    table.clear()
  }

  function photograph(id: PortraitId): Promise<HTMLCanvasElement> | null {
    const item = lay(id)
    if (!item) return null
    aim(item.view)
    scene.environment = world.environment
    scene.environmentIntensity = 0.9
    const before = renderer.getRenderTarget()
    const clear = renderer.getClearAlpha()
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(film)
    renderer.render(scene, camera)
    painter.paint(develop, print)
    renderer.setRenderTarget(before)
    renderer.setClearAlpha(clear)
    item.clear()
    sweepTable()

    const pixels = new Uint8Array(WIDTH * HEIGHT * 4)
    return renderer.readRenderTargetPixelsAsync(print, 0, 0, WIDTH, HEIGHT, pixels).then(() => {
      const picture = document.createElement('canvas')
      picture.width = WIDTH
      picture.height = HEIGHT
      const pen = picture.getContext('2d')!
      const image = pen.createImageData(WIDTH, HEIGHT)
      // The graphics card stores the lowest row first.
      for (let y = 0; y < HEIGHT; y++) {
        const row = (HEIGHT - 1 - y) * WIDTH * 4
        image.data.set(pixels.subarray(row, row + WIDTH * 4), y * WIDTH * 4)
      }
      pen.putImageData(image, 0, 0)
      return picture
    })
  }

  return {
    paint(canvas, id) {
      const picture = ready.get(id)
      if (picture) {
        show(canvas, picture)
        return
      }
      const canvases = developing.get(id) ?? waiting.get(id) ?? new Set()
      canvases.add(canvas)
      if (!developing.has(id)) waiting.set(id, canvases)
    },
    step() {
      for (const [id, canvases] of waiting) {
        waiting.delete(id)
        // Cards that were closed again no longer need a picture.
        for (const canvas of canvases) if (!canvas.isConnected) canvases.delete(canvas)
        const work = canvases.size ? photograph(id) : null
        if (!work) continue
        developing.set(id, canvases)
        work
          .then(picture => {
            ready.set(id, picture)
            for (const canvas of canvases) show(canvas, picture)
          })
          .catch(() => {
            // Without a picture the card keeps its plain colour.
          })
          .finally(() => developing.delete(id))
        return
      }
    },
  }
}
