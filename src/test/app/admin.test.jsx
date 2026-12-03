// Characterization tests: the Settings modal and the three admin drawers.
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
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
    // Rows show the display name and an EGEN/INNEBYGD tag; the key is only
    // in the tooltip (phase D, F5).
    const custom = await screen.findByTitle('Nøkkel: tema_analyse')
    expect(custom).toHaveTextContent('Temaanalyse')
    // Built-ins have no server label; the client's own name stands in.
    expect(screen.getByTitle('Nøkkel: strategisk_risiko')).toHaveTextContent('Strategisk risiko')
    expect(screen.getByTitle('Nøkkel: free')).toHaveTextContent('Fri dybdeanalyse')
    expect(screen.getByTitle('Nøkkel: free').closest('div').nextSibling).toHaveTextContent('Åpent spørsmål på tvers av alle dokumenter')
    expect(screen.queryByText('strategisk_risiko')).not.toBeInTheDocument()
    expect(screen.queryByText('problems')).not.toBeInTheDocument()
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
      http.put(api('/admin/entries'), async ({ request }) => {
        const p = new URL(request.url).searchParams
        const name = p.get('index_name'); const key = p.get('key')
        const entry = await request.json()
        writes.push(['PUT', name, key, entry.tittel])
        state[name] = state[name].map(e => keyOf(e) === key ? entry : e)
        return HttpResponse.json({ entry })
      }),
      http.post(api('/admin/entries'), async ({ request }) => {
        const name = new URL(request.url).searchParams.get('index_name')
        const entry = await request.json()
        writes.push(['POST', name, keyOf(entry)])
        if (delays.post) await delay(delays.post)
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

  // Review B #4: a second close while the first rollback was still running
  // started a second rollback, whose 404/409 answers were reported as failures.
  it('a second close during a rollback does not start another one', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const delays = {}
    const { writes } = entriesServer({ delays })
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    await deleteRow(user, 'Ungdata 2023')
    delays.ungdata = 300   // the rollback's own list fetch is slow
    delays.post = 200      // and so is the re-add
    const backdrop = screen.getByText('Administrer dokumentbank').closest('aside').parentElement
    fireEvent.mouseDown(backdrop)
    fireEvent.mouseDown(backdrop)
    await waitFor(() => expect(screen.queryByText('Administrer dokumentbank')).not.toBeInTheDocument(), { timeout: 3000 })
    expect(writes).toEqual([
      ['DELETE', 'ungdata', 'ungdata_2023.pdf'],
      ['POST', 'ungdata', 'ungdata_2023.pdf'],
    ])
    expect(alert).not.toHaveBeenCalled()
  })

  it('counts an entry that is already back (409 duplicate) as undone', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    entriesServer()
    server.use(http.post(api('/admin/entries'), () => HttpResponse.json(
      { error: 'Entry exists', code: 'duplicate', conflict_key: 'ungdata_2023.pdf' }, { status: 409 })))
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    await deleteRow(user, 'Ungdata 2023')
    await closeDrawer(user)
    await waitFor(() => expect(screen.queryByText('Administrer dokumentbank')).not.toBeInTheDocument())
    expect(alert).not.toHaveBeenCalled()
  })

  // Review B #9: deleting an entry and adding one with the same key left the
  // replacement in place although the user was told everything was undone.
  it('puts back an entry that was deleted and re-added under the same key', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const { writes } = entriesServer()
    const replacement = { tittel: 'Ungdata 2023 (ny versjon)', filnavn: 'ungdata_2023.pdf', publisert_av: 'NOVA' }
    server.use(http.get(api('/admin/reports'), () => HttpResponse.json({
      reports: [{ key: 'ungdata_2023.pdf', tittel: replacement.tittel, kind: 'file', banks: ['velferd'], entry: replacement }],
    })))
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    await deleteRow(user, 'Ungdata 2023')
    await user.click(screen.getByRole('button', { name: '+ Fra andre dokumentbanker' }))
    await user.click(await screen.findByRole('checkbox', { name: /Ungdata 2023 \(ny versjon\)/ }))
    await user.click(screen.getByRole('button', { name: 'Legg til 1 rapport' }))
    await screen.findByText('Ferdig')
    await user.click(screen.getByText('Lukk', { selector: 'button' }))
    await screen.findByText('Ungdata 2023 (ny versjon)')
    await closeDrawer(user)
    await waitFor(() => expect(screen.queryByText('Administrer dokumentbank')).not.toBeInTheDocument())
    expect(writes).toEqual([
      ['DELETE', 'ungdata', 'ungdata_2023.pdf'],
      ['POST', 'ungdata', 'ungdata_2023.pdf'],
      ['PUT', 'ungdata', 'ungdata_2023.pdf', 'Ungdata 2023'],
    ])
    // The metadata is back; the user is told the file itself may be the new one.
    expect(alert.mock.calls[0]?.[0]).toMatch(/Ungdata 2023/)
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

// Server phase B contract: builds, bank names and bank deletion.
describe('admin against the phase B server contract', () => {
  it('follows a build that is already running (409 build_running) and ends only on status "done"', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const polls = []
    let entriesLoads = 0
    server.use(
      http.post(api('/admin/reindex'), () => HttpResponse.json(fx.buildRunning('build', 'running-1'), { status: 409 })),
      http.get(api('/admin/reindex/:jobId'), ({ params, request }) => {
        if (params.jobId === 'pending') return HttpResponse.json(fx.reindexPending('ungdata'))
        const last = Number(new URL(request.url).searchParams.get('last'))
        polls.push([params.jobId, last])
        // Ingest's 'done' arrives before the reload; status stays running until then.
        if (polls.length === 1) return HttpResponse.json({ status: 'running', events: fx.reindexEvents.slice(0, 2), total: 2 })
        return HttpResponse.json({ status: 'done', events: fx.reindexEvents.slice(last), total: 3 })
      }),
      http.get(api('/admin/entries'), ({ request }) => {
        entriesLoads++
        return HttpResponse.json(fx.adminEntries(new URL(request.url).searchParams.get('index_name')))
      }),
    )
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    await screen.findByText('Ungdata 2023')
    const loadsBefore = entriesLoads
    await user.click(screen.getByRole('button', { name: 'Bygg dokumentbanken på nytt' }))
    expect(await screen.findByText(/En bygging av denne dokumentbanken kjørte allerede/)).toBeInTheDocument()
    expect(screen.queryByText(/bygges allerede/)).not.toBeInTheDocument()
    // After the first poll (ingest 'done', status running) the build is not over.
    await waitFor(() => expect(polls).toHaveLength(1))
    expect(entriesLoads).toBe(loadsBefore)
    // The second poll carries status 'done': the panel reloads the list.
    await waitFor(() => expect(entriesLoads).toBeGreaterThan(loadsBefore), { timeout: 3000 })
    expect(polls[0][0]).toBe('running-1')
  })

  // Review B #1: the busy marker can be a URL download or a bank delete, not
  // a build. Following those reported a build that never ran.
  for (const [kind, message] of [
    ['materialize', /Kildene til dokumentbanken lastes fortsatt ned/],
    ['delete', /Dokumentbanken holder på å bli slettet/],
  ]) {
    it(`does not follow a "${kind}" job as if it were a build`, async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      const polled = []
      server.use(
        http.post(api('/admin/reindex'), () => HttpResponse.json(fx.buildRunning(kind), { status: 409 })),
        http.get(api('/admin/reindex/:jobId'), ({ params }) => {
          if (params.jobId === 'pending') return HttpResponse.json(fx.reindexPending('ungdata'))
          polled.push(params.jobId)
          return HttpResponse.json({ status: 'done', events: [], total: 0 })
        }),
      )
      const { user } = await renderApp()
      await openSettingsRow(user, 'Administrer dokumentbank')
      await screen.findByText('Ungdata 2023')
      await user.click(screen.getByRole('button', { name: 'Bygg dokumentbanken på nytt' }))
      expect(await screen.findByText(message)).toBeInTheDocument()
      await new Promise(r => setTimeout(r, 900))
      expect(polled).toEqual([])
      expect(screen.queryByText(/kjørte allerede/)).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Bygg dokumentbanken på nytt' })).toBeEnabled()
    })
  }

  it('shows a 429 too_many_jobs on build start', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    server.use(http.post(api('/admin/reindex'), () => HttpResponse.json({
      error: 'For mange byggejobber kjører akkurat nå. Prøv igjen om litt.', code: 'too_many_jobs',
    }, { status: 429 })))
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    await screen.findByText('Ungdata 2023')
    await user.click(screen.getByRole('button', { name: 'Bygg dokumentbanken på nytt' }))
    expect(await screen.findByText('For mange byggejobber kjører akkurat nå. Prøv igjen om litt.')).toBeInTheDocument()
  })

  it('refuses a new bank name starting with "_" without calling the server', async () => {
    let created = false
    server.use(http.post(api('/admin/indexes'), () => { created = true; return HttpResponse.json({ ok: true }) }))
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    await user.click(await screen.findByRole('button', { name: '+ Ny dokumentbank' }))
    await user.type(screen.getByPlaceholderText('f.eks. Helsenorge-artikler'), '_intern')
    await user.click(screen.getByRole('button', { name: 'Opprett' }))
    expect(await screen.findByText('Navnet kan ikke begynne med understrek (_).')).toBeInTheDocument()
    expect(created).toBe(false)
  })

  it('tells the user when files were kept because other banks use them', async () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    server.use(http.delete(api('/admin/indexes'), () => HttpResponse.json({ ok: true, removed: fx.removedBank('ungdata', 2) })))
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    await screen.findByText('Ungdata 2023')
    await user.click(screen.getByRole('button', { name: 'Slett dokumentbank' }))
    await user.type(screen.getByLabelText(/for å bekrefte/), 'ungdata')
    await user.click(screen.getByRole('button', { name: 'Slett permanent' }))
    await waitFor(() => expect(alert).toHaveBeenCalled())
    expect(alert.mock.calls[0][0]).toMatch(/2 filer ble beholdt på serveren fordi andre dokumentbanker bruker dem/)
  })
})

describe('template keys in URLs', () => {
  it('encodes the key when deleting a template', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const key = 'tema analyse/x'
    let deletedPath = null
    server.use(
      http.get(api('/admin/query-types'), () => HttpResponse.json({
        query_types: fx.adminQueryTypes.query_types.map(r => r.key === 'tema_analyse' ? { ...r, key } : r),
      })),
      http.delete(api('/admin/query-types/*'), ({ request }) => {
        deletedPath = new URL(request.url).pathname
        return HttpResponse.json({ ok: true })
      }),
    )
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer analysemaler')
    await user.click(await screen.findByRole('button', { name: 'Slett' }))
    await waitFor(() => expect(deletedPath).not.toBeNull())
    expect(deletedPath).toBe('/admin/query-types/tema%20analyse%2Fx')
  })
})

// Review B #3: the example-questions editor matched the rejection against the
// number 404, which an ApiError never is.
describe('example questions editor', () => {
  it('explains a server without example-question support (404)', async () => {
    server.use(http.get(api('/admin/example-questions'), () => HttpResponse.json({ error: 'Not found' }, { status: 404 })))
    const { user } = await renderApp()
    await openSettingsRow(user, 'Administrer dokumentbank')
    expect(await screen.findByText(/Serveren har ikke støtte for eksempelspørsmål ennå/)).toBeInTheDocument()
  })
})
