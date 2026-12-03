// Phase D usability: every fold-out and row the mouse can open is a real
// button the keyboard reaches, and tells screen readers whether it is open.
import { describe, it, expect } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'

const POLL_WAIT = { timeout: 5000 }

// Tab from the element before `target` until focus lands on it.
async function tabTo(user, target, max = 60) {
  for (let i = 0; i < max && document.activeElement !== target; i++) await user.tab()
  return document.activeElement === target
}

describe('keyboard-operable toggles (B1)', () => {
  it('Filtre, Analysedybde and Se instruksjonene are buttons with aria-expanded and aria-controls', async () => {
    const { user } = await renderApp()
    for (const [name, opens] of [
      ['Filtre', 'Publisert av'],
      ['Analysedybde', 'Chunks per doc'],
      ['Se instruksjonene', /Systemprompt for free/],
    ]) {
      const toggle = screen.getByRole('button', { name })
      expect(toggle).toHaveAttribute('aria-expanded', 'false')
      expect(await tabTo(user, toggle)).toBe(true)
      await user.keyboard('{Enter}')
      expect(toggle).toHaveAttribute('aria-expanded', 'true')
      const region = document.getElementById(toggle.getAttribute('aria-controls'))
      expect(region).not.toBeNull()
      expect(await within(region).findAllByText(opens)).not.toHaveLength(0)
      await user.keyboard(' ')
      expect(toggle).toHaveAttribute('aria-expanded', 'false')
    }
  })

  it('«Analyse per funn» opens from the keyboard', async () => {
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid{Enter}')
    const toggle = await screen.findByRole('button', { name: 'Analyse per funn (2)' }, POLL_WAIT)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    toggle.focus()
    await user.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById(toggle.getAttribute('aria-controls'))).not.toBeNull()
  })

  it('«Kilder» in a samtale and «Vis utdrag» are buttons', async () => {
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    const chat = screen.getByRole('checkbox', { name: /Samtalemodus/ })
    if (!chat.checked) await user.click(chat)
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Hva med skjermtid?{Enter}')
    const sources = await screen.findByRole('button', { name: 'Kilder (2)' })
    expect(sources).toHaveAttribute('aria-expanded', 'false')
    sources.focus()
    await user.keyboard('{Enter}')
    expect(sources).toHaveAttribute('aria-expanded', 'true')

    const [excerpt] = screen.getAllByRole('button', { name: 'Vis utdrag' })
    expect(excerpt).toHaveAttribute('aria-expanded', 'false')
    excerpt.focus()
    await user.keyboard('{Enter}')
    expect(excerpt).toHaveAccessibleName('Skjul utdrag')
    expect(excerpt).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById(excerpt.getAttribute('aria-controls')))
      .toHaveTextContent('Andelen som bruker mer enn fire timer daglig har økt.')
  })

  it('a samtalelogg entry opens with Enter', async () => {
    window.localStorage.setItem('digiung_lab.history', JSON.stringify([fx.historyEntry({ id: 'c1', question: 'Gammel analyse' })]))
    const { user } = await renderApp()
    const aside = screen.getByText('Samtalelogg').closest('aside')
    const row = within(aside).getByRole('button', { name: /^Gammel analyse/ })
    row.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Aggregert analyse')).toBeInTheDocument()
  })
})
