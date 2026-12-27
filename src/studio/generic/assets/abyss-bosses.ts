import * as THREE from 'three'
import type { DeepRig } from '../../../character/deep'
import { createHiorg } from '../../../character/hiorg'
import { createKudorg } from '../../../character/kudorg'
import { createLentorg } from '../../../character/lentorg'
import { createNagorg } from '../../../character/nagorg'
import { createSamorg } from '../../../character/samorg'
import { createUborg } from '../../../character/uborg'
import { ABYSS_SKILLS } from '../../../survival/abyssSkills'
import { BOSS_ROSTER } from '../../../survival/bosses'
import { createCombatEngine } from '../../../survival/engine'
import type { SkillStage } from '../../../survival/skillKit'
import type { AbyssSkillId, BossId, BossState } from '../../../survival/types'
import type { StudioAsset } from '../types'

const VIEWS = [
  { id: 'hero', label: '3/4', yaw: 0.8, elevation: 0.12, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
  { id: 'front', label: 'Depan', yaw: 0, elevation: 0.05 },
  { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.05 },
  { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.08 },
]

/** Seconds of rest between two shows of the same skill. */
const REST = 1.3

/** Plays a skill over and over by the rules of the duel, only without an opponent. */
function createRehearsal(id: BossId, rig: DeepRig) {
  const mapIndex = BOSS_ROSTER.findIndex(boss => boss.id === id)
  const engine = createCombatEngine({ storage: null })
  engine.state.unlockedMaps = BOSS_ROSTER.length
  engine.selectMap(mapIndex)
  const boss: BossState = engine.state.boss
  const stage: Omit<SkillStage, 'dt' | 'time'> = {
    boss, cfg: boss.config, events: [], px: 0, py: 0, pz: 5,
    move: (_x, _z, lift = 0) => { boss.airLift = lift },
    hurt: () => {},
    shoot: () => {},
    random: () => 0.5,
  }
  let last = 0
  let clock = 0
  let shown = ''

  return function rehearse(kind: AbyssSkillId, time: number) {
    const skill = ABYSS_SKILLS[kind]
    const dt = Math.max(0, Math.min(0.1, time - last))
    last = time
    clock = shown === kind ? clock + dt : 0
    shown = kind
    const windup = skill.windup(boss)
    const length = skill.length(boss)
    if (clock > windup + length + REST) clock = 0
    boss.x = boss.z = boss.yaw = boss.attackDirX = 0
    boss.attackDirZ = 1
    boss.attackKind = kind
    const now: SkillStage = { ...stage, dt, time: Math.max(0, clock - windup) }
    if (clock < windup) {
      boss.state = 'telegraph'
      boss.telegraphDuration = windup
      boss.telegraphProgress = clock / windup
      boss.subStep = boss.airLift = 0
      skill.gather?.(now, clock / windup)
    } else if (clock < windup + length) {
      boss.state = 'execute'
      skill.act(now)
    } else {
      boss.state = 'recover'
      boss.airLift = 0
    }
    now.events.length = 0
    // The studio turns the model by itself; only the height of the leap belongs to the pose.
    boss.x = boss.z = boss.yaw = 0
    rig.pose(boss.state === 'execute' ? 'attack' : 'still', time, boss)
    return boss.airLift
  }
}

function makeAbyssAsset(
  id: BossId,
  create: () => DeepRig,
  skills: readonly { id: AbyssSkillId; label: string }[],
  emblem: string,
  fit: { height: number; span: number },
): StudioAsset {
  const config = BOSS_ROSTER.find(boss => boss.id === id)!
  const energy = `#${config.accentColor.toString(16).padStart(6, '0')}`
  return {
    id,
    name: config.name,
    series: `Penguasa Palung &nbsp;/&nbsp; Map ${config.mapIndex + 1}`,
    subtitle: 'Studio Karakter',
    mark: `<circle cx="24" cy="24" r="24" fill="#0d1c26"/><g fill="none" stroke="${energy}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">${emblem}</g>`,
    create() {
      const rig = create()
      const root = new THREE.Group()
      root.name = config.name
      root.add(rig.root)
      let rehearse: ReturnType<typeof createRehearsal> | null = null
      return {
        root,
        pose(mode, time) {
          if (mode in ABYSS_SKILLS) {
            rehearse ??= createRehearsal(id, rig)
            rig.root.position.y = rehearse(mode as AbyssSkillId, time)
          } else {
            rig.root.position.y = 0
            rig.pose(mode, time)
          }
        },
        style({ wire }) {
          rig.root.traverse(node => {
            if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial) node.material.wireframe = wire
          })
        },
      }
    },
    poses: [
      { id: 'still', label: 'Diam', icon: '<circle cx="12" cy="5" r="2.2"/><path d="M8 15V9q4-2 8 0v6M10 12v9m4-9v9"/>' },
      { id: 'swim', label: 'Bergerak', icon: '<path d="M3 9q3-3 6 0t6 0 6 0M3 15q3-3 6 0t6 0 6 0"/>' },
      { id: 'enraged', label: 'Mengamuk', icon: '<path d="M12 2c2 4 6 6 6 11a6 6 0 1 1-12 0c0-3 2-5 3-7 0 2 2 3 3 1z"/>' },
      ...skills.map(skill => ({ ...skill, icon: '<polygon points="13 2 4 14 12 14 11 22 20 10 12 10 13 2"/>' })),
    ],
    colors: [],
    views: VIEWS,
    shadow: 'pool',
    fit: { target: [0, fit.height, 0], span: fit.span, aspectSpan: fit.span * 0.95 },
    filename: id,
    stillPose: 'still',
    initialPose: 'swim',
  }
}

export const hiorgAsset = makeAbyssAsset('hiorg', createHiorg, [
  { id: 'jaw_snap', label: 'Gigit' }, { id: 'sand_ambush', label: 'Sergap' },
], '<path d="M7 18h34M9 18c1 6 6 7 10 7 1 9 3 13 5 16 2-3 4-7 5-16 4 0 9-1 10-7M24 25V11l5 7"/>', { height: 1.5, span: 6.6 })

export const uborgAsset = makeAbyssAsset('uborg', createUborg, [
  { id: 'storm_rain', label: 'Hujan petir' }, { id: 'sting_ring', label: 'Sengat' },
], '<path d="M10 24c0-18 28-18 28 0-3-3-6-3-9 0-3-3-7-3-10 0-3-3-6-3-9 0ZM15 28c-3 5 2 7 0 13M24 28c-3 5 3 7 0 14M33 28c-3 5 2 7 0 13"/>', { height: 2.6, span: 7.8 })

export const lentorgAsset = makeAbyssAsset('lentorg', createLentorg, [
  { id: 'maw_devour', label: 'Telan' }, { id: 'lure_swarm', label: 'Umpan' },
], '<path d="M39 27c0 9-8 14-17 14S8 35 8 28s7-12 15-12c9 0 16 3 16 11ZM10 30l4-4 4 5 5-5 5 5 4-4M23 16c0-8 9-10 13-5"/><circle cx="38" cy="14" r="2.6"/>', { height: 1.9, span: 7 })

export const kudorgAsset = makeAbyssAsset('kudorg', createKudorg, [
  { id: 'lance_waltz', label: 'Tarian tombak' }, { id: 'coral_lances', label: 'Karang' },
], '<path d="M12 15l10-2c0-6 12-6 12 3 0 7-8 8-8 15 0 9-10 10-11 3 0-4 5-5 6-1M23 8l2 4M29 6l-1 5M35 40 40 7"/>', { height: 2.2, span: 6.8 })

export const nagorgAsset = makeAbyssAsset('nagorg', createNagorg, [
  { id: 'tide_call', label: 'Panggil laut' }, { id: 'dragon_breath', label: 'Napas' },
], '<path d="M10 40c14 2 6-12 14-14s14 2 14-6-9-9-15-7l-8 5 6 3-4 5M27 12c0-4 4-6 8-7M22 13c-1-4 1-6 4-8"/>', { height: 2.5, span: 8.4 })

export const samorgAsset = makeAbyssAsset('samorg', createSamorg, [
  { id: 'king_combo', label: 'Rangkaian' }, { id: 'trident_storm', label: 'Trisula badai' }, { id: 'lighthouse', label: 'Mercusuar' },
  { id: 'anchor_chains', label: 'Rantai karam' }, { id: 'riposte', label: 'Sikap balas' }, { id: 'sky_plunge', label: 'Jatuh' },
], '<circle cx="24" cy="22" r="10"/><circle cx="24" cy="22" r="4.500"/><path d="M15 12l-2-6 5 3 1-6 5 5 5-5 1 6 5-3-2 6M17 32v8h14v-8"/>', { height: 2.3, span: 7.6 })
