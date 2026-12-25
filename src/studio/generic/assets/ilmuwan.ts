import { createIlmuwan } from '../../../character/ilmuwan'
import type { StudioAsset } from '../types'

export const ilmuwanAsset: StudioAsset = {
  id: 'ilmuwan',
  name: 'Ilmuwan Laut',
  series: 'Seri Karakter &nbsp;/&nbsp; 001',
  subtitle: 'Studio Karakter',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <circle cx="24" cy="25" r="15" fill="#ffcca6"/>
    <path fill="#4a413e" d="M8 23c0-10 7-15 16-15s16 5 16 15l-4-4-4 2-3-4-4 4-4-3-4 4-4-3-3 5z"/>
    <g fill="#8be9e6" stroke="#7d5a3c" stroke-width="2">
      <circle cx="17" cy="17" r="6"/><circle cx="31" cy="17" r="6"/>
    </g>
    <path fill="none" stroke="#261d1b" stroke-width="2" stroke-linecap="round" d="M21 31q3 3 6 0"/>
    <circle cx="18" cy="27" r="1.7" fill="#261d1b"/><circle cx="30" cy="27" r="1.7" fill="#261d1b"/>`,
  create() {
    const model = createIlmuwan()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        coat: colors.coat,
        shirt: colors.shirt,
        accent: colors.accent,
        shoes: colors.shoes,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<circle cx="12" cy="5" r="2.2"/><path d="M8 10h8l1 6H7zM9 16v5m6-5v5"/>' },
    { id: 'wave', label: 'Lambai', icon: '<circle cx="10" cy="5" r="2.2"/><path d="M6 10h7l1 6H6zM8 16v5m4-5v5M14 11l4-5m-1 0 2 1"/>' },
    { id: 'walk', label: 'Jalan', icon: '<circle cx="12" cy="4.5" r="2"/><path d="M9 9l5-1 2 5-2 4M9 9l-2 6m7 2-3 4m4-4 3 4"/>' },
    { id: 'run', label: 'Lari', icon: '<circle cx="14" cy="4.5" r="2"/><path d="M11 9l4-1 1 5-4 2M11 9l-4 3-2 4m8 1-4 4m5-5 4 3M4 9h4"/>' },
  ],
  colors: [
    { id: 'coat', label: 'Jas', default: '#f3f1ea' },
    { id: 'shirt', label: 'Kaus', default: '#3aa5a3' },
    { id: 'accent', label: 'Kacamata', default: '#8be9e6' },
    { id: 'shoes', label: 'Sepatu', default: '#e86a58' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.7, elevation: 0.1, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.045 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.045 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.045 },
  ],
  shadow: 'feet',
  fit: { target: [0, 1.25, 0], span: 3.15, aspectSpan: 2.3 },
  filename: 'ilmuwan',
  stillPose: 'still',
  initialPose: 'still',
}
