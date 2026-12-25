import { createHanggar } from '../../../character/hanggar'
import type { StudioAsset } from '../types'

export const hanggarAsset: StudioAsset = {
  id: 'hanggar',
  name: 'Hanggar Kapal',
  series: 'Seri Bangunan &nbsp;/&nbsp; 003',
  subtitle: 'Studio Bangunan',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#e8735f" d="M4 20 24 9l20 11-2 4L24 14 6 24z"/>
    <path fill="#3fb3ac" d="M8 22 24 13l16 9-1 3-15-8-15 8z"/>
    <path fill="#f0e6cb" d="M9 25h30v12H9z"/>
    <path fill="#3fb3ac" d="M18 28h12v9H18z"/>
    <path fill="#f3c02e" d="M20 31h8v4h-8z"/>
    <path fill="#24455c" d="M9 35h30v3H9z"/>
    <circle cx="13" cy="30" r="2.6" fill="#6ff0e2" stroke="#3fb3ac" stroke-width="1.4"/>`,
  create() {
    const model = createHanggar()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        wood: colors.wood,
        wall: colors.wall,
        roof: colors.roof,
        trim: colors.trim,
        wire,
      }),
    }
  },
  poses: [
    { id: 'tenang', label: 'Tenang', icon: '<path d="M3 12h18M3 16h18M5 20h14"/><circle cx="12" cy="6" r="3"/>' },
    { id: 'ombak', label: 'Ombak', icon: '<path d="M2 9c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/><path d="M2 14c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/><path d="M2 19c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/>' },
    { id: 'derek', label: 'Derek', icon: '<path d="M4 21V6h5"/><path d="M4 8h16l-4 4"/><path d="M16 12v5"/><path d="M14 17a2 2 0 1 0 4 0"/><path d="M4 21h6"/>' },
    { id: 'lampu', label: 'Lampu', icon: '<path d="M9 3h6l3 8a6 6 0 1 1-12 0z"/><path d="M9 15h6M12 15v5m-3 1h6"/>' },
  ],
  colors: [
    { id: 'wood', label: 'Kayu', default: '#c08a56' },
    { id: 'wall', label: 'Dinding', default: '#f0e6cb' },
    { id: 'roof', label: 'Atap', default: '#3fb3ac' },
    { id: 'trim', label: 'Koral', default: '#e8735f' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.86, elevation: 0.26, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.12 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.12 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.12 },
  ],
  shadow: 'pool',
  fit: { target: [0, 1.7, 0], span: 6.2, aspectSpan: 5.0 },
  filename: 'hanggar',
  stillPose: 'tenang',
  initialPose: 'tenang',
}
