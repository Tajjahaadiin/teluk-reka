import { createGurtorg } from '../../../character/gurtorg'
import type { StudioAsset } from '../types'

export const gurtorgAsset: StudioAsset = {
  id: 'gurtorg',
  name: 'Gurtorg',
  series: 'Seri Ikan &nbsp;/&nbsp; 005',
  subtitle: 'Studio Karakter',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#ee6a4c" d="M13 30c-2-7 2-13 11-13s13 5 12 13c-1 5-5 8-11 8s-11-3-12-8z"/>
    <path fill="#f3e7c9" d="M17 15c3-2 10-2 13 0l-2 5c-2-1-7-1-9 0z"/>
    <path fill="#4fe0d2" d="M21 8l3-5 3 5-1 4h-4z"/>
    <path fill="#f0a02a" d="M8 30l-3-5 3-2 3 4zm-1 6 3 2 1-4z"/>
    <path fill="#f0a02a" d="M40 30l3-5-3-2-3 4zm1 6-3 2-1-4z"/>
    <circle cx="18" cy="24" r="3.6" fill="#f0a02a"/>
    <circle cx="18" cy="24" r="2" fill="#35d6c8"/>
    <circle cx="28" cy="25" r="3.6" fill="#141b22"/>
    <circle cx="27" cy="24" r="1" fill="#fff"/>`,
  create() {
    const model = createGurtorg()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        body: colors.body,
        metal: colors.metal,
        crystal: colors.crystal,
        accent: colors.accent,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<circle cx="12" cy="9" r="5"/><path d="M6 17c1-3 3-4 6-4s5 1 6 4M4 20l2-3m12 0 2 3"/>' },
    { id: 'crawl', label: 'Merayap', icon: '<circle cx="13" cy="8" r="4"/><path d="M8 14c-2 2-3 5-1 7m4-6-1 7m5-7 1 7m3-8c2 2 3 5 1 7"/>' },
    { id: 'grab', label: 'Cengkeram', icon: '<circle cx="10" cy="10" r="4"/><path d="M5 18c0-3 2-5 5-5s5 2 5 5M16 8l4-4m0 0 2 1-1 2M16 14l4-3m0 0 2 1-1 2"/>' },
    { id: 'greet', label: 'Sapa', icon: '<circle cx="12" cy="11" r="5"/><path d="M6 19c1-3 3-4 6-4s5 1 6 4M18 6V1m3 2 1-2"/>' },
  ],
  colors: [
    { id: 'body', label: 'Koral', default: '#e66654' },
    { id: 'metal', label: 'Helm', default: '#ece4cf' },
    { id: 'crystal', label: 'Kristal', default: '#4fe0d2' },
    { id: 'accent', label: 'Kuningan', default: '#f0b844' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.55, elevation: 0.2, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.1 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.1 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.1 },
  ],
  shadow: 'pool',
  fit: { target: [0, 1.25, 0.05], span: 4.1, aspectSpan: 3.6 },
  filename: 'gurtorg',
  stillPose: 'still',
  initialPose: 'still',
}
