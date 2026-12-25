import { createTeknisi } from '../../../character/teknisi'
import type { StudioAsset } from '../types'

export const teknisiAsset: StudioAsset = {
  id: 'teknisi',
  name: 'Teknisi Dermaga',
  series: 'Seri Karakter &nbsp;/&nbsp; 003',
  subtitle: 'Studio Karakter',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <circle cx="24" cy="26" r="14" fill="#ffcca6"/>
    <path fill="#52382b" d="M10 23c1-4 4-6 14-6s13 2 14 6l-4-2-4 2-3-2-3 2-3-2-4 2-3-2z"/>
    <path fill="#f5c842" d="M9 21c0-8 6-14 15-14s15 6 15 14H9z"/>
    <rect x="21" y="7" width="6" height="12" rx="2" fill="#ffd859"/>
    <rect x="7" y="19" width="34" height="3.5" rx="1.75" fill="#f5c842"/>
    <path fill="none" stroke="#261d1b" stroke-width="2" stroke-linecap="round" d="M21 32q3 3 6 0"/>
    <circle cx="18.5" cy="28" r="1.7" fill="#261d1b"/><circle cx="29.5" cy="28" r="1.7" fill="#261d1b"/>`,
  create() {
    const model = createTeknisi()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        helmet: colors.helmet,
        overalls: colors.overalls,
        shirt: colors.shirt,
        boots: colors.boots,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<circle cx="12" cy="5" r="2.2"/><path d="M8 10h8l1 6H7zM9 16v5m6-5v5"/>' },
    { id: 'work', label: 'Kerja', icon: '<circle cx="12" cy="5" r="2.2"/><path d="M8 10h7l1 6H7zM9 16v5m5-5v5M15 11l4-2 2 2"/>' },
    { id: 'walk', label: 'Jalan', icon: '<circle cx="12" cy="4.5" r="2"/><path d="M9 9l5-1 2 5-2 4M9 9l-2 6m7 2-3 4m4-4 3 4"/>' },
    { id: 'wave', label: 'Lambai', icon: '<circle cx="10" cy="5" r="2.2"/><path d="M6 10h7l1 6H6zM8 16v5m4-5v5M14 11l4-5m-1 0 2 1"/>' },
  ],
  colors: [
    { id: 'helmet', label: 'Helm', default: '#f5c842' },
    { id: 'overalls', label: 'Terusan', default: '#446082' },
    { id: 'shirt', label: 'Kaus', default: '#f5c542' },
    { id: 'boots', label: 'Sepatu', default: '#7a5236' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.7, elevation: 0.1, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.045 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.045 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.045 },
  ],
  shadow: 'feet',
  fit: { target: [0, 1.25, 0], span: 3.15, aspectSpan: 2.3 },
  filename: 'teknisi',
  stillPose: 'still',
  initialPose: 'still',
}
