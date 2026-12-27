import * as THREE from 'three'
import { createRageBoss, RAGE_BOSS_SPECS, type RageBossId } from '../../../character/Ragebosses'
import {
  createTelegraphShaderMaterial,
  getProjectileShapeGeometries,
  getTelegraphShapeGeometries,
  shaderKindToInt,
} from '../../../survival/skillShaders'
import type { ProjectileShape, ShaderKind, TelegraphShape } from '../../../survival/types'
import type { StudioAsset } from '../types'

const VIEWS = [
  { id: 'hero', label: '3/4', yaw: 0.95, elevation: 0.14, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
  { id: 'front', label: 'Depan', yaw: 0, elevation: 0.06 },
  { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.06 },
  { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.06 },
]

interface SkillPreviewSpec {
  readonly shape: TelegraphShape
  readonly shader: ShaderKind
  readonly projShape: ProjectileShape
  readonly colorA: number
  readonly colorB: number
  readonly radius: number
  readonly dualBeam?: boolean
}

const SKILL_PREVIEW_MAP: Record<RageBossId, SkillPreviewSpec> = {
  rage_badorg: { shape: 'donut_ring', shader: 'swirl', projShape: 'blade', colorA: 0xff5a26, colorB: 0x3ef2ff, radius: 2.35 },
  rage_koiorg: { shape: 'cross_x', shader: 'beam', projShape: 'bolt', colorA: 0xffc436, colorB: 0x4de8ff, radius: 2.4 },
  rage_keporg: { shape: 'cone_sector', shader: 'fissure', projShape: 'rock', colorA: 0xff364d, colorB: 0xffa62b, radius: 2.55 },
  rage_storg: { shape: 'line_lane', shader: 'beam', projShape: 'crystal', colorA: 0xb84dff, colorB: 0x3ef2ff, radius: 2.6, dualBeam: true },
  rage_penyorg: { shape: 'hex_zone', shader: 'fresnel', projShape: 'hex', colorA: 0x25ff96, colorB: 0x8effd2, radius: 2.45 },
  rage_mantorg: { shape: 'circle', shader: 'fresnel', projShape: 'blade', colorA: 0x2ee6ff, colorB: 0xff38b8, radius: 2.4 },
  rage_gurtorg: { shape: 'donut_ring', shader: 'fresnel', projShape: 'spear', colorA: 0xff224b, colorB: 0x35f0ff, radius: 2.75 },
}

function createStudioSkillPreview(id: RageBossId) {
  const cfg = SKILL_PREVIEW_MAP[id]
  const teleGeos = getTelegraphShapeGeometries()
  const projGeos = getProjectileShapeGeometries()

  const group = new THREE.Group()
  group.name = 'StudioSkillPreview'
  group.visible = false

  // 1. Floor Shader Telegraph (uses exact same GLSL shaders & shapes as in-game vfx.ts!)
  const teleMat = createTelegraphShaderMaterial(cfg.shader, cfg.colorA, cfg.colorB)
  teleMat.uniforms.uKind.value = shaderKindToInt(cfg.shader, cfg.shape)
  const teleMesh = new THREE.Mesh(teleGeos[cfg.shape], teleMat)
  teleMesh.position.y = 0.04
  if (cfg.shape === 'line_lane') {
    teleMesh.scale.set(1.15, 1, cfg.radius * 1.45)
  } else {
    teleMesh.scale.set(cfg.radius, 1, cfg.radius)
  }
  group.add(teleMesh)

  // Optional opposing beam for Nova Storg 360° Dual-Beam preview
  let teleMesh2: THREE.Mesh | null = null
  if (cfg.dualBeam) {
    teleMesh2 = new THREE.Mesh(teleGeos.line_lane, teleMat)
    teleMesh2.position.y = 0.04
    teleMesh2.rotation.y = Math.PI
    teleMesh2.scale.set(1.15, 1, cfg.radius * 1.45)
    group.add(teleMesh2)
  }

  // 2. 6 Pooled 3D Projectiles firing outward in a clean looping volley
  const projMat = new THREE.MeshBasicMaterial({ color: cfg.colorA })
  const trailMat = new THREE.MeshBasicMaterial({
    color: cfg.colorB,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const trailGeo = new THREE.PlaneGeometry(0.18, 0.95)
  trailGeo.rotateX(-Math.PI / 2)
  trailGeo.translate(0, 0, -0.48)
  const projs: THREE.Group[] = []
  for (let i = 0; i < 6; i++) {
    const pg = new THREE.Group()
    const core = new THREE.Mesh(projGeos[cfg.projShape as keyof typeof projGeos], projMat)
    core.scale.setScalar(0.22)
    const trail = new THREE.Mesh(trailGeo, trailMat)
    pg.add(core, trail)
    group.add(pg)
    projs.push(pg)
  }

  function update(active: boolean, time: number) {
    group.visible = active
    if (!active) return
    const cycle = (time * 0.68) % 1
    teleMat.uniforms.uTime.value = time
    teleMat.uniforms.uProgress.value = cycle
    teleMat.uniforms.uOpacity.value = 0.55 + 0.35 * Math.sin(cycle * Math.PI)

    if (cfg.dualBeam) {
      teleMesh.rotation.y = time * 1.8
      if (teleMesh2) teleMesh2.rotation.y = time * 1.8 + Math.PI
    } else if (cfg.shape === 'donut_ring' || cfg.shape === 'hex_zone') {
      teleMesh.rotation.y = time * 0.85
    }

    for (let i = 0; i < projs.length; i++) {
      const pT = (time * 0.85 + i / projs.length) % 1
      const a = (i / projs.length) * Math.PI * 2 + (cfg.dualBeam ? time * 1.2 : 0.35)
      const dist = 0.65 + pT * (cfg.radius * 1.05)
      const pg = projs[i]
      pg.position.set(Math.sin(a) * dist, 0.95 + Math.sin(pT * Math.PI) * 0.32, Math.cos(a) * dist)
      pg.rotation.y = a
      const s = Math.sin(pT * Math.PI)
      pg.scale.setScalar(Math.max(0.01, s))
      pg.children[0].rotation.y = time * 8 + i
    }
  }

  return { group, update }
}

function makeRageAsset(id: RageBossId, defaults: { body: string; armor: string; accent: string }, span = 5.4): StudioAsset {
  const spec = RAGE_BOSS_SPECS[id]
  return {
    id,
    name: spec.name,
    series: `Rage Boss &nbsp;/&nbsp; Map ${spec.mapLevel}`,
    subtitle: `${spec.species} · ${spec.uniqueSkill.name}`,
    mark: `
      <circle cx="24" cy="24" r="24" fill="#121e2b"/>
      <polygon points="24,6 40,24 24,42 8,24" fill="none" stroke="${spec.themeHex}" stroke-width="3.2"/>
      <circle cx="24" cy="24" r="6" fill="${spec.themeHex}"/>`,
    create() {
      const model = createRageBoss(id)
      const preview = createStudioSkillPreview(id)
      model.root.add(preview.group)
      return {
        root: model.root,
        pose: (mode, time) => {
          model.style({ rageIntensity: mode === 'rage_transform' || mode === spec.uniqueSkill.id ? 1.0 : 0.0 })
          model.pose(mode, time)
          preview.update(mode === spec.uniqueSkill.id, time)
        },
        style: ({ colors, wire }) =>
          model.style({
            body: colors.body,
            armor: colors.armor,
            accent: colors.accent,
            wire,
          }),
      }
    },
    poses: [
      { id: 'still', label: 'Diam', icon: '<circle cx="12" cy="5" r="2.2"/><path d="M8 15V9q4-2 8 0v6M10 12v9m4-9v9"/>' },
      { id: 'telegraph', label: 'Telegraph', icon: '<path d="M12 3 21 19H3Z"/><line x1="12" y1="9" x2="12" y2="14"/><circle cx="12" cy="17" r="1"/>' },
      { id: spec.uniqueSkill.id, label: 'Skill Unik', icon: '<polygon points="13 2 4 14 12 14 11 22 20 10 12 10 13 2"/>' },
      { id: 'rage_transform', label: 'Phase-2', icon: '<path d="M12 2c2 4 6 6 6 11a6 6 0 1 1-12 0c0-3 2-5 3-7 0 2 2 3 3 1z"/>' },
      { id: 'staggered', label: 'Stagger', icon: '<circle cx="12" cy="12" r="8"/><path d="M8 10h2m4 0h2M9 16q3-2 6 0"/>' },
    ],
    colors: [
      { id: 'body', label: 'Badan', default: defaults.body },
      { id: 'armor', label: 'Armor', default: defaults.armor },
      { id: 'accent', label: 'Energi', default: defaults.accent },
    ],
    views: VIEWS,
    shadow: 'pool',
    fit: { target: [0, 1.5, 0], span, aspectSpan: span * 0.72 },
    filename: id,
    stillPose: 'still',
    initialPose: spec.uniqueSkill.id,
  }
}

export const rageBadorgAsset = makeRageAsset('rage_badorg', { body: '#d93d18', armor: '#1c2430', accent: '#ff5a26' }, 5.0)
export const rageKoiorgAsset = makeRageAsset('rage_koiorg', { body: '#e89b1e', armor: '#1e2430', accent: '#ffc436' }, 5.2)
export const rageKeporgAsset = makeRageAsset('rage_keporg', { body: '#c42336', armor: '#1a202c', accent: '#ff364d' }, 5.4)
export const rageStorgAsset = makeRageAsset('rage_storg', { body: '#6b2ca8', armor: '#1d1c2e', accent: '#b84dff' }, 5.4)
export const ragePenyorgAsset = makeRageAsset('rage_penyorg', { body: '#148c58', armor: '#1b262c', accent: '#25ff96' }, 5.6)
export const rageMantorgAsset = makeRageAsset('rage_mantorg', { body: '#125c8c', armor: '#141e2e', accent: '#2ee6ff' }, 5.8)
export const rageGurtorgAsset = makeRageAsset('rage_gurtorg', { body: '#a81430', armor: '#181826', accent: '#ff224b' }, 6.2)
