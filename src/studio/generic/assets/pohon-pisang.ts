import { createPohonPisang } from '../../../character/pohon-pisang'
import type { StudioAsset } from '../types'

export const pohonPisangAsset: StudioAsset = {
  id: 'pohon-pisang',
  name: 'Pohon Pisang',
  series: 'Seri Alam &nbsp;/&nbsp; 003',
  subtitle: 'Studio Alam',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#8b9a4a" d="M20 44l1-16-1-12h5l2 12-1 16z"/>
    <path fill="#a67d50" d="M20 44l2-8 2 3 1 5zm6-22 4-5 1 3-3 4zm-8 4 4-6 2 2-4 6z"/>
    <path fill="#94c14b" d="M24 16C18 10 10 8 5 10c5 3 8 8 9 12 4-1 8-2 10-6z"/>
    <path fill="#76a83d" d="M24 15c4-7 12-9 17-7-5 3-8 8-9 12-4-1-6-2-8-5z"/>
    <path fill="#568736" d="M23 17c-5 2-11 3-15 8 5 0 9 1 12 4 2-4 3-8 3-12z"/>
    <path fill="#b4d46a" d="M25 15c5 1 11 2 15 6-5 1-8 2-11 5-2-4-4-7-4-11z"/>
    <path fill="#f2ce38" d="M27 29c2-3 6-3 8 0 2 2 1 6-1 7-1 2-4 2-5 0-3-1-4-5-2-7z"/>
    <path fill="#d7a629" d="M27 33c2 1 5 1 7-1-1 3-4 5-6 4z"/>
    <path fill="#8e2f4f" d="M31 37l4 4-3 3-4-3z"/>`,
  create() {
    const model = createPohonPisang()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        leaf: colors.leaf,
        leafDark: colors.leafDark,
        trunk: colors.trunk,
        banana: colors.banana,
        bud: colors.bud,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<path d="M12 21V9c0-3 2-5 4-5s3 2 3 4v4"/><path d="M12 9c-4-4-8-2-9 1 3 1 6 2 9 0zm0-1c3-5 8-5 10-2-3 2-6 3-10 2z"/><path d="M14 16c2-2 4-2 5 0s0 4-2 4-4-2-3-4z"/>' },
    { id: 'angin', label: 'Angin', icon: '<path d="M3 8c4-2 8 2 12 0s5-2 6 1M4 13c4-2 8 2 12 0s5-1 5 1M6 18c3-1 6 1 10 0"/><path d="M11 20V9c0-3 2-4 4-4s3 2 3 4v4m-7-4c-3-3-6-1-7 1 2 1 4 2 7 1zm0 0c2-4 6-4 8-1-2 1-5 2-8 1z"/>' },
    { id: 'goyang', label: 'Goyang', icon: '<path d="M12 21V8c0-3 2-5 4-5s3 2 3 4v5"/><path d="M12 9c-4-4-8-2-9 1 3 1 6 2 9 0zm0-1c3-5 8-5 10-2-3 2-6 3-10 2z"/><path d="M17 11c3-2 6 0 6 3s-3 5-6 4m0 0 1 3m-1-3-3 2"/><circle cx="19" cy="15" r="1.6" fill="none"/>' },
  ],
  colors: [
    { id: 'leaf', label: 'Daun', default: '#7ec243' },
    { id: 'leafDark', label: 'Daun Tua', default: '#4e9637' },
    { id: 'trunk', label: 'Batang', default: '#8ba34c' },
    { id: 'banana', label: 'Pisang', default: '#f5cd3d' },
    { id: 'bud', label: 'Jantung', default: '#9e3252' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.62, elevation: 0.24, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.1 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.1 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.1 },
  ],
  shadow: 'feet',
  fit: { target: [0.05, 1.65, 0.1], span: 3.9, aspectSpan: 4.6 },
  filename: 'pohon-pisang',
  stillPose: 'still',
  initialPose: 'still',
}
