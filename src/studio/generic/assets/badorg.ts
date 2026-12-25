import { createBadorg } from '../../../character/badorg'
import type { StudioAsset } from '../types'

export const badorgAsset: StudioAsset = {
  id: 'badorg',
  name: 'Badorg',
  series: 'Seri Ikan &nbsp;/&nbsp; 001',
  subtitle: 'Studio Karakter',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#ff8a1f" d="M7 24c4-8 12-12 20-12s13 5 15 12c-2 7-7 12-15 12S11 32 7 24z"/>
    <path fill="#fff0cc" d="M18 13c2 3 2 9 0 13-2-4-2-10 0-13zm11 1c2 3 2 8 0 11-2-3-2-8 0-11z"/>
    <path fill="#103448" d="M40 24l4-6v12z"/>
    <circle cx="14" cy="22" r="3.4" fill="#40d8c1" stroke="#103448" stroke-width="1.6"/>
    <circle cx="14" cy="22" r="1.2" fill="#103448"/>`,
  create() {
    const model = createBadorg()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        body: colors.body,
        fin: colors.fin,
        accent: colors.accent,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<circle cx="12" cy="4" r="2"/><path d="M7 15V9q5-2 10 0v6M10 12v10m4-10v10"/>' },
    { id: 'swim', label: 'Renang', icon: '<path d="M3 12c3-5 8-7 13-7 3 0 5 3 5 7s-2 7-5 7c-5 0-10-2-13-7zm18 0 3-4v8z"/><circle cx="8" cy="11" r="1"/>' },
    { id: 'dash', label: 'Laju', icon: '<path d="M2 12c3-5 7-7 11-7s6 3 6 7-2 7-6 7-8-2-11-7zm17 0 3-4v8z"/><path d="M3 6h4M1 17h4"/>' },
    { id: 'greet', label: 'Sapa', icon: '<path d="M4 13c3-5 8-7 12-7 3 0 4 3 4 6s-1 6-4 6c-4 0-9-1-12-5zm16 0 3-4v8z"/><path d="M8 8V4m4 2V3"/>' },
  ],
  colors: [
    { id: 'body', label: 'Badan', default: '#f5851c' },
    { id: 'fin', label: 'Sirip', default: '#ee7a16' },
    { id: 'accent', label: 'Aksen', default: '#35e6d8' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.95, elevation: 0.12, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.045 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.045 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.045 },
  ],
  shadow: 'pool',
  fit: { target: [0, 1.45, 0], span: 4.6, aspectSpan: 3.1 },
  filename: 'badorg',
  stillPose: 'still',
  initialPose: 'swim',
}
