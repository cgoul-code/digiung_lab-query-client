// The example questions sit behind «Eksempler» beside the run button. Picking
// one fills the question field and nothing more: the run is still the user's.
import { describe, it, expect, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server.js'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'
import { EXAMPLE_QUESTIONS } from '../../content/examples.js'

const examplesButton = () => screen.getByRole('button', { name: 'Eksempler' })

describe('example questions', () => {
  const savedDefault = EXAMPLE_QUESTIONS._default
  afterEach(() => { EXAMPLE_QUESTIONS._default = savedDefault })

  it('opens a dialog with the bank\'s examples; picking one fills the field without running', async () => {
    const posts = []
    server.events.on('request:start', ({ request }) => { if (request.method !== 'GET') posts.push(request.url) })
    const { user } = await renderApp()
    const field = screen.getByLabelText('Spørsmål til dokumentene')
    await user.type(field, 'gammel tekst')

    await user.click(examplesButton())
    const dialog = screen.getByRole('dialog', { name: 'Eksempler på spørsmål' })
    expect(within(dialog).getByText('Dokumentbank: Ungdata-rapporter')).toBeInTheDocument()
    const options = within(dialog).getAllByRole('button').filter(b => fx.exampleQuestions.ungdata.includes(b.textContent))
    expect(options.map(b => b.textContent)).toEqual(fx.exampleQuestions.ungdata)

    // Keyboard: the questions are buttons, Enter picks.
    options[1].focus()
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(field).toHaveValue('Hvordan har ensomhet utviklet seg?')
    await waitFor(() => expect(field).toHaveFocus())
    expect(field.selectionStart).toBe(field.value.length)
    expect(field.selectionEnd).toBe(field.value.length)

    // No run started: no result card, no request other than the bootstrap GETs.
    expect(screen.getByText('Klar til å analysere på tvers av dokumentene')).toBeInTheDocument()
    expect(posts).toEqual([])
    server.events.removeAllListeners()
  })

  it('Escape closes the dialog and hands focus back to «Eksempler»', async () => {
    const { user } = await renderApp()
    await user.click(examplesButton())
    expect(screen.getByRole('dialog', { name: 'Eksempler på spørsmål' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(examplesButton()).toHaveFocus()
    expect(screen.getByLabelText('Spørsmål til dokumentene')).toHaveValue('')
  })

  it('is disabled, with the reason, for a bank without examples', async () => {
    EXAMPLE_QUESTIONS._default = []
    const { user, bankSelect } = await renderApp()
    expect(examplesButton()).toBeEnabled()
    await user.selectOptions(bankSelect, 'velferd')
    await waitFor(() => expect(examplesButton()).toBeDisabled())
    expect(examplesButton()).toHaveAccessibleDescription('Denne dokumentbanken har ingen eksempelspørsmål')
  })

  it('is disabled while a run is going', async () => {
    server.use(http.post(`${fx.API_BASE}/aggregate/stream`, () => new Promise(() => {})))
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    await waitFor(() => expect(examplesButton()).toBeDisabled())
    expect(examplesButton()).toHaveAccessibleDescription('Ikke tilgjengelig mens en kjøring pågår')
    await user.click(screen.getByRole('button', { name: 'Avbryt' }))
  })
})
