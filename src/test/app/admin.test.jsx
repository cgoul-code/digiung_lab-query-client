// Characterization tests: the Settings modal and the three admin drawers.
import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { renderApp } from '../renderApp.jsx'

async function openSettingsRow(user, title) {
  await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
  await user.click(screen.getByRole('button', { name: new RegExp(`^${title}`) }))
}

describe('settings and admin', () => {
  it('the settings menu lists its entries and closes with "Lukk"', async () => {
    const { user } = await renderApp()
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    for (const t of ['Server-URL', 'Fargetema', 'Administrer dokumentbank', 'Administrer analysemaler', 'Administrer skills']) {
      expect(screen.getByRole('button', { name: new RegExp(`^${t}`) })).toBeInTheDocument()
    }
    // The modal has both an icon "×" (aria-label "Lukk") and a text "Lukk" button.
    await user.click(screen.getByText('Lukk', { selector: 'button' }))
    expect(screen.queryByRole('button', { name: /^Fargetema/ })).not.toBeInTheDocument()
  })

  it('"Administrer dokumentbank" opens the drawer and lists the bank\'s entries', async () => {
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    expect(await screen.findByText('Administrer dokumentbank')).toBeInTheDocument()
    for (const t of ['Ungdata 2023', 'Ungdata 2024', 'Skjermbruk blant unge']) {
      expect(await screen.findByText(t)).toBeInTheDocument()
    }
  })

  it('closing an unchanged document panel does not ask for confirmation', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    await screen.findByText('Ungdata 2023')
    await user.keyboard('{Escape}')
    // AdminDrawer deliberately ignores Escape; the backdrop closes it.
    expect(screen.getByText('Administrer dokumentbank')).toBeInTheDocument()
    const backdrop = screen.getByText('Administrer dokumentbank').closest('aside').parentElement
    await user.pointer({ keys: '[MouseLeft]', target: backdrop })
    await waitFor(() => expect(screen.queryByText('Ungdata 2023')).not.toBeInTheDocument())
    expect(confirm).not.toHaveBeenCalled()
  })

  it('"Administrer skills" lists the skills from /admin/skills', async () => {
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer skills')
    expect(await screen.findAllByText('Oppsummering')).not.toHaveLength(0)
    expect(screen.getAllByText(/Kort svar med kildehenvisninger/).length).toBeGreaterThan(0)
  })

  it('"Administrer analysemaler" lists the templates from /admin/query-types', async () => {
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer analysemaler')
    // Rows show label (or key), an EGEN/INNEBYGD tag and the key in monospace.
    expect(await screen.findByText('tema_analyse')).toBeInTheDocument()
    // Built-ins have no server label, so the key shows as the name too.
    expect(screen.getAllByText('strategisk_risiko')).toHaveLength(2)
    expect(screen.getAllByText('EGEN')).toHaveLength(1)
    expect(screen.getAllByText('INNEBYGD')).toHaveLength(6)
    expect(screen.getByRole('button', { name: 'Slett' })).toBeInTheDocument()
  })
})
