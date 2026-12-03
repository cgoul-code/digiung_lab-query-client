// Phase D usability (C5): «Analyser» with an empty field started a full
// extraction across every document in «Fri dybdeanalyse».
import { describe, it, expect } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server.js'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'

const api = (p) => `${fx.API_BASE}${p}`

function countStarts() {
  const starts = []
  server.use(http.post(api('/aggregate/stream'), async ({ request }) => {
    starts.push(await request.json())
    return HttpResponse.json({ job_id: fx.aggregateJobId })
  }))
  return starts
}

async function ready() {
  const utils = await renderApp()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
  return utils
}

describe('empty question (C5)', () => {
  it('«Fri dybdeanalyse» refuses an empty question inline and sends nothing', async () => {
    const starts = countStarts()
    const { user } = await ready()
    const input = screen.getByLabelText('Spørsmål til dokumentene')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Skriv et spørsmål først — «Fri dybdeanalyse» trenger et spørsmål')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription(alert.textContent)
    expect(input).toHaveFocus()
    expect(screen.queryByText('kjører…')).not.toBeInTheDocument()
    expect(starts).toHaveLength(0)

    // Typing clears it, and the run goes ahead.
    await user.type(input, 'Skjermtid')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(starts).toHaveLength(1))
  })

  it('a template made here without a standard question also needs one', async () => {
    const starts = countStarts()
    const { user } = await ready()
    await user.click(screen.getByRole('button', { name: /^Temaanalyse/ }))
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('«Temaanalyse» trenger et spørsmål')
    expect(starts).toHaveLength(0)
  })

  it('a built-in template runs on its standard question when the field is empty', async () => {
    const starts = countStarts()
    const { user } = await ready()
    await user.click(screen.getByRole('button', { name: /^Problemer/ }))
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    await waitFor(() => expect(starts).toHaveLength(1))
    expect(starts[0]).toMatchObject({ question: '', query_type: 'problems' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
