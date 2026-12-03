import { useEffect, useRef, useState } from 'react'
import { fetchHealth, isHealthBody } from '../api/catalog.js'
import { readJson } from '../api/client.js'
import { POLL_UNREACHABLE_MS, nextPollDelay, unreachableMessage } from '../lib/health.js'

// Polls /health until every dokumentbank is loaded on the server.
export function useHealth(server) {
  // Server index-load readiness (polled from /health). Querying is blocked
  // until every index has finished loading — no silent fallback to another one.
  const [health, setHealth]             = useState({ state: 'loading', message: 'Kobler til serveren…', loaded: [], expected: [], failed: {} })
  const healthRef                       = useRef(health)
  healthRef.current = health

  // Poll /health until the server reports all indexes loaded. Keeps polling
  // while not ready so a recovery (e.g. after reindex) is picked up.
  useEffect(() => {
    const base = server.replace(/\/$/, '')
    let cancelled = false
    let timer = null
    // When the current run of «no answer at all» began.
    let failingSince = null
    const poll = async () => {
      try {
        const r = await fetchHealth(base)
        // A loading server answers 503 with the same JSON body.
        const d = await readJson(r).catch(e => { if (e.data) return e.data; throw e })
        if (cancelled) return
        if (!isHealthBody(d)) throw Object.assign(new Error('not the health JSON'), { status: r.status, wrongServer: true })
        failingSince = null
        const ready = !!d.ready
        const next = {
          state:    ready ? 'ready' : (d.status === 'error' ? 'error' : 'loading'),
          message:  d.message || '',
          loaded:   d.loaded || d.indexes_loaded || [],
          expected: d.expected || [],
          failed:   d.failed || {},
        }
        setHealth(next)
        // Fast while banks are loading so the progress bar moves; slower once
        // the server has stalled on an error.
        if (!ready) timer = setTimeout(poll, nextPollDelay(next))
      } catch (e) {
        if (cancelled) return
        // A 502/503/504 is the front end of a server that is still
        // cold-starting — an Azure App Service instance spun up after idle can
        // take a couple of minutes. No answer at all (status 0) is a wrong
        // address or a server that is down. Any other answer — a 404, an HTML
        // page, another API — is not this server: waiting won't help. Either
        // way keep polling, so a recovery or a fixed address is picked up.
        const reached = typeof e?.status === 'number' && e.status !== 0
        const coldStart = [502, 503, 504].includes(e?.status) && !e?.wrongServer
        const empty = { loaded: [], expected: [], failed: {} }
        if (reached) failingSince = null
        else failingSince ??= Date.now()
        setHealth(reached && !coldStart
          ? {
              state: 'unreachable', wrongServer: true, ...empty,
              message: `Adressen ${base} svarer, men ikke som DokumentLab-serveren. Sjekk adressen under Innstillinger → Server-URL.`,
            }
          : !reached
          ? {
              state: 'unreachable', ...empty,
              message: unreachableMessage(base, Date.now() - failingSince),
            }
          : {
              state: 'connecting', ...empty,
              message: 'Serveren starter opp og laster dokumentbankene. Etter en periode uten bruk kan oppstart ta opptil et par minutter. Prøver automatisk igjen…',
            })
        timer = setTimeout(poll, POLL_UNREACHABLE_MS)
      }
    }
    setHealth(h => ({ ...h, state: 'loading', message: 'Kobler til serveren…' }))
    poll()
    return () => { cancelled = true; if (timer) clearTimeout(timer) }
  }, [server])

  return { health, healthRef }
}
