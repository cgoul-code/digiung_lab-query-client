import { expect } from '@playwright/test'

// Layout checks shared by the mobile specs.
export const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
export const SMALL_PHONE = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }
export const TABLET = { viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true }

// Nothing on the page reaches past the right edge: no sideways scrolling.
export async function expectNoHorizontalOverflow(page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
  }))
  expect(scrollWidth, 'page is wider than the screen').toBeLessThanOrEqual(innerWidth)
}

// The element lies wholly inside the viewport horizontally.
export async function expectInsideViewport(locator) {
  const box = await locator.boundingBox()
  const width = await locator.page().evaluate(() => window.innerWidth)
  expect(box, 'element is not rendered').not.toBeNull()
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5)
}

// A touch target of at least 44 × 44 px.
export async function expectTapTarget(locator, min = 44) {
  const box = await locator.boundingBox()
  expect(box.height, 'touch target too low').toBeGreaterThanOrEqual(min - 0.5)
  expect(box.width, 'touch target too narrow').toBeGreaterThanOrEqual(min - 0.5)
}

// Every open dialog scrolls only up and down: nothing in it is wider than it is.
export async function expectDialogsFit(page) {
  const dialogs = await page.evaluate(() => [...document.querySelectorAll('[role=dialog]')]
    .map(d => ({ label: d.getAttribute('aria-label'), scrollWidth: d.scrollWidth, clientWidth: d.clientWidth })))
  for (const d of dialogs) {
    expect(d.scrollWidth, `«${d.label}» scrolls sideways`).toBeLessThanOrEqual(d.clientWidth)
  }
}

// The dialog covers the whole viewport.
export async function expectFullScreen(locator) {
  const box = await locator.boundingBox()
  const { width, height } = await locator.page().evaluate(() => ({ width: innerWidth, height: innerHeight }))
  expect(Math.round(box.x)).toBe(0)
  expect(Math.round(box.y)).toBe(0)
  expect(Math.round(box.width)).toBe(width)
  expect(Math.round(box.height)).toBe(height)
}
