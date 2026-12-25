import * as THREE from 'three'
import { heightAt } from '../sceneNavigation.ts'
import type { CampaignState } from './campaign.ts'

type Danger = CampaignState['danger']

const COLORS: Record<Danger, number> = {
  safe: 0xffe2a0,
  warning: 0xffb347,
  wave: 0xff5d4a,
  open: 0x6ff5c8,
}

function colorTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  draw(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function glowTexture(): THREE.CanvasTexture {
  return colorTexture(64, 64, ctx => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.35, 'rgba(255,255,255,0.72)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })
}

function beaconTexture(): THREE.CanvasTexture {
  return colorTexture(256, 256, ctx => {
    const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 124)
    g.addColorStop(0, 'rgba(255,255,255,0.55)')
    g.addColorStop(0.4, 'rgba(255,255,255,0.16)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
    ctx.translate(128, 128)
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(0, -72)
    ctx.lineTo(56, 0)
    ctx.lineTo(0, 72)
    ctx.lineTo(-56, 0)
    ctx.closePath()
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.28)'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(0, 0, 13, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255,255,255,0.98)'
    ctx.fill()
    for (const [dx, dy] of [[0, -104], [0, 104], [-104, 0], [104, 0]]) {
      ctx.beginPath()
      ctx.arc(dx, dy, 6, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

function ringTexture(): THREE.CanvasTexture {
  return colorTexture(256, 256, ctx => {
    ctx.translate(128, 128)
    const g = ctx.createRadialGradient(0, 0, 86, 0, 0, 124)
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(0.45, 'rgba(255,255,255,0.12)')
    g.addColorStop(0.72, 'rgba(255,255,255,0.85)')
    g.addColorStop(0.82, 'rgba(255,255,255,0.95)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(0, 0, 128, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    ctx.lineWidth = 4
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      const inner = i % 3 === 0 ? 84 : 96
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner)
      ctx.lineTo(Math.cos(a) * 108, Math.sin(a) * 108)
      ctx.stroke()
    }
  })
}

function chevronTexture(): THREE.CanvasTexture {
  const texture = colorTexture(256, 128, ctx => {
    ctx.clearRect(0, 0, 256, 128)
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'
    ctx.lineWidth = 14
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    for (let x = 34; x <= 226; x += 64) {
      ctx.beginPath()
      ctx.moveTo(x - 22, 24)
      ctx.lineTo(x + 22, 64)
      ctx.lineTo(x - 22, 104)
      ctx.stroke()
    }
  })
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

function waveTexture(): THREE.CanvasTexture {
  return colorTexture(256, 128, ctx => {
    ctx.clearRect(0, 0, 256, 128)
    const g = ctx.createLinearGradient(0, 0, 0, 128)
    g.addColorStop(0, 'rgba(240,255,255,0.98)')
    g.addColorStop(0.22, 'rgba(190,245,255,0.82)')
    g.addColorStop(0.55, 'rgba(120,210,235,0.45)')
    g.addColorStop(1, 'rgba(90,180,220,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 128)
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    for (let i = 0; i < 44; i++) {
      const x = (i * 97) % 256
      const y = 8 + ((i * 53) % 30)
      const r = 4 + ((i * 31) % 9)
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  })
}

function disableRaycast(object: THREE.Object3D) {
  object.raycast = () => {}
  object.frustumCulled = false
}

export function createEffects() {
  const root = new THREE.Group()
  root.name = 'AdventureEffects'
  root.matrixAutoUpdate = false

  const glow = glowTexture()
  const ringMap = ringTexture()

  // 1. Target beacon
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({
    map: beaconTexture(),
    color: COLORS.safe,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }))
  disableRaycast(beacon)
  root.add(beacon)

  // 2. Ring scanner around the player
  const scannerMat = new THREE.MeshBasicMaterial({
    map: ringMap,
    color: 0x7ef9ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
  const scanner = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), scannerMat)
  scanner.rotation.x = -Math.PI / 2
  scanner.visible = false
  disableRaycast(scanner)
  root.add(scanner)

  // 3. Tool pulse
  const pulseMat = new THREE.MeshBasicMaterial({
    map: ringMap,
    color: 0xffe6a8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
  const pulse = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pulseMat)
  pulse.rotation.x = -Math.PI / 2
  pulse.visible = false
  disableRaycast(pulse)
  root.add(pulse)

  // 4. Recovery ring at the recovered object
  const recoveryMat = new THREE.MeshBasicMaterial({
    map: ringMap,
    color: 0x9dffd8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
  const recovery = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), recoveryMat)
  recovery.rotation.x = -Math.PI / 2
  recovery.visible = false
  disableRaycast(recovery)
  root.add(recovery)

  // 5. Directional wave warning chevrons on the ground
  const chevron = chevronTexture()
  const warningMat = new THREE.MeshBasicMaterial({
    map: chevron,
    color: COLORS.warning,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
  const warning = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.5), warningMat)
  warning.rotation.order = 'YXZ'
  warning.visible = false
  disableRaycast(warning)
  root.add(warning)

  // 6. Moving wave wall
  const waveMat = new THREE.MeshBasicMaterial({
    map: waveTexture(),
    color: 0xdffcff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
  const wave = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.55), waveMat)
  wave.visible = false
  disableRaycast(wave)
  root.add(wave)

  // 7. Healing sparkle
  const SPARKLES = 56
  const sparklePos = new Float32Array(SPARKLES * 3)
  const sparkleVel = new Float32Array(SPARKLES * 3)
  const sparkleLife = new Float32Array(SPARKLES)
  for (let i = 0; i < SPARKLES; i++) sparklePos[i * 3 + 1] = -100
  const sparkleGeo = new THREE.BufferGeometry()
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparklePos, 3))
  const sparkleMat = new THREE.PointsMaterial({
    map: glow,
    color: 0xc4ffe4,
    size: 0.26,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    toneMapped: false,
  })
  const sparkles = new THREE.Points(sparkleGeo, sparkleMat)
  sparkles.visible = false
  disableRaycast(sparkles)
  root.add(sparkles)

  // 8. Storm fog bank
  const FOG_COUNT = 220
  const fogPos = new Float32Array(FOG_COUNT * 3)
  for (let i = 0; i < FOG_COUNT; i++) {
    const a = Math.random() * Math.PI * 2
    const r = 4 + Math.random() * 24
    fogPos[i * 3] = Math.cos(a) * r
    fogPos[i * 3 + 1] = 0.8 + Math.random() * 11
    fogPos[i * 3 + 2] = Math.sin(a) * r
  }
  const fogGeo = new THREE.BufferGeometry()
  fogGeo.setAttribute('position', new THREE.BufferAttribute(fogPos, 3))
  const fogMat = new THREE.PointsMaterial({
    map: glow,
    color: 0xcfe5ee,
    size: 4.2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    sizeAttenuation: true,
    toneMapped: false,
  })
  const fog = new THREE.Points(fogGeo, fogMat)
  disableRaycast(fog)
  root.add(fog)

  // 9. Wind-driven rain streaks
  const DROPS = 150
  const rainPos = new Float32Array(DROPS * 6)
  for (let i = 0; i < DROPS; i++) {
    const x = (Math.random() - 0.5) * 34
    const y = Math.random() * 16
    const z = (Math.random() - 0.5) * 34
    const len = 0.8 + Math.random() * 1.2
    rainPos[i * 6] = x
    rainPos[i * 6 + 1] = y
    rainPos[i * 6 + 2] = z
    rainPos[i * 6 + 3] = x - len * 0.32
    rainPos[i * 6 + 4] = y - len
    rainPos[i * 6 + 5] = z + len * 0.12
  }
  const rainGeo = new THREE.BufferGeometry()
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3))
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xe2f8ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
  })
  const rain = new THREE.LineSegments(rainGeo, rainMat)
  rain.visible = false
  disableRaycast(rain)
  root.add(rain)

  // 10. Rescue ship (single instanced draw call)
  const SHIP_PARTS = 7
  const shipMat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.06 })
  const ship = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), shipMat, SHIP_PARTS)
  const parts: Array<[number, number, number, number, number, number, number]> = [
    // x, y, z, sx, sy, sz, color
    [0, 0.22, 0, 1.55, 0.44, 3.1, 0xf6f1e4],
    [0, 0.47, 0.9, 1.2, 0.12, 1.0, 0x2f9aa6],
    [0, 0.72, -0.55, 0.9, 0.5, 0.95, 0xd7ecec],
    [0.2, 0.86, -0.55, 0.28, 0.28, 0.42, 0xff6b57],
    [0, 1.55, 0.15, 0.1, 2.3, 0.1, 0x7a5a3a],
    [0, 1.78, 0.15, 0.95, 1.25, 0.06, 0xffd977],
    [0.48, 1.98, 0.15, 0.5, 0.72, 0.05, 0xfff0bd],
  ]
  const dummy = new THREE.Object3D()
  for (let i = 0; i < SHIP_PARTS; i++) {
    const [px, py, pz, sx, sy, sz, color] = parts[i]
    dummy.position.set(px, py, pz)
    dummy.scale.set(sx, sy, sz)
    dummy.updateMatrix()
    ship.setMatrixAt(i, dummy.matrix)
    ship.setColorAt(i, new THREE.Color(color))
  }
  ship.instanceMatrix.needsUpdate = true
  if (ship.instanceColor) ship.instanceColor.needsUpdate = true
  ship.visible = false
  disableRaycast(ship)
  root.add(ship)

  // Runtime state
  let initialized = false
  let prevTime = 0
  let prevStage = 0
  let prevHp = 0
  let prevRescues = 0
  let prevCooldown = 0
  let prevDanger: Danger = 'safe'
  let finishedSeen = false
  let sparkleHold = 0
  let storm = 0
  const targetColor = new THREE.Color(COLORS.safe)
  const waveDir = new THREE.Vector2(1, 0)
  let waveOrigin = new THREE.Vector2(0, 21)

  let pulseElapsed = -1
  const pulseAt = new THREE.Vector2()
  let recoveryElapsed = -1
  let recoveryDuration = 1.4
  let recoveryRadius = 5
  const recoveryAt = new THREE.Vector2()
  let recoveryFinished = false

  function captureWaveDir(s: CampaignState, x: number, z: number) {
    waveOrigin.set(s.target[0], s.target[1])
    const dx = x - s.target[0]
    const dz = z - s.target[1]
    const len = Math.hypot(dx, dz)
    if (len > 0.75) waveDir.set(dx / len, dz / len)
    else waveDir.set(1, 0)
  }

  function triggerSparkle(x: number, y: number, z: number) {
    for (let i = 0; i < SPARKLES; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 0.15 + Math.random() * 0.95
      sparklePos[i * 3] = x + Math.cos(a) * r
      sparklePos[i * 3 + 1] = y + 0.05 + Math.random() * 1.4
      sparklePos[i * 3 + 2] = z + Math.sin(a) * r
      sparkleVel[i * 3] = Math.cos(a) * 0.18
      sparkleVel[i * 3 + 1] = 0.5 + Math.random() * 0.9
      sparkleVel[i * 3 + 2] = Math.sin(a) * 0.18
      sparkleLife[i] = 0.65 + Math.random() * 0.85
    }
    sparkles.visible = true
  }

  function triggerRecovery(x: number, z: number, radius: number, duration: number, finished: boolean) {
    recoveryAt.set(x, z)
    recoveryRadius = radius
    recoveryDuration = duration
    recoveryElapsed = 0
    recoveryFinished = finished
    recoveryMat.color.setHex(finished ? 0xffd76a : 0x9dffd8)
    recovery.visible = true
  }

  function update(s: CampaignState, time: number, x: number, y: number, z: number) {
    const dt = Math.max(0, Math.min(0.1, time - prevTime))
    prevTime = time
    const tx = s.target[0]
    const tz = s.target[1]
    const ty = heightAt(tx, tz)

    if (!initialized) {
      initialized = true
      prevStage = s.stage
      prevHp = s.hp
      prevRescues = s.rescues
      prevCooldown = s.cooldown
      prevDanger = s.danger
      finishedSeen = s.finished
      waveOrigin.set(tx, tz)
      captureWaveDir(s, x, z)
    } else {
      // Tool pulse on cooldown rising edge.
      if (s.cooldown > prevCooldown + 0.05 && s.cooldown > 0.15) {
        pulseAt.set(x, z)
        pulseElapsed = 0
        pulse.visible = true
        const d = Math.hypot(tx - x, tz - z)
        pulseMat.color.setHex(d < 14 ? 0xffe6a8 : 0xbfefff)
      }

      const healed = s.hp > prevHp + 0.05
      const rescued = s.rescues > prevRescues
      const advanced = s.stage > prevStage
      const won = s.finished && !finishedSeen
      if (healed && sparkleHold <= 0) {
        triggerSparkle(x, y, z)
        sparkleHold = 0.7
      }
      if (rescued || advanced) {
        triggerSparkle(rescued ? x : tx, rescued ? y : ty, rescued ? z : tz)
      }
      if (advanced || rescued || won) {
        triggerRecovery(tx, tz, won ? 9 : 5, won ? 2.3 : 1.4, won)
      }

      if (s.danger === 'warning' && prevDanger !== 'warning') captureWaveDir(s, x, z)
      if (s.danger === 'wave' && prevDanger !== 'wave' && prevDanger !== 'warning') captureWaveDir(s, x, z)

      prevStage = s.stage
      prevHp = s.hp
      prevRescues = s.rescues
      prevCooldown = s.cooldown
      prevDanger = s.danger
      finishedSeen = s.finished
    }

    const blend = 1 - Math.exp(-7 * dt)
    sparkleHold = Math.max(0, sparkleHold - dt)

    // Target beacon
    targetColor.setHex(s.finished ? 0xffd76a : COLORS[s.danger])
    ;(beacon.material as THREE.SpriteMaterial).color.lerp(targetColor, blend)
    const bob = Math.sin(time * 2.1 + s.stage) * 0.12
    beacon.position.set(tx, ty + 1.85 + bob, tz)
    const beaconPulse = 1 + Math.sin(time * (s.danger === 'warning' ? 9 : 3.2)) * (s.danger === 'warning' ? 0.16 : 0.07)
    const beaconBase = s.finished ? 2.5 : s.danger === 'warning' ? 1.75 : s.danger === 'wave' ? 1.5 : s.danger === 'open' ? 1.85 : 1.55
    const beaconScale = beaconBase * beaconPulse
    beacon.scale.set(beaconScale, beaconScale, 1)
    ;(beacon.material as THREE.SpriteMaterial).opacity = s.danger === 'wave' ? 0.95 : 0.85

    // Ring scanner
    if (s.scan > 0) {
      const cycle = (time * 1.5) % 1
      const radius = 1.1 + cycle * 4.2
      scanner.visible = true
      scanner.position.set(x, heightAt(x, z) + 0.08, z)
      scanner.scale.set(radius, radius, 1)
      scannerMat.opacity = Math.min(1, s.scan * 2.5) * (1 - cycle) * 0.9
      scanner.rotation.z = time * 0.4
    } else {
      scanner.visible = false
    }

    // Tool pulse
    if (pulseElapsed >= 0) {
      pulseElapsed += dt
      const p = pulseElapsed / 0.55
      if (p >= 1) {
        pulseElapsed = -1
        pulse.visible = false
      } else {
        const radius = 0.7 + p * 4.6
        pulse.position.set(pulseAt.x, heightAt(pulseAt.x, pulseAt.y) + 0.12, pulseAt.y)
        pulse.scale.set(radius, radius, 1)
        pulseMat.opacity = (1 - p) * 0.95
      }
    }

    // Recovery ring
    if (recoveryElapsed >= 0) {
      recoveryElapsed += dt
      const p = recoveryElapsed / recoveryDuration
      if (p >= 1) {
        recoveryElapsed = -1
        recovery.visible = false
      } else {
        const ease = 1 - (1 - p) * (1 - p)
        const radius = 0.7 + ease * recoveryRadius
        recovery.position.set(recoveryAt.x, heightAt(recoveryAt.x, recoveryAt.y) + 0.14, recoveryAt.y)
        recovery.scale.set(radius, radius, 1)
        recoveryMat.opacity = (1 - p) * (recoveryFinished ? 0.95 : 0.8)
        recovery.rotation.z = (recoveryFinished ? 2.4 : 1.1) * time
      }
    }

    // Directional wave warning
    if (s.danger === 'warning') {
      warning.visible = true
      chevron.repeat.set(2, 1)
      chevron.offset.x = -time * 1.9
      const wx = tx + waveDir.x * 3.1
      const wz = tz + waveDir.y * 3.1
      warning.position.set(wx, heightAt(wx, wz) + 0.1, wz)
      warning.rotation.y = Math.atan2(-waveDir.y, waveDir.x)
      warning.rotation.x = -Math.PI / 2
      warningMat.opacity = 0.5 + Math.sin(time * 10) * 0.25
      const spread = 0.94 + s.phase * 0.12
      warning.scale.set(spread, 1, spread)
    } else {
      warning.visible = false
    }

    // Actual moving wave
    if (s.danger === 'wave') {
      wave.visible = true
      const dist = 1.2 + s.phase * 9.2
      const px = tx + waveDir.x * dist
      const pz = tz + waveDir.y * dist
      wave.position.set(px, heightAt(px, pz) + 0.62 + Math.sin(time * 12) * 0.06, pz)
      wave.rotation.y = Math.atan2(waveDir.x, waveDir.y)
      wave.rotation.z = Math.sin(time * 7) * 0.035
      const h = 1 + Math.min(1, s.phase * 3) * 0.25
      wave.scale.set(1, h, 1)
      waveMat.opacity = Math.min(1, s.phase * 6 + 0.25) * 0.92
    } else {
      wave.visible = false
    }

    // Healing sparkle
    if (sparkles.visible) {
      let alive = false
      for (let i = 0; i < SPARKLES; i++) {
        if (sparkleLife[i] <= 0) continue
        sparkleLife[i] -= dt
        if (sparkleLife[i] <= 0) {
          sparklePos[i * 3 + 1] = -100
          continue
        }
        alive = true
        const swirl = Math.sin(time * 3 + i) * 0.22 * dt
        sparklePos[i * 3] += sparkleVel[i * 3] * dt + swirl
        sparklePos[i * 3 + 1] += sparkleVel[i * 3 + 1] * dt
        sparklePos[i * 3 + 2] += sparkleVel[i * 3 + 2] * dt - swirl
      }
      sparkleGeo.attributes.position.needsUpdate = true
      if (!alive) sparkles.visible = false
    }

    // Fog / storm layers
    const stormTarget = s.finished ? 0.04
      : s.danger === 'wave' ? 0.95
      : s.danger === 'warning' ? 0.72
      : s.danger === 'open' ? 0.35
      : 0.16
    storm += (stormTarget - storm) * (1 - Math.exp(-2.2 * dt))
    fog.position.set(x, 0, z)
    fog.rotation.y = time * 0.035
    fogMat.opacity = storm * 0.3
    rain.visible = storm > 0.3
    if (rain.visible) {
      const drift = (time * 11) % 16
      rain.position.set(x, 9 - drift, z)
      rain.rotation.y = Math.sin(time * 0.4) * 0.18
      rainMat.opacity = Math.max(0, (storm - 0.3) * 0.55)
    }

    // Rescue ship sails in during the finale
    if (s.stage >= 10) {
      ship.visible = true
      const startX = tx + 7
      const startZ = tz + 16
      let t: number
      if (s.finished || s.stage >= 12) t = 1
      else if (s.stage === 10) t = 0.28 + s.phase * 0.26
      else t = 0.58 + s.phase * 0.34
      t = Math.max(0, Math.min(1, t))
      const ease = t * t * (3 - 2 * t)
      const sx = startX + (tx - startX) * ease
      const sz = startZ + (tz - startZ) * ease
      const groundY = Math.max(heightAt(sx, sz), 0)
      const bobY = Math.sin(time * 1.5) * 0.09
      ship.position.set(sx, groundY + 0.28 + bobY, sz)
      const dirX = tx - startX
      const dirZ = tz - startZ
      ship.rotation.set(Math.sin(time * 0.9) * 0.025, Math.atan2(dirX, dirZ), Math.sin(time * 1.2) * 0.03)
      ship.scale.setScalar(s.finished ? 1.35 : 1.15)
    } else {
      ship.visible = false
    }
  }

  return { root, update }
}
