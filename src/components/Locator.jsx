import { C, figure } from '../theme/theme.js'

// The page locator is the one detail only a document-analysis tool has: it says
// where in which report a finding came from. Mono, so locators line up down a
// list of sources, and used nowhere else.
export function Locator({ children }) {
  return (
    <span style={{
      ...figure, fontSize: 11, padding: '1px 6px', borderRadius: 4,
      background: C.raised, color: C.textMute, whiteSpace: 'nowrap',
    }}>{children}</span>
  )
}
