// «Analysedybde» and «Se instruksjonene» follow what the next run uses: the
// selected analysemal, or the active skill.
import { describe, it, expect } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server.js'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'

const api = (p) => `${fx.API_BASE}${p}`

const tolkning = {
  key: 'tolk', label: 'Tolkning', description: 'Tolker funnene', dialog: false,
  top_k: 12, prompt: 'Tolk det dokumentene sier.', fixed: fx.skillFixedText,
}

function twoSkills() {
  server.use(http.get(api('/skills'), ({ request }) => {
    const name = new URL(request.url).searchParams.get('index_name')
    return HttpResponse.json(name === 'ungdata' ? [...fx.skillsByIndex.ungdata, tolkning] : [])
  }))
}

const drawer = (name) => document.getElementById(screen.getByRole('button', { name }).getAttribute('aria-controls'))

describe('run settings drawers for skills', () => {
  it('switch content between an analysemal and a skill', async () => {
    const { user } = await renderApp()
    await user.click(screen.getByRole('button', { name: 'Analysedybde' }))
    await user.click(screen.getByRole('button', { name: 'Se instruksjonene' }))

    // An analysemal: its sliders and its instructions.
    expect(within(drawer('Analysedybde')).getByText(/Gjelder analysemalen/)).toHaveTextContent('Gjelder analysemalen «Fri dybdeanalyse»')
    expect(within(drawer('Analysedybde')).getByRole('slider', { name: 'Chunks per doc' })).toBeInTheDocument()
    expect(within(drawer('Analysedybde')).queryByRole('slider', { name: 'Antall utdrag' })).not.toBeInTheDocument()
    expect(within(drawer('Se instruksjonene')).getAllByText(/Systemprompt for free/)).not.toHaveLength(0)

    // A skill: its number of passages and its own instructions.
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    expect(within(drawer('Analysedybde')).getByText(/Gjelder skillen/)).toHaveTextContent('Gjelder skillen «Oppsummering»')
    expect(within(drawer('Analysedybde')).getByRole('slider', { name: 'Antall utdrag' })).toBeInTheDocument()
    expect(within(drawer('Analysedybde')).queryByRole('slider', { name: 'Chunks per doc' })).not.toBeInTheDocument()
    expect(within(drawer('Se instruksjonene')).getByText(/Gjelder skillen/)).toHaveTextContent('Gjelder skillen «Oppsummering»')
    expect(within(drawer('Se instruksjonene')).queryByText(/Systemprompt for free/)).not.toBeInTheDocument()

    // And back to the analysemal.
    await user.click(screen.getByRole('button', { name: /^Fri dybdeanalyse/ }))
    expect(within(drawer('Analysedybde')).getByRole('slider', { name: 'Chunks per doc' })).toBeInTheDocument()
    expect(within(drawer('Se instruksjonene')).getAllByText(/Systemprompt for free/)).not.toHaveLength(0)
  })

  it('«Antall utdrag» starts at the skill\'s top_k and resets when the skill changes', async () => {
    twoSkills()
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    await user.click(screen.getByRole('button', { name: 'Analysedybde' }))
    const slider = () => screen.getByRole('slider', { name: 'Antall utdrag' })
    expect(slider()).toHaveValue('6')
    expect(slider()).toHaveAttribute('max', '100')

    fireEvent.change(slider(), { target: { value: '20' } })
    expect(slider()).toHaveValue('20')

    await user.click(screen.getByRole('button', { name: /^Tolkning/ }))
    expect(slider()).toHaveValue('12')
    await user.click(screen.getByRole('button', { name: /^Oppsummering/ }))
    expect(slider()).toHaveValue('6')
  })

  it('sends the chosen top_k with the question and with a follow-up', async () => {
    const bodies = []
    server.use(http.post(api('/skill/query'), async ({ request }) => {
      const body = await request.json()
      bodies.push(body)
      return HttpResponse.json(fx.skillAnswer(body))
    }))
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    await user.click(screen.getByRole('button', { name: 'Analysedybde' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Antall utdrag' }), { target: { value: '15' } })

    const input = screen.getByLabelText('Spørsmål til dokumentene')
    await user.type(input, 'Første spørsmål{Enter}')
    await screen.findByRole('button', { name: 'Spør videre' })
    // The value holds for the whole samtale.
    expect(screen.getByRole('slider', { name: 'Antall utdrag' })).toHaveValue('15')
    await user.type(input, 'Oppfølging{Enter}')
    await waitFor(() => expect(bodies).toHaveLength(2))

    expect(bodies[0].top_k).toBe(15)
    expect(bodies[1].top_k).toBe(15)
    expect(bodies[1].history).toHaveLength(1)
  })

  it('«Se instruksjonene» shows the skill\'s prompt and the fixed server text', async () => {
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    await user.click(screen.getByRole('button', { name: 'Se instruksjonene' }))
    const region = drawer('Se instruksjonene')
    expect(within(region).getByRole('textbox', { name: 'Skillens instruksjon' }))
      .toHaveValue('Oppsummer det dokumentene sier om spørsmålet, kort og presist.')
    const fixed = within(region).getByRole('textbox', { name: 'Fast tillegg fra serveren' })
    expect(fixed).toHaveValue(fx.skillFixedText)
    expect(fixed).toHaveAttribute('readonly')
    expect(within(region).getByText('FAST')).toBeInTheDocument()
    expect(within(region).getByText(/endres i «Administrer skills»/)).toBeInTheDocument()
  })

  it('a skill from an older server without instructions gets a short note', async () => {
    server.use(http.get(api('/skills'), () => HttpResponse.json([
      { key: 'oppsummer', label: 'Oppsummering', description: 'Kort svar', dialog: false },
    ])))
    const { user } = await renderApp()
    await user.click(await screen.findByRole('button', { name: /^Oppsummering/ }))
    await user.click(screen.getByRole('button', { name: 'Se instruksjonene' }))
    expect(within(drawer('Se instruksjonene')).getByText('Serveren viser ikke instruksjonene for denne skillen.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Analysedybde' }))
    expect(screen.getByRole('slider', { name: 'Antall utdrag' })).toHaveValue('10')
  })
})
