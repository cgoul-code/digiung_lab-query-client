// Phase D usability (C1): the new result card lands below the fold, so a run
// scrolls the result area into view — without motion when the user asked for
// less — while focus still goes to the status line.
import { afterEach, describe, it, expect, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { renderApp } from '../renderApp.jsx'

function mockReducedMotion(reduce) {
  window.matchMedia = vi.fn((query) => ({
    matches: reduce && query.includes('prefers-reduced-motion: reduce'),
    media: query, addEventListener() {}, removeEventListener() {},
  }))
}

async function startRun(user) {
  await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
  await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid{Enter}')
  await screen.findByText('kjører…')
}

describe('scroll to the result on run start (C1)', () => {
  afterEach(() => { delete window.matchMedia })

  it('scrolls the result area smoothly to the top of the view and focuses the status', async () => {
    mockReducedMotion(false)
    const spy = vi.spyOn(Element.prototype, 'scrollIntoView')
    const { user } = await renderApp()
    await startRun(user)
    const call = spy.mock.calls.findIndex((_, i) => spy.mock.contexts[i].contains(screen.getByText('kjører…')))
    expect(call).toBeGreaterThanOrEqual(0)
    expect(spy.mock.calls[call][0]).toEqual({ behavior: 'smooth', block: 'start' })
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('status')))
  })

  it('jumps without animation when prefers-reduced-motion is set', async () => {
    mockReducedMotion(true)
    const spy = vi.spyOn(Element.prototype, 'scrollIntoView')
    const { user } = await renderApp()
    await startRun(user)
    expect(spy).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
  })

  // The status said «dette tar 1–3 min» for runs that took 13–17 s (C8).
  it('the start status gives a realistic estimate for the bank\'s size', async () => {
    mockReducedMotion(false)
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid{Enter}')
    expect(await screen.findByText('Analyserer dokumenter — vanligvis under ett minutt…')).toBeInTheDocument()
  })
})
