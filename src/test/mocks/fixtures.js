// Realistic API payloads, shaped after the routes in query_server.py
// (digiung_lab repo). Shared by the MSW handlers (Vitest) and the Playwright
// e2e tests (page.route), so keep this file free of test-framework imports.

export const API_BASE = 'http://api.test'

// GET /indexes -> sorted keys of document_store.json
export const indexes = ['ungdata', 'velferd']

// GET /bank-labels -> { index_name: label }
export const bankLabels = { ungdata: 'Ungdata-rapporter', velferd: 'Velferd og NAV' }

// GET /admin/index-query-types -> { index_name: [keys] }; banks without an
// entry offer every template.
export const indexQueryTypes = { velferd: ['free', 'problems'] }

// GET /query-types -> _effective_query_types(): built-ins (no label, the
// client has those) plus custom ones (custom: true, output_key 'findings').
const builtin = (key, output_key, extra = {}) => ({
  extract_system: `Systemprompt for ${key}.`,
  extract_prompt: 'Spørsmål: {question}\n\nDokumenttittel: {tittel}\n{context}',
  aggregate_system: 'Svar KUN i JSON-formatet {{"items": [...]}}',
  aggregate_prompt: 'Spørsmål: {question}\nFunn fra {n_docs} rapporter:\n{all_findings}',
  default_question: '',
  output_key,
  ...extra,
})
export const queryTypes = {
  problems: builtin('problems', 'problems', { default_question: 'Hvilke problemer og utfordringer møter barn og unge?' }),
  moments: builtin('moments', 'moments'),
  personas: builtin('personas', 'personas'),
  free: builtin('free', 'findings'),
  strategisk_risiko: builtin('strategisk_risiko', 'risikoomrader'),
  who_kode: builtin('who_kode', 'findings'),
  tema_analyse: {
    ...builtin('tema_analyse', 'findings'),
    label: 'Temaanalyse',
    description: 'Finn gjennomgående temaer',
    custom: true,
  },
}

// GET /admin/example-questions -> { index_name: [question] }
export const exampleQuestions = {
  ungdata: ['Hva sier rapportene om skjermtid?', 'Hvordan har ensomhet utviklet seg?'],
}

// GET /health once every index is loaded
export const healthReady = {
  status: 'ready', ready: true, message: 'Alle dokumentbanker er lastet.',
  expected: ['ungdata', 'velferd'], loaded: ['ungdata', 'velferd'], failed: {},
  indexes_loaded: ['ungdata', 'velferd'],
}
export const healthLoading = {
  status: 'loading', ready: false, message: 'Laster dokumentbanker (1/2)…',
  expected: ['ungdata', 'velferd'], loaded: ['ungdata'], failed: {},
  indexes_loaded: ['ungdata'],
}

// GET /me and GET /history without Easy Auth
export const meAnonymous = { user: null }
export const historyAnonymous = { history: [], user: null }

// GET /skills?index_name=... -> the bank's skills, with the number of passages
// each searches up, its prompt and the fixed text the server adds after it
export const skillFixedText = 'Svar bare ut fra utdragene. Henvis til kildene med [n].'
export const skillsByIndex = {
  ungdata: [
    {
      key: 'oppsummer', label: 'Oppsummering', description: 'Kort svar med kildehenvisninger', dialog: false,
      top_k: 6, prompt: 'Oppsummer det dokumentene sier om spørsmålet, kort og presist.', fixed: skillFixedText,
    },
  ],
  velferd: [],
}

// GET /document-store/filter-options?index_name=...
const ungdataEntries = [
  { tittel: 'Ungdata 2023', publisert_av: 'NOVA', publisert_arstall: 2023, segment: 'Ungdom', dokumentkategori: 'Rapport', filnavn: 'ungdata_2023.pdf', kilde_url: 'https://example.org/ungdata-2023.pdf' },
  { tittel: 'Ungdata 2024', publisert_av: 'NOVA', publisert_arstall: 2024, segment: 'Ungdom', dokumentkategori: 'Rapport', filnavn: 'ungdata_2024.pdf', kilde_url: 'https://example.org/ungdata-2024.pdf' },
  { tittel: 'Skjermbruk blant unge', publisert_av: 'Medietilsynet', publisert_arstall: 2022, segment: 'Barn; Ungdom', dokumentkategori: 'Undersøkelse', filnavn: 'skjermbruk.pdf', kilde_url: '' },
]
export const filterOptions = {
  ungdata: {
    dokumentkategori: ['Rapport', 'Undersøkelse'],
    publisert_arstall: ['2022', '2023', '2024'],
    publisert_av: ['Medietilsynet', 'NOVA'],
    segment: ['Barn', 'Ungdom'],
    tittel: ['Skjermbruk blant unge', 'Ungdata 2023', 'Ungdata 2024'],
    _entries: ungdataEntries,
  },
  velferd: {
    publisert_av: ['NAV'],
    tittel: ['NAV-rapport 2024'],
    _entries: [{ tittel: 'NAV-rapport 2024', publisert_av: 'NAV', publisert_arstall: 2024, filnavn: 'nav_2024.pdf' }],
  },
}

// POST /skill/query -> one answer with numbered sources
export function skillAnswer(body) {
  return {
    question: body.question,
    skill: body.skill,
    skill_label: 'Oppsummering',
    index_name: body.index_name,
    filters: body.filters || {},
    answer: '## Kort svar\n\nUnge bruker mer tid på skjerm enn før [1]. Ensomhet øker også [2].',
    sources: [
      { n: 1, filename: 'ungdata_2024.pdf', tittel: 'Ungdata 2024', publisert_av: 'NOVA', publisert_arstall: 2024, kilde_url: 'https://example.org/ungdata-2024.pdf', doc_link: '', page_number: 12, score: 0.82, excerpt: 'Andelen som bruker mer enn fire timer daglig har økt.', deep_link: '' },
      { n: 2, filename: 'ungdata_2023.pdf', tittel: 'Ungdata 2023', publisert_av: 'NOVA', publisert_arstall: 2023, kilde_url: '', doc_link: '', page_number: 4, score: 0.77, excerpt: 'Flere oppgir at de er ensomme.', deep_link: '' },
    ],
    search_query: body.question,
    turn: (body.history?.length || 0) + 1,
    dialog: false,
  }
}

// GET /aggregate/stream/<job_id>?last=N: the event stream of one 'free' run,
// delivered over two polls (progress, then the result).
export const aggregateJobId = 'job-abc123'
export const aggregateProgressEvents = [
  { event: 'node', node: 'load_documents', message: '3 dokumenter lastet', total_docs: 3 },
  { event: 'doc_start', index: 0, total: 3, tittel: 'Ungdata 2024', filename: 'ungdata_2024.pdf' },
  { event: 'doc_done', index: 0, completed: 1, total: 3, tittel: 'Ungdata 2024', filename: 'ungdata_2024.pdf', n_findings: 2 },
]
export function aggregateResultEvent({ question = '', queryType = 'free', indexName = 'ungdata' } = {}) {
  return {
    event: 'result',
    question,
    query_type: queryType,
    documents_visited: 3,
    documents_with_findings: 2,
    aggregated: true,
    findings: [
      { label: 'Økt skjermtid', description: 'Flere rapporter peker på at skjermtiden øker.', sources: [{ tittel: 'Ungdata 2024', pages: [12], kilde_url: 'https://example.org/ungdata-2024.pdf', doc_link: '' }] },
      { label: 'Ensomhet', description: 'Opplevd ensomhet øker blant jenter.', sources: [{ tittel: 'Ungdata 2023', pages: [4], kilde_url: '', doc_link: '' }] },
    ],
    index_name: indexName,
    per_doc_findings: [
      { tittel: 'Ungdata 2024', filename: 'ungdata_2024.pdf', kilde_url: 'https://example.org/ungdata-2024.pdf', doc_link: '', publisert_av: 'NOVA', publisert_arstall: 2024, findings: ['Økt skjermtid'], structured: null, chunks: [{ page: 12, excerpt: 'Andelen som bruker mer enn fire timer…', deep_link: '' }] },
      { tittel: 'Ungdata 2023', filename: 'ungdata_2023.pdf', kilde_url: '', doc_link: '', publisert_av: 'NOVA', publisert_arstall: 2023, findings: ['Ensomhet'], structured: null, chunks: [{ page: 4, excerpt: 'Flere oppgir at de er ensomme.', deep_link: '' }] },
    ],
  }
}

// GET /admin/entries?index_name=... -> { index_name, entries }
export function adminEntries(indexName) {
  const entries = (filterOptions[indexName]?._entries || []).map(e => ({ ...e }))
  return { index_name: indexName, entries }
}
// GET /admin/reindex/pending -> nothing left to build
export function reindexPending(indexName) {
  return { ok: true, total: adminEntries(indexName).entries.length, to_ingest: [], to_prune: 0 }
}
// POST /admin/reindex -> { job_id, mode }; GET /admin/reindex/<job_id>?last=N.
// 409 {code: 'build_running', job_kind, job_id} when the bank is busy: job_kind
// is 'build', 'materialize' (URL sources still downloading after the bank was
// created) or 'delete' (job_id null). 429 {code: 'too_many_jobs'} when too
// many builds run.
export function buildRunning(jobKind, jobId = jobKind === 'delete' ? null : `${jobKind}-1`) {
  return {
    error: '«ungdata» bygges allerede. Vent til byggingen er ferdig.',
    code: 'build_running', job_kind: jobKind, job_id: jobId,
  }
}
export const reindexJobId = 'build-1'
export const reindexEvents = [
  { event: 'start', total: 1, message: 'Starter' },
  { event: 'done', message: 'Ferdig', ingested: 1, skipped: 0, failed: 0 },
  { event: 'reload', message: "In-memory index 'ungdata' reloaded" },
]
// DELETE /admin/indexes -> removed; data_dir is false and kept_files > 0 when
// files are kept because other banks reference them.
export function removedBank(name, keptFiles = 0) {
  return { entries: name === 'ungdata' ? 3 : 1, index_dir: true, data_dir: keptFiles === 0, blobs: 0, kept_files: keptFiles }
}
// GET /admin/entries/stats
export function entryStats(indexName) {
  return { index_name: indexName, documents: adminEntries(indexName).entries.length, pages: {}, index_loaded: true }
}
// GET /admin/reports -> catalogue of existing reports
export const adminReports = { reports: [] }
// GET /admin/skills -> every skill in full
export const adminSkills = {
  skills: [
    { key: 'oppsummer', label: 'Oppsummering', description: 'Kort svar med kildehenvisninger', prompt: 'Svar kort.', banks: ['ungdata'], top_k: 8, dialog: false },
  ],
}
// GET /admin/query-types -> { query_types: [...] }
export const adminQueryTypes = {
  query_types: Object.entries(queryTypes).map(([key, cfg]) => ({
    key,
    custom: !!cfg.custom,
    builtin: !cfg.custom,
    editable: !!cfg.custom,
    has_override: false,
    label: cfg.label || '',
    description: cfg.description || '',
    default_question: cfg.default_question || '',
    extract_system: cfg.extract_system,
    aggregate_system: cfg.aggregate_system,
    structured: false,
    wizard: null,
  })).sort((a, b) => (a.editable - b.editable) || a.key.localeCompare(b.key)),
}

// A finished aggregate run as the client stores it in the samtalelogg.
export function historyEntry({ id = 'c-hist-1', question = 'Hva sier rapportene om skjermtid?', ts = Date.now() - 5 * 60 * 1000 } = {}) {
  const evt = aggregateResultEvent({ question })
  delete evt.event
  return {
    id, ts, mode: 'aggregate', queryType: 'free', index: 'ungdata', question,
    result: { _type: 'aggregate', _id: 1700000000000, _loading: false, question, query_type: 'free', index_name: 'ungdata', ...evt },
  }
}
