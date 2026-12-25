import * as THREE from 'three'
import { arenaHeight } from './arena.ts'
import { createSkillTelegraphPool } from './skillShaders.ts'
import type { BossState, CombatEvent } from './types.ts'

export interface CombatVfx {
  root: THREE.Group
  emit(event: CombatEvent): void
  update(dt: number, boss: BossState): void
  setShield(active: boolean, parryWindow: boolean, x: number, y: number, z: number, dt: number): void
  clear(): void
}

interface SlashInstance {
  mesh: THREE.Mesh
  material: THREE.MeshBasicMaterial
  active: boolean
  spin: boolean
  age: number
  duration: number
  startScale: number
  endScale: number
  baseYaw: number
}

interface ParticleInstance {
  mesh: THREE.Mesh
  material: THREE.MeshBasicMaterial
  active: boolean
  age: number
  duration: number
  vx: number
  vy: number
  vz: number
  gravity: number
  startScale: number
  spinSpeed: number
}

interface ShockwaveInstance {
  mesh: THREE.Mesh
  material: THREE.MeshBasicMaterial
  active: boolean
  age: number
  duration: number
  maxRadius: number
}

interface MuzzleInstance {
  mesh: THREE.Mesh
  material: THREE.MeshBasicMaterial
  active: boolean
  age: number
  duration: number
  startScale: number
}

interface LaserStreakInstance {
  mesh: THREE.Mesh
  material: THREE.MeshBasicMaterial
  active: boolean
  age: number
  duration: number
  widthScale: number
}

function makeCanvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

function createSlashTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, (ctx, s) => {
    const c = s / 2
    const grad = ctx.createRadialGradient(c, c, s * 0.24, c, c, s * 0.5)
    grad.addColorStop(0, 'rgba(255,255,255,0)')
    grad.addColorStop(0.45, 'rgba(255,255,255,0.65)')
    grad.addColorStop(0.78, 'rgba(255,255,255,1)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, s, s)
  })
}

function createGlowTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(64, (ctx, s) => {
    const c = s / 2
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.38, 'rgba(255,255,255,0.65)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, s, s)
  })
}

function createRingTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, (ctx, s) => {
    const c = s / 2
    const grad = ctx.createRadialGradient(c, c, s * 0.28, c, c, s * 0.5)
    grad.addColorStop(0, 'rgba(255,255,255,0)')
    grad.addColorStop(0.58, 'rgba(255,255,255,0.35)')
    grad.addColorStop(0.84, 'rgba(255,255,255,1)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, s, s)
  })
}

function createChevronTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(128, (ctx, s) => {
    // High-contrast dark translucent backing so chevrons stay razor sharp on bright sand
    ctx.fillStyle = 'rgba(28, 10, 14, 0.74)'
    ctx.fillRect(0, 0, s, s)
    // Solid dark-crimson left & right border rails
    ctx.fillStyle = 'rgba(138, 18, 36, 0.96)'
    ctx.fillRect(0, 0, 6, s)
    ctx.fillRect(s - 6, 0, 6, s)
    // Crisp bright neon chevrons in center
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.98)'
    ctx.lineWidth = 10
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const y of [s * 0.28, s * 0.78]) {
      ctx.beginPath()
      ctx.moveTo(s * 0.20, y + s * 0.16)
      ctx.lineTo(s * 0.5, y - s * 0.14)
      ctx.lineTo(s * 0.80, y + s * 0.16)
      ctx.stroke()
    }
  })
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1, 5)
  return tex
}

export function createCombatVfx(): CombatVfx {
  const root = new THREE.Group()
  root.name = 'CombatVfx'

  const slashTex = createSlashTexture()
  const glowTex = createGlowTexture()
  const ringTex = createRingTexture()
  const chevronTex = createChevronTexture()

  // --- 1. Slash Arc Pool ---
  const arcGeo = new THREE.RingGeometry(0.48, 1.0, 24, 1, -Math.PI * 0.44, Math.PI * 0.88)
  arcGeo.rotateX(-Math.PI / 2)
  arcGeo.rotateY(-Math.PI / 2)
  const spinGeo = new THREE.RingGeometry(0.55, 1.0, 36)
  spinGeo.rotateX(-Math.PI / 2)

  const slashes: SlashInstance[] = []
  for (let i = 0; i < 8; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: slashTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(arcGeo, material)
    mesh.visible = false
    mesh.renderOrder = 4
    root.add(mesh)
    slashes.push({
      mesh,
      material,
      active: false,
      spin: false,
      age: 0,
      duration: 0.22,
      startScale: 1,
      endScale: 1.5,
      baseYaw: 0,
    })
  }

  // --- 2. Particle Pool (96 particles) ---
  const sphereGeo = new THREE.IcosahedronGeometry(0.09, 0)
  const boxGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11)
  const particles: ParticleInstance[] = []
  for (let i = 0; i < 96; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const mesh = new THREE.Mesh(i % 2 === 0 ? sphereGeo : boxGeo, material)
    mesh.visible = false
    mesh.renderOrder = 5
    root.add(mesh)
    particles.push({
      mesh,
      material,
      active: false,
      age: 0,
      duration: 0.45,
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: -9,
      startScale: 1,
      spinSpeed: 4,
    })
  }
  let particleCursor = 0

  function spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: number,
    duration: number,
    startScale: number,
    gravity: number,
    dust = false,
  ) {
    const p = particles[particleCursor]
    particleCursor = (particleCursor + 1) % particles.length
    p.active = true
    p.age = 0
    p.duration = duration
    p.vx = vx
    p.vy = vy
    p.vz = vz
    p.gravity = gravity
    p.startScale = startScale
    p.spinSpeed = (Math.random() - 0.5) * 14
    p.material.color.setHex(color)
    p.material.blending = dust ? THREE.NormalBlending : THREE.AdditiveBlending
    p.material.opacity = dust ? 0.68 : 0.95
    p.mesh.position.set(x, y, z)
    p.mesh.scale.setScalar(startScale)
    p.mesh.visible = true
  }

  // --- 3. Shockwave Ring Pool ---
  const shockGeo = new THREE.RingGeometry(0.76, 1.0, 40)
  shockGeo.rotateX(-Math.PI / 2)
  const shockwaves: ShockwaveInstance[] = []
  for (let i = 0; i < 14; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: ringTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(shockGeo, material)
    mesh.visible = false
    mesh.renderOrder = 3
    root.add(mesh)
    shockwaves.push({
      mesh,
      material,
      active: false,
      age: 0,
      duration: 0.48,
      maxRadius: 4,
    })
  }

  function spawnShockwave(x: number, y: number, z: number, maxRadius: number, color: number, duration = 0.46) {
    const sw = shockwaves.find(s => !s.active) ?? shockwaves[0]
    sw.active = true
    sw.age = 0
    sw.duration = duration
    sw.maxRadius = maxRadius
    sw.material.color.setHex(color)
    sw.material.opacity = 0.92
    sw.mesh.position.set(x, y + 0.08, z)
    sw.mesh.scale.setScalar(0.35)
    sw.mesh.visible = true
  }

  // --- 4. Muzzle Flash & Laser Streak Pool ---
  const muzzleGeo = new THREE.SphereGeometry(0.28, 10, 8)
  const muzzles: MuzzleInstance[] = []
  for (let i = 0; i < 4; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: glowTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const mesh = new THREE.Mesh(muzzleGeo, material)
    mesh.visible = false
    mesh.renderOrder = 5
    root.add(mesh)
    muzzles.push({
      mesh,
      material,
      active: false,
      age: 0,
      duration: 0.13,
      startScale: 0.55,
    })
  }

  const streakGeo = new THREE.CylinderGeometry(0.025, 0.06, 2.2, 8)
  streakGeo.rotateX(Math.PI / 2)
  streakGeo.translate(0, 0, 1.1)
  const laserStreaks: LaserStreakInstance[] = []
  for (let i = 0; i < 4; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: 0x7ef2ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const mesh = new THREE.Mesh(streakGeo, material)
    mesh.visible = false
    mesh.renderOrder = 5
    root.add(mesh)
    laserStreaks.push({
      mesh,
      material,
      active: false,
      age: 0,
      duration: 0.095,
      widthScale: 1,
    })
  }

  // --- 4b. Erupting 3D Ground Spikes Pool (Keporg Quake / Gurtorg Cataclysm) ---
  const spikeGeo = new THREE.ConeGeometry(0.32, 1.85, 6)
  spikeGeo.translate(0, 0.92, 0)
  const spikes: Array<{
    mesh: THREE.Mesh
    material: THREE.MeshStandardMaterial
    active: boolean
    age: number
    duration: number
    maxScaleY: number
  }> = []
  for (let i = 0; i < 16; i++) {
    const material = new THREE.MeshStandardMaterial({
      color: 0xff5263,
      emissive: 0x6b1426,
      emissiveIntensity: 0.75,
      roughness: 0.4,
      metalness: 0.25,
    })
    const mesh = new THREE.Mesh(spikeGeo, material)
    mesh.visible = false
    root.add(mesh)
    spikes.push({ mesh, material, active: false, age: 0, duration: 0.65, maxScaleY: 1 })
  }
  let spikeCursor = 0
  let skillFxAccum = 0
  let recoverFxAccum = 0
  let staggerFxAccum = 0
  let trailFxAccum = 0

  function spawnSpikeRing(cx: number, cz: number, radius: number, count: number, color: number) {
    for (let i = 0; i < count; i++) {
      const sp = spikes[spikeCursor]
      spikeCursor = (spikeCursor + 1) % spikes.length
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.35
      const sx = cx + Math.cos(a) * radius
      const sz = cz + Math.sin(a) * radius
      sp.active = true
      sp.age = 0
      sp.duration = 0.58 + Math.random() * 0.16
      sp.maxScaleY = 0.85 + Math.random() * 0.65
      sp.material.color.setHex(color)
      sp.material.emissive.setHex(color)
      sp.material.emissiveIntensity = 0.45
      sp.mesh.position.set(sx, arenaHeight(sx, sz) - 0.15, sz)
      sp.mesh.rotation.set((Math.random() - 0.5) * 0.32, a, (Math.random() - 0.5) * 0.32)
      sp.mesh.scale.set(0.9, 0.05, 0.9)
      sp.mesh.visible = true
    }
  }

  // --- 4c. Player 3D Energy Shield Dome ---
  const shieldGroup = new THREE.Group()
  shieldGroup.visible = false
  const shieldShellMat = new THREE.MeshBasicMaterial({
    color: 0x3ef2d6,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const shieldWireMat = new THREE.MeshBasicMaterial({
    color: 0x8efaf0,
    wireframe: true,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const shieldGeo = new THREE.IcosahedronGeometry(1.18, 1)
  const shieldShell = new THREE.Mesh(shieldGeo, shieldShellMat)
  const shieldWire = new THREE.Mesh(shieldGeo, shieldWireMat)
  shieldWire.scale.setScalar(1.015)
  shieldGroup.add(shieldShell, shieldWire)
  shieldGroup.renderOrder = 6
  root.add(shieldGroup)
  let shieldFlash = 0

  function setShield(active: boolean, parryWindow: boolean, x: number, y: number, z: number, dt: number) {
    if (shieldFlash > 0) shieldFlash = Math.max(0, shieldFlash - dt * 4)
    shieldGroup.visible = active
    if (!active) return
    shieldGroup.position.set(x, y + 0.92, z)
    shieldGroup.rotation.y += dt * (parryWindow ? 4.5 : 1.4)
    const pulse = 1 + Math.sin(elapsed * 14) * 0.03 + shieldFlash * 0.14
    shieldGroup.scale.setScalar(pulse)
    const hex = parryWindow || shieldFlash > 0.2 ? 0xffe066 : 0x3ef2d6
    shieldShellMat.color.setHex(hex)
    shieldWireMat.color.setHex(parryWindow ? 0xfff4a8 : 0x8efaf0)
    shieldShellMat.opacity = (parryWindow ? 0.42 : 0.24) + shieldFlash * 0.35
    shieldWireMat.opacity = (parryWindow ? 0.72 : 0.42) + shieldFlash * 0.35
  }

  // --- 5. Boss Telegraph Floor Indicators (High-Contrast NormalBlending for basic dash/slam/barrage) ---
  const dashLaneMat = new THREE.MeshBasicMaterial({
    color: 0xff5a42,
    map: chevronTex,
    transparent: true,
    opacity: 0.86,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const dashLaneGeo = new THREE.PlaneGeometry(1, 12)
  dashLaneGeo.rotateX(-Math.PI / 2)
  const dashLaneMesh = new THREE.Mesh(dashLaneGeo, dashLaneMat)
  dashLaneMesh.visible = false
  dashLaneMesh.renderOrder = 2
  root.add(dashLaneMesh)

  const slamOuterGeo = new THREE.RingGeometry(0.84, 1.0, 48)
  slamOuterGeo.rotateX(-Math.PI / 2)
  const slamOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff3b54,
    map: ringTex,
    transparent: true,
    opacity: 0.9,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const slamOuterMesh = new THREE.Mesh(slamOuterGeo, slamOuterMat)
  slamOuterMesh.visible = false
  slamOuterMesh.renderOrder = 2
  root.add(slamOuterMesh)

  const slamFillGeo = new THREE.CircleGeometry(1.0, 40)
  slamFillGeo.rotateX(-Math.PI / 2)
  const slamFillMat = new THREE.MeshBasicMaterial({
    color: 0x5c1020,
    transparent: true,
    opacity: 0.52,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const slamFillMesh = new THREE.Mesh(slamFillGeo, slamFillMat)
  slamFillMesh.visible = false
  slamFillMesh.renderOrder = 2
  root.add(slamFillMesh)

  const barrageRingGeo = new THREE.RingGeometry(0.74, 1.0, 40)
  barrageRingGeo.rotateX(-Math.PI / 2)
  const barrageRingMat = new THREE.MeshBasicMaterial({
    color: 0xd142ff,
    map: ringTex,
    transparent: true,
    opacity: 0.88,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const telegraphPool = createSkillTelegraphPool(16)
  root.add(telegraphPool.root)

  const barrageRingMesh = new THREE.Mesh(barrageRingGeo, barrageRingMat)
  barrageRingMesh.visible = false
  barrageRingMesh.renderOrder = 2
  root.add(barrageRingMesh)

  let lastBossX = 0
  let lastBossY = 1.2
  let lastBossZ = 0
  let elapsed = 0
  const tmpStreakTarget = new THREE.Vector3()
  const tmpTeleColor = new THREE.Color()
  const parryFlashColor = new THREE.Color(0xfff5cc)

  function emit(event: CombatEvent) {
    switch (event.type) {
      case 'slash': {
        const isFists = event.color === 0xffd166
        const isSpear = event.color === 0x4de8d0 || event.color === 0x3ef2d6
        const s = slashes.find(item => !item.active) ?? slashes[0]
        s.active = true
        s.age = 0
        s.spin = Boolean(event.spin)
        s.duration = s.spin ? 0.38 : isSpear ? 0.26 : isFists ? 0.18 : 0.22
        s.mesh.geometry = s.spin ? spinGeo : arcGeo
        s.startScale = event.range * (s.spin ? 0.48 : isFists ? 0.46 : 0.62)
        s.endScale = event.range * (s.spin ? 1.26 : isSpear ? 1.2 : isFists ? 0.92 : 1.08)
        s.baseYaw = event.yaw
        s.material.color.setHex(event.color)
        s.material.opacity = isSpear ? 1.0 : 0.95
        s.mesh.position.set(event.x, event.y, event.z)
        const tilt = s.spin ? 0 : event.comboStep === 0 ? 0.36 : event.comboStep === 1 ? -0.4 : 0.08
        s.mesh.rotation.set(0, event.yaw, tilt)
        s.mesh.scale.setScalar(s.startScale)
        s.mesh.visible = true

        if (isFists) {
          // Tight punch shock-burst + radial golden knuckle sparks
          spawnShockwave(event.x, event.y - 0.35, event.z, event.range * 0.68, 0xffd166, 0.18)
          const sparkCount = event.spin ? 14 : 10
          for (let i = 0; i < sparkCount; i++) {
            const a = (i / sparkCount) * Math.PI * 2 + Math.random() * 0.35
            const spd = 3.2 + Math.random() * 3.4
            spawnParticle(
              event.x + Math.sin(event.yaw) * 0.4,
              event.y,
              event.z + Math.cos(event.yaw) * 0.4,
              Math.cos(a) * spd,
              1.1 + Math.random() * 2.2,
              Math.sin(a) * spd,
              i % 2 === 0 ? 0xffd166 : 0xfff099,
              0.22 + Math.random() * 0.12,
              0.95,
              -9,
            )
          }
        } else if (isSpear) {
          // Bright trailing cyan plasma sparks along the sweeping crescent arc
          const sparkCount = event.spin ? 14 : 10
          const r = event.range * 0.72
          for (let i = 0; i < sparkCount; i++) {
            const frac = i / Math.max(1, sparkCount - 1)
            const a = event.spin ? frac * Math.PI * 2 : event.yaw + (frac - 0.5) * 1.55
            const px = event.x + Math.sin(a) * r
            const pz = event.z + Math.cos(a) * r
            const tangX = Math.cos(a) * 3.6
            const tangZ = -Math.sin(a) * 3.6
            spawnParticle(
              px,
              event.y + (Math.random() - 0.5) * 0.25,
              pz,
              tangX + Math.sin(a) * 1.4,
              0.8 + Math.random() * 1.8,
              tangZ + Math.cos(a) * 1.4,
              i % 2 === 0 ? 0x4de8d0 : 0xb8fff6,
              0.26 + Math.random() * 0.14,
              1.05,
              -6,
            )
          }
        }
        break
      }
      case 'hit': {
        const count = event.crit ? 16 : 11
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2
          const spd = (event.crit ? 4.2 : 2.8) + Math.random() * 4.5
          const vy = 1.8 + Math.random() * 4.2
          const col = event.crit && i % 2 === 0 ? 0xfff099 : event.color
          spawnParticle(
            event.x,
            event.y,
            event.z,
            Math.cos(a) * spd,
            vy,
            Math.sin(a) * spd,
            col,
            0.28 + Math.random() * 0.2,
            event.crit ? 1.3 : 0.95,
            -13,
          )
        }
        if (event.execution) {
          spawnShockwave(event.x, event.y, event.z, 3.6, 0xffe066, 0.42)
          for (let i = 0; i < 22; i++) {
            const a = (i / 22) * Math.PI * 2 + Math.random() * 0.25
            const spd = 4.0 + Math.random() * 4.8
            spawnParticle(
              event.x,
              event.y,
              event.z,
              Math.cos(a) * spd,
              2.0 + Math.random() * 4.4,
              Math.sin(a) * spd,
              i % 2 === 0 ? 0xffe066 : 0xfff4a8,
              0.38 + Math.random() * 0.2,
              1.35,
              -10,
            )
          }
        }
        break
      }
      case 'staggerBreak': {
        spawnShockwave(event.x, event.y, event.z, 4.8, 0xffe066, 0.52)
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2 + Math.random() * 0.25
          const spd = 3.8 + Math.random() * 4.6
          spawnParticle(
            event.x,
            event.y + 0.85,
            event.z,
            Math.cos(a) * spd,
            2.2 + Math.random() * 3.8,
            Math.sin(a) * spd,
            i % 2 === 0 ? 0xffe066 : 0x4de8d0,
            0.46 + Math.random() * 0.22,
            1.35,
            -8.5,
          )
        }
        break
      }
      case 'dodgeDust': {
        const isEsc = Boolean(event.escape)
        if (isEsc) spawnShockwave(event.x, event.y, event.z, 2.2, 0x4de8d0, 0.28)
        const count = isEsc ? 12 : 8
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + Math.random() * 0.4
          const spd = (isEsc ? 2.4 : 1.4) + Math.random() * 1.8
          spawnParticle(
            event.x,
            event.y + (isEsc ? 0.35 : 0.08),
            event.z,
            Math.cos(a) * spd,
            (isEsc ? 1.4 : 0.9) + Math.random() * 1.1,
            Math.sin(a) * spd,
            isEsc && i % 2 === 0 ? 0x62f0d6 : 0xe8cfa0,
            0.34 + Math.random() * 0.16,
            isEsc ? 1.3 : 1.45,
            isEsc ? -4.5 : -2.4,
            !isEsc,
          )
        }
        break
      }
      case 'perfectDodge': {
        spawnShockwave(event.x, event.y, event.z, 2.6, 0xffe066, 0.34)
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2
          const spd = 3.2 + Math.random() * 2.5
          spawnParticle(
            event.x,
            event.y + 0.85,
            event.z,
            Math.cos(a) * spd,
            1.8 + Math.random() * 2.4,
            Math.sin(a) * spd,
            i % 2 === 0 ? 0xffe066 : 0x4de8d0,
            0.38,
            1.25,
            -5.5,
          )
        }
        break
      }
      case 'shieldBlock': {
        shieldFlash = 1
        spawnShockwave(event.x, event.y + 0.6, event.z, 1.9, 0x4de8d0, 0.24)
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * Math.PI * 2
          spawnParticle(event.x, event.y + 0.9, event.z, Math.cos(a) * 3.8, 1.5 + Math.random() * 2, Math.sin(a) * 3.8, 0x62f0d6, 0.28, 1.0, -7)
        }
        break
      }
      case 'perfectParry': {
        shieldFlash = 1
        spawnShockwave(event.x, event.y + 0.5, event.z, 3.8, 0xffe066, 0.4)
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * Math.PI * 2
          const spd = 4.2 + Math.random() * 3.2
          spawnParticle(event.x, event.y + 0.95, event.z, Math.cos(a) * spd, 2.2 + Math.random() * 3, Math.sin(a) * spd, i % 2 === 0 ? 0xffe066 : 0x4de8d0, 0.42, 1.35, -6)
        }
        break
      }
      case 'telegraph': {
        telegraphPool.spawn({
          shape: event.shape,
          x: event.x,
          y: arenaHeight(event.x, event.z) + 0.055,
          z: event.z,
          rotY: event.rotY,
          radius: event.radius,
          length: event.length,
          width: event.width,
          duration: event.duration,
          color: event.color,
          shaderKind: event.shaderKind,
        })
        break
      }
      case 'beamSweep': {
        telegraphPool.setBeamSweep(event.active, event.x, event.y, event.z, event.angle, event.length, event.color)
        break
      }
      case 'impactBurst': {
        const r = event.radius ?? 4.8
        spawnShockwave(event.x, event.y, event.z, r, event.color, 0.44)
        const count = event.mapLevel >= 8 ? 22 : 16
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + Math.random() * 0.25
          const spd = 2.8 + Math.random() * 5.4
          const isDebris = event.mapLevel === 3 || event.mapLevel === 10
          spawnParticle(
            event.x,
            event.y + 0.35,
            event.z,
            Math.cos(a) * spd,
            (isDebris ? 4.2 : 2.6) + Math.random() * 4.2,
            Math.sin(a) * spd,
            i % 3 === 0 ? 0xffffff : event.color,
            0.38 + Math.random() * 0.28,
            isDebris ? 1.55 : 1.15,
            isDebris ? -14 : -7.5,
          )
        }
        break
      }
      case 'enrage': {
        spawnShockwave(event.x, event.y, event.z, 5.8, event.color, 0.56)
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2 + Math.random() * 0.2
          const spd = 3.5 + Math.random() * 5.2
          const col = i % 2 === 0 ? 0xff3b5c : 0x3ef2d6
          spawnParticle(
            event.x,
            event.y + 0.5,
            event.z,
            Math.cos(a) * spd,
            2.2 + Math.random() * 4.5,
            Math.sin(a) * spd,
            col,
            0.48 + Math.random() * 0.26,
            1.4,
            -8.5,
          )
        }
        break
      }
      case 'heal': {
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2
          const r = 0.25 + Math.random() * 0.6
          spawnParticle(
            event.x + Math.cos(a) * r,
            event.y + 0.15 + Math.random() * 0.3,
            event.z + Math.sin(a) * r,
            Math.cos(a) * 0.35,
            1.8 + Math.random() * 1.6,
            Math.sin(a) * 0.35,
            i % 3 === 0 ? 0xa8ffda : 0x3ef2a8,
            0.55 + Math.random() * 0.28,
            1.1,
            1.2,
          )
        }
        break
      }
      case 'victory': {
        for (let i = 0; i < 34; i++) {
          const a = Math.random() * Math.PI * 2
          const spd = 2.4 + Math.random() * 6.5
          const col = i % 3 === 0 ? 0xffd166 : i % 3 === 1 ? 0x4de8ff : 0xffffff
          spawnParticle(
            lastBossX,
            lastBossY + 0.9,
            lastBossZ,
            Math.cos(a) * spd,
            4.2 + Math.random() * 5.8,
            Math.sin(a) * spd,
            col,
            0.75 + Math.random() * 0.45,
            1.45,
            -7.5,
          )
        }
        spawnShockwave(lastBossX, Math.max(0, lastBossY - 0.5), lastBossZ, 7.5, 0xffd166, 0.7)
        break
      }
      case 'shockwave': {
        spawnShockwave(event.x, event.y, event.z, event.radius, event.color, 0.48)
        if (event.radius >= 3.8 && (event.color === 0xff5263 || event.color === 0xff3b5c)) {
          spawnSpikeRing(event.x, event.z, Math.min(event.radius * 0.78, 5.2), 6, event.color)
        }
        break
      }
      case 'muzzle': {
        const charged = Boolean(event.charged)
        const m = muzzles.find(item => !item.active) ?? muzzles[0]
        m.active = true
        m.age = 0
        m.startScale = charged ? 1.35 : 0.55
        m.material.color.setHex(charged ? 0xffe066 : event.color)
        m.material.opacity = 1
        m.mesh.position.set(event.x, event.y, event.z)
        m.mesh.scale.setScalar(m.startScale)
        m.mesh.visible = true

        // Fast laser-flash streak aimed toward the current boss target
        const ls = laserStreaks.find(item => !item.active) ?? laserStreaks[0]
        ls.active = true
        ls.age = 0
        ls.widthScale = charged ? 2.4 : 1
        ls.material.color.setHex(charged ? 0xffe066 : event.color === 0xffffff ? 0x57d6ff : event.color)
        ls.material.opacity = 0.96
        ls.mesh.position.set(event.x, event.y, event.z)
        const dx = lastBossX - event.x
        const dz = lastBossZ - event.z
        if (dx * dx + dz * dz > 0.25) {
          tmpStreakTarget.set(lastBossX, lastBossY + 0.9, lastBossZ)
          ls.mesh.lookAt(tmpStreakTarget)
        } else {
          ls.mesh.rotation.set(0, 0, 0)
        }
        ls.mesh.scale.set(ls.widthScale, ls.widthScale, charged ? 0.65 : 0.4)
        ls.mesh.visible = true

        // Cyan / supercharged golden-cyan plasma sparks
        const sparkCount = charged ? 14 : 8
        for (let i = 0; i < sparkCount; i++) {
          const a = Math.random() * Math.PI * 2
          const spd = (charged ? 3.4 : 2.6) + Math.random() * 3.4
          spawnParticle(
            event.x,
            event.y,
            event.z,
            Math.cos(a) * spd,
            (Math.random() - 0.2) * 2.8,
            Math.sin(a) * spd,
            charged ? (i % 2 === 0 ? 0xffe066 : 0x57d6ff) : (i % 2 === 0 ? 0x57d6ff : 0xb0f4ff),
            (charged ? 0.24 : 0.18) + Math.random() * 0.12,
            charged ? 1.15 : 0.85,
            -4,
          )
        }
        break
      }
      case 'rangedDeflect': {
        spawnShockwave(event.x, event.y, event.z, 1.4, 0xa8fff6, 0.2)
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * Math.PI * 2
          const spd = 3.8 + Math.random() * 4.2
          spawnParticle(
            event.x,
            event.y,
            event.z,
            Math.cos(a) * spd,
            1.6 + Math.random() * 3.0,
            Math.sin(a) * spd,
            i % 2 === 0 ? 0xa8fff6 : 0xffffff,
            0.2 + Math.random() * 0.12,
            0.85,
            -12,
          )
        }
        break
      }
      case 'rangedShieldBreak': {
        spawnShockwave(event.x, event.y, event.z, 4.4, 0x4de8d0, 0.45)
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2 + Math.random() * 0.25
          const spd = 4.0 + Math.random() * 4.8
          spawnParticle(
            event.x,
            event.y + 0.85,
            event.z,
            Math.cos(a) * spd,
            2.2 + Math.random() * 3.8,
            Math.sin(a) * spd,
            i % 2 === 0 ? 0x4de8d0 : 0xffe066,
            0.42 + Math.random() * 0.22,
            1.3,
            -9,
          )
        }
        break
      }
      case 'ammoEmpty': {
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2
          const spd = 0.8 + Math.random() * 1.4
          spawnParticle(
            event.x,
            event.y,
            event.z,
            Math.cos(a) * spd,
            0.6 + Math.random() * 1.0,
            Math.sin(a) * spd,
            i % 2 === 0 ? 0xffb84d : 0xffd27a,
            0.16 + Math.random() * 0.08,
            0.55,
            -7,
          )
        }
        break
      }
      case 'playerHit': {
        for (let i = 0; i < 6; i++) {
          const a = Math.random() * Math.PI * 2
          spawnParticle(
            event.x,
            event.y + 0.7,
            event.z,
            Math.cos(a) * 2.5,
            1.6 + Math.random() * 2.0,
            Math.sin(a) * 2.5,
            0xff4d5a,
            0.28,
            1.0,
            -10,
          )
        }
        break
      }
      case 'defeat':
        break
    }
  }

  function update(dt: number, boss: BossState) {
    const safeDt = Math.min(0.05, Math.max(0, dt))
    elapsed += safeDt
    lastBossX = boss.x
    lastBossY = boss.y
    lastBossZ = boss.z

    for (const s of slashes) {
      if (!s.active) continue
      s.age += safeDt
      const t = s.age / s.duration
      if (t >= 1) {
        s.active = false
        s.mesh.visible = false
        continue
      }
      const ease = 1 - (1 - t) * (1 - t)
      s.mesh.scale.setScalar(THREE.MathUtils.lerp(s.startScale, s.endScale, ease))
      s.mesh.rotation.y = s.baseYaw + (s.spin ? t * Math.PI * 2.2 : (t - 0.5) * 0.95)
      s.material.opacity = (1 - t) * 0.92
    }

    for (const p of particles) {
      if (!p.active) continue
      p.age += safeDt
      const t = p.age / p.duration
      if (t >= 1) {
        p.active = false
        p.mesh.visible = false
        continue
      }
      p.vy += p.gravity * safeDt
      p.mesh.position.x += p.vx * safeDt
      p.mesh.position.y += p.vy * safeDt
      p.mesh.position.z += p.vz * safeDt
      p.mesh.rotation.x += p.spinSpeed * safeDt
      p.mesh.rotation.y += p.spinSpeed * safeDt
      p.mesh.scale.setScalar(Math.max(0.01, p.startScale * (1 - t)))
      p.material.opacity = (1 - t) * 0.95
    }

    for (const sw of shockwaves) {
      if (!sw.active) continue
      sw.age += safeDt
      const t = sw.age / sw.duration
      if (t >= 1) {
        sw.active = false
        sw.mesh.visible = false
        continue
      }
      const ease = 1 - (1 - t) * (1 - t)
      sw.mesh.scale.setScalar(Math.max(0.3, sw.maxRadius * ease))
      sw.material.opacity = (1 - t) * 0.88
    }

    for (const m of muzzles) {
      if (!m.active) continue
      m.age += safeDt
      const t = m.age / m.duration
      if (t >= 1) {
        m.active = false
        m.mesh.visible = false
        continue
      }
      m.mesh.scale.setScalar(m.startScale + t * 1.45)
      m.material.opacity = 1 - t
    }

    for (const ls of laserStreaks) {
      if (!ls.active) continue
      ls.age += safeDt
      const t = ls.age / ls.duration
      if (t >= 1) {
        ls.active = false
        ls.mesh.visible = false
        continue
      }
      const w = (1 - t * 0.65) * ls.widthScale
      ls.mesh.scale.set(w, w, 0.4 + t * 1.8)
      ls.material.opacity = (1 - t) * 0.96
    }

    for (const sp of spikes) {
      if (!sp.active) continue
      sp.age += safeDt
      const t = sp.age / sp.duration
      if (t >= 1) {
        sp.active = false
        sp.mesh.visible = false
        continue
      }
      const h = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75
      sp.mesh.scale.set(0.95, Math.max(0.05, sp.maxScaleY * h), 0.95)
    }

    if (boss.state === 'telegraph' || boss.state === 'execute') {
      skillFxAccum += safeDt
      if (skillFxAccum >= 0.055) {
        skillFxAccum = 0
        const col = boss.config.uniqueSkill.color
        if (boss.attackKind === 'vortex') {
          const a = elapsed * 8 + Math.random() * Math.PI * 2
          const r = 4.6
          const sx = boss.x + Math.cos(a) * r
          const sz = boss.z + Math.sin(a) * r
          spawnParticle(sx, boss.y + 0.4, sz, -Math.cos(a) * 6.5, 1.4, -Math.sin(a) * 6.5, col, 0.42, 1.15, -1.5)
        } else if (boss.attackKind === 'blitz' && boss.state === 'execute') {
          spawnParticle(boss.x, boss.y + 0.7, boss.z, (Math.random() - 0.5) * 3, 1.5, (Math.random() - 0.5) * 3, 0xffd166, 0.3, 1.25, -4)
        } else if (boss.attackKind === 'quake') {
          const a = Math.random() * Math.PI * 2
          spawnParticle(boss.x + Math.cos(a) * 1.4, boss.y + 0.2, boss.z + Math.sin(a) * 1.4, Math.cos(a) * 3.8, 3.0, Math.sin(a) * 3.8, 0xff5263, 0.36, 1.25, -12, true)
        } else if (boss.attackKind === 'shell_spin' && boss.state === 'execute') {
          const a = elapsed * 14
          spawnParticle(boss.x + Math.cos(a) * 1.4, boss.y + 0.5, boss.z + Math.sin(a) * 1.4, Math.cos(a) * 4.5, 2.2, Math.sin(a) * 4.5, 0x3ef2a8, 0.32, 1.1, -6)
        } else if (boss.attackKind === 'divebomb') {
          spawnParticle(boss.x, boss.y + 0.2, boss.z, (Math.random() - 0.5) * 2.5, -1.2, (Math.random() - 0.5) * 2.5, 0x4de8ff, 0.36, 1.2, -2)
        } else if (boss.attackKind === 'nova') {
          const a = Math.random() * Math.PI * 2
          spawnParticle(boss.x + Math.cos(a) * 1.2, boss.y + 0.8, boss.z + Math.sin(a) * 1.2, Math.cos(a) * 3.2, 2.4, Math.sin(a) * 3.2, 0xd07bff, 0.34, 1.15, -3)
        } else if (boss.attackKind === 'cataclysm') {
          const a = Math.random() * Math.PI * 2
          spawnParticle(boss.x + Math.cos(a) * 2.2, boss.y + 0.2, boss.z + Math.sin(a) * 2.2, 0, 5.2, 0, Math.random() > 0.5 ? 0xff3b5c : 0x3ef2d6, 0.45, 1.35, -1)
        } else if (boss.attackKind === 'dash' || boss.attackKind === 'slam' || boss.attackKind === 'barrage') {
          const a = Math.random() * Math.PI * 2
          const r = boss.config.radius * 0.75
          const sx = boss.x + Math.cos(a) * r
          const sz = boss.z + Math.sin(a) * r
          const id = boss.config.id
          if (id === 'badorg') {
            // Water-orange wake
            const wakeCol = Math.random() > 0.45 ? 0xff8c42 : 0x62e8ff
            spawnParticle(sx, boss.y + 0.35, sz, Math.cos(a) * 3.2, 1.8 + Math.random() * 1.4, Math.sin(a) * 3.2, wakeCol, 0.34, 1.15, -6)
          } else if (id === 'koiorg') {
            // Golden sparks
            const koiCol = Math.random() > 0.4 ? 0xffc845 : 0xfff099
            spawnParticle(sx, boss.y + 0.65, sz, Math.cos(a) * 3.8, 1.6 + Math.random() * 1.8, Math.sin(a) * 3.8, koiCol, 0.28, 1.05, -4.5)
          } else if (id === 'keporg') {
            // Crimson rubble
            const isDust = Math.random() > 0.5
            spawnParticle(sx, boss.y + 0.2, sz, Math.cos(a) * 3.2, 2.6 + Math.random() * 2.0, Math.sin(a) * 3.2, isDust ? 0x99303f : 0xff5263, 0.36, 1.3, -13, isDust)
          } else if (id === 'storg') {
            // Violet plasma
            const storgCol = Math.random() > 0.4 ? 0xc06bff : 0xf2bdff
            spawnParticle(sx, boss.y + 0.8, sz, Math.cos(a) * 2.4, 1.4 + Math.random() * 1.8, Math.sin(a) * 2.4, storgCol, 0.38, 1.2, -2)
          } else if (id === 'penyorg') {
            // Emerald shield sparks
            const penyCol = Math.random() > 0.4 ? 0x3ef2a8 : 0xa8ffda
            spawnParticle(sx, boss.y + 0.45, sz, Math.cos(a) * 3.4, 1.8 + Math.random() * 1.6, Math.sin(a) * 3.4, penyCol, 0.32, 1.1, -6.5)
          } else if (id === 'mantorg') {
            // Cyan wind-blades
            const mantCol = Math.random() > 0.4 ? 0x4de8ff : 0xc8f8ff
            spawnParticle(sx, boss.y + 0.5, sz, -Math.sin(a) * 5.2, 0.4 + Math.random() * 1.2, Math.cos(a) * 5.2, mantCol, 0.28, 1.15, -1)
          } else if (id === 'gurtorg') {
            // Crimson-cyan void wisps
            const gurtCol = Math.random() > 0.5 ? 0xff3b5c : 0x3ef2d6
            spawnParticle(sx, boss.y + 0.4, sz, Math.cos(a) * 1.8, 3.2 + Math.random() * 2.2, Math.sin(a) * 1.8, gurtCol, 0.42, 1.25, 0.8)
          }
        }
      }
    }

    if (boss.state === 'recover') {
      recoverFxAccum += safeDt
      if (recoverFxAccum >= 0.12) {
        recoverFxAccum = 0
        const a = Math.random() * Math.PI * 2
        const r = boss.config.radius * 0.35 * Math.random()
        spawnParticle(
          boss.x + Math.cos(a) * r,
          boss.y + boss.config.heightOffset * 0.75 + 0.45,
          boss.z + Math.sin(a) * r,
          Math.cos(a) * 0.45,
          1.4 + Math.random() * 0.9,
          Math.sin(a) * 0.45,
          Math.random() > 0.4 ? 0xdde6ed : 0xb8c6d1,
          0.65 + Math.random() * 0.25,
          1.25,
          0.5,
          true,
        )
      }
    } else {
      recoverFxAccum = 0
    }

    if (boss.state === 'staggered') {
      staggerFxAccum += safeDt
      if (staggerFxAccum >= 0.07) {
        staggerFxAccum = 0
        const orbitAngle = elapsed * 9.5
        const orbitR = boss.config.radius * 0.55
        const headY = boss.y + boss.config.heightOffset + 1.15
        for (let i = 0; i < 2; i++) {
          const a = orbitAngle + i * Math.PI
          spawnParticle(
            boss.x + Math.cos(a) * orbitR,
            headY + Math.sin(elapsed * 6 + i) * 0.12,
            boss.z + Math.sin(a) * orbitR,
            -Math.sin(a) * 1.4,
            0.35,
            Math.cos(a) * 1.4,
            i === 0 ? 0xffe066 : 0xfff4a8,
            0.26,
            0.95,
            0,
          )
        }
      }
    } else {
      staggerFxAccum = 0
    }

    if (
      boss.state === 'execute' &&
      (boss.attackKind === 'dash' ||
        boss.attackKind === 'blitz' ||
        boss.attackKind === 'divebomb' ||
        boss.attackKind === 'shell_spin')
    ) {
      trailFxAccum += safeDt
      if (trailFxAccum >= 0.035) {
        trailFxAccum = 0
        const len = Math.hypot(boss.vx, boss.vz)
        const bx = len > 0.2 ? -boss.vx / len : -Math.sin(boss.yaw)
        const bz = len > 0.2 ? -boss.vz / len : -Math.cos(boss.yaw)
        const backDist = boss.config.radius * 0.75
        const tx = boss.x + bx * backDist
        const tz = boss.z + bz * backDist
        const trailCol =
          boss.attackKind === 'blitz'
            ? 0xffd166
            : boss.attackKind === 'divebomb'
              ? 0x4de8ff
              : boss.attackKind === 'shell_spin'
                ? 0x3ef2a8
                : boss.config.accentColor
        spawnShockwave(tx, boss.y + 0.15, tz, boss.config.radius * 1.15, trailCol, 0.2)
        for (let i = 0; i < 2; i++) {
          spawnParticle(
            tx + (Math.random() - 0.5) * 0.7,
            boss.y + 0.35 + Math.random() * 0.6,
            tz + (Math.random() - 0.5) * 0.7,
            bx * (2.5 + Math.random() * 2.0) + (Math.random() - 0.5) * 1.5,
            0.6 + Math.random() * 1.2,
            bz * (2.5 + Math.random() * 2.0) + (Math.random() - 0.5) * 1.5,
            i === 0 ? trailCol : 0xffffff,
            0.22 + Math.random() * 0.1,
            1.0,
            -2.5,
          )
        }
      }
    } else {
      trailFxAccum = 0
    }

    telegraphPool.update(dt)

    // --- Boss Telegraph Floor Indicators (Basic dash / slam / barrage ONLY — unique skills use telegraphPool!) ---
    const isTelegraph = boss.state === 'telegraph'
    const groundY = arenaHeight(boss.x, boss.z) + 0.06
    const pulse = 0.72 + 0.28 * Math.sin(elapsed * 18 + boss.telegraphProgress * 8)
    const parryFlash = boss.telegraphProgress >= 0.8 ? 0.5 + 0.5 * Math.sin(elapsed * 42) : 0

    dashLaneMesh.visible = isTelegraph && boss.attackKind === 'dash'
    if (dashLaneMesh.visible) {
      const len = Math.hypot(boss.attackDirX, boss.attackDirZ)
      const dx = len > 1e-4 ? boss.attackDirX / len : Math.sin(boss.yaw)
      const dz = len > 1e-4 ? boss.attackDirZ / len : Math.cos(boss.yaw)
      const laneLen = 12
      const midX = boss.x + dx * (laneLen * 0.5)
      const midZ = boss.z + dz * (laneLen * 0.5)
      dashLaneMesh.position.set(midX, arenaHeight(midX, midZ) + 0.07, midZ)
      dashLaneMesh.rotation.y = Math.atan2(dx, dz)
      dashLaneMesh.scale.set(boss.config.radius * 1.8, 1, 1)
      tmpTeleColor.setHex(0xff5a42)
      if (parryFlash > 0) tmpTeleColor.lerp(parryFlashColor, parryFlash * 0.75)
      dashLaneMat.color.copy(tmpTeleColor)
      chevronTex.offset.y = -elapsed * 2.8
      dashLaneMat.opacity = parryFlash > 0 ? 0.96 : (0.58 + 0.34 * boss.telegraphProgress) * pulse
    }

    const isSlam = isTelegraph && boss.attackKind === 'slam'
    slamOuterMesh.visible = isSlam
    slamFillMesh.visible = isSlam
    if (isSlam) {
      const cy = arenaHeight(boss.x, boss.z) + 0.06
      const slamR = boss.config.slamRadius
      tmpTeleColor.setHex(0xff3b54)
      slamFillMat.color.copy(tmpTeleColor).multiplyScalar(0.38)
      if (parryFlash > 0) tmpTeleColor.lerp(parryFlashColor, parryFlash * 0.75)
      slamOuterMat.color.copy(tmpTeleColor)
      slamOuterMesh.position.set(boss.x, cy, boss.z)
      slamOuterMesh.scale.setScalar(slamR)
      slamOuterMat.opacity = parryFlash > 0 ? 0.96 : (0.62 + 0.34 * boss.telegraphProgress) * pulse

      const fillR = Math.max(0.05, slamR * THREE.MathUtils.clamp(boss.telegraphProgress, 0, 1))
      slamFillMesh.position.set(boss.x, cy - 0.01, boss.z)
      slamFillMesh.scale.setScalar(fillR)
      slamFillMat.opacity = 0.42 + 0.24 * boss.telegraphProgress
    }

    barrageRingMesh.visible = isTelegraph && boss.attackKind === 'barrage'
    if (barrageRingMesh.visible) {
      const baseR = boss.config.radius * 1.65
      tmpTeleColor.setHex(0xb566ff)
      if (parryFlash > 0) tmpTeleColor.lerp(parryFlashColor, parryFlash * 0.75)
      barrageRingMat.color.copy(tmpTeleColor)
      barrageRingMesh.position.set(boss.x, groundY, boss.z)
      barrageRingMesh.scale.setScalar(baseR * (0.9 + 0.18 * pulse))
      barrageRingMesh.rotation.y = elapsed * 2.8
      barrageRingMat.opacity = parryFlash > 0 ? 0.96 : (0.58 + 0.36 * boss.telegraphProgress) * pulse
    }
  }

  function clear() {
    for (const s of slashes) {
      s.active = false
      s.mesh.visible = false
    }
    for (const p of particles) {
      p.active = false
      p.mesh.visible = false
    }
    for (const sw of shockwaves) {
      sw.active = false
      sw.mesh.visible = false
    }
    for (const m of muzzles) {
      m.active = false
      m.mesh.visible = false
    }
    for (const ls of laserStreaks) {
      ls.active = false
      ls.mesh.visible = false
    }
    for (const sp of spikes) {
      sp.active = false
      sp.mesh.visible = false
    }
    telegraphPool.clear()
    dashLaneMesh.visible = false
    slamOuterMesh.visible = false
    slamFillMesh.visible = false
    barrageRingMesh.visible = false
    shieldGroup.visible = false
    skillFxAccum = 0
    recoverFxAccum = 0
    staggerFxAccum = 0
    trailFxAccum = 0
  }

  return { root, emit, update, setShield, clear }
}
