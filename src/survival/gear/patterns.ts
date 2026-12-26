import * as THREE from 'three'
import { seeded } from '../stage/shapes.ts'

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const surface = document.createElement('canvas')
  surface.width = width
  surface.height = height
  // Drawn by the processor: the graphics card has the shaders of the arena to build.
  return [surface, surface.getContext('2d', { willReadFrequently: true })!]
}

function texture(surface: HTMLCanvasElement): THREE.CanvasTexture {
  const map = new THREE.CanvasTexture(surface)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

/** Threads, fading and salt stains on dyed cloth. */
function weave(ctx: CanvasRenderingContext2D, width: number, height: number, random: () => number) {
  for (let i = 0; i < 900; i++) {
    const upright = random() < 0.6
    ctx.fillStyle = random() < 0.5 ? `rgba(255,240,220,${random() * 0.035})` : `rgba(0,0,10,${random() * 0.09})`
    if (upright) ctx.fillRect(random() * width, random() * height, 1 + random(), 30 + random() * 160)
    else ctx.fillRect(random() * width, random() * height, 20 + random() * 90, 1 + random())
  }
  for (let i = 0; i < 14; i++) {
    const x = random() * width
    const y = random() * height
    const r = 30 + random() * 90
    const stain = ctx.createRadialGradient(x, y, 0, x, y, r)
    stain.addColorStop(0, random() < 0.5 ? 'rgba(255,235,205,.07)' : 'rgba(0,0,12,.16)')
    stain.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = stain
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
}

/** Rolling waves in the manner of batik, along x from 0 to `length`. */
function waves(ctx: CanvasRenderingContext2D, length: number, size: number) {
  const n = Math.round(length / (size * 1.25))
  const step = length / n
  for (let i = 0; i < n; i++) {
    ctx.save()
    ctx.translate(i * step, 0)
    ctx.beginPath()
    ctx.moveTo(0, size * 0.42)
    ctx.bezierCurveTo(step * 0.32, size * 0.42, step * 0.34, -size * 0.42, step * 0.74, -size * 0.36)
    ctx.bezierCurveTo(step * 1.06, -size * 0.3, step * 0.98, size * 0.16, step * 0.74, size * 0.1)
    ctx.bezierCurveTo(step * 0.6, size * 0.05, step * 0.66, -size * 0.12, step * 0.78, -size * 0.08)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(step * 0.28, -size * 0.28, size * 0.07, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}

/** The great coral as a sign: a trunk that keeps dividing. */
function coralSign(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, random: () => number) {
  const branch = (bx: number, by: number, angle: number, length: number, width: number, depth: number) => {
    const ex = bx + Math.sin(angle) * length
    const ey = by - Math.cos(angle) * length
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(bx, by)
    ctx.quadraticCurveTo(bx + Math.sin(angle * 0.6) * length * 0.5, by - Math.cos(angle * 0.6) * length * 0.55, ex, ey)
    ctx.stroke()
    if (depth === 0) return
    const spread = 0.3 + 0.12 * random()
    branch(ex, ey, angle - spread, length * 0.74, width * 0.68, depth - 1)
    branch(ex, ey, angle + spread, length * 0.74, width * 0.68, depth - 1)
    if (depth > 2) branch(ex, ey, angle * 0.5, length * 0.66, width * 0.6, depth - 2)
  }
  ctx.lineCap = 'round'
  branch(x, y, 0, size * 0.27, size * 0.05, 5)
  ctx.lineWidth = size * 0.014
  ctx.beginPath()
  ctx.arc(x, y - size * 0.5, size * 0.58, Math.PI * 0.62, Math.PI * 2.38)
  ctx.stroke()
}

/** Old travelling cloth: dark indigo, a gilt wave border and a torn hem. */
export function capeTexture(): THREE.CanvasTexture {
  const width = 640
  const height = 768
  const random = seeded(41)
  const [surface, ctx] = canvas(width, height)
  const dye = ctx.createLinearGradient(0, 0, 0, height)
  dye.addColorStop(0, '#37427c')
  dye.addColorStop(0.5, '#2b3568')
  dye.addColorStop(1, '#20284f')
  ctx.fillStyle = dye
  ctx.fillRect(0, 0, width, height)
  weave(ctx, width, height, random)

  const gilt = '#c9973f'
  ctx.strokeStyle = ctx.fillStyle = gilt
  const inset = 20
  const band = 58
  const hem = height - 74
  // Border: two lines with waves between them, down both sides and along the hem.
  ctx.fillStyle = 'rgba(12,14,34,.55)'
  ctx.fillRect(inset, 0, band, hem)
  ctx.fillRect(width - inset - band, 0, band, hem)
  ctx.fillRect(inset, hem - band, width - inset * 2, band)
  ctx.lineWidth = 5
  for (const d of [0, band]) ctx.strokeRect(inset + d, -20, width - 2 * (inset + d), hem - d + 20)
  ctx.fillStyle = gilt
  ctx.lineWidth = 5.5
  ctx.lineCap = 'round'
  ctx.save()
  ctx.translate(inset + band, hem - band / 2)
  waves(ctx, width - 2 * (inset + band), band * 0.78)
  ctx.restore()
  ctx.save()
  ctx.translate(inset + band / 2, 0)
  ctx.rotate(Math.PI / 2)
  waves(ctx, hem - band, band * 0.78)
  ctx.restore()
  ctx.save()
  ctx.translate(width - inset - band / 2, 0)
  ctx.rotate(Math.PI / 2)
  ctx.scale(1, -1)
  waves(ctx, hem - band, band * 0.78)
  ctx.restore()
  coralSign(ctx, width / 2, height * 0.6, 235, random)

  // Years on the road.
  weave(ctx, width, height, random)
  const dust = ctx.createLinearGradient(0, height * 0.6, 0, height)
  dust.addColorStop(0, 'rgba(150,120,84,0)')
  dust.addColorStop(1, 'rgba(150,120,84,.4)')
  ctx.fillStyle = dust
  ctx.fillRect(0, height * 0.6, width, height * 0.4)

  // Torn hem.
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = '#000'
  ctx.beginPath()
  ctx.moveTo(0, height)
  let x = 0
  while (x < width) {
    const next = x + 10 + random() * 34
    const deep = random() < 0.24 ? 40 + random() * 62 : random() * 26
    ctx.lineTo(x + (next - x) * 0.25, height - 14 - deep * 0.3)
    ctx.lineTo(x + (next - x) * 0.55, height - 14 - deep)
    x = next
    ctx.lineTo(x, height - 6 - random() * 16)
  }
  ctx.lineTo(width, height)
  ctx.fill()
  return texture(surface)
}

/** Koi silk: cream with orange patches, scales and gilt edges, split at the end. */
export function koiTexture(warm: boolean): THREE.CanvasTexture {
  const width = 192
  const height = 768
  const random = seeded(warm ? 7 : 19)
  const [surface, ctx] = canvas(width, height)
  const silk = ctx.createLinearGradient(0, 0, 0, height)
  if (warm) {
    silk.addColorStop(0, '#ff7a24')
    silk.addColorStop(0.55, '#ff9a2e')
    silk.addColorStop(1, '#ffd27a')
  } else {
    silk.addColorStop(0, '#fff1d8')
    silk.addColorStop(0.6, '#ffe3b4')
    silk.addColorStop(1, '#ffc65c')
  }
  ctx.fillStyle = silk
  ctx.fillRect(0, 0, width, height)
  // A few large patches, as on a prized koi.
  const patches = warm ? 4 : 5
  for (let i = 0; i < patches; i++) {
    const cx = width * (i % 2 ? 0.24 : 0.76)
    const cy = height * (0.1 + (0.78 * i) / (patches - 1))
    const r = 62 + random() * 30
    ctx.fillStyle = warm ? 'rgba(255,241,220,.94)' : 'rgba(240,74,20,.95)'
    ctx.beginPath()
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2
      const rr = r * (0.86 + 0.16 * Math.sin(a * 2 + i * 1.7) + 0.09 * Math.sin(a * 3 + i))
      ctx.lineTo(cx + Math.cos(a) * rr * 0.95, cy + Math.sin(a) * rr * 1.5)
    }
    ctx.fill()
  }
  ctx.strokeStyle = 'rgba(170,82,16,.22)'
  ctx.lineWidth = 2
  const scale = 24
  for (let j = 0; j * scale * 0.62 < height * 0.62; j++) {
    for (let i = -1; i <= width / scale; i++) {
      ctx.beginPath()
      ctx.arc((i + (j % 2) / 2 + 0.5) * scale, j * scale * 0.62, scale * 0.52, 0.12, Math.PI - 0.12)
      ctx.stroke()
    }
  }
  // Fin rays towards the split end.
  ctx.strokeStyle = 'rgba(176,84,14,.5)'
  for (let i = 0; i <= 14; i++) {
    ctx.beginPath()
    ctx.moveTo(width * (0.2 + (0.6 * i) / 14), height * 0.56)
    ctx.quadraticCurveTo(width * (0.12 + (0.76 * i) / 14), height * 0.78, (width * i) / 14, height)
    ctx.stroke()
  }
  ctx.strokeStyle = '#d99a2c'
  ctx.lineWidth = 12
  ctx.strokeRect(3, -20, width - 6, height + 40)
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = '#000'
  ctx.beginPath()
  ctx.moveTo(0, height)
  ctx.quadraticCurveTo(width * 0.2, height * 0.985, width * 0.5, height * 0.84)
  ctx.quadraticCurveTo(width * 0.8, height * 0.985, width, height)
  ctx.fill()
  return texture(surface)
}
