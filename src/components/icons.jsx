import { C } from '../theme/theme.js'

// ── Icons ────────────────────────────────────────────────────────────────────
// One set, one size, one stroke, and the colour of the text beside them. The
// paths are lucide, inlined so nothing extra has to load. Everything that used
// to be an emoji or a stray glyph comes from here.
export function Glyph({ children, size = 16, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }} {...rest}>{children}</svg>
  )
}
export function SettingsIcon(p) {
  return <Glyph {...p}><path d="M20 7h-9" /><path d="M14 17H5" /><circle cx="17" cy="17" r="3" /><circle cx="7" cy="7" r="3" /></Glyph>
}
export function TrashIcon(p) {
  return <Glyph {...p}><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></Glyph>
}
export function UserIcon(p) {
  return <Glyph {...p}><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></Glyph>
}
export function ThreadIcon(p) {
  return <Glyph {...p}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></Glyph>
}
export function DownloadIcon(p) {
  return <Glyph {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></Glyph>
}
export function ExternalIcon(p) {
  return <Glyph {...p}><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></Glyph>
}
export function PlusIcon(p) {
  return <Glyph {...p}><path d="M5 12h14" /><path d="M12 5v14" /></Glyph>
}
export function HistoryIcon(p) {
  return <Glyph {...p}><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l4 2" /></Glyph>
}
// What kind of run a tile, a log entry or a drawer belongs to: an analysemal
// reads across every document (stacked layers), a skill gives a quick answer
// from one search (a spark).
export function AnalysisIcon(p) {
  return <Glyph data-icon="analysis" {...p}><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" /><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" /><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" /></Glyph>
}
export function SkillIcon(p) {
  return <Glyph data-icon="skill" {...p}><path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" /></Glyph>
}
export function LightbulbIcon(p) {
  return <Glyph {...p}><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" /><path d="M9 18h6" /><path d="M10 22h4" /></Glyph>
}
export function CheckIcon(p) {
  return <Glyph {...p}><path d="M20 6 9 17l-5-5" /></Glyph>
}
export function CloseIcon(p) {
  return <Glyph {...p}><path d="M18 6 6 18" /><path d="m6 6 12 12" /></Glyph>
}
export function ChevronLeftIcon(p) {
  return <Glyph {...p}><path d="m15 18-6-6 6-6" /></Glyph>
}
export function ChevronRightIcon(p) {
  return <Glyph {...p}><path d="m9 18 6-6-6-6" /></Glyph>
}
// The disclosure caret is the same chevron, turned down when the section opens.
export function Chevron({ open }) {
  return (
    <span aria-hidden="true" style={{
      color: C.textFaint, display: 'inline-flex',
      transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .18s ease-out',
    }}><ChevronRightIcon size={14} /></span>
  )
}

// Drawn rather than typed: the pencil emoji lies flat on most platforms, and a
// pen that writes points up and to the right.
export function PenIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11.4 1.9 14.1 4.6 5.4 13.3 2 14l.7-3.4z" />
      <path d="M9.9 3.4 12.6 6.1" />
    </svg>
  )
}

export function BubbleIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 3h11v7.5h-6L4.5 13v-2.5h-2z" />
    </svg>
  )
}
