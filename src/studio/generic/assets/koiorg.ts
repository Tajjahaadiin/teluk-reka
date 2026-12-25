import { createKoiorg } from '../../../character/koiorg'
import type { StudioAsset } from '../types'

export const koiorgAsset: StudioAsset = {
  id: 'koiorg',
  name: 'Koiorg',
  series: 'Seri Ikan &nbsp;/&nbsp; 003',
  subtitle: 'Studio Karakter',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#f2e3c8" d="M8 26c0-8 6-13 15-13 7 0 11 4 12 10 3 1 5 2 6 4-2 2-4 3-6 3-2 6-6 9-12 9-9 0-15-5-15-13z"/>
    <path fill="#ec6b5a" d="M14 15c3-1 7-2 10-1 3 1 3 4 1 6-2 2-6 3-9 2-3-1-4-5-2-7z"/>
    <path fill="#46c2b4" d="M40 23l4-5v14l-4-4z"/>
    <circle cx="17" cy="24" r="4.2" fill="#fff"/>
    <circle cx="17" cy="24" r="2.4" fill="#141b22"/>
    <circle cx="15.9" cy="22.8" r="0.9" fill="#fff"/>
    <path fill="none" stroke="#f6d472" stroke-width="2" stroke-linecap="round" d="M13 32c-1 2 0 4 1 5"/>
    <circle cx="34" cy="26" r="3" fill="#6ff0ff"/>`,
  create() {
    const model = createKoiorg()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        body: colors.body,
        patch: colors.patch,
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
    { id: 'body', label: 'Badan', default: '#f2e3c8' },
    { id: 'patch', label: 'Bercak', default: '#ec6b5a' },
    { id: 'fin', label: 'Sirip', default: '#ef7f5c' },
    { id: 'accent', label: 'Energi', default: '#6ff0ff' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.95, elevation: 0.12, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.045 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.045 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.045 },
  ],
  shadow: 'pool',
  fit: { target: [0, 1.42, -0.55], span: 4.9, aspectSpan: 3.4 },
  filename: 'koiorg',
  stillPose: 'still',
  initialPose: 'swim',
}
