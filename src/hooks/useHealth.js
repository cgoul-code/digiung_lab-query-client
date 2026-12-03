import { useEffect, useRef, useState } from 'react'
import { fetchHealth } from '../api/catalog.js'
import { readJson } from '../api/client.js'

// Polls /health until every dokumentbank is loaded on the server.
export function useHealth(server) {
  // Server index-load readiness (polled from /health). Querying is blocked
  // until every index has finished loading — no silent fallback to another one.
  const [health, setHealth]             = useState({ state: 'loading', message: 'Kobler til serveren…', loaded: [], expected: [], failed: {} })
  const healthRef                       = useRef(health)
  // eslint-disable-next-line react-hooks/refs -- mirror for runQuery, written during render as App always did
  healthRef.current = health

  // Poll /health until the server reports all indexes loaded. Keeps polling
  // (slower) while not ready so a recovery (e.g. after reindex) is picked up.
  useEffect(() => {
    const base = server.replace(/\/$/, '')
    let cancelled = false
    let timer = null
    const poll = async () => {
      try {
        const r = await fetchHealth(base)
        // A loading server answers 503 with the same JSON body.
        const d = await readJson(r).catch(e => { if (e.data) return e.data; throw e })
        if (cancelled) return
        const ready = !!d.ready
        setHealth({
          state:    ready ? 'ready' : (d.status === 'error' ? 'error' : 'loading'),
          message:  d.message || '',
          loaded:   d.loaded || d.indexes_loaded || [],
          expected: d.expected || [],
          failed:   d.failed || {},
        })
        if (!ready) timer = setTimeout(poll, 2500)
      } catch (e) {
        if (cancelled) return
        // A 502/504 is the front end of a server that is still cold-starting —
        // an Azure App Service instance spun up after idle can take a couple of
        // minutes. No answer at all (status 0) is a wrong address or a server
        // that is down: say that, once, instead of «starting up». Either way
        // keep polling, so a recovery is picked up.
        setHealth(e?.status === 0
          ? {
              state: 'unreachable',
              message: `Får ikke kontakt med serveren på ${base}. Sjekk adressen under Innstillinger → Server-URL. Prøver automatisk igjen…`,
              loaded: [], expected: [], failed: {},
            }
          : {
              state: 'connecting',
              message: 'Serveren starter opp og laster dokumentbankene. Etter en periode uten bruk kan oppstart ta opptil et par minutter. Prøver automatisk igjen…',
              loaded: [], expected: [], failed: {},
            })
        timer = setTimeout(poll, 4000)
      }
    }
    setHealth(h => ({ ...h, state: 'loading', message: 'Kobler til serveren…' }))
    poll()
    return () => { cancelled = true; if (timer) clearTimeout(timer) }
  }, [server])

  return { health, healthRef }
}
