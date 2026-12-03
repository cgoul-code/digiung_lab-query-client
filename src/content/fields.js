export const FILTER_FIELDS = [
  { key: 'tittel',            label: 'Rapport' },
  { key: 'publisert_av',      label: 'Publisert av' },
  { key: 'segment',           label: 'Segment' },
  { key: 'dokumentkategori',  label: 'Dokumentkategori' },
  { key: 'type_kilde',        label: 'Type kilde' },
  { key: 'malgruppe',         label: 'Målgruppe' },
  { key: 'publisert_arstall', label: 'Årstall' },
]

// Output language for the analysis. The codes match LANGUAGES in the server's
// aggregate_workflow.py, which turns the code into a directive on the prompts —
// so this applies to every query type, not just the free one.
export const LANGUAGES = [
  { code: 'no', label: 'Norwegian (Bokmål)' },
  { code: 'nn', label: 'Norwegian (Nynorsk)' },
  { code: 'en', label: 'English' },
  { code: 'sv', label: 'Swedish' },
  { code: 'da', label: 'Danish' },
  { code: 'de', label: 'German' },
  { code: 'fr', label: 'French' },
  { code: 'es', label: 'Spanish' },
  { code: 'it', label: 'Italian' },
  { code: 'pl', label: 'Polish' },
  { code: 'ar', label: 'Arabic' },
  { code: 'so', label: 'Somali' },
  { code: 'uk', label: 'Ukrainian' },
]

// The two «system» prompts carry the analytical instruction and are the point
// of this editor. The two others are templates that inject the document text
// and the collected findings — placeholders like {context} and {all_findings}
// are what make the analysis see anything at all, so a typo there silently
// produces an empty analysis. They are shown for transparency, not editing.
export const PROMPT_FIELDS = [
  {
    key: 'extract_system', label: 'Instruksjon per dokument', editable: true,
    hint: 'Styrer hva som hentes ut av hvert enkelt dokument.',
  },
  {
    key: 'extract_prompt', label: 'Mal per dokument', editable: false,
    hint: 'Fast mal som sender dokumentets tekst inn i analysen.',
  },
  {
    key: 'aggregate_system', label: 'Instruksjon for oppsummeringen', editable: true,
    hint: 'Styrer hvordan funnene fra alle dokumentene settes sammen.',
  },
  {
    key: 'aggregate_prompt', label: 'Mal for oppsummeringen', editable: false,
    hint: 'Fast mal som sender de innsamlede funnene inn i oppsummeringen.',
  },
]


export const ADMIN_FIELDS = [
  { key: 'tittel',            label: 'Tittel',        type: 'text' },
  { key: 'segment',           label: 'Segment',       type: 'text' },
  // Set by hand, not derived: suggestions come from what the bank already uses.
  { key: 'dokumentkategori',  label: 'Dokumentkategori', type: 'text', suggest: true },
  { key: 'publisert_av',      label: 'Publisert av',  type: 'text' },
  { key: 'publisert_arstall', label: 'Årstall',       type: 'number' },
  { key: 'type_kilde',        label: 'Type kilde',    type: 'text' },
  { key: 'malgruppe',         label: 'Målgruppe',     type: 'text' },
  { key: 'antall_deltakere',  label: 'Ant. deltakere', type: 'text' },
  { key: 'kilde_url',         label: 'Kilde-URL (sitatlenke)', type: 'text' },
  { key: 'oppsummering',      label: 'Oppsummering',  type: 'textarea' },
]

// Every column heading narrows its own column. A column of free text gets a
// search box; one with a handful of repeated values gets those values to pick
// from; the source column has only the one distinction worth filtering on.
export const LIST_FILTERS = [
  { key: 'tittel',            label: 'Tittel',   kind: 'text' },
  { key: 'kilde',             label: 'Kilde',    kind: 'source' },
  { key: 'dokumentkategori',  label: 'Kategori', kind: 'value' },
  { key: 'segment',           label: 'Segment',  kind: 'value' },
  { key: 'publisert_arstall', label: 'År',       kind: 'value' },
]
export const NO_LIST_FILTER = Object.fromEntries(LIST_FILTERS.map(f => [f.key, '']))
export const SOURCE_KINDS = [{ value: 'fil', label: 'Fil' }, { value: 'url', label: 'Nettside' }]
