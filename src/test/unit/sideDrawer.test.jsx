// iOS Safari scrolls the page behind an overlay that only sets overflow:
// hidden on body (review D #10). The drawer pins the body and puts the scroll
// position back on close.
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { SideDrawer } from '../../components/SideDrawer.jsx'

describe('SideDrawer scroll lock', () => {
  it('pins the body while open and restores it and the scroll position on close', () => {
    Object.defineProperty(window, 'scrollY', { value: 240, configurable: true })
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const { rerender } = render(<SideDrawer open onClose={() => {}} label="Logg"><p>x</p></SideDrawer>)
    expect(document.body.style.position).toBe('fixed')
    expect(document.body.style.top).toBe('-240px')
    expect(document.body.style.overflow).toBe('hidden')
    rerender(<SideDrawer open={false} onClose={() => {}} label="Logg"><p>x</p></SideDrawer>)
    expect(document.body.style.position).toBe('')
    expect(document.body.style.top).toBe('')
    expect(document.body.style.overflow).toBe('')
    expect(scrollTo).toHaveBeenCalledWith(0, 240)
    scrollTo.mockRestore()
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  })
})
