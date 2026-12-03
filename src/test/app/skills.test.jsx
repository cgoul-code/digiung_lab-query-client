// Characterization tests: skills offered per bank and the skill query flow.
import { describe, it, expect } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server.js'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'
import { C } from '../../theme/theme.js'

const api = (p) => `${fx.API_BASE}${p}`

describe('skills', () => {
  it('loads the skills of the selected bank and drops them when switching to a bank without', async () => {
    const { user, bankSelect } = await renderApp()
    expect(await screen.findByRole('button', { name: /^Oppsummering/ })).toBeInTheDocument()
    expect(screen.getByText('Skills — raskt svar fra ett søk i hele banken')).toBeInTheDocument()

    await user.selectOptions(bankSelect, 'velferd')
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Oppsummering/ })).not.toBeInTheDocument())
  })

  it('runs a skill query and renders the answer with its sources', async () => {
    let sent = null
    server.use(http.post(api('/skill/query'), async ({ request }) => {
      sent = await request.json()
      return HttpResponse.json(fx.skillAnswer(sent))
    }))
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    expect(screen.getByRole('button', { name: 'Spør' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Hva med skjermtid?')
    await user.click(screen.getByRole('button', { name: 'Spør' }))

    expect(await screen.findByText('Kort svar')).toBeInTheDocument()
    expect(screen.getByText(/Unge bruker mer tid på skjerm enn før/)).toBeInTheDocument()
    expect(screen.getByText('Kilder (2)')).toBeInTheDocument()
    expect(screen.getByText('2 tekstbiter fra banken')).toBeInTheDocument()
    expect(sent).toEqual({ skill: 'oppsummer', question: 'Hva med skjermtid?', index_name: 'ungdata', language: 'no', top_k: 6 })

    // Saved to the samtalelogg in localStorage and listed in the sidebar.
    const stored = JSON.parse(window.localStorage.getItem('digiung_lab.history'))
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ mode: 'skill', skill: 'oppsummer', index: 'ungdata', question: 'Hva med skjermtid?' })
    const sidebar = screen.getByText('Samtalelogg').closest('aside')
    expect(within(sidebar).getByText('Hva med skjermtid?')).toBeInTheDocument()
  })

  it('refuses an empty skill question without calling the server', async () => {
    let called = false
    server.use(http.post(api('/skill/query'), () => { called = true; return HttpResponse.json({}) }))
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    await user.click(screen.getByRole('button', { name: 'Spør' }))
    expect(await screen.findByText('Skriv et spørsmål — en skill svarer på spørsmålet ditt.')).toBeInTheDocument()
    expect(called).toBe(false)
  })

  it('shows the server error message when the skill query fails', async () => {
    server.use(http.post(api('/skill/query'), () => HttpResponse.json({ error: 'Søket med skillen feilet.' }, { status: 500 })))
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Hva med skjermtid?{Enter}')
    expect(await screen.findByText('Feil: Søket med skillen feilet.')).toBeInTheDocument()
    // The card shows the message too; nothing is saved to the log.
    expect(screen.getAllByText('Søket med skillen feilet.').length).toBeGreaterThan(0)
    expect(window.localStorage.getItem('digiung_lab.history')).toBeNull()
  })

  it('an unreachable server gives a Norwegian message, not "Failed to fetch" (M1)', async () => {
    server.use(http.post(api('/skill/query'), () => HttpResponse.error()))
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Hva med skjermtid?{Enter}')
    expect(await screen.findByText(/^Feil: Får ikke kontakt med serveren/)).toBeInTheDocument()
    expect(screen.queryByText(/Failed to fetch/)).not.toBeInTheDocument()
  })

  it('only http(s) document URLs become links', async () => {
    // A single answer card, with its sources shown.
    window.localStorage.setItem('skillChat', '0')
    server.use(http.post(api('/skill/query'), async ({ request }) => {
      const answer = fx.skillAnswer(await request.json())
      answer.sources[0].kilde_url = 'javascript:alert(1)'
      answer.sources[0].deep_link = 'data:text/html,<script>alert(1)</script>'
      return HttpResponse.json(answer)
    }))
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Hva med skjermtid?{Enter}')
    await screen.findAllByText('Ungdata 2024')
    const hrefs = [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))
    expect(hrefs.filter(h => /^(javascript|data):/i.test(h))).toEqual([])
  })

  it('in samtalemodus a follow-up sends the earlier turns as history', async () => {
    const bodies = []
    server.use(http.post(api('/skill/query'), async ({ request }) => {
      const body = await request.json()
      bodies.push(body)
      return HttpResponse.json(fx.skillAnswer(body))
    }))
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    expect(screen.getByRole('checkbox', { name: /Samtalemodus/ })).toBeChecked()
    const input = screen.getByLabelText('Spørsmål til dokumentene')
    await user.type(input, 'Første spørsmål{Enter}')
    await screen.findByRole('button', { name: 'Spør videre' })
    await user.type(input, 'Oppfølging{Enter}')
    await waitFor(() => expect(bodies).toHaveLength(2))
    expect(bodies[0].history).toBeUndefined()
    expect(bodies[1].history).toEqual([{ question: 'Første spørsmål', answer: fx.skillAnswer({}).answer }])
    await screen.findByText('Oppfølging')
    const stored = JSON.parse(window.localStorage.getItem('digiung_lab.history'))
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ mode: 'skill', turns: 2, question: 'Første spørsmål' })
  })

  // Phase D (C2): a first-time user's follow-up should remember the question
  // before it, and the field should be ready for the next one.
  it('samtalemodus is on by default and the field is cleared after an answer', async () => {
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    expect(screen.getByRole('checkbox', { name: /Samtalemodus/ })).toBeChecked()
    const input = screen.getByLabelText('Spørsmål til dokumentene')
    await user.type(input, 'Hva med skjermtid?{Enter}')
    await screen.findByText('Kort svar')
    expect(screen.getByText('Samtale')).toBeInTheDocument()
    expect(input).toHaveValue('')
  })

  it('keeps the question in the field when the run fails', async () => {
    server.use(http.post(api('/skill/query'), () => HttpResponse.json({ error: 'Søket med skillen feilet.' }, { status: 500 })))
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    const input = screen.getByLabelText('Spørsmål til dokumentene')
    await user.type(input, 'Hva med skjermtid?{Enter}')
    await screen.findByText('Feil: Søket med skillen feilet.')
    expect(input).toHaveValue('Hva med skjermtid?')
  })

  it('remembers that the user turned samtalemodus off', async () => {
    const first = await renderApp()
    await first.user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    await first.user.click(screen.getByRole('checkbox', { name: /Samtalemodus/ }))
    expect(window.localStorage.getItem('skillChat')).toBe('0')
    first.unmount()

    const second = await renderApp()
    await second.user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    expect(screen.getByRole('checkbox', { name: /Samtalemodus/ })).not.toBeChecked()
  })

  // Phase D (C3): only the digit was a link, 6.5 × 14 px, and the brackets
  // did nothing.
  it('a citation is one link per source with a 24 px target, named «Kilde n»', async () => {
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Hva med skjermtid?{Enter}')
    const cite = await screen.findByRole('link', { name: 'Kilde 2' })
    expect(cite).toHaveTextContent('[2]')
    expect(parseFloat(cite.style.minWidth)).toBeGreaterThanOrEqual(24)
    expect(parseFloat(cite.style.minHeight)).toBeGreaterThanOrEqual(24)
    // In a samtale the sources are folded; the citation opens them.
    const sources = screen.getByRole('button', { name: 'Kilder (2)' })
    expect(sources).toHaveAttribute('aria-expanded', 'false')
    await user.click(cite)
    expect(sources).toHaveAttribute('aria-expanded', 'true')
  })

  // Review D #4: samtalemodus is on by default, so switching bank after one
  // skill question must not read like an error.
  it('switching to a bank without the skill after a samtale says so quietly', async () => {
    const { user, bankSelect } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Hva med skjermtid?')
    await user.click(screen.getByRole('button', { name: 'Spør' }))
    await screen.findByText('Kort svar', { exact: true })

    await user.selectOptions(bankSelect, 'velferd')
    const note = await screen.findByText('Denne dokumentbanken har ikke skillen «oppsummer». Neste spørsmål starter en ny analyse.')
    expect(screen.queryByText(/kan ikke fortsettes/)).not.toBeInTheDocument()
    // Not in the error colours.
    const danger = Object.assign(document.createElement('div'), { style: `color: ${C.danger}` }).style.color
    expect(note.style.color).not.toBe(danger)
  })
})
