import { createLab } from '../../../character/lab'
import type { StudioAsset } from '../types'

export const labAsset: StudioAsset = {
  id: 'lab',
  name: 'Lab Terumbu',
  series: 'Seri Bangunan &nbsp;/&nbsp; 001',
  subtitle: 'Studio Bangunan',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#3fb3ac" d="M10 22a14 14 0 0 1 28 0v1H10z"/>
    <path fill="#cdeff2" d="M12.6 22a11.4 11.4 0 0 1 22.8 0v.4H12.6z"/>
    <path fill="#f2e6c8" d="M9 24h30v9H9z"/>
    <path fill="#3fb3ac" d="M9 24h4.4v9H9zm8.6 0h4.4v9h-4.4zm8.6 0h4.4v9h-4.4zm8.4 0H39v9h-4.4z"/>
    <path fill="#c08350" d="M7 33h34v4H7z"/>
    <circle cx="24" cy="28.5" r="1.8" fill="#24455c"/>`,
  create() {
    const model = createLab()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        wood: colors.wood,
        wall: colors.wall,
        trim: colors.trim,
        accent: colors.accent,
        wire,
      }),
    }
  },
  poses: [
    { id: 'tenang', label: 'Tenang', icon: '<path d="M3 12h18M3 16h18M5 20h14"/><circle cx="12" cy="6" r="3"/>' },
    { id: 'ombak', label: 'Ombak', icon: '<path d="M2 10c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/><path d="M2 15c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/><path d="M2 20c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/>' },
    { id: 'lampu', label: 'Lampu', icon: '<path d="M9 3h6l3 8a6 6 0 1 1-12 0z"/><path d="M9 15h6M12 15v5m-3 1h6"/>' },
    { id: 'angin', label: 'Angin', icon: '<path d="M2 8h11a3 3 0 1 0-3-3M2 13h15a3 3 0 1 1-3 3M2 18h8a2 2 0 1 1-2 2"/>' },
  ],
  colors: [
    { id: 'wood', label: 'Kayu', default: '#c08350' },
    { id: 'wall', label: 'Dinding', default: '#f2e6c8' },
    { id: 'trim', label: 'Teal', default: '#3fb3ac' },
    { id: 'accent', label: 'Aksen', default: '#4fe0d2' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.9, elevation: 0.24, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.1 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.1 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.1 },
  ],
  shadow: 'pool',
  fit: { target: [0, 1.85, 0], span: 5.4, aspectSpan: 4.1 },
  filename: 'lab',
  stillPose: 'tenang',
  initialPose: 'tenang',
}
