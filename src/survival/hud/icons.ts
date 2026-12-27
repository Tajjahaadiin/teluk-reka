import type { RelicId, WeaponId } from '../types.ts'

const LINE = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"'

export const ICONS = {
  bolt: `<svg viewBox="0 0 24 24" ${LINE} stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  /** Right mouse button. */
  mouseRight: `<svg viewBox="0 0 16 20" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="17" rx="6.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 1.5c4 0 6.5 2.6 6.5 6.4V9H8Z" fill="currentColor"/></svg>`,
  mouseLeft: `<svg viewBox="0 0 16 20" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="17" rx="6.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 1.5c-4 0-6.5 2.6-6.5 6.4V9H8Z" fill="currentColor"/></svg>`,
} as const

/** Painted icons for the equipment slots. */
export const ITEM_ICONS = {
  diver: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M20 3.5h8a1.5 1.5 0 0 1 1.5 1.5v4h-11V5A1.5 1.5 0 0 1 20 3.5Z" fill="#2f9f94" stroke="#e2c485" stroke-width="1.2"/><circle cx="24" cy="25" r="16" fill="#b43a28"/><path d="M12 17.5A15.5 15.5 0 0 1 30 10.6" fill="none" stroke="#e98a70" stroke-width="2" stroke-linecap="round" opacity=".75"/><circle cx="24" cy="25" r="16" fill="none" stroke="#e2c485" stroke-width="1.6"/><circle cx="24" cy="26.5" r="9.4" fill="#10292f" stroke="#e2c485" stroke-width="2.6"/><path d="M18.6 23.4c1.6-2.7 4.4-4 7.4-3.6" fill="none" stroke="#a9f3e8" stroke-width="1.8" stroke-linecap="round"/><path d="M4.5 21.5h3.6v9H4.5zM39.9 21.5h3.6v9h-3.6z" fill="#241d16" stroke="#e2c485" stroke-width="1"/></svg>`,
  spin: `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke-linecap="round"><path d="M10.4 16.6A16 16 0 1 1 8.4 27" stroke="#2f8f86" stroke-width="5"/><path d="M10.4 16.6A16 16 0 1 1 8.4 27" stroke="#a2f4e6" stroke-width="2"/><path d="M8 9.5l1.8 8.4 8.2-2.1" stroke="#a2f4e6" stroke-width="2.6" stroke-linejoin="round"/><path d="M17 27.5a7.6 7.6 0 1 0 2.4-9.6" stroke="#dcb968" stroke-width="2.2"/><circle cx="24" cy="24" r="2.6" fill="#f8e4ad"/></svg>`,
  guard: `<svg viewBox="0 0 48 48" aria-hidden="true" stroke-linejoin="round"><path d="M24 5.5 39.5 11v12.4c0 9.6-6.4 16.2-15.5 19.6C14.9 39.6 8.5 33 8.5 23.4V11Z" fill="#1c4a49" stroke="#8fe9da" stroke-width="1.8"/><path d="M24 5.5 39.5 11v12.4c0 9.6-6.4 16.2-15.5 19.6Z" fill="#2f8f86" opacity=".55"/><path d="M24 13.6l8 4.6v9.3l-8 4.6-8-4.6v-9.3Z" fill="none" stroke="#d4fff6" stroke-width="1.5"/><path d="M24 13.6V7.8M32 18.2l5-2.9M32 27.5l4 2.4M24 32.1v7M16 27.5l-4 2.4M16 18.2l-5-2.9" stroke="#8fe9da" stroke-width="1" opacity=".7"/></svg>`,
  flask: `<svg viewBox="0 0 48 48" aria-hidden="true" stroke-linejoin="round"><defs><clipPath id="flask-body"><path d="M20.4 15h7.2v5.6l8.9 13.2c2.8 4.2 0 8.7-4.6 8.7H16.1c-4.6 0-7.4-4.5-4.6-8.7l8.9-13.2Z"/></clipPath><linearGradient id="flask-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd87e"/><stop offset=".45" stop-color="#e0672f"/><stop offset="1" stop-color="#8d1f1a"/></linearGradient></defs><path d="M20.4 11h7.2v9.6l8.9 13.2c2.8 4.2 0 8.7-4.6 8.7H16.1c-4.6 0-7.4-4.5-4.6-8.7l8.9-13.2Z" fill="#1a1613" opacity=".85"/><g clip-path="url(#flask-body)"><rect class="flask-fill" x="8" y="15" width="32" height="28" fill="url(#flask-gold)"/></g><path d="M20.4 11v9.6l-8.9 13.2c-2.8 4.2 0 8.7 4.6 8.7h15.8c4.6 0 7.4-4.5 4.6-8.7l-8.9-13.2V11" fill="none" stroke="#e2c485" stroke-width="1.8"/><path d="M18.4 6h11.2v5H18.4z" fill="#6f5630" stroke="#e2c485" stroke-width="1.4"/><path d="M15.8 34.6c.8-2.4 2.4-4.4 4-6.6" fill="none" stroke="#fff3cf" stroke-width="1.8" stroke-linecap="round" opacity=".8"/></svg>`,
} as const

export const WEAPON_ICONS: Record<WeaponId, string> = {
  fists: `<svg viewBox="0 0 48 48" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><path d="M11.5 21.6c0-3 1.9-4.8 4.3-4.8 2.1 0 3.4 1.4 3.4 1.4s.5-3.8 3.9-3.8c2.9 0 3.9 2.4 3.9 2.4s.9-2.4 3.7-2.4c3 0 3.7 3 3.7 3s.9-1 2.4-1c2.4 0 3.7 1.9 3.7 4.3v7.8c0 7.2-5 12-12.7 12-8 0-12.8-3.8-14.6-10Z" fill="#a83a28" stroke="#e8c48a" stroke-width="1.5"/><path d="M19.2 18.2v7.4M27 16.8v8.6M34.4 17.4v8" stroke="#5e190f" stroke-width="1.8"/><path d="M13 27.2c4-1.4 8.4-1.4 11.4.4 2.6 1.6 1.6 5.2-1.6 5.2h-6" fill="#c5533c" stroke="#e8c48a" stroke-width="1.4"/><path d="M16 38.8h18" stroke="#8fe9da" stroke-width="2.2"/></svg>`,
  pulse_spear: `<svg viewBox="0 0 48 48" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><path d="M7 41 30 18" stroke="#231d17" stroke-width="5"/><path d="M7 41 30 18" stroke="#a78e5d" stroke-width="3"/><path d="M12.5 35.5l3 3M16.5 31.5l3 3" stroke="#e8d29a" stroke-width="1.4"/><path d="M25.6 16.2 31 9.4 43 5l-4.4 12-6.8 5.4-1.4-4.8Z" fill="#2f9f94" stroke="#c9fff4" stroke-width="1.4"/><path d="M31.4 16.6 42 6" stroke="#effffb" stroke-width="1.2"/><path d="M22.6 20.4l5 5" stroke="#e8c48a" stroke-width="2.6"/></svg>`,
  pulse_blaster: `<svg viewBox="0 0 48 48" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><path d="M4.5 16.5h27l3-3h4.6v4.6l4.4 1.6v5H31l-2.4 3.6h-7L17.4 40H8.6l3.6-12H7.4l-2.9-4Z" fill="#333c45" stroke="#d3bd85" stroke-width="1.5"/><path d="M22 20.4h14.5" stroke="#1c6a7c" stroke-width="4"/><path d="M22 20.4h14.5" stroke="#8eeaff" stroke-width="1.8"/><circle cx="13" cy="21.6" r="2.6" fill="#ffd273" stroke="#6b5123" stroke-width="1"/></svg>`,
  tide_blades: `<svg viewBox="0 0 48 48" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><path d="M10 42 15 33.4M38 42 33 33.4" stroke="#231d17" stroke-width="5.4"/><path d="M10 42 15 33.4M38 42 33 33.4" stroke="#2f7f78" stroke-width="3"/><path d="M14 34.6C4.6 25 6.6 11 21.6 4.6 15.6 13 16.4 22.6 19.4 30.8Z" fill="#2f9f94" stroke="#c9fff4" stroke-width="1.4"/><path d="M34 34.6C43.4 25 41.4 11 26.4 4.6 32.4 13 31.6 22.6 28.6 30.8Z" fill="#2f9f94" stroke="#c9fff4" stroke-width="1.4"/><path d="M17.4 12.4c-2.4 5.4-2 12.2.4 17.6M30.6 12.4c2.4 5.4 2 12.2-.4 17.6" fill="none" stroke="#effffb" stroke-width="1.1"/><path d="M11.8 31.8l8 2.6M36.2 31.8l-8 2.6" stroke="#e8c48a" stroke-width="2.8"/></svg>`,
  abyss_sword: `<svg viewBox="0 0 48 48" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><path d="M6.5 41.5 15 33" stroke="#231d17" stroke-width="5.4"/><path d="M6.5 41.5 15 33" stroke="#4a63a8" stroke-width="3"/><circle cx="6.4" cy="41.6" r="2.6" fill="#dfe9ff" stroke="#6b5123" stroke-width="1"/><path d="M13.4 28.6 35.6 7.2 43.5 4.5 41 12.2 19.4 34.6Z" fill="#2c4a92" stroke="#c4d6ff" stroke-width="1.5"/><path d="M20 28 40 8" stroke="#e6efff" stroke-width="2.4"/><path d="M27.6 14.9l-1.6-4 5.6.2M33.1 20.4l4 1.6-.2-5.6" fill="#c4d6ff" stroke="#c4d6ff" stroke-width="1"/><path d="M10.6 25.8c.4 4 1.8 5.2 4.6 7 1.8 2.8 3 4.2 7 4.6" fill="none" stroke="#e8c48a" stroke-width="2.8"/></svg>`,
  anchor_hammer: `<svg viewBox="0 0 48 48" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><path d="M6.5 41.5 31 17" stroke="#231d17" stroke-width="5.4"/><path d="M6.5 41.5 31 17" stroke="#8a5a34" stroke-width="3"/><path d="M15 27.8l5.2 5.2M19.4 23.4l5.2 5.2" stroke="#e8c48a" stroke-width="1.8"/><path d="M17.8 12.6c1.8-5 7.2-8.4 13.4-7.4 7.2 1.2 11 5.400 11.6 11.6.6 6-2.4 11.200-7.4 13.400l.6-7.200c2.200-3.800.8-7.600-2.600-9.200-3.400-1.600-6.400-.8-8.600 1.400Z" fill="#39424f" stroke="#e8c48a" stroke-width="1.500"/><path d="M17.8 12.6c.6-1.800 1.800-3.400 3.400-4.600l3.600 6.200ZM35.400 30.200c1.900-.8 3.500-2.200 4.700-3.900l-4.100-3.300Z" fill="#ff9a3a" stroke="#ffd9a0" stroke-width="1.100"/><circle cx="33.400" cy="14.600" r="2.600" fill="#ffb04a" stroke="#6b5123" stroke-width="1"/></svg>`,
}

const relic = (width: number, body: string) =>
  `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`

const CORE = '<path d="M3 10c2.5-4 7.5-4 11 0-3.5 4-8.5 4-11 0Z"/><path d="M14 10l3-2.5v5L14 10Z"/>'
const FIN = '<path d="M4 15c1-5 5-9 12-10-1 7-5 11-12 10Z"/><path d="M8 12l4-4"/>'
const CLAW = '<path d="M6 15a5 5 0 0 1 0-10c2 0 3 1.5 2 3.5L11 10l-3 1.5c1 2 0 3.5-2 3.5Z"/><path d="M12 13l4 3"/>'
const PRISM = '<polygon points="10 2 12.2 7.4 18 7.8 13.5 11.6 15 17.5 10 14.3 5 17.5 6.5 11.6 2 7.8 7.8 7.4"/>'
const SHELL = '<polygon points="10 3 16 6.5 16 13.5 10 17 4 13.5 4 6.5"/><circle cx="10" cy="10" r="2.2"/>'
const WING = '<path d="M2 11 10 5l8 6-8 4-8-4Z"/><path d="M10 15v3"/>'
const CROWN = '<path d="M3 15 4.5 6l4 4L10 4l1.5 6 4-4L17 15H3Z"/>'

export const RELIC_ICONS: Record<RelicId, string> = {
  badorg_core: relic(1.8, CORE),
  koiorg_fin: relic(1.8, FIN),
  keporg_claw: relic(1.8, CLAW),
  storg_prism: relic(1.7, PRISM),
  penyorg_shell: relic(1.8, SHELL),
  mantorg_wing: relic(1.8, WING),
  gurtorg_crown: relic(1.8, CROWN),
  rage_badorg_core: relic(2.1, CORE),
  rage_koiorg_fin: relic(2.1, FIN),
  rage_keporg_claw: relic(2.1, CLAW),
  rage_storg_prism: relic(2, PRISM),
  rage_penyorg_shell: relic(2.1, SHELL),
  rage_mantorg_wing: relic(2.1, WING),
  rage_gurtorg_crown: relic(2.1, CROWN),
  hiorg_tooth: relic(1.8, '<path d="M4 4c2.500 1.200 9.500 1.200 12 0-.4 5.600-2.200 9.800-6.600 13C6.600 13.200 4.800 9.400 4 4Z"/><path d="M8 8c.4 2.200 1 3.800 1.800 5"/>'),
  uborg_bell: relic(1.8, '<path d="M4 10.500C4 6 6.600 3 10 3s6 3 6 7.500c-1.300 1.200-2.700 1.200-4 0-1.300 1.200-2.700 1.200-4 0-1.300 1.200-2.700 1.200-4 0Z"/><path d="M7 13.500c.8 1.200-.8 2.200 0 3.500M10 13.500v4M13 13.500c-.8 1.200.8 2.200 0 3.500"/>'),
  lentorg_lamp: relic(1.8, '<path d="M10 2v2.500M6.500 7h7M7 7c0-1.600 1.300-2.500 3-2.500S13 5.400 13 7M7 7l-1 7.500h8L13 7M5.500 17h9"/><path d="M10 9.500v2.500"/>'),
  kudorg_lance: relic(1.8, '<path d="M3 17 9 11M7.500 8.500l4 4"/><path d="M9 11 17 3l-2.500 8-3 1.500Z"/>'),
  nagorg_pearl: relic(1.8, '<circle cx="10" cy="11.500" r="4.500"/><path d="M8 10.500c.4-.9 1-1.300 1.800-1.400M3.500 8C4 4.800 6.600 2.800 10 2.800S16 4.800 16.500 8M3.500 8 2 6M16.500 8 18 6"/>'),
  samorg_heart: relic(1.8, '<path d="M10 17C5 13.500 3 10.800 3 7.800 3 5.500 4.700 4 6.600 4 8.200 4 9.400 5 10 6.300 10.600 5 11.800 4 13.400 4 15.300 4 17 5.500 17 7.800c0 3-2 5.700-7 9.200Z"/><path d="M10 8v5.500M8 9v1.500c0 1 .8 1.500 2 1.500s2-.5 2-1.500V9"/>'),
}
