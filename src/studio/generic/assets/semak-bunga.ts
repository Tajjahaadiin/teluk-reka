import { createSemakBunga } from '../../../character/semak-bunga'
import type { StudioAsset } from '../types'

export const semakBungaAsset: StudioAsset = {
  id: 'semak-bunga',
  name: 'Semak Bunga',
  series: 'Seri Alam &nbsp;/&nbsp; 004',
  subtitle: 'Studio Alam',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#447b32" d="M6 30c2-6 7-8 12-8-1-4 2-7 6-7 5 0 7 5 6 8 5 0 8 4 8 8-1 6-7 8-16 8s-15-3-16-9z"/>
    <path fill="#5c963c" d="M10 28c3-4 7-5 11-4-1-3 2-6 5-5 3 1 4 4 3 7 4 0 6 3 6 5-5 2-14 2-25-3z"/>
    <path fill="#76ac47" d="M15 22c2-4 6-5 9-4 0-3 3-5 5-3 2 2 2 4 1 6 2 1 4 2 4 4-6 1-13 0-19-3z"/>
    <path fill="#ee5f54" d="M13 27c1-2 4-2 5 0 1-2 4-2 5 0 1 2-1 4-3 4 0 2-2 4-4 3s-3-3-2-5c-1 0-2-1-1-2z"/>
    <circle cx="18" cy="29" r="1.3" fill="#f3c84a"/>
    <path fill="#ee5f54" d="M26 22c1-2 4-2 5 0 1-2 4-2 5 0 0 2-2 3-3 3 0 2-2 3-4 2s-3-3-2-4z"/>
    <circle cx="31" cy="24" r="1.1" fill="#f3c84a"/>
    <path fill="#c8433f" d="M22 17l2-6 3 4 2-5 2 6 2-2 1 5-6 2-5-2z"/>
    <path fill="#e2634f" d="M25 11l2 4 2-3 2 4-4 2-3-2z"/>`,
  create() {
    const model = createSemakBunga()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        leaf: colors.leaf,
        leafDark: colors.leafDark,
        flower: colors.flower,
        bract: colors.bract,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<path d="M5 19c1-5 5-8 9-7 1-4 6-5 9-2 4 0 7 4 6 8-1 4-7 5-12 5s-11-1-12-4z"/><circle cx="11" cy="16" r="1.6"/><circle cx="18" cy="13" r="1.6"/>' },
    { id: 'angin', label: 'Angin', icon: '<path d="M3 8c4-2 8 2 12 0s6-2 6 1M4 13c4-2 8 2 12 0s5-1 5 1M6 18c3-1 6 1 10 0"/><path d="M8 21c1-4 4-6 8-5 1-3 5-4 7-2 3 0 5 3 4 6-1 3-6 4-10 4s-8-1-9-3z"/>' },
    { id: 'mekar', label: 'Mekar', icon: '<circle cx="10" cy="15" r="2"/><path d="M10 13c0-3 1-5 3-4s1 4-1 5m0 2c-2 1-4 3-3 5s4 0 4-3m2-2c2 1 5 0 5-2s-3-2-5 0m-2 0c-1 3-1 6 1 6s2-3 0-5"/><circle cx="18" cy="10" r="1.5"/><path d="M18 8c0-2 1-4 2-3s1 3-1 4m0 2c-1 1-3 2-2 4s3 0 3-2m1-2c2 1 4 0 4-1s-2-2-4-1"/><circle cx="7" cy="22" r="1.2"/><circle cx="19" cy="20" r="1.2"/>' },
  ],
  colors: [
    { id: 'leaf', label: 'Daun', default: '#6cb843' },
    { id: 'leafDark', label: 'Daun Tua', default: '#3d7d36' },
    { id: 'flower', label: 'Bunga', default: '#eb5a4e' },
    { id: 'bract', label: 'Bromeliad', default: '#d9423a' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.62, elevation: 0.24, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.12 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.12 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.12 },
  ],
  shadow: 'feet',
  fit: { target: [0, 0.54, 0], span: 2.1, aspectSpan: 3.4 },
  filename: 'semak-bunga',
  stillPose: 'still',
  initialPose: 'still',
}
