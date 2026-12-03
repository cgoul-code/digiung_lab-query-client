// Smooth scrolling unless the user has asked the system for less motion.
export function prefersReducedMotion() {
  try {
    return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export function scrollBehavior() {
  return prefersReducedMotion() ? 'auto' : 'smooth'
}
