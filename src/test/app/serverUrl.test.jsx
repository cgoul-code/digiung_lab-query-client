// Phase D usability (E1): a wrong Server-URL gave three contradicting
// messages («Kunne ikke laste dokumentbankene», «Serveren starter opp», «Kunne
// ikke laste filtervalg») and left the previous server's banks on screen.
import { describe, it, expect } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../mocks/server.js'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'
import { App } from '../../app/App.jsx'

const BAD = 'http://bad.test'
const refuseBad = () => server.use(http.all(`${BAD}/*`, () => HttpResponse.error()))

function expectOnlyTheOfflineMessage() {
  const alerts = screen.getAllByRole('alert')
  expect(alerts).toHaveLength(1)
  expect(alerts[0]).toHaveTextContent('Får ikke kontakt med serveren')
  expect(alerts[0]).toHaveTextContent(`Får ikke kontakt med serveren på ${BAD}`)
  expect(screen.queryByText(/Serveren starter opp/)).not.toBeInTheDocument()
  expect(screen.queryByText(/Kunne ikke laste/)).not.toBeInTheDocument()
  // Just after the first failure it may be a server still starting up: no
  // advice to change the address yet (review D #5).
  expect(alerts[0]).toHaveTextContent('prøver igjen…')
  expect(alerts[0]).not.toHaveTextContent('Sjekk adressen')
}

describe('unreachable server (E1)', () => {
  it('a server that does not answer gives one clear message and no stale content', async () => {
    refuseBad()
    window.localStorage.setItem('digiung_lab.server', BAD)
    render(<App />)
    await screen.findByText(`Får ikke kontakt med serveren på ${BAD}`, { exact: false })
    // Let the other bootstrap calls fail too.
    await new Promise(r => setTimeout(r, 100))
    expectOnlyTheOfflineMessage()
    expect(document.querySelector('header select')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Fri dybdeanalyse/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Klar til å analysere på tvers av dokumentene')).not.toBeInTheDocument()
  })

  it('switching to a wrong URL clears the previous server\'s banks from view', async () => {
    refuseBad()
    const { user } = await renderApp()
    expect(screen.getByDisplayValue('Ungdata-rapporter')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    await user.click(screen.getByRole('button', { name: /^Server-URL/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Server-URL' }), { target: { value: BAD } })
    await waitFor(() => expect(screen.queryByDisplayValue('Ungdata-rapporter')).not.toBeInTheDocument(), { timeout: 2000 })
    await user.keyboard('{Escape}')
    await screen.findByText(`Får ikke kontakt med serveren på ${BAD}`, { exact: false })
    await new Promise(r => setTimeout(r, 100))
    expectOnlyTheOfflineMessage()
    expect(screen.queryByRole('button', { name: /^Fri dybdeanalyse/ })).not.toBeInTheDocument()
  })
})

describe('«Test tilkobling» (E1)', () => {
  async function openServerPane() {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByDisplayValue('Ungdata-rapporter')
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    await user.click(screen.getByRole('button', { name: /^Server-URL/ }))
    return user
  }

  it('reports ok with the latency for a server that answers', async () => {
    const user = await openServerPane()
    await user.click(screen.getByRole('button', { name: 'Test tilkobling' }))
    expect(await screen.findByText(/^OK – svarte på \d+ ms$/)).toBeInTheDocument()
  })

  it('reports a server that is still loading as reachable', async () => {
    server.use(http.get(`${fx.API_BASE}/health`, () => HttpResponse.json(fx.healthLoading, { status: 503 })))
    const user = await openServerPane()
    await user.click(screen.getByRole('button', { name: 'Test tilkobling' }))
    expect(await screen.findByText(/^OK – svarte på \d+ ms, laster fortsatt dokumentbankene$/)).toBeInTheDocument()
  })

  it('reports feil for an address that does not answer, without applying it first', async () => {
    refuseBad()
    const user = await openServerPane()
    const input = screen.getByRole('textbox', { name: 'Server-URL' })
    fireEvent.change(input, { target: { value: BAD } })
    await user.click(screen.getByRole('button', { name: 'Test tilkobling' }))
    expect(await screen.findByText(new RegExp(`^Feil – fikk ikke kontakt med ${BAD} \\(\\d+ ms\\)$`))).toBeInTheDocument()
    // Editing the address clears the old result.
    fireEvent.change(input, { target: { value: fx.API_BASE } })
    expect(screen.queryByText(/^Feil –/)).not.toBeInTheDocument()
  })
})

// Review D #2: an address that answers, but not with the health JSON, is the
// wrong server — not one that is «starting up».
describe('an address that is not this server', () => {
  const OTHER = 'http://other.test'
  const htmlEverywhere = () => server.use(http.all(`${OTHER}/*`, () =>
    new HttpResponse('<!doctype html><title>Annet</title>', { status: 200, headers: { 'Content-Type': 'text/html' } })))

  it('«Test tilkobling» reports an HTML 200 as the wrong server, not OK', async () => {
    htmlEverywhere()
    const user = userEvent.setup()
    render(<App />)
    await screen.findByDisplayValue('Ungdata-rapporter')
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    await user.click(screen.getByRole('button', { name: /^Server-URL/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Server-URL' }), { target: { value: OTHER } })
    await user.click(screen.getByRole('button', { name: 'Test tilkobling' }))
    expect(await screen.findByText(/^Feil – adressen svarer \(HTTP 200, \d+ ms\), men ikke som DokumentLab-serveren$/)).toBeInTheDocument()
  })

  it('«Test tilkobling» says HTTP once for an error status', async () => {
    server.use(http.get(`${fx.API_BASE}/health`, () => HttpResponse.json({ error: 'nope' }, { status: 404 })))
    const user = await (async () => {
      const u = userEvent.setup()
      render(<App />)
      await screen.findByText(/Adressen .* svarer, men ikke som DokumentLab-serveren/)
      await u.click(screen.getByRole('button', { name: 'Innstillinger' }))
      await u.click(screen.getByRole('button', { name: /^Server-URL/ }))
      return u
    })()
    await user.click(screen.getByRole('button', { name: 'Test tilkobling' }))
    expect(await screen.findByText(/^Feil – serveren svarte med HTTP 404 \(\d+ ms\)$/)).toBeInTheDocument()
  })

  it('the banner says the address is wrong instead of «starter opp»', async () => {
    htmlEverywhere()
    window.localStorage.setItem('digiung_lab.server', OTHER)
    render(<App />)
    await screen.findByText('Adressen er ikke DokumentLab-serveren')
    expect(screen.getByText(`Adressen ${OTHER} svarer, men ikke som DokumentLab-serveren. Sjekk adressen under Innstillinger → Server-URL.`)).toBeInTheDocument()
    expect(screen.queryByText(/Serveren starter opp/)).not.toBeInTheDocument()
  })
})

// Review D #3: a test still running when the address is edited must not
// print its verdict under the new address.
describe('«Test tilkobling» and an edited address', () => {
  it('drops the answer for the address that was in the field before', async () => {
    server.use(http.get(`${BAD}/health`, async () => { await delay(300); return HttpResponse.error() }))
    const user = userEvent.setup()
    render(<App />)
    await screen.findByDisplayValue('Ungdata-rapporter')
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    await user.click(screen.getByRole('button', { name: /^Server-URL/ }))
    const input = screen.getByRole('textbox', { name: 'Server-URL' })
    fireEvent.change(input, { target: { value: BAD } })
    await user.click(screen.getByRole('button', { name: 'Test tilkobling' }))
    fireEvent.change(input, { target: { value: fx.API_BASE } })
    await new Promise(r => setTimeout(r, 500))
    expect(screen.queryByText(/^Feil –/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Test tilkobling' })).toBeEnabled()
  })
})

describe('switching server while the catalogue is loading (review D #6)', () => {
  it('a slow answer from the old server never lands on the new one', async () => {
    const OLD = 'http://old.test'
    server.use(
      http.get(`${OLD}/health`, () => HttpResponse.json(fx.healthReady)),
      http.get(`${OLD}/indexes`, async () => { await delay(800); return HttpResponse.json(['gammel-bank']) }),
      http.get(`${OLD}/bank-labels`, async () => { await delay(800); return HttpResponse.json({ 'gammel-bank': 'Gammel bank' }) }),
      http.get(`${OLD}/*`, async () => { await delay(800); return HttpResponse.json({}) }),
    )
    window.localStorage.setItem('digiung_lab.server', OLD)
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    await user.click(screen.getByRole('button', { name: /^Server-URL/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Server-URL' }), { target: { value: fx.API_BASE } })
    await user.keyboard('{Escape}')
    await screen.findByDisplayValue('Ungdata-rapporter')
    await new Promise(r => setTimeout(r, 1000))
    expect(screen.getByDisplayValue('Ungdata-rapporter')).toBeInTheDocument()
    expect(screen.queryByText(/gammel-bank|Gammel bank/)).not.toBeInTheDocument()
  })
})
