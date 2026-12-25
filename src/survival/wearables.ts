import * as THREE from 'three'
import type { CosmeticId, CosmeticSlot, EquippedCosmetics } from './types.ts'

export interface WearableController {
  sync(equipped: EquippedCosmetics): void
  update(time: number): void
  dispose(): void
}

interface SlotRuntime {
  id: CosmeticId | undefined
  group: THREE.Group | null
  socket: THREE.Object3D | null
  animate?: (time: number) => void
}

function disposeGroup(group: THREE.Object3D) {
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    if (obj.geometry && !obj.geometry.userData?.shared) {
      obj.geometry.dispose()
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const mat of mats) {
      if (mat && !mat.userData?.shared) {
        mat.dispose()
      }
    }
  })
}

function matStd(color: number, opts?: { emissive?: number; emissiveIntensity?: number; metalness?: number; roughness?: number; transparent?: boolean; opacity?: number; side?: THREE.Side }) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    metalness: opts?.metalness ?? 0.45,
    roughness: opts?.roughness ?? 0.3,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    side: opts?.side ?? THREE.FrontSide,
  })
}

function buildCosmeticMesh(id: CosmeticId): { group: THREE.Group; useShoulderL?: boolean; animate?: (time: number) => void } {
  const g = new THREE.Group()
  g.name = `Wearable_${id}`

  switch (id) {
    // ── HEAD ─────────────────────────────────────────────────────────────────
    case 'badorg_crest': {
      const orange = matStd(0xff7b42, { roughness: 0.28, metalness: 0.2 })
      const white = matStd(0xf5f2ea, { roughness: 0.32, metalness: 0.1 })
      const glow = matStd(0x4de8ff, { emissive: 0x38d9ff, emissiveIntensity: 1.2, roughness: 0.2 })
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.72), orange)
      fin.position.set(0, 0.2, -0.04)
      fin.rotation.x = -0.18
      g.add(fin)
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.2), white)
      stripe.position.set(0, 0.19, 0.04)
      stripe.rotation.x = -0.18
      g.add(stripe)
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.76), glow)
      rim.position.set(0, 0.44, -0.08)
      rim.rotation.x = -0.18
      g.add(rim)
      return { group: g }
    }

    case 'gurtorg_royal_crown': {
      const gold = matStd(0xf2ba38, { metalness: 0.82, roughness: 0.22 })
      const crimson = matStd(0xff3b5c, { emissive: 0xff224b, emissiveIntensity: 1.4, metalness: 0.3, roughness: 0.18 })
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.065, 10, 28), gold)
      band.rotation.x = Math.PI / 2
      band.position.set(0, 0.02, 0.02)
      g.add(band)
      for (let i = 0; i < 5; i++) {
        const angle = -Math.PI * 0.42 + (i / 4) * Math.PI * 0.84
        const isCenter = i === 2
        const spike = new THREE.Mesh(new THREE.ConeGeometry(isCenter ? 0.11 : 0.075, isCenter ? 0.42 : 0.28, 4), gold)
        spike.position.set(Math.sin(angle) * 0.52, isCenter ? 0.22 : 0.16, Math.cos(angle) * 0.52)
        spike.rotation.z = -Math.sin(angle) * 0.18
        g.add(spike)
      }
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), crimson)
      gem.position.set(0, 0.2, 0.56)
      g.add(gem)
      return { group: g }
    }

    case 'rage_koiorg_kabuto': {
      const dark = matStd(0x1f2532, { metalness: 0.76, roughness: 0.28 })
      const gold = matStd(0xffc436, { emissive: 0xd99210, emissiveIntensity: 0.55, metalness: 0.82, roughness: 0.2 })
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.28), dark)
      brow.position.set(0, 0.04, 0.42)
      g.add(brow)
      const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 16), gold)
      crest.rotation.x = Math.PI / 2
      crest.position.set(0, 0.12, 0.56)
      g.add(crest)
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.72, 4), gold)
        horn.position.set(side * 0.44, 0.36, 0.34)
        horn.rotation.z = -side * 0.58
        horn.rotation.x = -0.15
        g.add(horn)
      }
      return { group: g }
    }

    // ── BACK ─────────────────────────────────────────────────────────────────
    case 'koiorg_ribbons': {
      const gold = matStd(0xffc845, { emissive: 0xe69500, emissiveIntensity: 0.45, roughness: 0.25, side: THREE.DoubleSide })
      const coral = matStd(0xff7448, { roughness: 0.3, side: THREE.DoubleSide })
      const ribbons: THREE.Mesh[] = []
      for (const side of [-1, 1]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.76, 0.04), side < 0 ? gold : coral)
        rib.position.set(side * 0.26, -0.22, -0.18)
        rib.rotation.set(0.42, side * 0.25, side * 0.22)
        g.add(rib)
        ribbons.push(rib)
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), gold)
      knot.position.set(0, 0.04, -0.02)
      g.add(knot)
      return {
        group: g,
        animate: (time) => {
          ribbons.forEach((r, idx) => {
            const side = idx === 0 ? -1 : 1
            r.rotation.x = 0.42 + Math.sin(time * 3.8 + idx * 1.4) * 0.16
            r.rotation.z = side * (0.22 + Math.cos(time * 2.9 + idx) * 0.08)
          })
        },
      }
    }

    case 'penyorg_shell': {
      const shell = matStd(0x1f6b58, { metalness: 0.48, roughness: 0.32 })
      const rim = matStd(0x3ef2a8, { emissive: 0x25ff96, emissiveIntensity: 0.9, roughness: 0.2 })
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.24, 6), shell)
      dome.rotation.x = Math.PI / 2
      dome.position.set(0, -0.02, -0.12)
      g.add(dome)
      const hexRing = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.04, 6, 6), rim)
      hexRing.position.set(0, -0.02, -0.22)
      g.add(hexRing)
      return { group: g }
    }

    case 'mantorg_night_wings': {
      const dark = matStd(0x142642, { metalness: 0.65, roughness: 0.28 })
      const cyan = matStd(0x4de8ff, { emissive: 0x2ee6ff, emissiveIntensity: 1.1, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
      const wings: THREE.Group[] = []
      for (const side of [-1, 1]) {
        const wing = new THREE.Group()
        wing.position.set(side * 0.16, 0.06, -0.08)
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.09, 0.08), dark)
        spar.position.set(side * 0.42, 0.08, -0.04)
        spar.rotation.z = side * 0.22
        wing.add(spar)
        const membrane = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.94, 3), cyan)
        membrane.rotation.z = side * (Math.PI / 2 - 0.18)
        membrane.rotation.y = side * 0.2
        membrane.scale.set(1, 1, 0.12)
        membrane.position.set(side * 0.48, -0.08, -0.12)
        wing.add(membrane)
        g.add(wing)
        wings.push(wing)
      }
      return {
        group: g,
        animate: (time) => {
          const flap = Math.sin(time * 3.4) * 0.14
          wings[0].rotation.y = 0.24 + flap
          wings[1].rotation.y = -0.24 - flap
        },
      }
    }

    case 'rage_penyorg_reactor': {
      const armor = matStd(0x1e2c2e, { metalness: 0.78, roughness: 0.26 })
      const emerald = matStd(0x25ff96, { emissive: 0x25ff96, emissiveIntensity: 1.5, roughness: 0.18 })
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.28), armor)
      pack.position.set(0, -0.02, -0.12)
      g.add(pack)
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 6), emerald)
      core.rotation.x = Math.PI / 2
      core.position.set(0, 0.02, -0.26)
      g.add(core)
      const vents: THREE.Mesh[] = []
      for (const side of [-1, 1]) {
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.28, 10), armor)
        nozzle.position.set(side * 0.22, -0.32, -0.16)
        g.add(nozzle)
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.26, 8), emerald)
        flame.rotation.x = Math.PI
        flame.position.set(side * 0.22, -0.52, -0.16)
        g.add(flame)
        vents.push(flame)
      }
      return {
        group: g,
        animate: (time) => {
          const pulse = 0.85 + Math.sin(time * 9) * 0.22
          for (const v of vents) v.scale.y = pulse
        },
      }
    }

    case 'rage_mantorg_eclipse_wings': {
      const obsidian = matStd(0x161d30, { metalness: 0.8, roughness: 0.22 })
      const cyan = matStd(0x2ee6ff, { emissive: 0x2ee6ff, emissiveIntensity: 1.5, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
      const magenta = matStd(0xff38b8, { emissive: 0xff38b8, emissiveIntensity: 1.4, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
      const wings: THREE.Group[] = []
      for (const side of [-1, 1]) {
        const wing = new THREE.Group()
        wing.position.set(side * 0.18, 0.1, -0.08)
        const arc = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.045, 8, 20, Math.PI * 0.85), obsidian)
        arc.position.set(side * 0.34, 0.12, -0.06)
        arc.rotation.z = side > 0 ? -0.4 : Math.PI + 0.4
        wing.add(arc)
        const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.04), cyan)
        blade1.position.set(side * 0.58, 0.26, -0.1)
        blade1.rotation.z = side * 0.46
        wing.add(blade1)
        const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.04), magenta)
        blade2.position.set(side * 0.5, -0.08, -0.12)
        blade2.rotation.z = -side * 0.22
        wing.add(blade2)
        g.add(wing)
        wings.push(wing)
      }
      return {
        group: g,
        animate: (time) => {
          const s = Math.sin(time * 4.2) * 0.18
          wings[0].rotation.y = 0.28 + s
          wings[1].rotation.y = -0.28 - s
        },
      }
    }

    // ── EMBLEM ───────────────────────────────────────────────────────────────
    case 'keporg_pauldron': {
      const red = matStd(0xd93644, { metalness: 0.65, roughness: 0.28 })
      const gold = matStd(0xe8b546, { metalness: 0.8, roughness: 0.22 })
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), red)
      pad.position.set(0.06, 0.12, 0)
      pad.rotation.z = -0.32
      g.add(pad)
      for (const offset of [-0.08, 0.08]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 5), gold)
        claw.position.set(0.24, 0.2, offset)
        claw.rotation.z = -0.85
        g.add(claw)
      }
      return { group: g, useShoulderL: true }
    }

    case 'rage_badorg_turbine': {
      const casing = matStd(0x232936, { metalness: 0.8, roughness: 0.24 })
      const plasma = matStd(0xff5a26, { emissive: 0xff5a26, emissiveIntensity: 1.6, roughness: 0.2 })
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.036, 8, 20), casing)
      g.add(ring)
      const rotor = new THREE.Group()
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.03), plasma)
        blade.rotation.z = (i * Math.PI) / 4
        rotor.add(blade)
      }
      g.add(rotor)
      return {
        group: g,
        animate: (time) => {
          rotor.rotation.z = -time * 5.2
        },
      }
    }

    case 'rage_keporg_magma_guard': {
      const obsidian = matStd(0x221a1e, { metalness: 0.72, roughness: 0.3 })
      const magma = matStd(0xff364d, { emissive: 0xff4422, emissiveIntensity: 1.6, roughness: 0.2 })
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.34, 6), obsidian)
      shell.position.set(0.08, 0.14, 0)
      shell.rotation.z = -0.35
      g.add(shell)
      const vent = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.036, 8, 12), magma)
      vent.position.set(0.14, 0.2, 0)
      vent.rotation.y = Math.PI / 2
      g.add(vent)
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 4), magma)
      spike.position.set(0.2, 0.34, 0)
      spike.rotation.z = -0.55
      g.add(spike)
      return { group: g, useShoulderL: true }
    }

    // ── AURA ─────────────────────────────────────────────────────────────────
    case 'storg_prism_stars': {
      const violet = matStd(0xc06bff, { emissive: 0xb84dff, emissiveIntensity: 1.5, roughness: 0.15 })
      const cyan = matStd(0x6bf0ff, { emissive: 0x4de8ff, emissiveIntensity: 1.4, roughness: 0.15 })
      const orbit = new THREE.Group()
      const stars: THREE.Mesh[] = []
      for (let i = 0; i < 3; i++) {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), i === 1 ? cyan : violet)
        const a = (i / 3) * Math.PI * 2
        star.position.set(Math.cos(a) * 0.92, Math.sin(i * 1.7) * 0.14, Math.sin(a) * 0.92)
        orbit.add(star)
        stars.push(star)
      }
      g.add(orbit)
      return {
        group: g,
        animate: (time) => {
          orbit.rotation.y = time * 1.4
          stars.forEach((s, i) => {
            s.rotation.y = time * 3.1
            s.position.y = Math.sin(time * 2.6 + i * 2.1) * 0.16
          })
        },
      }
    }

    case 'rage_storg_halo': {
      const violet = matStd(0xc06bff, { emissive: 0xb84dff, emissiveIntensity: 1.6, roughness: 0.15 })
      const cyan = matStd(0x3ef2ff, { emissive: 0x3ef2ff, emissiveIntensity: 1.5, roughness: 0.15 })
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.042, 10, 32), violet)
      halo.rotation.x = Math.PI / 2 - 0.22
      halo.position.set(0, 0.55, 0)
      g.add(halo)
      const shards = new THREE.Group()
      shards.position.set(0, 0.55, 0)
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), cyan)
        shard.position.set(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9)
        shards.add(shard)
      }
      g.add(shards)
      return {
        group: g,
        animate: (time) => {
          halo.position.y = 0.55 + Math.sin(time * 2.4) * 0.06
          shards.rotation.y = -time * 1.8
          shards.position.y = halo.position.y
        },
      }
    }

    case 'rage_gurtorg_overlord_set': {
      const crimson = matStd(0xff224b, { emissive: 0xff224b, emissiveIntensity: 1.7, roughness: 0.15 })
      const gold = matStd(0xffc436, { emissive: 0xf2a922, emissiveIntensity: 1.3, metalness: 0.6, roughness: 0.2 })
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.036, 8, 32), crimson)
      ringA.rotation.set(Math.PI / 2 - 0.35, 0.25, 0)
      ringA.position.set(0, 0.38, 0)
      g.add(ringA)
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.03, 8, 32), gold)
      ringB.rotation.set(Math.PI / 2 + 0.35, -0.25, 0)
      ringB.position.set(0, 0.38, 0)
      g.add(ringB)
      return {
        group: g,
        animate: (time) => {
          ringA.rotation.z = time * 1.6
          ringB.rotation.z = -time * 1.9
        },
      }
    }
  }
}

export function createWearableController(playerRoot: THREE.Group): WearableController {
  const socketMap: Record<CosmeticSlot, THREE.Object3D | null> = {
    head: playerRoot.getObjectByName('SocketHead') ?? null,
    back: playerRoot.getObjectByName('SocketBack') ?? null,
    emblem: playerRoot.getObjectByName('SocketEmblem') ?? null,
    aura: playerRoot.getObjectByName('SocketAura') ?? null,
  }
  const shoulderLSocket = playerRoot.getObjectByName('SocketShoulderL') ?? null

  const slots: Record<CosmeticSlot, SlotRuntime> = {
    head: { id: undefined, group: null, socket: socketMap.head },
    back: { id: undefined, group: null, socket: socketMap.back },
    emblem: { id: undefined, group: null, socket: socketMap.emblem },
    aura: { id: undefined, group: null, socket: socketMap.aura },
  }

  function clearSlot(slot: CosmeticSlot) {
    const rt = slots[slot]
    if (rt.group) {
      rt.group.removeFromParent()
      disposeGroup(rt.group)
      rt.group = null
    }
    rt.id = undefined
    rt.animate = undefined
  }

  function sync(equipped: EquippedCosmetics) {
    const slotKeys: CosmeticSlot[] = ['head', 'back', 'emblem', 'aura']
    for (const slot of slotKeys) {
      const nextId = equipped[slot]
      const rt = slots[slot]
      if (rt.id === nextId) continue
      clearSlot(slot)
      if (!nextId) continue

      const built = buildCosmeticMesh(nextId)
      const targetSocket = built.useShoulderL && shoulderLSocket ? shoulderLSocket : socketMap[slot]
      if (!targetSocket) {
        disposeGroup(built.group)
        continue
      }
      targetSocket.add(built.group)
      rt.id = nextId
      rt.group = built.group
      rt.socket = targetSocket
      rt.animate = built.animate
    }
  }

  function update(time: number) {
    for (const rt of Object.values(slots)) {
      if (rt.animate) rt.animate(time)
    }
  }

  function dispose() {
    clearSlot('head')
    clearSlot('back')
    clearSlot('emblem')
    clearSlot('aura')
  }

  return { sync, update, dispose }
}
