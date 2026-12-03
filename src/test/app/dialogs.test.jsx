// Phase D usability (B2, B4): dialogs keep focus inside, close on Escape
// (through the caller's guard), hand focus back to their opener, and the
// focus ring is visible in every theme.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server.js'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'
import { applyTheme } from '../../theme/theme.js'
import { THEMES } from '../../theme/themes.js'

const api = (p) => `${fx.API_BASE}${p}`

async function openDocsPanel(user) {
  await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
  await user.click(screen.getByRole('button', { name: /^Administrer dokumentbank/ }))
  await screen.findByText('Ungdata 2023')
  return screen.getByRole('dialog', { name: 'Administrer dokumentbank' })
}

describe('dialogs (B2)', () => {
  it('Innstillinger is a modal dialog that keeps Tab inside and returns focus on Escape', async () => {
    const { user } = await renderApp()
    const opener = screen.getByRole('button', { name: 'Innstillinger' })
    await user.click(opener)
    const dialog = screen.getByRole('dialog', { name: 'Innstillinger' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog.contains(document.activeElement)).toBe(true)

    for (let i = 0; i < 15; i++) {
      await user.tab()
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
    await user.tab({ shift: true })
    expect(dialog.contains(document.activeElement)).toBe(true)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('Escape that ends an IME composition does not close the dialog (review D #7)', async () => {
    const { user } = await renderApp()
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    const dialog = screen.getByRole('dialog', { name: 'Innstillinger' })
    fireEvent.keyDown(document.activeElement, { key: 'Escape', isComposing: true })
    fireEvent.keyDown(document.activeElement, { key: 'Escape', keyCode: 229 })
    expect(dialog).toBeInTheDocument()
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('the documents panel is a dialog; Escape closes the editor on top first, then the panel', async () => {
    const { user } = await renderApp()
    const panel = await openDocsPanel(user)
    expect(panel).toHaveAttribute('aria-modal', 'true')

    const [edit] = within(panel).getAllByRole('button', { name: 'Rediger' })
    await user.click(edit)
    const editor = screen.getByRole('dialog', { name: 'Rediger dokument' })
    expect(editor.contains(document.activeElement)).toBe(true)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Rediger dokument' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Administrer dokumentbank' })).toBeInTheDocument()
    expect(edit).toHaveFocus()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Innstillinger' })).toHaveFocus()
  })

  it('Escape on the documents panel goes through its guard for unbuilt changes', async () => {
    server.use(http.delete(api('/admin/entries'), () => HttpResponse.json({ ok: true })))
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(true).mockReturnValueOnce(false)
    const { user } = await renderApp()
    const panel = await openDocsPanel(user)
    const before = within(panel).getAllByRole('button', { name: 'Rediger' }).length
    const [del] = within(panel).getAllByRole('button', { name: 'Slett' })
    await user.click(del)
    await waitFor(() => expect(within(panel).getAllByRole('button', { name: 'Rediger' })).toHaveLength(before - 1))

    await user.keyboard('{Escape}')
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(confirm.mock.calls[1][0]).toMatch(/Lukke og forkaste endringene\?/)
    expect(screen.getByRole('dialog', { name: 'Administrer dokumentbank' })).toBeInTheDocument()
  })
})

describe('focus ring (B4)', () => {
  it('index.css has one :focus-visible rule in the accent colour', () => {
    const css = readFileSync(resolve(globalThis.process.cwd(), 'src/index.css'), 'utf8')
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent/)
  })

  it('the accent variable follows the theme, light and dark', () => {
    applyTheme('dark')
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe(THEMES.dark.accent)
    applyTheme('slate')
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe(THEMES.slate.accent)
  })
})
