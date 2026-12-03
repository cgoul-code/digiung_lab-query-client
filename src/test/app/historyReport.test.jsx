// Phase D usability (C4): an analysis reopened from the samtalelogg lost its
// report buttons without a word, and analyses had no «Kopier»/«.md».
import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'

const POLL_WAIT = { timeout: 5000 }
const card = () => screen.getByText('Aggregert analyse').parentElement.parentElement

async function reopen(entry) {
  window.localStorage.setItem('digiung_lab.history', JSON.stringify([entry]))
  const utils = await renderApp()
  const aside = screen.getByText('Samtalelogg').closest('aside')
  await utils.user.click(within(aside).getByRole('button', { name: new RegExp(`^${entry.question}`) }))
  await screen.findByText('Aggregert analyse')
  return utils
}

describe('reports for analyses from the samtalelogg (C4)', () => {
  it('explains why the report cannot be downloaded when the job is gone', async () => {
    await reopen(fx.historyEntry({ question: 'Gammel analyse' }))
    const docx = within(card()).getByRole('button', { name: 'Last ned rapport (.docx)' })
    expect(docx).toBeDisabled()
    expect(within(card()).getByRole('button', { name: 'Last ned PDF' })).toBeDisabled()
    expect(docx).toHaveAccessibleDescription(/første timen etter at analysen er kjørt/)
    expect(within(card()).queryByRole('link', { name: /Last ned/ })).not.toBeInTheDocument()
  })

  it('keeps the report links when reopened within the hour', async () => {
    const entry = fx.historyEntry({ question: 'Fersk analyse' })
    Object.assign(entry.result, { _job_id: fx.aggregateJobId, _finished_at: Date.now() - 10 * 60 * 1000 })
    await reopen(entry)
    expect(within(card()).getByRole('link', { name: 'Last ned rapport (.docx)' }))
      .toHaveAttribute('href', `${fx.API_BASE}/aggregate/report/${fx.aggregateJobId}`)
  })

  it('a finished run stores its job id in the logg', async () => {
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid{Enter}')
    await screen.findByText('Økt skjermtid', {}, POLL_WAIT)
    const [stored] = JSON.parse(window.localStorage.getItem('digiung_lab.history'))
    expect(stored.result._job_id).toBe(fx.aggregateJobId)
    expect(typeof stored.result._finished_at).toBe('number')
  })

  it('«Kopier» and «.md» build the analysis as Markdown in the browser', async () => {
    const { user } = await reopen(fx.historyEntry({ question: 'Hva sier rapportene om skjermtid?' }))
    await user.click(within(card()).getByRole('button', { name: 'Kopier' }))
    // user-event stands in for the clipboard.
    const md = await navigator.clipboard.readText()
    expect(md).toMatch(/^# Hva sier rapportene om skjermtid\?/)
    expect(md).toContain('**Analyse:** Fri analyse · **Dokumentbank:** Ungdata-rapporter')
    expect(md).toContain('### Økt skjermtid')
    expect(md).toContain('*Kilder:* [Ungdata 2024](https://example.org/ungdata-2024.pdf) (s. 12)')
    expect(md).toContain('## Analyse per dokument')
    expect(within(card()).getByRole('button', { name: 'Kopiert ✓' })).toBeInTheDocument()

    const createObjectURL = vi.fn(() => 'blob:x')
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = () => {}
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await user.click(within(card()).getByRole('button', { name: /\.md/ }))
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(click.mock.contexts[0].download).toBe('free-hva-sier-rapportene-om-skjermtid.md')
  })
})
