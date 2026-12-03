// Where to open a document an analysis cites: its original source when it has
// one, otherwise the copy the analysis read — a path on the server.
// Document URLs come from the document list, which anyone with admin access
// can write: only http(s) is turned into a link, so a «javascript:» or
// «data:» URL is shown as plain text instead of running when clicked.
export function safeHref(url) {
  const value = (url || '').trim()
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:' ? value : ''
  } catch { return '' }
}

// A complete http(s) URL whose host has a dot or is localhost, so a pause
// while typing «https://lab» does not apply a half-typed host.
export function isHttpUrl(value) {
  try {
    const u = new URL(value)
    const host = u.hostname
    return (u.protocol === 'http:' || u.protocol === 'https:')
      && (host === 'localhost' || (host.includes('.') && !host.startsWith('.') && !host.endsWith('.')))
  } catch { return false }
}
