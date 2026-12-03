// What the health banner says when nothing answers at the server address.
// A server that is still importing refuses connections for a while after it
// starts, so the first half minute of failures only says that it keeps
// trying; after that it is more likely a wrong address, and it says where to
// change it.
export const UNREACHABLE_GRACE_MS = 30_000

export function unreachableMessage(base, failingForMs) {
  return failingForMs < UNREACHABLE_GRACE_MS
    ? `Får ikke kontakt med serveren på ${base} – prøver igjen…`
    : `Får ikke kontakt med serveren på ${base}. Sjekk adressen under Innstillinger → Server-URL. Prøver automatisk igjen…`
}

// How often /health is polled. While banks are still loading the server
// finishes one every few seconds, so a fast poll keeps the progress bar
// moving; a server that has given up (every bank tried, some failed) is only
// checked now and then, in case a reindex fixes it.
export const POLL_LOADING_MS = 1500
export const POLL_STALLED_MS = 5000
export const POLL_UNREACHABLE_MS = 4000

// Where each expected bank stands, in the order the server loads them (one at
// a time, in the order of `expected`). The first bank not yet loaded or failed
// is the one loading now.
export function bankProgress({ expected = [], loaded = [], failed = {} } = {}) {
  const fail = failed || {}
  let current = null
  const banks = expected.map(name => {
    if (loaded.includes(name)) return { name, status: 'loaded' }
    if (fail[name]) return { name, status: 'failed', error: String(fail[name]) }
    if (current == null) { current = name; return { name, status: 'loading' } }
    return { name, status: 'pending' }
  })
  const done = banks.filter(b => b.status === 'loaded').length
  const failedCount = banks.filter(b => b.status === 'failed').length
  return { banks, total: expected.length, done, failed: failedCount, current }
}

// The next poll while the server is not ready yet.
export function nextPollDelay(health) {
  // Still working through the list (or not yet told what it holds): poll fast.
  // An error with nothing left to try is stalled.
  if (health.state !== 'error') return POLL_LOADING_MS
  return bankProgress(health).current != null ? POLL_LOADING_MS : POLL_STALLED_MS
}
