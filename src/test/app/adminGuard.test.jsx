// Round 1 follow-up: Escape, the backdrop and «×» on the skills and
// analysemaler panels ask before they throw away a form with unsaved changes,
// as the documents panel does.
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderApp } from '../renderApp.jsx'

async function openPanel(user, title) {
  await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
  await user.click(screen.getByRole('button', { name: new RegExp(`^${title}`) }))
  return screen.getByRole('dialog', { name: title })
}

const backdropOf = (dialog) => dialog.parentElement

describe('unsaved-changes guard on the skills panel', () => {
  it('closes at once when nothing is typed', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const { user } = await renderApp()
    await openPanel(user, 'Administrer skills')
    await user.click(await screen.findByRole('button', { name: '+ Ny skill' }))
    await user.keyboard('{Escape}')
    expect(confirm).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('asks on Escape with a half-written skill, and stays when told no', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const { user } = await renderApp()
    await openPanel(user, 'Administrer skills')
    await user.click(await screen.findByRole('button', { name: '+ Ny skill' }))
    await user.type(screen.getByPlaceholderText('f.eks. Klinisk ammeveiledning'), 'Min skill')

    await user.keyboard('{Escape}')
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(confirm.mock.calls[0][0]).toMatch(/forkaste endringene\?/)
    expect(screen.getByDisplayValue('Min skill')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('asks on a backdrop click while an edit is changed', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { user } = await renderApp()
    const panel = await openPanel(user, 'Administrer skills')
    await user.click(await screen.findByRole('button', { name: 'Rediger' }))
    await user.type(screen.getByDisplayValue('Oppsummering'), ' 2')
    fireEvent.mouseDown(backdropOf(panel))
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog', { name: 'Administrer skills' })).toBeInTheDocument()
  })
})

describe('unsaved-changes guard on the analysemaler panel', () => {
  it('asks before discarding a half-done veiviser', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const { user } = await renderApp()
    await openPanel(user, 'Administrer analysemaler')
    await user.click(await screen.findByRole('button', { name: '+ Ny analysemal (veiviser)' }))
    await user.type(screen.getByPlaceholderText('f.eks. Strategisk risiko'), 'Min mal')

    await user.keyboard('{Escape}')
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(screen.getByDisplayValue('Min mal')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Lukk' }))
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('asks before discarding the «Enkel mal» form, not for an untouched one', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { user } = await renderApp()
    await openPanel(user, 'Administrer analysemaler')
    await user.click(await screen.findByRole('button', { name: '+ Enkel mal' }))
    await user.type(screen.getByPlaceholderText('tiltak'), 'tiltak')
    await user.keyboard('{Escape}')
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog', { name: 'Administrer analysemaler' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Avbryt' }))
    await user.keyboard('{Escape}')
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
