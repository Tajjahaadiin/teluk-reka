import type {
  CosmeticBuff,
  CosmeticId,
  CosmeticItem,
  EquippedCosmetics,
  WeaponId,
  WeaponSkinId,
  WeaponSkinItem,
} from './types.ts'

export const COSMETIC_CATALOG: readonly CosmeticItem[] = [
  { id: 'badorg_crest', mapIndex: 0, slot: 'head', name: 'Sirip Pesisir Badorg', tier: 'normal', colorHex: '#ff7b42', buffLabel: '+4% Speed', buff: { moveSpeedPct: 0.04 } },
  { id: 'koiorg_ribbons', mapIndex: 1, slot: 'back', name: 'Pita Arus Emas', tier: 'normal', colorHex: '#ffc845', buffLabel: '+6% Regen STM', buff: { staminaRegenPct: 0.06 } },
  { id: 'keporg_pauldron', mapIndex: 2, slot: 'emblem', name: 'Lencana Capit Baja', tier: 'normal', colorHex: '#ff5263', buffLabel: '+5% Stagger', buff: { staggerPct: 0.05 } },
  { id: 'storg_prism_stars', mapIndex: 3, slot: 'aura', name: 'Bintang Prisma', tier: 'normal', colorHex: '#c06bff', buffLabel: '+5% Blaster DMG', buff: { blasterDmgPct: 0.05 } },
  { id: 'penyorg_shell', mapIndex: 4, slot: 'back', name: 'Mini-Tempurung Aegis', tier: 'normal', colorHex: '#3ef2a8', buffLabel: '+12 Max HP', buff: { maxHpBonus: 12 } },
  { id: 'mantorg_night_wings', mapIndex: 5, slot: 'back', name: 'Sayap Pari Malam', tier: 'normal', colorHex: '#4de8ff', buffLabel: '+5% Speed', buff: { moveSpeedPct: 0.05 } },
  { id: 'gurtorg_royal_crown', mapIndex: 6, slot: 'head', name: 'Mahkota Raja Teluk', tier: 'normal', colorHex: '#ff3b5c', buffLabel: '+5% Melee DMG', buff: { meleeDmgPct: 0.05 } },
  { id: 'rage_badorg_turbine', mapIndex: 7, slot: 'emblem', name: 'Emblem Pusaran Crimson', tier: 'rage', colorHex: '#ff5a26', buffLabel: '-7% CD Putar 360°', buff: { spinCdPct: 0.07 } },
  { id: 'rage_koiorg_kabuto', mapIndex: 8, slot: 'head', name: 'Tanduk Kabuto Shogun', tier: 'rage', colorHex: '#ffc436', buffLabel: '+40ms Parry', buff: { parryWindowSec: 0.04 } },
  { id: 'rage_keporg_magma_guard', mapIndex: 9, slot: 'emblem', name: 'Bahu Kawah Hidrolik', tier: 'rage', colorHex: '#ff364d', buffLabel: '+7% Stagger', buff: { staggerPct: 0.07 } },
  { id: 'rage_storg_halo', mapIndex: 10, slot: 'aura', name: 'Halo Prisma Supernova', tier: 'rage', colorHex: '#b84dff', buffLabel: '+7% Blaster DMG', buff: { blasterDmgPct: 0.07 } },
  { id: 'rage_penyorg_reactor', mapIndex: 11, slot: 'back', name: 'Reaktor Emerald', tier: 'rage', colorHex: '#25ff96', buffLabel: '+18 Max HP', buff: { maxHpBonus: 18 } },
  { id: 'rage_mantorg_eclipse_wings', mapIndex: 12, slot: 'back', name: 'Sayap Sabit Gerhana', tier: 'rage', colorHex: '#2ee6ff', buffLabel: '+6% Speed · +4% Melee', buff: { moveSpeedPct: 0.06, meleeDmgPct: 0.04 } },
  { id: 'rage_gurtorg_overlord_set', mapIndex: 13, slot: 'aura', name: 'Overclock Jurang', tier: 'rage', colorHex: '#ff224b', buffLabel: '+6% Melee · +6% STM', buff: { meleeDmgPct: 0.06, staminaRegenPct: 0.06 } },
  { id: 'hiorg_jaw_guard', mapIndex: 14, slot: 'emblem', name: 'Bahu Rahang Hiorg', tier: 'abyss', colorHex: '#4fc3e8', buffLabel: '+8% Melee DMG', buff: { meleeDmgPct: 0.08 } },
  { id: 'uborg_hood', mapIndex: 15, slot: 'head', name: 'Tudung Ubur-Ubur', tier: 'abyss', colorHex: '#ff8fd0', buffLabel: '+50ms Parry', buff: { parryWindowSec: 0.05 } },
  { id: 'lentorg_lanterns', mapIndex: 16, slot: 'aura', name: 'Lentera Kapal Karam', tier: 'abyss', colorHex: '#ffb04a', buffLabel: '+24 Max HP', buff: { maxHpBonus: 24 } },
  { id: 'kudorg_shell_shield', mapIndex: 17, slot: 'back', name: 'Perisai Kerang Ksatria', tier: 'abyss', colorHex: '#ff7a5c', buffLabel: '+9% Stagger · +5% STM', buff: { staggerPct: 0.09, staminaRegenPct: 0.05 } },
  { id: 'nagorg_horns', mapIndex: 18, slot: 'head', name: 'Tanduk Naga Samudra', tier: 'abyss', colorHex: '#35e0c0', buffLabel: '+8% Melee · +5% Speed', buff: { meleeDmgPct: 0.08, moveSpeedPct: 0.05 } },
  { id: 'samorg_crown', mapIndex: 19, slot: 'head', name: 'Mahkota Penyelam Pertama', tier: 'abyss', colorHex: '#9fc4ff', buffLabel: '+10% Melee · +20 HP', buff: { meleeDmgPct: 0.1, maxHpBonus: 20 } },
]

export const WEAPON_SKIN_CATALOG: readonly WeaponSkinItem[] = [
  { id: 'skin_badorg_fists', mapIndex: 0, weapon: 'fists', name: 'Tinju Karang Badut', tier: 'normal', primaryColor: 0xff7b42, accentColor: 0x4de8ff, trimColor: 0xf4eee0, colorHex: '#ff7b42', desc: 'Knuckle oranye-putih pesisir dengan cincin energi cyan.' },
  { id: 'skin_koiorg_spear', mapIndex: 1, weapon: 'pulse_spear', name: 'Tombak Sirip Emas', tier: 'normal', primaryColor: 0xf0b429, accentColor: 0xffe066, trimColor: 0xd6362c, colorHex: '#ffc845', desc: 'Gagang merah-emas berkilau dengan bilah cahaya amber.' },
  { id: 'skin_keporg_fists', mapIndex: 2, weapon: 'fists', name: 'Sarung Capit Hidrolik', tier: 'normal', primaryColor: 0xc92c38, accentColor: 0xff5263, trimColor: 0x262930, colorHex: '#ff5263', desc: 'Pelat baja kepiting dengan cakar piston bara.' },
  { id: 'skin_storg_blaster', mapIndex: 3, weapon: 'pulse_blaster', name: 'Blaster Prisma Bintang', tier: 'normal', primaryColor: 0x5c3694, accentColor: 0xd07bff, trimColor: 0xe6b8ff, colorHex: '#c06bff', desc: 'Laras kristal ungu neon dengan inti plasma bintang.' },
  { id: 'skin_penyorg_spear', mapIndex: 4, weapon: 'pulse_spear', name: 'Tombak Benteng Aegis', tier: 'normal', primaryColor: 0x265c4e, accentColor: 0x3ef2a8, trimColor: 0x9aa8b6, colorHex: '#3ef2a8', desc: 'Bilah heksagon titanium berlapis cahaya emerald.' },
  { id: 'skin_mantorg_blaster', mapIndex: 5, weapon: 'pulse_blaster', name: 'Blaster Sonar Malam', tier: 'normal', primaryColor: 0x162944, accentColor: 0x4de8ff, trimColor: 0xe86b35, colorHex: '#4de8ff', desc: 'Bodi stealth malam dengan rel laser sonar biru.' },
  { id: 'skin_gurtorg_spear', mapIndex: 6, weapon: 'pulse_spear', name: 'Trisula Raja Teluk', tier: 'normal', primaryColor: 0x9e1b32, accentColor: 0xff3b5c, trimColor: 0xf2ba38, colorHex: '#ff3b5c', desc: 'Gagang mahkota emas dengan bilah kristal crimson.' },
  { id: 'skin_rage_badorg_fists', mapIndex: 7, weapon: 'fists', name: 'Tinju Turbin Crimson', tier: 'rage', primaryColor: 0x222630, accentColor: 0xff5a26, trimColor: 0x3ef2ff, colorHex: '#ff5a26', desc: 'Knuckle obsidian overclock dengan cincin turbin plasma.' },
  { id: 'skin_rage_koiorg_spear', mapIndex: 8, weapon: 'pulse_spear', name: 'Naginata Petir Shogun', tier: 'rage', primaryColor: 0x1e222b, accentColor: 0xffd24c, trimColor: 0x4de8ff, colorHex: '#ffc436', desc: 'Bilah obsidian-emas berarus petir Shogun.' },
  { id: 'skin_rage_keporg_fists', mapIndex: 9, weapon: 'fists', name: 'Tinju Kawah Magma', tier: 'rage', primaryColor: 0x291a1e, accentColor: 0xff364d, trimColor: 0xff9a2e, colorHex: '#ff364d', desc: 'Gauntlet retakan lahar berpendar merah bara.' },
  { id: 'skin_rage_storg_blaster', mapIndex: 10, weapon: 'pulse_blaster', name: 'Meriam Supernova Void', tier: 'rage', primaryColor: 0x201638, accentColor: 0xb84dff, trimColor: 0x3ef2ff, colorHex: '#b84dff', desc: 'Laras prisma void dengan pendar energi supernova.' },
  { id: 'skin_rage_penyorg_blaster', mapIndex: 11, weapon: 'pulse_blaster', name: 'Blaster Reaktor Emerald', tier: 'rage', primaryColor: 0x1a2c2a, accentColor: 0x25ff96, trimColor: 0xdca846, colorHex: '#25ff96', desc: 'Inti reaktor emerald berpelindung heksagon titanium.' },
  { id: 'skin_rage_mantorg_spear', mapIndex: 12, weapon: 'pulse_spear', name: 'Sabit Gerhana Eclipse', tier: 'rage', primaryColor: 0x18233a, accentColor: 0x2ee6ff, trimColor: 0xff38b8, colorHex: '#2ee6ff', desc: 'Bilah sabit stealth cyan-magenta berpendar tajam.' },
  { id: 'skin_rage_gurtorg_spear', mapIndex: 13, weapon: 'pulse_spear', name: 'Tombak Overlord Abyssal', tier: 'rage', primaryColor: 0x1c1824, accentColor: 0xff224b, trimColor: 0xf2ba38, colorHex: '#ff224b', desc: 'Senjata Overlord tertinggi dengan bilah crimson-emas.' },
  { id: 'skin_hiorg_blades', mapIndex: 14, weapon: 'tide_blades', name: 'Sabit Gigi Hiu', tier: 'abyss', primaryColor: 0x2c4654, accentColor: 0x4fc3e8, trimColor: 0xf3ead8, colorHex: '#4fc3e8', desc: 'Deretan gigi hiu martil yang diikat kawat baja di sepasang rahang kecil.' },
  { id: 'skin_uborg_hammer', mapIndex: 15, weapon: 'anchor_hammer', name: 'Palu Lonceng Badai', tier: 'abyss', primaryColor: 0x4a3b78, accentColor: 0xff8fd0, trimColor: 0xd9a441, colorHex: '#ff8fd0', desc: 'Lonceng astrolab yang masih menyimpan sisa petir di dalamnya.' },
  { id: 'skin_lentorg_sword', mapIndex: 16, weapon: 'abyss_sword', name: 'Pedang Lunas Karam', tier: 'abyss', primaryColor: 0x4d3526, accentColor: 0xffb04a, trimColor: 0xc08a3e, colorHex: '#ffb04a', desc: 'Bilah dari lunas kapal, dengan lentera nakhoda di gagangnya.' },
  { id: 'skin_kudorg_blades', mapIndex: 17, weapon: 'tide_blades', name: 'Sabit Karang Merah', tier: 'abyss', primaryColor: 0xb8402f, accentColor: 0xff8f6b, trimColor: 0xf6e3c4, colorHex: '#ff7a5c', desc: 'Dua cabang karang yang diasah sampai setipis kerang.' },
  { id: 'skin_nagorg_sword', mapIndex: 18, weapon: 'abyss_sword', name: 'Pedang Taring Naga', tier: 'abyss', primaryColor: 0x123b3e, accentColor: 0x4df0d8, trimColor: 0xe0a53f, colorHex: '#35e0c0', desc: 'Taring Nagorg sepanjang badan, bergagang sisik emas.' },
  { id: 'skin_samorg_spear', mapIndex: 19, weapon: 'pulse_spear', name: 'Trisula Samorg', tier: 'abyss', primaryColor: 0x24303c, accentColor: 0x9fc4ff, trimColor: 0xc9a25a, colorHex: '#9fc4ff', desc: 'Trisula yang tidak pernah dilepas penyelam pertama, bahkan setelah ia tenggelam.' },
]

const COSMETIC_BY_ID = new Map<CosmeticId, CosmeticItem>(COSMETIC_CATALOG.map(c => [c.id, c]))
const SKIN_BY_ID = new Map<WeaponSkinId, WeaponSkinItem>(WEAPON_SKIN_CATALOG.map(s => [s.id, s]))

export function getCosmeticById(id: CosmeticId): CosmeticItem | undefined {
  return COSMETIC_BY_ID.get(id)
}

export function getCosmeticByMap(mapIndex: number): CosmeticItem | undefined {
  return COSMETIC_CATALOG.find(c => c.mapIndex === mapIndex)
}

export function getWeaponSkinById(id: WeaponSkinId): WeaponSkinItem | undefined {
  return SKIN_BY_ID.get(id)
}

export function getWeaponSkinByMap(mapIndex: number): WeaponSkinItem | undefined {
  return WEAPON_SKIN_CATALOG.find(s => s.mapIndex === mapIndex)
}

export function getUnlockedCosmetics(clearedMaps: ReadonlySet<number>): CosmeticItem[] {
  return COSMETIC_CATALOG.filter(c => clearedMaps.has(c.mapIndex))
}

export function getWeaponSkinsForWeapon(weapon: WeaponId): WeaponSkinItem[] {
  return WEAPON_SKIN_CATALOG.filter(s => s.weapon === weapon)
}

export function computeCosmeticBuffTotals(equipped: EquippedCosmetics): Required<CosmeticBuff> {
  let moveSpeedPct = 0
  let meleeDmgPct = 0
  let blasterDmgPct = 0
  let staggerPct = 0
  let maxHpBonus = 0
  let staminaRegenPct = 0
  let parryWindowSec = 0
  let spinCdPct = 0

  for (const id of Object.values(equipped)) {
    if (!id) continue
    const item = COSMETIC_BY_ID.get(id)
    if (!item) continue
    moveSpeedPct += item.buff.moveSpeedPct ?? 0
    meleeDmgPct += item.buff.meleeDmgPct ?? 0
    blasterDmgPct += item.buff.blasterDmgPct ?? 0
    staggerPct += item.buff.staggerPct ?? 0
    maxHpBonus += item.buff.maxHpBonus ?? 0
    staminaRegenPct += item.buff.staminaRegenPct ?? 0
    parryWindowSec += item.buff.parryWindowSec ?? 0
    spinCdPct += item.buff.spinCdPct ?? 0
  }

  return {
    moveSpeedPct,
    meleeDmgPct,
    blasterDmgPct,
    staggerPct,
    maxHpBonus,
    staminaRegenPct,
    parryWindowSec,
    spinCdPct,
  }
}

export function formatCosmeticBuffSummary(totals: Required<CosmeticBuff>): string[] {
  const pills: string[] = []
  if (totals.moveSpeedPct > 0) pills.push(`+${Math.round(totals.moveSpeedPct * 100)}% Speed`)
  if (totals.meleeDmgPct > 0) pills.push(`+${Math.round(totals.meleeDmgPct * 100)}% Melee DMG`)
  if (totals.blasterDmgPct > 0) pills.push(`+${Math.round(totals.blasterDmgPct * 100)}% Blaster DMG`)
  if (totals.staggerPct > 0) pills.push(`+${Math.round(totals.staggerPct * 100)}% Stagger`)
  if (totals.maxHpBonus > 0) pills.push(`+${totals.maxHpBonus} Max HP`)
  if (totals.staminaRegenPct > 0) pills.push(`+${Math.round(totals.staminaRegenPct * 100)}% Regen STM`)
  if (totals.parryWindowSec > 0) pills.push(`+${Math.round(totals.parryWindowSec * 1000)}ms Parry`)
  if (totals.spinCdPct > 0) pills.push(`-${Math.round(totals.spinCdPct * 100)}% CD Putar 360°`)
  return pills
}
