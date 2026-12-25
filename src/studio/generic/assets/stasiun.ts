import { createStasiun } from '../../../character/stasiun'
import type { StudioAsset } from '../types'

export const stasiunAsset: StudioAsset = {
  id: 'stasiun',
  name: 'Stasiun Perawatan',
  series: 'Seri Bangunan &nbsp;/&nbsp; 004',
  subtitle: 'Studio Bangunan',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <rect x="7" y="26" width="34" height="7" rx="2" fill="#bc8150"/>
    <path fill="#f0e6cb" d="M11 24c0-9 5-14 13-14s13 5 13 14z"/>
    <path fill="#f0c14b" d="M10 23h28v3H10z"/>
    <rect x="14" y="12" width="7" height="4" rx="1" fill="#2e4468"/>
    <circle cx="29" cy="13" r="3.5" fill="#7cecf5"/>
    <rect x="15" y="12" width="3" height="7" fill="#3f8e8c"/>
    <circle cx="33" cy="30" r="3" fill="#7cecf5"/>
    <path fill="none" stroke="#8a6a45" stroke-width="2" d="M8 32v5m8-5v5m8-5v5m8-5v5m8-5v5"/>`,
  create() {
    const model = createStasiun()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        wall: colors.wall,
        roof: colors.roof,
        trim: colors.trim,
        glow: colors.glow,
        wire,
      }),
    }
  },
  poses: [
    { id: 'tenang', label: 'Tenang', icon: '<path d="M4 15c0-4 3-7 8-7s8 3 8 7M3 15h18M6 18h12"/>' },
    { id: 'lengan', label: 'Lengan', icon: '<path d="M7 20V9l6-5 5 4M5 20h5M13 9l3 4m5-5 2 5-4 3M18 17v3h3"/>' },
    { id: 'pad', label: 'Pad', icon: '<ellipse cx="12" cy="15" rx="9" ry="4"/><ellipse cx="12" cy="15" rx="5" ry="2"/><path d="M12 4v3m-5 .5 1.5 2.5m7-2.5L14 10"/>' },
    { id: 'lampu', label: 'Lampu', icon: '<path d="M8 14a4 4 0 1 1 8 0c0 2-1 3-2 4H10c-1-1-2-2-2-4zM10 20h4M12 3v2M5 7l1.5 1.5M19 7l-1.5 1.5"/>' },
  ],
  colors: [
    { id: 'wall', label: 'Dinding', default: '#3f8e8c' },
    { id: 'roof', label: 'Atap', default: '#f0e6cb' },
    { id: 'trim', label: 'Rangka', default: '#f0c14b' },
    { id: 'glow', label: 'Cahaya', default: '#7cecf5' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: -0.56, elevation: 0.2, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.12 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.12 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.12 },
  ],
  shadow: 'pool',
  fit: { target: [-0.18, 1.85, 0.3], span: 6.8, aspectSpan: 4.8 },
  filename: 'stasiun',
  stillPose: 'tenang',
  initialPose: 'tenang',
}
