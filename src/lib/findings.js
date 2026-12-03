// Matching a finding's source back to the document it came from: the synthesis
// and the per-document pass are separate LLM calls, so spacing and casing can't
// be relied on.
export function normTitle(s) {
  // Words only, as the server matches them: the model may drop a dash or a quote.
  return (s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ')
}

// Passages from one document backing one finding. When the finding names pages,
// those win; otherwise everything the document contributed is shown, since
// narrowing further would be guesswork.
export function chunksForPages(entry, pages) {
  const chunks = entry?.chunks || []
  if (!pages?.length) return chunks
  const want = new Set(pages.map(p => String(p).trim()))
  const hit = chunks.filter(c => want.has(String(c.page).trim()))
  return hit.length ? hit : chunks
}
