// Characterization tests: the samtalelogg (left sidebar), stored per browser
// in localStorage unless the API knows the user (/me).
import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server.js'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'
import { App } from '../../app/App.jsx'
import userEvent from '@testing-library/user-event'

const api = (p) => `${fx.API_BASE}${p}`
const sidebar = () => screen.getByText('Samtalelogg').closest('aside')

describe('samtalelogg', () => {
  it('shows an empty log for a new browser', async () => {
    await renderApp()
    expect(within(sidebar()).getByText(/Ingen samtaler ennå/)).toBeInTheDocument()
    expect(within(sidebar()).getByText('Kun denne nettleseren')).toBeInTheDocument()
  })

  it('lists entries from localStorage and reopens one as a result card', async () => {
    window.localStorage.setItem('digiung_lab.history', JSON.stringify([
      fx.historyEntry({ id: 'c1', question: 'Hva sier rapportene om skjermtid?' }),
      fx.historyEntry({ id: 'c2', question: 'Hvordan har ensomhet utviklet seg?', ts: Date.now() - 3 * 3600 * 1000 }),
    ]))
    const { user } = await renderApp()
    const aside = sidebar()
    expect(within(aside).getByText('Hva sier rapportene om skjermtid?')).toBeInTheDocument()
    expect(within(aside).getByText('5 min siden')).toBeInTheDocument()
    expect(within(aside).getByText('3 t siden')).toBeInTheDocument()
    // The row shows the bank's display name and what ran (phase D, D1).
    expect(within(aside).queryByText('ungdata')).not.toBeInTheDocument()
    expect(within(aside).getAllByText('Ungdata-rapporter')).toHaveLength(2)
    expect(within(aside).getAllByText('Fri dybdeanalyse')).toHaveLength(2)

    await user.click(within(aside).getByText('Hvordan har ensomhet utviklet seg?'))
    expect(await screen.findByText('Aggregert analyse')).toBeInTheDocument()
    expect(screen.getByText('Økt skjermtid')).toBeInTheDocument()
    expect(screen.getByLabelText('Spørsmål til dokumentene')).toHaveValue('Hvordan har ensomhet utviklet seg?')
  })

  it('asks before deleting one entry, and deletes on yes', async () => {
    window.localStorage.setItem('digiung_lab.history', JSON.stringify([
      fx.historyEntry({ id: 'c1', question: 'Første' }),
      fx.historyEntry({ id: 'c2', question: 'Andre' }),
    ]))
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const { user } = await renderApp()
    const del = within(sidebar()).getByRole('button', { name: 'Slett «Første»' })
    await user.click(del)
    expect(confirm.mock.calls[0][0]).toMatch(/Slette «Første» fra samtaleloggen\?/)
    expect(within(sidebar()).getByText('Første')).toBeInTheDocument()
    await user.click(del)
    expect(within(sidebar()).queryByText('Første')).not.toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem('digiung_lab.history')).map(e => e.id)).toEqual(['c2'])
  })

  it('"Tøm hele loggen" asks with window.confirm and clears on yes', async () => {
    window.localStorage.setItem('digiung_lab.history', JSON.stringify([fx.historyEntry()]))
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const { user } = await renderApp()
    await user.click(screen.getByRole('button', { name: 'Tøm hele loggen' }))
    expect(within(sidebar()).getByText('Hva sier rapportene om skjermtid?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tøm hele loggen' }))
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(within(sidebar()).getByText(/Ingen samtaler ennå/)).toBeInTheDocument()
  })

  it('collapses and expands the sidebar and remembers it', async () => {
    const { user } = await renderApp()
    await user.click(screen.getByTitle('Skjul panel'))
    expect(window.localStorage.getItem('digiung_lab.sidebarOpen')).toBe('0')
    await user.click(screen.getByTitle('Vis samtalelogg'))
    expect(window.localStorage.getItem('digiung_lab.sidebarOpen')).toBe('1')
  })

  it('loads the server log when /me knows the user', async () => {
    const entry = fx.historyEntry({ id: 'srv1', question: 'Fra serveren' })
    server.use(
      http.get(api('/me'), () => HttpResponse.json({ user: 'ola@example.org' })),
      http.get(api('/history'), () => HttpResponse.json({ history: [entry], user: 'ola@example.org' })),
    )
    await renderApp()
    await waitFor(() => expect(within(sidebar()).getByText('Fra serveren')).toBeInTheDocument())
    expect(within(sidebar()).getByText('ola@example.org')).toBeInTheDocument()
    // Cached per user in localStorage.
    expect(JSON.parse(window.localStorage.getItem('digiung_lab.history.ola@example.org'))[0].id).toBe('srv1')
  })

  // Audit H7: reopening a skill samtale from another bank did not switch the
  // bank, so the follow-up silently ran a full analysis on the current bank.
  const storeVelferdSkillSession = () => {
    const answer = { ...fx.skillAnswer({ question: 'Om NAV', skill: 'oppsummer', index_name: 'velferd' }), _type: 'skill', _id: 11, _loading: false }
    window.localStorage.setItem('digiung_lab.history', JSON.stringify([{
      id: 'cs1', ts: Date.now(), mode: 'skill', skill: 'oppsummer', index: 'velferd', question: 'Om NAV', turns: 1,
      result: { _type: 'skill_session', _id: 12, convId: 'cs1', index_name: 'velferd', skill: 'oppsummer', skill_label: 'Oppsummering', turns: [answer] },
    }]))
  }

  it('reopening a skill conversation from another bank restores that bank (H7)', async () => {
    storeVelferdSkillSession()
    const { user, bankSelect } = await renderApp()
    await user.click(within(sidebar()).getByText('Om NAV'))
    await waitFor(() => expect(bankSelect).toHaveValue('velferd'), { timeout: 500 })
  })

  it('a follow-up in the reopened samtale goes to the skill on that bank (H7)', async () => {
    const asked = []
    let aggregateStarted = false
    server.use(
      http.get(api('/skills'), () => HttpResponse.json(fx.skillsByIndex.ungdata)),
      http.post(api('/skill/query'), async ({ request }) => {
        const body = await request.json()
        asked.push(body)
        return HttpResponse.json(fx.skillAnswer(body))
      }),
      http.post(api('/aggregate/stream'), () => { aggregateStarted = true; return HttpResponse.json({ job_id: 'x' }) }),
    )
    storeVelferdSkillSession()
    const { user } = await renderApp()
    await user.click(within(sidebar()).getByText('Om NAV'))
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Og mer?')
    await user.click(await screen.findByRole('button', { name: 'Spør videre' }))
    await waitFor(() => expect(asked).toHaveLength(1))
    expect(asked[0]).toMatchObject({ index_name: 'velferd', skill: 'oppsummer', question: 'Og mer?' })
    expect(aggregateStarted).toBe(false)
  })

  it('says so when the skill is not offered on that bank any more (H7)', async () => {
    storeVelferdSkillSession()
    const { user } = await renderApp()
    await user.click(within(sidebar()).getByText('Om NAV'))
    expect(await screen.findByText(/samtalen kan ikke fortsettes/)).toBeInTheDocument()
  })

  // Review B #5: before /indexes has answered, or when it failed, every bank
  // looked "gone".
  it('does not call a bank gone when the bank list failed to load', async () => {
    server.use(http.get(api('/indexes'), () => HttpResponse.json({ error: 'boom' }, { status: 500 })))
    storeVelferdSkillSession()
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText(/Kunne ikke laste dokumentbankene/)
    await user.click(within(sidebar()).getByText('Om NAV'))
    await new Promise(r => setTimeout(r, 100))
    expect(screen.queryByText(/finnes ikke lenger/)).not.toBeInTheDocument()
  })

  it('warns when an analysis entry\'s bank is gone', async () => {
    window.localStorage.setItem('digiung_lab.history', JSON.stringify([
      { ...fx.historyEntry({ id: 'g1', question: 'Fra en slettet bank' }), index: 'slettet' },
    ]))
    const { user } = await renderApp()
    await user.click(within(sidebar()).getByText('Fra en slettet bank'))
    expect(await screen.findByText(/Dokumentbanken «slettet» finnes ikke lenger/)).toBeInTheDocument()
  })

  // Review B #6: a failed /skills fetch was read as "skill switched off" and
  // ended the reopened samtale.
  it('a failed /skills fetch does not end a reopened samtale', async () => {
    server.use(http.get(api('/skills'), () => HttpResponse.error()))
    storeVelferdSkillSession()
    const { user, bankSelect } = await renderApp()
    await user.click(within(sidebar()).getByText('Om NAV'))
    await waitFor(() => expect(bankSelect).toHaveValue('velferd'))
    await new Promise(r => setTimeout(r, 200))
    expect(screen.queryByText(/samtalen kan ikke fortsettes/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Spør videre' })).toBeInTheDocument()
  })

  it('tells a skill samtale from analyses with the same question (D1)', async () => {
    const analysis = fx.historyEntry({ id: 'a1', question: 'Hvem strever?' })
    const personas = fx.historyEntry({ id: 'a2', question: 'Hvem strever?' })
    personas.queryType = 'personas'
    personas.result.query_type = 'personas'
    const skill = {
      id: 's1', ts: Date.now(), mode: 'skill', skill: 'oppsummer', index: 'velferd', question: 'Hvem strever?',
      result: { ...fx.skillAnswer({ question: 'Hvem strever?', skill: 'oppsummer', index_name: 'velferd' }), _type: 'skill', _id: 9 },
    }
    window.localStorage.setItem('digiung_lab.history', JSON.stringify([analysis, personas, skill]))
    await renderApp()
    const rows = within(sidebar()).getAllByRole('button', { name: /^Hvem strever\?/ })
    expect(rows.map(r => r.textContent)).toEqual([
      expect.stringContaining('Ungdata-rapporterFri dybdeanalyse'),
      expect.stringContaining('Ungdata-rapporterPersonas'),
      expect.stringContaining('Velferd og NAVOppsummering'),
    ])
  })
})
