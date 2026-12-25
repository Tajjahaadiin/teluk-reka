import { createObservatorium } from '../../../character/observatorium'
import type { StudioAsset } from '../types'

export const observatoriumAsset: StudioAsset = {
  id: 'observatorium',
  name: 'Observatorium Cuaca',
  series: 'Seri Bangunan &nbsp;/&nbsp; 002',
  subtitle: 'Studio Bangunan',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <rect x="7" y="30" width="34" height="8" rx="2" fill="#bc8150"/>
    <path fill="#4fb3b0" d="M9 27h30v4H9z"/>
    <rect x="10" y="23" width="28" height="5" fill="#ef7a6a"/>
    <path fill="#f0e6cb" d="M11 23c0-6 5-9 13-9s13 3 13 9z"/>
    <path fill="#2e4468" d="M22 14c1 2 4 3 6 2 1-1 1-3 0-4-2 1-4 1-6 2z"/>
    <circle cx="27" cy="16" r="3.6" fill="#63b3dd" stroke="#ef7a6a" stroke-width="1.4"/>
    <path fill="none" stroke="#f5c534" stroke-width="2.2" d="M35 21v-9m0 0-4-4m4 4 4-4"/>
    <circle cx="35" cy="21" r="1.6" fill="#f5c534"/>
    <circle cx="14" cy="27" r="1.6" fill="#ffe2a0"/>`,
  create() {
    const model = createObservatorium()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        wall: colors.wall,
        trim: colors.trim,
        dome: colors.dome,
        glow: colors.glow,
        wire,
      }),
    }
  },
  poses: [
    { id: 'tenang', label: 'Tenang', icon: '<path d="M4 16c0-4 3-7 8-7s8 3 8 7M3 16h18M6 19h12"/>' },
    { id: 'angin', label: 'Angin', icon: '<path d="M2 8h11a3 3 0 1 0-3-3M2 13h15a3 3 0 1 1-3 3M2 18h8a2 2 0 1 1-2 2"/>' },
    { id: 'radar', label: 'Radar', icon: '<path d="M12 3a9 9 0 1 0 8.5 6M12 12l7-5"/><circle cx="12" cy="12" r="2"/>' },
    { id: 'lampu', label: 'Lampu', icon: '<path d="M9 3h6l3 8a6 6 0 1 1-12 0z"/><path d="M9 15h6M12 15v5m-3 1h6"/>' },
  ],
  colors: [
    { id: 'wall', label: 'Dinding', default: '#4db0b0' },
    { id: 'trim', label: 'Trim', default: '#e26c58' },
    { id: 'dome', label: 'Kubah', default: '#f0e6cb' },
    { id: 'glow', label: 'Lentera', default: '#ffe29a' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: -0.7, elevation: 0.36, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.1 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.1 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.1 },
  ],
  shadow: 'pool',
  fit: { target: [0, 2.05, 0.1], span: 5.9, aspectSpan: 4.6 },
  filename: 'observatorium',
  stillPose: 'tenang',
  initialPose: 'tenang',
}
