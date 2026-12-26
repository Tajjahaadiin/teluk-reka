import * as THREE from 'three'

/** Vertex shader of everything that covers a whole picture. */
export const SCREEN = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0., 1.);
}`

/** Materials whose shaders are on their way to the graphics card. */
export type Batch = ReadonlySet<THREE.Material>

type Target = THREE.WebGLRenderTarget | null

interface Picture {
  readonly material: THREE.ShaderMaterial
  readonly target: THREE.WebGLRenderTarget
}

/**
 * Pictures made by the graphics card from nothing but a shader, and the queue of
 * everything it has to get to know. It builds shaders next to the game, but finishes
 * each one only when it is first used, one after the other. So things are used once,
 * where nobody sees it, while the rest of the world is still being made.
 */
export interface Painter {
  /** Starts to build the shader of a material that will paint into such a target. */
  begin(material: THREE.ShaderMaterial, target: Target): Batch
  /** Covers the target, or the screen, with a material. */
  paint(material: THREE.ShaderMaterial, target: Target): void
  /** Queues pictures that are painted only once. They keep their order: one may show another. */
  plan(pictures: readonly Picture[]): void
  /** Queues the first use of something, as soon as its shaders are ready. */
  queue(batch: Batch, use: () => void): void
  /** Takes one thing from the queue, if one is ready. Meant for the gaps between two steps of work. */
  advance(): boolean
  /** Works off the whole queue. */
  finish(): Promise<void>
  /** Resolves as soon as these shaders are built. */
  ready(batch: Batch): Promise<void>
}

const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

export function createPainter(renderer: THREE.WebGLRenderer): Painter {
  // One triangle larger than the picture: no seam along the diagonal.
  const triangle = new THREE.BufferGeometry()
  triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  triangle.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
  const screen = new THREE.Mesh(triangle)
  screen.frustumCulled = false
  const scene = new THREE.Scene()
  scene.add(screen)
  const camera = new THREE.Camera()
  const line: { batch: Batch; use(): void; planned: boolean }[] = []

  function isReady(batch: Batch) {
    for (const material of batch) {
      const { currentProgram } = renderer.properties.get(material) as { currentProgram?: { isReady(): boolean } }
      if (currentProgram && !currentProgram.isReady()) return false
    }
    return true
  }

  function begin(material: THREE.ShaderMaterial, target: Target): Batch {
    const before = renderer.getRenderTarget()
    screen.material = material
    // What a shader writes to is part of its recipe.
    renderer.setRenderTarget(target)
    const batch = renderer.compile(scene, camera)
    renderer.setRenderTarget(before)
    return batch
  }

  function paint(material: THREE.ShaderMaterial, target: Target) {
    screen.material = material
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
  }

  function advance() {
    let planned = false
    const at = line.findIndex(item => {
      const blocked = item.planned && planned
      planned ||= item.planned
      return !blocked && isReady(item.batch)
    })
    if (at < 0) return false
    const [item] = line.splice(at, 1)
    item.use()
    renderer.setRenderTarget(null)
    return true
  }

  return {
    begin,
    paint,
    plan(pictures) {
      const batch = new Set(pictures.flatMap(({ material, target }) => [...begin(material, target)]))
      const use = () => {
        for (const { material, target } of pictures) {
          paint(material, target)
          material.dispose()
        }
      }
      line.push({ batch, use, planned: true })
    },
    queue(batch, use) {
      line.push({ batch, use, planned: false })
    },
    advance,
    async finish() {
      while (line.length) if (!advance()) await pause(4)
    },
    async ready(batch) {
      while (!isReady(batch)) await pause(8)
    },
  }
}
