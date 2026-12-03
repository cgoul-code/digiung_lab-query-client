import { useCallback, useSyncExternalStore } from 'react'

// The app's styles are inline objects, which CSS media queries can't reach, so
// layout that changes with the screen asks this hook instead. One approach for
// every component: read a breakpoint, pick the style.
//
//   narrow   phones (below 760 px): one column, stacked rows, cards instead of
//            tables, drawers and dialogs fill the screen, 44 px touch targets.
//   compact  below 1024 px, so phones and tablets: the samtalelogg is an
//            overlay drawer rather than a column beside the page.
export const NARROW_QUERY = '(max-width: 759.98px)'
export const COMPACT_QUERY = '(max-width: 1023.98px)'

function mediaList(query) {
  try { return window.matchMedia?.(query) || null } catch { return null }
}

export function useMediaQuery(query) {
  const subscribe = useCallback((onChange) => {
    const list = mediaList(query)
    if (!list) return () => {}
    // Safari before 14 has only the deprecated addListener.
    if (list.addEventListener) {
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    }
    list.addListener?.(onChange)
    return () => list.removeListener?.(onChange)
  }, [query])
  // Without matchMedia (jsdom, very old browsers) the desktop layout applies.
  return useSyncExternalStore(subscribe, () => !!mediaList(query)?.matches, () => false)
}

export const useNarrow = () => useMediaQuery(NARROW_QUERY)
export const useCompact = () => useMediaQuery(COMPACT_QUERY)
