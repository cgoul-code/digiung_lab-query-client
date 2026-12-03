// Characterization tests: the Settings modal and the three admin drawers.
import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../mocks/server.js'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'

const api = (p) => `${fx.API_BASE}${p}`

async function openSettingsRow(user, title) {
  await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
  await user.click(screen.getByRole('button', { name: new RegExp(`^${title}`) }))
}

describe('settings and admin', () => {
  it('the settings menu lists its entries and closes with "Lukk"', async () => {
    const { user } = await renderApp()
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    for (const t of ['Server-URL', 'Fargetema', 'Administrer dokumentbank', 'Administrer analysemaler', 'Administrer skills']) {
      expect(screen.getByRole('button', { name: new RegExp(`^${t}`) })).toBeInTheDocument()
    }
    // The modal has both an icon "×" (aria-label "Lukk") and a text "Lukk" button.
    await user.click(screen.getByText('Lukk', { selector: 'button' }))
    expect(screen.queryByRole('button', { name: /^Fargetema/ })).not.toBeInTheDocument()
  })

  it('"Administrer dokumentbank" opens the drawer and lists the bank\'s entries', async () => {
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    expect(await screen.findByText('Administrer dokumentbank')).toBeInTheDocument()
    for (const t of ['Ungdata 2023', 'Ungdata 2024', 'Skjermbruk blant unge']) {
      expect(await screen.findByText(t)).toBeInTheDocument()
    }
  })

  it('closing an unchanged document panel does not ask for confirmation', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    await screen.findByText('Ungdata 2023')
    await user.keyboard('{Escape}')
    // AdminDrawer deliberately ignores Escape; the backdrop closes it.
    expect(screen.getByText('Administrer dokumentbank')).toBeInTheDocument()
    const backdrop = screen.getByText('Administrer dokumentbank').closest('aside').parentElement
    await user.pointer({ keys: '[MouseLeft]', target: backdrop })
    await waitFor(() => expect(screen.queryByText('Ungdata 2023')).not.toBeInTheDocument())
    expect(confirm).not.toHaveBeenCalled()
  })

  it('"Administrer skills" lists the skills from /admin/skills', async () => {
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer skills')
    expect(await screen.findAllByText('Oppsummering')).not.toHaveLength(0)
    expect(screen.getAllByText(/Kort svar med kildehenvisninger/).length).toBeGreaterThan(0)
  })

  it('"Administrer analysemaler" lists the templates from /admin/query-types', async () => {
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer analysemaler')
    // Rows show label (or key), an EGEN/INNEBYGD tag and the key in monospace.
    expect(await screen.findByText('tema_analyse')).toBeInTheDocument()
    // Built-ins have no server label, so the key shows as the name too.
    expect(screen.getAllByText('strategisk_risiko')).toHaveLength(2)
    expect(screen.getAllByText('EGEN')).toHaveLength(1)
    expect(screen.getAllByText('INNEBYGD')).toHaveLength(6)
    expect(screen.getByRole('button', { name: 'Slett' })).toBeInTheDocument()
  })
})

// Audit H1: closing the document panel with unsaved list changes rolls the
// list back. The rollback must only touch the bank whose snapshot it took,
// only undo what this session did, and report failures.
describe('admin rollback on close (H1)', () => {
  // A stateful /admin/entries per bank, recording every write.
  function entriesServer({ delays = {} } = {}) {
    const state = {
      ungdata: fx.adminEntries('ungdata').entries,
      velferd: fx.adminEntries('velferd').entries,
    }
    const writes = []
    const keyOf = (e) => e.url || e.filnavn
    server.use(
      http.get(api('/admin/entries'), async ({ request }) => {
        const name = new URL(request.url).searchParams.get('index_name')
        if (delays[name]) await delay(delays[name])
        return HttpResponse.json({ index_name: name, entries: state[name].map(e => ({ ...e })) })
      }),
      http.delete(api('/admin/entries'), ({ request }) => {
        const p = new URL(request.url).searchParams
        const name = p.get('index_name'); const key = p.get('key')
        writes.push(['DELETE', name, key])
        state[name] = state[name].filter(e => keyOf(e) !== key)
        return HttpResponse.json({ ok: true })
      }),
      http.post(api('/admin/entries'), async ({ request }) => {
        const name = new URL(request.url).searchParams.get('index_name')
        const entry = await request.json()
        writes.push(['POST', name, keyOf(entry)])
        if (state.failPost) return HttpResponse.json({ error: 'disk full' }, { status: 500 })
        state[name] = [...state[name], entry]
        return HttpResponse.json({ entry })
      }),
    )
    return { state, writes }
  }

  async function deleteRow(user, title) {
    const row = (await screen.findByText(title)).closest('tr')
    await user.click(within(row).getByRole('button', { name: /Slett/ }))
    await waitFor(() => expect(screen.queryByText(title)).not.toBeInTheDocument())
  }

  function closeDrawer(user) {
    const backdrop = screen.getByText('Administrer dokumentbank').closest('aside').parentElement
    return user.pointer({ keys: '[MouseLeft]', target: backdrop })
  }

  it('only undoes what this session changed, leaving other admins\' changes alone', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { state, writes } = entriesServer()
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    await deleteRow(user, 'Ungdata 2023')
    // Someone else adds a document meanwhile.
    state.ungdata.push({ tittel: 'Annen admin', filnavn: 'annen.pdf' })
    await closeDrawer(user)
    await waitFor(() => expect(screen.queryByText('Ungdata 2024')).not.toBeInTheDocument())
    expect(writes).toEqual([
      ['DELETE', 'ungdata', 'ungdata_2023.pdf'],
      ['POST', 'ungdata', 'ungdata_2023.pdf'],
    ])
    expect(state.ungdata.map(e => e.filnavn)).toContain('annen.pdf')
  })

  it('never restores one bank\'s snapshot into another after a bank switch', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    // The first bank's list answers late, after the switch, but before the second's.
    const { writes } = entriesServer({ delays: { ungdata: 150, velferd: 500 } })
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    await user.selectOptions(screen.getByLabelText('Dokumentbank:'), 'velferd')
    await deleteRow(user, 'NAV-rapport 2024')
    await closeDrawer(user)
    await waitFor(() => expect(screen.queryByText('Administrer dokumentbank')).not.toBeInTheDocument())
    expect(writes.filter(w => w[1] !== 'velferd')).toEqual([])
    expect(writes).toEqual([
      ['DELETE', 'velferd', 'nav_2024.pdf'],
      ['POST', 'velferd', 'nav_2024.pdf'],
    ])
  })

  it('reports a failed restore and keeps the panel open', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const { state } = entriesServer()
    state.failPost = true
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    await deleteRow(user, 'Ungdata 2023')
    await closeDrawer(user)
    await waitFor(() => expect(alert).toHaveBeenCalled())
    expect(alert.mock.calls[0][0]).toMatch(/Ungdata 2023/)
    expect(screen.getByText('Administrer dokumentbank')).toBeInTheDocument()
  })
})

// Audit H3: creating a bank seeded with URL sources polls a download job
// (GET /admin/reindex/<job>) that used to run forever on errors and after the
// panel was closed.
describe('new bank URL download polling (H3)', () => {
  async function startCreate(user, pollHandler) {
    let polls = 0
    server.use(
      http.post(api('/admin/indexes'), () => HttpResponse.json({ ok: true, name: 'testbank', materialize_job_id: 'mat-1' })),
      http.get(api('/admin/reindex/:jobId'), (ctx) => {
        // The same path pattern also matches /admin/reindex/pending.
        if (ctx.params.jobId !== 'mat-1') return HttpResponse.json(fx.reindexPending('testbank'))
        polls++
        return pollHandler(ctx)
      }),
    )
    await openSettingsRow(user, 'Administrer dokumentbank')
    await user.click(await screen.findByRole('button', { name: '+ Ny dokumentbank' }))
    await user.type(screen.getByPlaceholderText('f.eks. Helsenorge-artikler'), 'testbank')
    await user.click(screen.getByRole('button', { name: 'Opprett' }))
    return () => polls
  }

  it('stops on a 404 and shows an error', async () => {
    const { user } = await renderApp()
    const polls = await startCreate(user, () => HttpResponse.json({ error: 'Job not found' }, { status: 404 }))
    expect(await screen.findByText(/nedlasting av URL-kilder feilet: .*finnes ikke lenger/)).toBeInTheDocument()
    const n = polls()
    await new Promise(r => setTimeout(r, 1000))
    expect(polls()).toBe(n)
    expect(screen.getByRole('button', { name: 'Opprett' })).toBeEnabled()
  })

  it('stops polling when the panel is closed', async () => {
    const { user } = await renderApp()
    const polls = await startCreate(user, () => HttpResponse.json({ status: 'running', events: [], total: 0 }))
    await waitFor(() => expect(polls()).toBeGreaterThan(0))
    const backdrop = screen.getByText('Administrer dokumentbank').closest('aside').parentElement
    await user.pointer({ keys: '[MouseLeft]', target: backdrop })
    await waitFor(() => expect(screen.queryByText('Ny dokumentbank')).not.toBeInTheDocument())
    const n = polls()
    await new Promise(r => setTimeout(r, 1800))
    expect(polls()).toBe(n)
  })
})
