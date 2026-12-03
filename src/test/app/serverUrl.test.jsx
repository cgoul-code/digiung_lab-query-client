// Phase D usability (E1): a wrong Server-URL gave three contradicting
// messages («Kunne ikke laste dokumentbankene», «Serveren starter opp», «Kunne
// ikke laste filtervalg») and left the previous server's banks on screen.
import { describe, it, expect } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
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
    expect(screen.queryByRole('button', { name: /^Fri analyse/ })).not.toBeInTheDocument()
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
    expect(screen.queryByRole('button', { name: /^Fri analyse/ })).not.toBeInTheDocument()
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
