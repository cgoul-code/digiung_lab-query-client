// ── Themes ────────────────────────────────────────────────────────────────────
// Each theme provides the same keys as C. Inspired by chatbot-client-HEI20-v2.
// One neutral ramp carries every surface. A theme changes the accent and
// whether the ramp is light or dark, nothing else: a page that reads as
// lavender or peach is a colour wash, and nobody can work in one for an hour.
// The world shows in the accent, the figures and the sources.
export const INK_LIGHT = {
  bg: '#F5F7FA', surface: '#FFFFFF', raised: '#ECEFF4',
  border: 'rgba(17,24,39,0.08)', borderHi: 'rgba(17,24,39,0.16)',
  text: '#111827', textMute: '#4B5565', textFaint: '#6B7487',
  success: '#16A34A', successBg: '#F0FDF4',
  warn: '#B45309', warnBg: '#FEF6E7',
  danger: '#DC2626', dangerBg: '#FEF2F2',
  onAccent: '#FFFFFF',
  headerBg: 'rgba(248,250,252,0.85)',
}
export const INK_DARK = {
  bg: '#0B0D14', surface: '#11141C', raised: '#1A1E28',
  border: 'rgba(238,240,245,0.08)', borderHi: 'rgba(238,240,245,0.16)',
  text: '#EEF0F5', textMute: '#A3A9B8', textFaint: '#7A8296',
  success: '#4CC38A', successBg: '#0E2A1E',
  warn: '#FBBF24', warnBg: '#2A1F08',
  danger: '#E5484D', dangerBg: '#2A1012',
  onAccent: '#0B0D14',
  headerBg: 'rgba(11,13,20,0.85)',
}
// Every accent clears 4.5:1 against the text that sits on it.
export const THEMES = {
  slate:    { label: 'Lys',      swatch: '#02636C', ...INK_LIGHT, accent: '#02636C', accentBg: '#ECF3F4', accentSoft: '#D5E6E8' },
  dark:     { label: 'Mørk',     swatch: '#5FBDC4', ...INK_DARK,  accent: '#5FBDC4', accentBg: '#0E2B2F', accentSoft: '#13383D' },
  sea:      { label: 'Kobolt',   swatch: '#1D4ED8', ...INK_LIGHT, accent: '#1D4ED8', accentBg: '#EEF2FF', accentSoft: '#DBE4FE' },
  lavender: { label: 'Indigo',   swatch: '#5B4B9A', ...INK_LIGHT, accent: '#5B4B9A', accentBg: '#F1EFF8', accentSoft: '#E0DBF0' },
  peach:    { label: 'Tegl',     swatch: '#A2552A', ...INK_LIGHT, accent: '#A2552A', accentBg: '#FBF0E9', accentSoft: '#F4DCCB' },
}
export const THEME_LIST = Object.entries(THEMES).map(([key, t]) => ({ key, ...t }))
export const DEFAULT_THEME = 'slate'
