// Analysemaler and skills each carry their own icon, so the two kinds of
// tile (and what they lead to) can be told apart at a glance.
import { describe, it, expect } from 'vitest'
import { screen, within } from '@testing-library/react'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'

const iconIn = (el) => [...el.querySelectorAll('svg[data-icon]')].map(s => s.dataset.icon)
const drawer = (name) => document.getElementById(screen.getByRole('button', { name }).getAttribute('aria-controls'))

describe('tile icons', () => {
  it('gives every template tile the analysis icon and every skill tile the skill icon', async () => {
    await renderApp()
    const skill = await screen.findByRole('button', { name: /^Oppsummering/ })
    const template = screen.getByRole('button', { name: /^Fri dybdeanalyse/ })

    const tIcon = template.querySelector('svg[data-tile-icon]')
    expect(tIcon).toHaveAttribute('data-tile-icon', 'analysis')
    expect(tIcon).toHaveAttribute('aria-hidden', 'true')
    const sIcon = skill.querySelector('svg[data-tile-icon]')
    expect(sIcon).toHaveAttribute('data-tile-icon', 'skill')
    expect(sIcon).toHaveAttribute('aria-hidden', 'true')
    // The icon does not change what the tile is called.
    expect(template).toHaveAccessibleName(/^Fri dybdeanalyse/)

    const templateIcons = document.querySelectorAll('svg[data-tile-icon="analysis"]')
    const skillIcons = document.querySelectorAll('svg[data-tile-icon="skill"]')
    expect(templateIcons.length).toBe(screen.getAllByRole('button', { name: /^(Problemer|Kritiske øyeblikk|Personas|Fri dybdeanalyse|Strategisk risiko|WHO-kode compliance|Temaanalyse)/ }).length)
    expect(skillIcons.length).toBe(fx.skillsByIndex.ungdata.length)
  })

  it('shows the same icons in the drawer scope line and the samtalelogg tag', async () => {
    window.localStorage.setItem('digiung_lab.history', JSON.stringify([
      fx.historyEntry({ id: 'c1', question: 'Malspørsmål' }),
      { ...fx.historyEntry({ id: 'c2', question: 'Skillspørsmål' }), mode: 'skill', skill: 'oppsummer', queryType: undefined },
    ]))
    const { user } = await renderApp()
    await user.click(screen.getByRole('button', { name: 'Analysedybde' }))
    expect(iconIn(within(drawer('Analysedybde')).getByText(/Gjelder analysemalen/).parentElement)).toEqual(['analysis'])
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    expect(iconIn(within(drawer('Analysedybde')).getByText(/Gjelder skillen/).parentElement)).toEqual(['skill'])

    const aside = screen.getByText('Samtalelogg').closest('aside')
    expect(iconIn(within(aside).getByText('Malspørsmål').closest('button'))).toEqual(['analysis'])
    expect(iconIn(within(aside).getByText('Skillspørsmål').closest('button'))).toEqual(['skill'])
  })
})
