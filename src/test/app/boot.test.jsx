// Characterization tests: app bootstrap. They pin down what App.jsx does
// today so the planned split into components can be checked against it.
import { describe, it, expect } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../mocks/server.js'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'
import App from '../../App.jsx'

const api = (p) => `${fx.API_BASE}${p}`

describe('boot', () => {
  it('renders the bank list from /indexes with labels from /bank-labels', async () => {
    const { bankSelect } = await renderApp()
    const options = [...bankSelect.querySelectorAll('option')].map(o => [o.value, o.textContent])
    expect(options).toEqual([['ungdata', 'Ungdata-rapporter'], ['velferd', 'Velferd og NAV']])
    expect(bankSelect).toHaveValue('ungdata')
  })

  it('restores the last-used bank from localStorage', async () => {
    window.localStorage.setItem('digiung_lab.index', 'velferd')
    render(<App />)
    expect(await screen.findByDisplayValue('Velferd og NAV')).toBeInTheDocument()
  })

  it('offers every template on a bank without pins, only the pinned ones otherwise', async () => {
    const { user, bankSelect } = await renderApp()
    for (const label of ['Problemer', 'Kritiske øyeblikk', 'Personas', 'Fri analyse', 'Strategisk risiko', 'WHO-kode compliance', 'Temaanalyse']) {
      expect(screen.getByRole('button', { name: new RegExp(`^${label}`) })).toBeInTheDocument()
    }
    // The custom template gets an edit pencil; built-ins do not.
    expect(screen.getByRole('button', { name: 'Rediger analysemalen Temaanalyse' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rediger analysemalen Problemer' })).not.toBeInTheDocument()

    await user.selectOptions(bankSelect, 'velferd')
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Personas/ })).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: /^Problemer/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Fri analyse/ })).toBeInTheDocument()
    expect(window.localStorage.getItem('digiung_lab.index')).toBe('velferd')
  })

  it('restores the saved template only once the catalogue is known', async () => {
    window.localStorage.setItem('digiung_lab.queryType', 'tema_analyse')
    await renderApp()
    // The saved custom template is not overwritten with 'free' while loading.
    await waitFor(() => expect(window.localStorage.getItem('digiung_lab.queryType')).toBe('tema_analyse'))
    expect(screen.getByPlaceholderText('Finn gjennomgående temaer')).toBeInTheDocument()
  })

  it('shows the stored example questions for the bank in the empty state', async () => {
    await renderApp()
    expect(screen.getByText('Klar til å analysere på tvers av dokumentene')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hva sier rapportene om skjermtid?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hvordan har ensomhet utviklet seg?' })).toBeInTheDocument()
  })

  it('blocks analysis with a banner while /health is not ready', async () => {
    server.use(http.get(api('/health'), () => HttpResponse.json(fx.healthLoading)))
    render(<App />)
    expect(await screen.findByText('Laster inn dokumentbanker…')).toBeInTheDocument()
    expect(screen.getByText('Laster dokumentbanker (1/2)…')).toBeInTheDocument()
    expect(screen.getByText(/1\/2 dokumentbanker lastet · gjenstår: velferd/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Analyser' })).toBeDisabled()
  })

  it('hides the health banner and enables "Analyser" once ready', async () => {
    await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    expect(screen.queryByText('Laster inn dokumentbanker…')).not.toBeInTheDocument()
  })

  it('reports a failing /query-types (answering last) instead of offering a half catalogue', async () => {
    server.use(http.get(api('/query-types'), async () => {
      await delay(80)
      return HttpResponse.json({ error: 'boom' }, { status: 500 })
    }))
    render(<App />)
    expect(await screen.findByText(/Kunne ikke laste analysemalene fra serveren\. Last siden på nytt/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Fri analyse/ })).not.toBeInTheDocument()
  })

  // Found while writing these tests: refreshIndexQueryTypes() clears the shared
  // queryTypesErr on success, so when /admin/index-query-types answers after a
  // failed /query-types the error is wiped and the tiles say "Henter
  // analysemaler…" forever.
  it('current behaviour: the /query-types error is wiped when /admin/index-query-types answers later', async () => {
    server.use(
      http.get(api('/query-types'), () => HttpResponse.json({ error: 'boom' }, { status: 500 })),
      http.get(api('/admin/index-query-types'), async () => { await delay(80); return HttpResponse.json(fx.indexQueryTypes) }),
    )
    render(<App />)
    await screen.findByDisplayValue('Ungdata-rapporter')
    await new Promise(r => setTimeout(r, 200))
    expect(screen.getByText(/Henter analysemaler/)).toBeInTheDocument()
    expect(screen.queryByText(/Kunne ikke laste analysemalene/)).not.toBeInTheDocument()
  })

  it.fails('desired: the /query-types error survives a later /admin/index-query-types answer', async () => {
    server.use(
      http.get(api('/query-types'), () => HttpResponse.json({ error: 'boom' }, { status: 500 })),
      http.get(api('/admin/index-query-types'), async () => { await delay(80); return HttpResponse.json(fx.indexQueryTypes) }),
    )
    render(<App />)
    await screen.findByDisplayValue('Ungdata-rapporter')
    await new Promise(r => setTimeout(r, 200))
    expect(screen.getByText(/Kunne ikke laste analysemalene/)).toBeInTheDocument()
  })

  it('current behaviour: a failing /indexes is silent (no bank selector, no message)', async () => {
    server.use(http.get(api('/indexes'), () => HttpResponse.json({ error: 'boom' }, { status: 500 })))
    render(<App />)
    await screen.findByRole('button', { name: /^Fri analyse/ })
    expect(screen.queryByText('Dokumentbank:')).not.toBeInTheDocument()
    expect(screen.queryByText(/Kunne ikke laste dokumentbank/i)).not.toBeInTheDocument()
  })

  // Audit M14: the user gets no explanation when the bank list fails to load.
  it.fails('desired (M14): a failing /indexes shows an error message', async () => {
    server.use(http.get(api('/indexes'), () => HttpResponse.json({ error: 'boom' }, { status: 500 })))
    render(<App />)
    expect(await screen.findByText(/Kunne ikke laste dokumentbank/i, {}, { timeout: 1500 })).toBeInTheDocument()
  })

  it('loads filter options for the selected bank into the filter panel', async () => {
    const { user } = await renderApp()
    await user.click(screen.getByText('Filtre'))
    expect(await screen.findByText('Publisert av')).toBeInTheDocument()
    expect(screen.queryByText('Kunne ikke laste filtervalg fra serveren')).not.toBeInTheDocument()
  })

  it('re-bootstraps against a new host when the Settings server URL changes', async () => {
    const other = 'http://other.test'
    server.use(
      http.get(`${other}/health`, () => HttpResponse.json(fx.healthReady)),
      http.get(`${other}/indexes`, () => HttpResponse.json(['annen_bank'])),
      http.get(`${other}/bank-labels`, () => HttpResponse.json({})),
      http.get(`${other}/query-types`, () => HttpResponse.json(fx.queryTypes)),
      http.get(`${other}/admin/index-query-types`, () => HttpResponse.json({})),
      http.get(`${other}/admin/example-questions`, () => HttpResponse.json({})),
      http.get(`${other}/me`, () => HttpResponse.json(fx.meAnonymous)),
      http.get(`${other}/skills`, () => HttpResponse.json([])),
      http.get(`${other}/document-store/filter-options`, () => HttpResponse.json({ _entries: [] })),
    )
    const { user, bankSelect } = await renderApp()
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    await user.click(screen.getByRole('button', { name: /^Server-URL/ }))
    const input = screen.getByDisplayValue(fx.API_BASE)
    // One change event (as a paste would); typing re-runs the bootstrap per key (audit M4).
    fireEvent.change(input, { target: { value: other } })
    await waitFor(() => expect(within(bankSelect).getByRole('option', { name: 'annen_bank' })).toBeInTheDocument())
    expect(within(bankSelect).queryByRole('option', { name: 'Velferd og NAV' })).not.toBeInTheDocument()
  })
})
