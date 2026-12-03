import { useState, useEffect, useRef, useCallback, useMemo, createContext, useContext } from 'react'
import { ApiError, apiFetch, readJson } from './api.js'

function LoadingDots() {
  const [dots, setDots] = useState(1)
  useEffect(() => {
    const id = setInterval(() => setDots(d => d >= 3 ? 1 : d + 1), 420)
    return () => clearInterval(id)
  }, [])
  return <span style={{ letterSpacing: 1 }}>{'•'.repeat(dots)}<span style={{ opacity: 0 }}>{'•'.repeat(3 - dots)}</span></span>
}

// VITE_API_BASE_URL overrides the default (used by tests/e2e and for pointing a
// build at another API). Without it the behaviour is unchanged.
const webserverEndPoint = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV
  ? 'http://localhost:80'
  : 'https://lab-document-query-g6djhxfnajdjgmbr.swedencentral-01.azurewebsites.net');

const FILTER_FIELDS = [
  { key: 'tittel',            label: 'Rapport' },
  { key: 'publisert_av',      label: 'Publisert av' },
  { key: 'segment',           label: 'Segment' },
  { key: 'dokumentkategori',  label: 'Dokumentkategori' },
  { key: 'type_kilde',        label: 'Type kilde' },
  { key: 'malgruppe',         label: 'Målgruppe' },
  { key: 'publisert_arstall', label: 'Årstall' },
]

// No template names a dokumentbank. What a bank offers is its own saved list,
// set in «Administrer analysemaler» — a template tied to a bank name would
// vanish with that bank, and nothing in the app could offer it again.
const BUILTIN_QUERY_TYPES = [
  { key: 'problems', label: 'Problemer',         description: 'Hvilke problemer sliter unge med?' },
  { key: 'moments',  label: 'Kritiske øyeblikk', description: 'Vendepunkter i unges liv' },
  { key: 'personas', label: 'Personas',          description: 'Syntetiser personas basert på funn' },
  { key: 'free',     label: 'Fri analyse',       description: 'Åpent spørsmål på tvers av alle dokumenter' },
  { key: 'strategisk_risiko', label: 'Strategisk risiko', description: 'Analysekjede per dokument: driver → sårbarhet → konsekvens → risiko' },
  // Compliance-svar mot WHO-koden / Baby-Friendly: Konklusjon + begrunnelse +
  // henvisning.
  { key: 'who_kode', label: 'WHO-kode compliance', description: 'Regelverkssjekk: Tillatt/Ikke tillatt + begrunnelse + henvisning til artikkel/resolusjon/BFHI-trinn' },
]

// The live list: built-ins plus whatever has been defined on the server. Kept as
// a mutated module array — the same trick the theme object C uses — so the many
// call sites that read it during render pick up additions without every one of
// them having to take a new prop.
const QUERY_TYPES = [...BUILTIN_QUERY_TYPES]

// Every analysetype's server-side config, keyed by analysetype. Structured types
// declare the JSON they ask for — which headings to draw, and in what order —
// so the result views read this rather than naming any template's fields
// themselves. Mutated in place for the same reason QUERY_TYPES is.
const QUERY_TYPE_DEFS = {}

function registerQueryTypes(defs) {
  const custom = Object.entries(defs || {})
    .filter(([, cfg]) => cfg && cfg.custom)
    .map(([key, cfg]) => ({
      key,
      label: cfg.label || key,
      description: cfg.description || '',
      custom: true,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'no'))
  QUERY_TYPES.length = 0
  QUERY_TYPES.push(...BUILTIN_QUERY_TYPES, ...custom)

  for (const k of Object.keys(QUERY_TYPE_DEFS)) delete QUERY_TYPE_DEFS[k]
  Object.assign(QUERY_TYPE_DEFS, defs || {})
}

// The declared shape of an analysetype's answer. An unstructured type — and one
// whose definition hasn't loaded yet — has none, and the plain finding list is
// what gets drawn.
function specFor(queryType) {
  const cfg = QUERY_TYPE_DEFS[queryType]
  if (!cfg?.structured) return null
  const fields = (k) => (cfg[k] || []).filter(f => f && f.key && f.label)
  return {
    docNotes:      fields('doc_notes'),
    docFields:     fields('doc_fields'),
    itemFields:    fields('agg_item_fields'),
    topFields:     fields('agg_top_fields'),
    // What one entry in the synthesis is called, for the count above the result.
    itemsLabel:    cfg.agg_items_label || 'funn',
  }
}

// Which analysetyper a dokumentbank offers: the list saved for it
// (server-side as { indexName: [keys] }), or all of them when it has none.
function queryTypesForIndex(indexName, overrideMap) {
  const keys = overrideMap?.[indexName]
  if (Array.isArray(keys)) {
    const wanted = new Set(keys)
    const picked = QUERY_TYPES.filter(qt => wanted.has(qt.key))
    // Never leave an index with no analysetype to run.
    return picked.length ? picked : QUERY_TYPES.filter(qt => qt.key === 'free')
  }
  return [...QUERY_TYPES]
}

// What a new dokumentbank starts out offering: everything, to be narrowed in
// the create dialog.
function defaultQueryTypeKeys() {
  return QUERY_TYPES.map(qt => qt.key)
}

// query_type values that produce the structured analysekjede output.
const STRUCTURED_OUTPUT_KEYS = {
  problems: 'problems', moments: 'moments', personas: 'personas',
  free: 'findings', strategisk_risiko: 'risikoomrader', who_kode: 'findings',
}
// Anything defined at runtime runs on the free-analysis machinery.
function outputKeyFor(queryType) {
  return STRUCTURED_OUTPUT_KEYS[queryType] || 'findings'
}

// Copy behind the info button next to the «DokumentLab» title — what the tool
// does, and the order you do it in.
const APP_INFO = {
  title: 'Om DokumentLab',
  paragraphs: [
    'DokumentLab leser gjennom en dokumentsamling systematisk og oppsummerer funn på tvers. Et vanlig søk plukker ut de tekstbitene som ligner mest på spørsmålet ditt; her går analysen i stedet gjennom hvert dokument for seg, henter ut det som er relevant, og slår deretter funnene sammen til én liste. Dekningsgraden er poenget — derfor står det «X dokumenter besøkt · Y med funn» over resultatet.',
    'To ting styrer hva du får: hvilken dokumentbank du analyserer, og hvilken analysemal du bruker. Dokumentbanken er samlingen av dokumenter. Analysemalen bestemmer hva som skal hentes ut av hvert dokument — problemer, tiltak, risikoområder, eller noe du definerer selv. Begge deler administreres fra ⚙ Innstillinger øverst til høyre.',
    'En analyse tar vanligvis 1–3 minutter. Du kan kjøre den uten å skrive noe: da er det analysemalens egen instruks som styrer jobben. Skriver du et spørsmål, spisser det analysen mot akkurat det.',
  ],
  steps: [
    { label: 'Velg dokumentbank', text: 'Nedtrekket øverst bestemmer hvilke dokumenter analysen leser. Nye dokumenter legges til under «Administrer dokumentbank», og må bygges inn i banken før de er med.' },
    { label: 'Velg analysemal', text: 'Rutene under nedtrekket viser malene denne banken tilbyr. Er du usikker på hva en mal gjør, åpne «Se instruksjonene» i verktøylinjen — der står teksten analysen faktisk kjører på.' },
    { label: 'Still et spørsmål (valgfritt)', text: 'La feltet stå tomt for å kjøre malen slik den er. Et spørsmål snevrer analysen inn mot ett tema, uten å begrense hvilke dokumenter som leses. Forslagene på den tomme analyseskjermen settes opp per bank under «Administrer dokumentbank».' },
    { label: 'Juster om nødvendig', text: '«Filtre» begrenser hvilke dokumenter som er med. «Analysedybde» styrer hvor mange tekstbiter som hentes fra hvert dokument. Avkrysningen over søkefeltet avgjør om funnene slås sammen på tvers, eller om du bare vil se hvert dokument for seg.' },
    { label: 'Kjør analysen', text: 'Klikk «Analyser». Underveis ser du hvilket dokument som behandles og hvor mange som gjenstår. «Avbryt» stopper jobben.' },
    { label: 'Les resultatet', text: 'Øverst står syntesen på tvers av dokumentene. Under «Analyse per funn» ser du hva hvert dokument bidro med til det enkelte funnet, med sitater og lenker tilbake til kilden.' },
    { label: 'Ta vare på den', text: '«Last ned rapport (.docx)» gir hele analysen som dokument. Kjøringen lagres også i samtaleloggen til venstre, så du kan hente den fram igjen senere.' },
  ],
  footnote: 'Et dokument er ikke med i analysen før det er bygget inn i dokumentbanken. Rader merket «Ikke bygget» venter på steg 2 i «Administrer dokumentbank».',
}

// Output language for the analysis. The codes match LANGUAGES in the server's
// aggregate_workflow.py, which turns the code into a directive on the prompts —
// so this applies to every query type, not just the free one.
const LANGUAGES = [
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

// Copy for the info buttons on the sliders in the «Analysedybde» drawer.
const PARAM_INFO = {
  chunks_per_doc: [
    'Chunks per doc styrer hvor mange tekstbiter som hentes fra hvert enkelt dokument før ekstraksjonen kjøres. Aggregert analyse besøker alle dokumentene uansett, så denne innstillingen bestemmer dybden per dokument — ikke bredden i materialet. Bitene velges fortsatt etter relevans, men innenfor ett dokument om gangen.',
    'Høy verdi gir et mer fullstendig bilde av hvert dokument, men analysen tar lengre tid og koster mer, siden hele materialet gjennomgås. Standard er 8. Lange rapporter tåler en høyere verdi; er dokumentene korte, er det lite å hente på å skru opp.',
  ],
}

// Step-by-step help for the admin view. Two phases matter here: registering the
// entry, and rebuilding the index — a document is not searchable until both.
const ADD_DOC_HELP = {
  intro: [
    'Å legge til et dokument skjer i to steg, slik skjermbildet er delt opp: først registreres dokumentet med metadata (steg 1), deretter bygges innholdet inn i dokumentbanken slik at det blir søkbart (steg 2).',
  ],
  steps: [
    { label: 'Velg dokumentbank', text: 'Åpne ⚙ Innstillinger øverst til høyre og velg «Administrer dokumentbank». Velg deretter riktig bank i nedtrekket «Dokumentbank» øverst i panelet. Alt du legger til havner i den banken som står der.' },
    { label: 'Åpne skjemaet', text: 'Klikk «+ Legg til dokument(er)» til høyre i steg 1.' },
    { label: 'Velg filer', text: 'Filvelgeren åpnes med en gang. Merk én eller flere PDF-, DOCX- eller PPTX-filer — hold Ctrl eller Shift for å merke flere, eller Ctrl+A for alt i mappen. Ett dokument behandles akkurat som mange.' },
    { label: 'Se over utvalget', text: 'Listen viser hva som legges til, med størrelse per fil. Ta bort haken på det du ikke vil ha med. Dokumenter som allerede ligger i listen filtreres bort automatisk og røres ikke.' },
    { label: 'Legg til', text: 'Klikk «Legg til». Er «Avled metadata med AI» krysset av, leses hvert dokument og Tittel, Segment, Publisert av, Årstall, Type kilde, Målgruppe og Oppsummering fylles ut. Uten den får dokumentet en tittel utledet av filnavnet.' },
    { label: 'Rett metadata', text: 'Klikk «Rediger» på en rad for å justere feltene. Dette er de samme feltene du filtrerer på i analysene, så det lønner seg at de er ryddige og konsekvente. «Dokumentkategori» fylles ikke ut av AI — den setter du selv, og feltet foreslår kategoriene banken allerede bruker. Rettet metadata gjelder med en gang og krever ingen ny bygging.' },
    { label: 'Oppdater dokumentbanken', text: 'Nederst, i steg 2 «Bygg dokumentbanken», klikker du «Oppdater dokumentbanken» — da prosesseres kun de nye oppføringene, og dokumentet blir søkbart. «Bygg dokumentbanken på nytt» sletter hele banken og bygger den opp fra bunnen; det tar mye lengre tid og trengs normalt ikke.' },
  ],
  footnote: 'Trinnene over registrerer bare dokumentet. Det er først etter «Oppdater dokumentbanken» at innholdet ligger i dokumentbanken og kan søkes i.',
}

// Copy for the info button next to the two build buttons in the reindex panel.
const REINDEX_INFO = {
  title: 'Bygge dokumentbanken',
  paragraphs: [
    '«Oppdater dokumentbanken» prosesserer bare oppføringene som ikke er bygget inn ennå. Dokumenter du nettopp har lagt til blir lest, delt opp i tekstbiter og gjort søkbare, mens alt som allerede ligger i banken røres ikke. Dette er den du bruker til daglig, og den tar kort tid fordi bare det nye behandles.',
    '«Bygg dokumentbanken på nytt» sletter hele banken og bygger den opp fra bunnen av samtlige oppføringer. Det tar mye lengre tid og trengs normalt ikke — bruk den bare hvis banken har blitt inkonsistent, eller etter endringer som må slå gjennom på alt innhold. Dokumentene i listen forsvinner ikke; det er kun det innebygde søkeinnholdet som bygges om.',
  ],
}

// Example questions per index name. `_default` is used for any index without
// a tailored set.
const EXAMPLE_QUESTIONS = {
  _default: [
    'Hvilke temaer er gjennomgående i materialet?',
    'Hva er de viktigste funnene på tvers av dokumentene?',
    'Hvilke mønstre beskrives i flere av dokumentene?',
  ],
  DigiUng_lab: [
    'Hvilke utfordringer er gjennomgående blant unge i materialet?',
    'Hva er de viktigste vendepunktene i unges liv?',
    'Hvilke behov beskrives på tvers av dokumentene?',
  ],
  Strategisk_risiko: [
    'Hvilke strategiske risikoer fremgår på tvers av dokumentene?',
    'Hvilke drivere og sårbarheter er gjennomgående?',
    'Hvilke kunnskapshull bør ledergruppen være oppmerksom på?',
  ],
}

// The server caps a bank's list at the same number.
const MAX_EXAMPLE_QUESTIONS = 8

// Questions stored on the server, keyed by bank. Mutated like the theme object
// C, so the many read sites pick up the loaded set without threading a prop.
const STORED_EXAMPLES = {}

function registerExampleQuestions(map) {
  for (const k of Object.keys(STORED_EXAMPLES)) delete STORED_EXAMPLES[k]
  Object.assign(STORED_EXAMPLES, map || {})
}

function examplesFor(indexName) {
  const stored = STORED_EXAMPLES[indexName]
  if (Array.isArray(stored) && stored.length) return stored
  return EXAMPLE_QUESTIONS[indexName] || EXAMPLE_QUESTIONS._default
}

// ── Themes ────────────────────────────────────────────────────────────────────
// Each theme provides the same keys as C. Inspired by chatbot-client-HEI20-v2.
// One neutral ramp carries every surface. A theme changes the accent and
// whether the ramp is light or dark, nothing else: a page that reads as
// lavender or peach is a colour wash, and nobody can work in one for an hour.
// The world shows in the accent, the figures and the sources.
const INK_LIGHT = {
  bg: '#F5F7FA', surface: '#FFFFFF', raised: '#ECEFF4',
  border: 'rgba(17,24,39,0.08)', borderHi: 'rgba(17,24,39,0.16)',
  text: '#111827', textMute: '#4B5565', textFaint: '#6B7487',
  success: '#16A34A', successBg: '#F0FDF4',
  warn: '#B45309', warnBg: '#FEF6E7',
  danger: '#DC2626', dangerBg: '#FEF2F2',
  onAccent: '#FFFFFF',
  headerBg: 'rgba(248,250,252,0.85)',
}
const INK_DARK = {
  bg: '#0B0D14', surface: '#11141C', raised: '#1A1E28',
  border: 'rgba(238,240,245,0.08)', borderHi: 'rgba(238,240,245,0.16)',
  text: '#EEF0F5', textMute: '#A3A9B8', textFaint: '#7A8296',
  success: '#4CC38A', successBg: '#0E2A1E',
  warn: '#FBBF24', warnBg: '#2A1F08',
  danger: '#E5484D', dangerBg: '#2A1012',
  onAccent: '#0B0D14',
  headerBg: 'rgba(11,13,20,0.85)',
}
// Every accent clears 4.5:1 against the text that sits on it.
const THEMES = {
  slate:    { label: 'Lys',      swatch: '#02636C', ...INK_LIGHT, accent: '#02636C', accentBg: '#ECF3F4', accentSoft: '#D5E6E8' },
  dark:     { label: 'Mørk',     swatch: '#5FBDC4', ...INK_DARK,  accent: '#5FBDC4', accentBg: '#0E2B2F', accentSoft: '#13383D' },
  sea:      { label: 'Kobolt',   swatch: '#1D4ED8', ...INK_LIGHT, accent: '#1D4ED8', accentBg: '#EEF2FF', accentSoft: '#DBE4FE' },
  lavender: { label: 'Indigo',   swatch: '#5B4B9A', ...INK_LIGHT, accent: '#5B4B9A', accentBg: '#F1EFF8', accentSoft: '#E0DBF0' },
  peach:    { label: 'Tegl',     swatch: '#A2552A', ...INK_LIGHT, accent: '#A2552A', accentBg: '#FBF0E9', accentSoft: '#F4DCCB' },
}
const THEME_LIST = Object.entries(THEMES).map(([key, t]) => ({ key, ...t }))
const DEFAULT_THEME = 'slate'
const THEME_STORAGE_KEY = 'digiung_lab.theme'
const INDEX_STORAGE_KEY = 'digiung_lab.index'
const SERVER_STORAGE_KEY = 'digiung_lab.server'
const QUERYTYPE_STORAGE_KEY = 'digiung_lab.queryType'
const HISTORY_STORAGE_KEY = 'digiung_lab.history'
const SIDEBAR_STORAGE_KEY = 'digiung_lab.sidebarOpen'
const HISTORY_MAX = 40

// ── Conversation log persistence ──────────────────────────────────────────────
// No backend user system exists, so "follows the user" = persisted in this
// browser's localStorage. Full results are stored so a conversation reopens
// instantly; on quota overflow we trim the oldest entries and retry.
// localStorage key is namespaced per signed-in user so multiple users on a
// shared browser don't see each other's log; null = anonymous/auth-off.
function historyKey(user) { return user ? `${HISTORY_STORAGE_KEY}.${user}` : HISTORY_STORAGE_KEY }
function loadHistory(user) {
  try {
    const arr = JSON.parse(window.localStorage.getItem(historyKey(user)) || '[]')
    return Array.isArray(arr) ? arr : []
  } catch { return [] }
}
function persistHistory(list, user) {
  let arr = list.slice(0, HISTORY_MAX)
  while (arr.length) {
    try { window.localStorage.setItem(historyKey(user), JSON.stringify(arr)); return arr }
    catch { arr = arr.slice(0, Math.max(0, arr.length - 3)) }  // drop oldest, retry
  }
  try { window.localStorage.removeItem(historyKey(user)) } catch { /* ignore */ }
  return arr
}
function conversationTitle(entry) {
  if (entry.question && entry.question.trim()) return entry.question.trim()
  const qt = QUERY_TYPES.find(q => q.key === entry.queryType)
  if (qt) return qt.label
  return 'Analyse'
}
function relTime(ts) {
  const s = Math.floor((Date.now() - ts) / 1000)
  if (s < 60) return 'nå nettopp'
  const m = Math.floor(s / 60); if (m < 60) return `${m} min siden`
  const h = Math.floor(m / 60); if (h < 24) return `${h} t siden`
  const d = Math.floor(h / 24); if (d < 7) return `${d} d siden`
  return new Date(ts).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })
}

// Mutable palette objects — components reference these by name and read fresh
// values on every render, so mutating in place updates the whole UI on theme switch.
const C = { ...THEMES[DEFAULT_THEME] }
const card = {
  background: C.surface,
  borderRadius: 12,
  border: `1px solid ${C.border}`,
  boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
}
// A section label is a word, not shouting. Hierarchy comes from size and
// colour, so there is no uppercase and no tracking.
const metaLabel = {
  fontSize: 12, fontWeight: 500, color: C.textMute, letterSpacing: 0,
}
// Figures line up in a column and never jump as they tick.
const MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
const figure = { fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }

function applyTheme(name) {
  const t = THEMES[name] || THEMES[DEFAULT_THEME]
  Object.assign(C, t)
  Object.assign(card, {
    background: C.surface,
    border: `1px solid ${C.border}`,
  })
  Object.assign(metaLabel, { color: C.textMute })
  if (typeof document !== 'undefined') {
    document.body.style.background = C.bg
    document.body.style.color = C.text
  }
}

// Coverage is the whole claim the tool makes, so it is set as a figure rather
// than as a line of grey meta text under the question.
function Figure({ value, label, accent = false }) {
  return (
    <div>
      <div style={{ ...figure, fontSize: 28, lineHeight: 1.1, fontWeight: 500, color: accent ? C.accent : C.text }}>{value}</div>
      <div style={{ fontSize: 12, color: C.textMute, marginTop: 2 }}>{label}</div>
    </div>
  )
}

// The page locator is the one detail only a document-analysis tool has: it says
// where in which report a finding came from. Mono, so locators line up down a
// list of sources, and used nowhere else.
function Locator({ children }) {
  return (
    <span style={{
      ...figure, fontSize: 11, padding: '1px 6px', borderRadius: 4,
      background: C.raised, color: C.textMute, whiteSpace: 'nowrap',
    }}>{children}</span>
  )
}

function Tag({ tone = 'neutral', children }) {
  const palette = {
    neutral: { bg: C.raised, color: C.textMute },
    accent:  { bg: C.accentBg,  color: C.accent },
    success: { bg: C.successBg, color: C.success },
    warn:    { bg: C.warnBg,    color: C.warn },
  }[tone] || { bg: C.raised, color: C.textMute }
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', padding: '2px 8px',
      borderRadius: 6, fontSize: 12, fontWeight: 500,
      background: palette.bg, color: palette.color,
    }}>{children}</span>
  )
}

// ── Icons ────────────────────────────────────────────────────────────────────
// One set, one size, one stroke, and the colour of the text beside them. The
// paths are lucide, inlined so nothing extra has to load. Everything that used
// to be an emoji or a stray glyph comes from here.
function Glyph({ children, size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}>{children}</svg>
  )
}
function SettingsIcon(p) {
  return <Glyph {...p}><path d="M20 7h-9" /><path d="M14 17H5" /><circle cx="17" cy="17" r="3" /><circle cx="7" cy="7" r="3" /></Glyph>
}
function TrashIcon(p) {
  return <Glyph {...p}><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></Glyph>
}
function UserIcon(p) {
  return <Glyph {...p}><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></Glyph>
}
function ThreadIcon(p) {
  return <Glyph {...p}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></Glyph>
}
function DownloadIcon(p) {
  return <Glyph {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></Glyph>
}
function ExternalIcon(p) {
  return <Glyph {...p}><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></Glyph>
}
function PlusIcon(p) {
  return <Glyph {...p}><path d="M5 12h14" /><path d="M12 5v14" /></Glyph>
}
function ChevronLeftIcon(p) {
  return <Glyph {...p}><path d="m15 18-6-6 6-6" /></Glyph>
}
function ChevronRightIcon(p) {
  return <Glyph {...p}><path d="m9 18 6-6-6-6" /></Glyph>
}
// The disclosure caret is the same chevron, turned down when the section opens.
function Chevron({ open }) {
  return (
    <span style={{
      color: C.textFaint, display: 'inline-flex',
      transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .18s ease-out',
    }}><ChevronRightIcon size={14} /></span>
  )
}

// Small "i" button that opens a popover with a longer explanation. Rendered as
// a sibling of the button it belongs to — never nested inside one. Content is
// any combination of intro paragraphs, numbered steps and a closing note.
function InfoButton({ title, paragraphs = [], steps, footnote, align = 'left' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const onEsc = e => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', handler)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('keydown', onEsc)
    }
  }, [open])

  return (
    <span ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        onClick={() => setOpen(p => !p)}
        title={`Om ${title}`}
        aria-label={`Om ${title}`}
        aria-expanded={open}
        style={{
          width: 18, height: 18, padding: 0, borderRadius: 99, cursor: 'pointer',
          border: `1px solid ${open ? C.accent : C.border}`,
          background: open ? C.accentBg : 'transparent',
          color: open ? C.accent : C.textFaint,
          fontSize: 11, fontWeight: 700, fontFamily: 'inherit', lineHeight: 1,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        }}
      >i</button>
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 8px)', zIndex: 200,
          ...(align === 'right' ? { right: 0 } : { left: 0 }),
          width: steps ? 'min(520px, 88vw)' : 'min(440px, 86vw)',
          maxHeight: '70vh', overflowY: 'auto',
          background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10,
          boxShadow: '0 8px 24px rgba(15,23,42,0.10)', padding: '14px 16px',
          textAlign: 'left', cursor: 'default',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
            <span style={{ ...metaLabel }}>{title}</span>
            <button onClick={() => setOpen(false)} aria-label="Lukk" style={{
              border: 'none', background: 'transparent', cursor: 'pointer',
              color: C.textFaint, fontSize: 16, lineHeight: 1, padding: 0, fontFamily: 'inherit',
            }}>×</button>
          </div>
          {paragraphs.map((p, i) => (
            <p key={i} style={{
              margin: i === 0 ? 0 : '10px 0 0', fontSize: 13, lineHeight: 1.55,
              color: C.textMute, fontWeight: 400,
            }}>{p}</p>
          ))}
          {steps && (
            <ol style={{
              margin: paragraphs.length ? '12px 0 0' : 0, paddingLeft: 20,
              fontSize: 13, lineHeight: 1.55, color: C.textMute,
            }}>
              {steps.map((s, i) => (
                <li key={i} style={{ marginTop: i === 0 ? 0 : 8 }}>
                  <strong style={{ color: C.text, fontWeight: 600 }}>{s.label}</strong>
                  {' — '}{s.text}
                </li>
              ))}
            </ol>
          )}
          {footnote && (
            <div style={{
              marginTop: 12, paddingTop: 10, borderTop: `1px solid ${C.border}`,
              fontSize: 12, lineHeight: 1.5, color: C.textFaint,
            }}>{footnote}</div>
          )}
        </div>
      )}
    </span>
  )
}

function SectionToggle({ open, onToggle, label, badge }) {
  return (
    <div
      onClick={onToggle}
      onMouseDown={e => e.stopPropagation()}
      style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none', width: 'fit-content' }}
    >
      <Chevron open={open} />
      <span style={{ fontSize: 13, color: C.textMute, fontWeight: 500 }}>{label}</span>
      {badge != null && badge > 0 && (
        <span style={{ ...figure, fontSize: 12, color: C.accent }}>{badge}</span>
      )}
    </div>
  )
}

function MultiSelect({ label, options = [], selected, onChange, meta, wide }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const count = selected.length
  const toggle = val => onChange(selected.includes(val) ? selected.filter(v => v !== val) : [...selected, val])

  useEffect(() => {
    if (!open) return
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <label style={{ fontSize: 11, color: C.textMute, display: 'block', marginBottom: 4, fontWeight: 500 }}>{label}</label>
      <button onClick={() => setOpen(p => !p)} style={{
        width: '100%', padding: '8px 10px', border: `1px solid ${C.border}`, borderRadius: 8,
        background: C.surface, textAlign: 'left', cursor: 'pointer', fontSize: 13,
        color: count ? C.text : C.textFaint, display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <span>{count ? `${count} valgt` : '— alle —'}</span>
        <span style={{ fontSize: 10, color: C.textFaint }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, zIndex: 200,
          ...(wide ? { minWidth: 560, maxWidth: 'min(720px, 90vw)' } : { right: 0 }),
          background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10,
          boxShadow: '0 8px 24px rgba(15,23,42,0.10)', maxHeight: 320, overflowY: 'auto', marginTop: 4,
        }}>
          {count > 0 && (
            <div onClick={() => { onChange([]); setOpen(false) }}
              style={{ padding: '8px 12px', fontSize: 12, color: C.textMute, cursor: 'pointer', borderBottom: `1px solid ${C.border}` }}>
              Fjern alle valg
            </div>
          )}
          {options.map(opt => {
            const sub = meta ? meta(opt) : null
            return (
              <label key={opt} style={{
                display: 'flex', alignItems: 'flex-start', gap: 8, padding: '8px 12px',
                cursor: 'pointer', fontSize: 13,
                background: selected.includes(opt) ? C.accentBg : 'transparent',
              }}>
                <input type="checkbox" checked={selected.includes(opt)} onChange={() => toggle(opt)}
                  style={{ accentColor: C.accent, marginTop: 3 }} />
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                  <span style={{ color: C.text }}>{opt}</span>
                  {sub && <span style={{ fontSize: 11, color: C.textFaint, marginTop: 2 }}>{sub}</span>}
                </div>
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}

function FilterPanel({ draft, onChangeDraft, onApply, onClear, options, entries }) {
  const panelRef = useRef(null)

  useEffect(() => {
    const handleMouseDown = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        onApply()
      }
    }
    document.addEventListener('mousedown', handleMouseDown)
    return () => document.removeEventListener('mousedown', handleMouseDown)
  }, [onApply])

  // The documents the draft selection keeps. Must match the server's rule
  // exactly (aggregate_workflow.load_documents), or this preview disagrees with
  // what gets analysed: values within a field are OR, fields are AND; a field may
  // hold several ';'-joined values, and each is trimmed + lowercased and matched
  // whole (not as a substring). Numbers (year) are compared as text.
  const matching = useMemo(() => {
    const norm = s => String(s ?? '').trim().toLowerCase()
    const active = Object.entries(draft).filter(([, vals]) => vals?.length > 0)
    const kept = (entries || []).filter(e => active.every(([key, vals]) => {
      const parts = new Set(String(e[key] ?? '').split(';').map(norm).filter(Boolean))
      return vals.some(val => parts.has(norm(val)))
    }))
    return { kept, count: active.length }
  }, [draft, entries])

  const titleMeta = useMemo(() => {
    const m = new Map()
    for (const e of (entries || [])) {
      if (!e?.tittel || m.has(e.tittel)) continue
      const parts = []
      if (e.publisert_av) parts.push(String(e.publisert_av))
      if (e.publisert_arstall) parts.push(String(e.publisert_arstall))
      if (parts.length) m.set(e.tittel, parts.join(' · '))
    }
    return m
  }, [entries])

  return (
    <div ref={panelRef} style={{ border: `1px solid ${C.border}`, borderRadius: 10, padding: '14px 16px', marginTop: 10, background: C.bg }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px 16px', marginBottom: 14 }}>
        {Object.entries(options).filter(([, vals]) => vals?.length > 0).map(([key, vals]) => {
          const label = FILTER_FIELDS.find(f => f.key === key)?.label ?? key
          const isTitle = key === 'tittel'
          return (
            <div key={key} style={isTitle ? { gridColumn: '1 / -1' } : undefined}>
              <MultiSelect label={label}
                options={vals}
                selected={draft[key] || []}
                onChange={v => onChangeDraft(key, v)}
                meta={isTitle ? (v => titleMeta.get(v)) : undefined}
                wide={isTitle} />
            </div>
          )
        })}
      </div>
      {(entries || []).length > 0 && (
        <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: matching.kept.length ? C.textMute : C.danger, marginBottom: 6 }}>
            {matching.count === 0
              ? `Uten filtre leser analysen alle ${entries.length} dokumentene.`
              : matching.kept.length === 0
                ? 'Ingen dokumenter passer med disse valgene — analysen får ingenting å lese.'
                : `Analysen leser ${matching.kept.length} av ${entries.length} dokumenter:`}
          </div>
          {matching.kept.length > 0 && (
            <div style={{
              maxHeight: 190, overflowY: 'auto',
              border: `1px solid ${C.border}`, borderRadius: 8, background: C.surface,
            }}>
              {matching.kept.map((e, i) => {
                const meta = [e.segment, e.dokumentkategori, e.publisert_av, e.publisert_arstall]
                  .map(v => (v == null ? '' : String(v).trim())).filter(Boolean).join(' · ')
                return (
                  <div key={`${e.tittel || ''}-${i}`} style={{
                    padding: '6px 10px', fontSize: 12.5, color: C.text,
                    borderTop: i === 0 ? 'none' : `1px solid ${C.border}`,
                  }}>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      title={e.tittel || ''}>
                      {e.tittel || <span style={{ color: C.textFaint, fontStyle: 'italic' }}>uten tittel</span>}
                    </div>
                    {meta && (
                      <div style={{ fontSize: 11, color: C.textFaint, marginTop: 1,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{meta}</div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, borderTop: `1px solid ${C.border}`, paddingTop: 12 }}>
        <button onClick={onApply} style={{
          fontSize: 13, padding: '7px 16px', borderRadius: 8,
          border: 'none', background: C.accent, color: C.onAccent, cursor: 'pointer', fontWeight: 500,
        }}>Bruk filtre</button>
        <button onClick={onClear} style={{
          fontSize: 13, padding: '7px 14px', borderRadius: 8,
          border: `1px solid ${C.border}`, background: 'none', color: C.textMute, cursor: 'pointer',
        }}>Nullstill</button>
      </div>
    </div>
  )
}

function ActiveFilterTags({ filters, onRemoveValue }) {
  const entries = Object.entries(filters).filter(([, v]) => v && v.length > 0)
  if (!entries.length) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
      {entries.flatMap(([key, values]) =>
        values.map(val => (
          <span key={`${key}:${val}`} style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            padding: '3px 4px 3px 10px', borderRadius: 6,
            fontSize: 12, fontWeight: 500, background: C.accentBg, color: C.accent,
            border: `1px solid ${C.accentSoft}`,
          }}>
            <span style={{ color: C.textMute, fontWeight: 400, marginRight: 2 }}>
              {FILTER_FIELDS.find(f => f.key === key)?.label ?? key}:
            </span>
            <strong>{val}</strong>
            <button onClick={() => onRemoveValue(key, val)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.accent, fontSize: 16, lineHeight: 1, padding: '0 4px' }}>×</button>
          </span>
        ))
      )}
    </div>
  )
}

function ParamSlider({ label, min, max, step, value, onChange, format, info }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: C.textMute }}>
      <span style={{ minWidth: 110, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <label>{label}</label>
        {info && <InfoButton title={label} paragraphs={info} />}
      </span>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(step < 1 ? parseFloat(e.target.value) : parseInt(e.target.value))}
        style={{ width: 120, accentColor: C.accent }} />
      <span style={{ fontWeight: 600, minWidth: 36, color: C.text, fontSize: 13 }}>{format(value)}</span>
    </div>
  )
}

function SourceItem({ src, id }) {
  const [open, setOpen] = useState(false)
  const docHref = useDocHref()
  // Web sources get a passage deep link; fall back to the source, then to the
  // stored document itself.
  const url = safeHref(src.deep_link) || docHref(src)
  const reportName = src.tittel || src.filename || 'unknown'
  return (
    <div id={id} style={{ borderTop: `1px solid ${C.border}`, paddingTop: 10, marginTop: 10, scrollMarginTop: 80 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        {src.n != null && <span style={{ fontSize: 12, fontWeight: 700, color: C.accent }}>[{src.n}]</span>}
        {url
          ? <a href={url} target="_blank" rel="noopener noreferrer"
               style={{ color: C.accent, textDecoration: 'underline', fontWeight: 500, fontSize: 13, wordBreak: 'break-word',
                        display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              {reportName}<ExternalIcon size={13} />
            </a>
          : <span style={{ color: C.text, fontWeight: 600, fontSize: 13, wordBreak: 'break-word' }}>{reportName}</span>}
        {pageLocator(src.filename, src.page_number, { short: true }) &&
          <Locator>{pageLocator(src.filename, src.page_number, { short: true })}</Locator>}
        {typeof src.score === 'number' && <Tag tone="success">score {src.score.toFixed(2)}</Tag>}
        {src.segment && <Tag tone="neutral">{src.segment}</Tag>}
        {src.publisert_av && <Tag tone="neutral">{src.publisert_av}</Tag>}
      </div>
      {src.tittel && src.filename && src.filename !== src.tittel && (
        <div style={{ fontSize: 11, color: C.textFaint, marginBottom: 4, wordBreak: 'break-all' }}>{src.filename}</div>
      )}
      {src.excerpt && <>
        <span onClick={() => setOpen(p => !p)} style={{ fontSize: 12, color: C.accent, cursor: 'pointer', fontWeight: 500 }}>
          {open ? 'Skjul utdrag' : 'Vis utdrag'}
        </span>
        {open && <div style={{ fontSize: 13, color: C.text, lineHeight: 1.65, marginTop: 6, padding: '10px 14px', background: C.bg, borderRadius: 8, whiteSpace: 'pre-wrap', border: `1px solid ${C.border}` }}>{src.excerpt}</div>}
      </>}
    </div>
  )
}

// Only clears the screen: the run is in the samtalelogg either way. Hidden
// while a run streams — leaving it half-done is what «Avbryt» is for.
function DismissResult({ onDismiss }) {
  if (!onDismiss) return null
  return (
    <button
      onClick={onDismiss}
      title="Fjern resultatet fra visningen — analysen ligger fortsatt i samtaleloggen"
      aria-label="Fjern resultatet fra visningen"
      style={{
        marginLeft: 'auto', border: `1px solid ${C.border}`, background: C.bg,
        color: C.textMute, borderRadius: 6, width: 24, height: 24,
        fontSize: 15, lineHeight: 1, cursor: 'pointer', padding: 0, flexShrink: 0,
      }}>×</button>
  )
}

function QueryResultCard({ data, onDismiss }) {
  const bankName = useBankName()
  const appliedFilters = data.filters || {}
  const sources = data.sources || []
  const isLoading = data._loading
  return (
    <div style={{ ...card, padding: '1.25rem 1.5rem', marginBottom: '0.875rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <span style={{ ...metaLabel }}>Dokumentsøk</span>
        {data.index_name && <Tag tone="accent">{bankName(data.index_name)}</Tag>}
        {isLoading && <span style={{ fontSize: 12, color: C.accent, fontWeight: 500 }}>søker…</span>}
        {!isLoading && <DismissResult onDismiss={onDismiss} />}
      </div>
      <div style={{ fontSize: 17, fontWeight: 600, color: C.text, marginBottom: 10, lineHeight: 1.4 }}>{data.question}</div>
      {Object.keys(appliedFilters).length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12 }}>
          {Object.entries(appliedFilters).map(([k, v]) => (
            <Tag key={k} tone="neutral">{FILTER_FIELDS.find(f => f.key === k)?.label ?? k}: {Array.isArray(v) ? v.join(', ') : v}</Tag>
          ))}
        </div>
      )}
      {isLoading ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 0', color: C.textMute, fontSize: 14 }}>
          <LoadingDots /> Søker gjennom dokumentene…
        </div>
      ) : (
        <div style={{ fontSize: 15, lineHeight: 1.75, whiteSpace: 'pre-wrap', marginBottom: sources.length ? '1.25rem' : 0, color: C.text }}>{data.answer}</div>
      )}
      {!isLoading && sources.length > 0 && <>
        <div style={{ ...metaLabel, marginBottom: 8 }}>Kilder ({sources.length})</div>
        {sources.map((src, i) => <SourceItem key={i} src={src} />)}
      </>}
    </div>
  )
}

// ── Skills ────────────────────────────────────────────────────────────────────
// A skill answers in Markdown and points at its passages as [n]. Only the
// little Markdown a model writes is drawn: headings, lists, bold, italics, code.

const INLINE_MD = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[\d+(?:\s*[,–-]\s*\d+)*\])/g

function MdInline({ text, onCite }) {
  return String(text).split(INLINE_MD).map((part, i) => {
    if (!part) return null
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i} style={{ fontWeight: 600 }}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i} style={{ fontSize: '0.92em', background: C.bg, padding: '0 4px', borderRadius: 4 }}>{part.slice(1, -1)}</code>
    if (/^\*[^*]/.test(part) && part.endsWith('*') && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>
    if (/^\[\d/.test(part) && onCite) {
      const nums = part.slice(1, -1).split(/\s*[,–-]\s*/).map(Number)
      return (
        <sup key={i} style={{ fontSize: '0.72em', whiteSpace: 'nowrap' }}>
          [{nums.map((n, j) => (
            <span key={j}>{j > 0 && ','}<a href={`#cite-${n}`} onClick={e => { e.preventDefault(); onCite(n) }}
              style={{ color: C.accent, textDecoration: 'none', fontWeight: 600 }}>{n}</a></span>
          ))}]
        </sup>
      )
    }
    return part
  })
}

// Bygger et tre av listepunkter ut fra innrykk, så underpunkter vises nestet.
function buildListTree(items) {
  const root = { children: [] }
  const stack = [{ indent: -1, node: root }]
  for (const it of items) {
    while (stack.length > 1 && it.indent <= stack[stack.length - 1].indent) stack.pop()
    const node = { kind: it.kind, text: it.text, children: [] }
    stack[stack.length - 1].node.children.push(node)
    stack.push({ indent: it.indent, node })
  }
  return root.children
}

function MdList({ nodes, onCite, depth = 0 }) {
  // Grupper søsken av samme type (ul/ol) i hver sin liste.
  const groups = []
  for (const n of nodes) {
    const last = groups[groups.length - 1]
    if (last && last.kind === n.kind) last.nodes.push(n)
    else groups.push({ kind: n.kind, nodes: [n] })
  }
  return groups.map((g, gi) => {
    const List = g.kind
    return (
      <List key={gi} style={{ margin: depth ? '4px 0 0' : '0 0 10px', paddingLeft: 22, listStyleType: g.kind === 'ul' ? (depth ? 'circle' : 'disc') : undefined }}>
        {g.nodes.map((n, j) => (
          <li key={j} style={{ marginBottom: 4 }}>
            <MdInline text={n.text} onCite={onCite} />
            {n.children.length > 0 && <MdList nodes={n.children} onCite={onCite} depth={depth + 1} />}
          </li>
        ))}
      </List>
    )
  })
}

function MdTable({ head, rows, onCite }) {
  const cell = { padding: '8px 12px 8px 0', verticalAlign: 'top', textAlign: 'left', borderBottom: `1px solid ${C.border}` }
  return (
    <div style={{ overflowX: 'auto', margin: '4px 0 14px' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 14, lineHeight: 1.55 }}>
        {head && (
          <thead>
            <tr>{head.map((c, j) => (
              <th key={j} style={{ ...cell, verticalAlign: 'bottom', fontSize: 12.5, fontWeight: 600, color: C.textMute, borderBottom: `2px solid ${C.border}` }}>
                <MdInline text={c} onCite={onCite} />
              </th>
            ))}</tr>
          </thead>
        )}
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => (
              <td key={j} style={{ ...cell, fontWeight: j === 0 && r.length > 1 ? 600 : 400, minWidth: j === 0 ? 110 : 160 }}>
                <MdInline text={c} onCite={onCite} />
              </td>
            ))}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MarkdownText({ text, onCite }) {
  const blocks = []
  let list = null, para = [], table = null
  const flushPara = () => { if (para.length) { blocks.push({ t: 'p', text: para.join(' ') }); para = [] } }
  const flushList = () => { if (list) { blocks.push({ t: 'list', nodes: buildListTree(list) }); list = null } }
  // | a | b | lines; a |---|---| line under the first row makes that row the head.
  const flushTable = () => {
    if (!table) return
    const rows = table.map(l => l.slice(1, -1).split('|').map(c => c.trim()))
    const sepAt = rows.findIndex(r => r.every(c => /^:?-{2,}:?$/.test(c)))
    blocks.push({ t: 'table', head: sepAt === 1 ? rows[0] : null, rows: rows.filter((_, i) => i !== sepAt && !(sepAt === 1 && i === 0)) })
    table = null
  }
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim()
    if (/^\|.*\|$/.test(line) && line.length > 2) {
      flushPara(); flushList()
      if (!table) table = []
      table.push(line)
      continue
    }
    flushTable()
    const indent = raw.replace(/\t/g, '    ').match(/^ */)[0].length
    const h = line.match(/^(#{1,4})\s+(.*)$/)
    const ul = line.match(/^[-*•]\s+(.*)$/)
    const ol = line.match(/^\d+[.)]\s+(.*)$/)
    // Tom linje avslutter avsnitt, men ikke en liste — modellen legger ofte luft mellom punktene.
    if (!line) { flushPara(); continue }
    if (h) { flushPara(); flushList(); blocks.push({ t: 'h', level: h[1].length, text: h[2] }); continue }
    if (ul || ol) {
      flushPara()
      if (!list) list = []
      list.push({ kind: ul ? 'ul' : 'ol', text: (ul || ol)[1], indent })
      continue
    }
    // Innrykket tekst rett etter et punkt hører til det punktet.
    if (list && indent > 0) { list[list.length - 1].text += ' ' + line; continue }
    flushList()
    para.push(line)
  }
  flushPara(); flushList(); flushTable()

  const hSize = { 1: 18, 2: 16, 3: 15, 4: 14 }
  return (
    <div style={{ fontSize: 15, lineHeight: 1.7, color: C.text }}>
      {blocks.map((b, i) => {
        if (b.t === 'h') return (
          <div key={i} style={{ fontSize: hSize[b.level], fontWeight: 600, margin: i ? '20px 0 6px' : '0 0 6px' }}>
            <MdInline text={b.text} onCite={onCite} />
          </div>
        )
        if (b.t === 'p') return <p key={i} style={{ margin: '0 0 10px' }}><MdInline text={b.text} onCite={onCite} /></p>
        if (b.t === 'table') return <MdTable key={i} head={b.head} rows={b.rows} onCite={onCite} />
        return <MdList key={i} nodes={b.nodes} onCite={onCite} />

      })}
    </div>
  )
}

// A skill result as Markdown to paste into Teams or elsewhere: the question as
// heading, the answer as the model wrote it, and the sources as a numbered list
// with links, so the [n] in the text still resolve for the reader.
function skillMetaLine(data, bankName) {
  const meta = [`**Skill:** ${data.skill_label || data.skill}`]
  if (data.index_name) meta.push(`**Dokumentbank:** ${bankName(data.index_name)}`)
  Object.entries(data.filters || {}).forEach(([k, v]) => {
    meta.push(`**${FILTER_FIELDS.find(f => f.key === k)?.label ?? k}:** ${Array.isArray(v) ? v.join(', ') : v}`)
  })
  meta.push(`**Dato:** ${new Date().toISOString().slice(0, 10)}`)
  return meta.join(' · ')
}

// A whole samtale: the first question as title, then every turn as its own
// section with its own sources — each turn searched anew, so its [n] are its own.
function skillSessionToMarkdown(session, ctx) {
  const turns = (session.turns || []).filter(t => !t._loading && !t._error && t.answer)
  const lines = [`# Samtale: ${String(turns[0]?.question || '').trim()}`, '', skillMetaLine(session, ctx.bankName), '']
  turns.forEach(t => lines.push(skillResultToMarkdown(t, { ...ctx, level: 2, meta: false })))
  return lines.join('\n')
}

function skillResultToMarkdown(data, { bankName, docHref, level = 1, meta = true }) {
  const h = '#'.repeat(level)
  const lines = [`${h} ${String(data.question || '').trim()}`, '']
  if (meta) lines.push(skillMetaLine(data, bankName), '')
  lines.push(String(data.answer || '').trim(), '')
  const sources = data.sources || []
  if (sources.length) {
    lines.push(level > 1 ? `**Kilder**` : '## Kilder', '')
    sources.forEach((src, i) => {
      const n = src.n ?? i + 1
      const name = src.tittel || src.filename || 'ukjent'
      const url = safeHref(src.deep_link) || docHref(src)
      const page = pageLocator(src.filename, src.page_number, { short: true })
      const extra = [page, src.publisert_av].filter(Boolean).join(', ')
      lines.push(`${n}. ${url ? `[${name}](${url})` : name}${extra ? ` (${extra})` : ''}`)
    })
    lines.push('')
  }
  return lines.join('\n')
}

// Shared styles that depend on the palette are getters: each read builds a
// fresh object from the current C. React freezes style objects in dev, so a
// module-level object can't be re-coloured in place, and one built once at
// load kept the light palette in "Mørk" (audit H5).
const ui = {
  get smallBtn() {
    return {
      border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
      borderRadius: 6, height: 24, padding: '0 8px', fontSize: 12, fontWeight: 500,
      cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap',
    }
  },
  get wzLabel() { return { ...metaLabel, marginBottom: 4 } },
  get wzHint() { return { fontSize: 11, color: C.textFaint, marginTop: 3, lineHeight: 1.55 } },
}

// Copy / download a piece of Markdown — the same text either way.
function MdExportButtons({ makeText, filename, what = 'svaret' }) {
  const [copied, setCopied] = useState(false)
  const download = () => downloadText(filename(), makeText())
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(makeText())
      setCopied(true); setTimeout(() => setCopied(false), 1800)
    } catch { download() }
  }
  return <>
    <button onClick={copy} style={ui.smallBtn} title={`Kopier ${what} som Markdown — lim inn i Teams`}>
      {copied ? 'Kopiert ✓' : 'Kopier'}
    </button>
    <button onClick={download} style={{ ...ui.smallBtn, display: 'inline-flex', alignItems: 'center', gap: 5 }}
      title={`Last ned ${what} som Markdown-fil`}><DownloadIcon size={14} />.md</button>
  </>
}

const mdSlug = (s) => String(s || 'svar').toLowerCase()
  .replace(/[^a-z0-9æøå]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'svar'

function AppliedFilterTags({ filters }) {
  if (!Object.keys(filters || {}).length) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12 }}>
      {Object.entries(filters).map(([k, v]) => (
        <Tag key={k} tone="neutral">{FILTER_FIELDS.find(f => f.key === k)?.label ?? k}: {Array.isArray(v) ? v.join(', ') : v}</Tag>
      ))}
    </div>
  )
}

// ── HTML-artifacts ────────────────────────────────────────────────────────────
// When a skill answers with a whole HTML page, it is shown running instead of
// as text. The page is model-written from document content, so it runs in a
// sandboxed iframe with no access to this app (no same-origin) and a CSP that
// keeps it from loading or calling anything on the network.

// Finds the page in an answer: a ```html block, or a bare document (models
// sometimes drop the fence and leave just an «html» line above it).
function splitArtifact(text) {
  const s = String(text || '')
  let m = s.match(/```html?[ \t]*\r?\n([\s\S]*?)(?:\n```|$)/i)
  if (m && /<(!doctype|html|body|main|div|section|table|style|svg)\b/i.test(m[1])) {
    return { before: s.slice(0, m.index).trim(), html: m[1].trim(), after: s.slice(m.index + m[0].length).trim() }
  }
  m = s.match(/(?:^|\n)[ \t]*(?:html[ \t]*\r?\n)?[ \t]*((?:<!doctype html|<html[\s>])[\s\S]*?(?:<\/html>|$))/i)
  if (m) {
    return { before: s.slice(0, m.index).trim(), html: m[1].trim(), after: s.slice(m.index + m[0].length).replace(/^[\s`]+/, '').trim() }
  }
  return null
}

const ARTIFACT_CSP = '<meta http-equiv="Content-Security-Policy" content="'
  + "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; "
  + 'img-src data: blob:; font-src data:; media-src data: blob:">'
// Tells this page how tall the artifact is, so the frame fits it without its own scrollbar.
const ARTIFACT_RESIZE = '<script>(function(){function s(){parent.postMessage({artifactHeight:'
  + 'Math.ceil(document.documentElement.scrollHeight)},"*")}addEventListener("load",s);'
  + 'if(window.ResizeObserver)new ResizeObserver(s).observe(document.documentElement);s()})()</scr' + 'ipt>'

function artifactSrcDoc(html) {
  let doc = html
  if (/<head[^>]*>/i.test(doc)) doc = doc.replace(/<head[^>]*>/i, m => m + ARTIFACT_CSP)
  else if (/<html[^>]*>/i.test(doc)) doc = doc.replace(/<html[^>]*>/i, m => `${m}<head>${ARTIFACT_CSP}</head>`)
  else doc = `<!doctype html><html><head><meta charset="utf-8">${ARTIFACT_CSP}</head><body>${doc}</body></html>`
  const at = doc.toLowerCase().lastIndexOf('</body>')
  return at >= 0 ? doc.slice(0, at) + ARTIFACT_RESIZE + doc.slice(at) : doc + ARTIFACT_RESIZE
}

// A page the model writes cites its passages as [n], the same way the Markdown
// answers do. On screen the app lists the sources under the answer, but the page
// leaves on its own the moment it is downloaded or copied, and then nothing in
// it says what [3] was. So the list is built into the page, and the markers in
// the text link into it — the same thing skillResultToMarkdown does for .md.

// One number, or several: [3], [1, 2], [1-3]. Separators are kept as written.
const CITATION = /\[\d+(?:\s*[,\u2013-]\s*\d+)*\]/

const SOURCES_CSS = `
.kilder{margin:2.5rem 0 0;padding:1rem 0 0;border-top:1px solid #d4d4d8;
  font:13px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#3f3f46;text-align:left}
.kilder summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:.4rem;
  font-size:12px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:#71717a;
  padding:2px 0;user-select:none}
.kilder summary::-webkit-details-marker{display:none}
.kilder summary::before{content:"\\25B8";font-size:11px}
.kilder details[open]>summary::before{content:"\\25BE"}
.kilder summary:hover{color:#3f3f46}
.kilder ol{margin:.6rem 0 0;padding-left:1.7rem}
.kilder li{margin:0 0 .35rem;padding:2px 4px;border-radius:4px}
.kilder li:target,.kilder li.kilde-truffet{background:#eff6ff}
.kilder a{color:#2563eb}
.kilder .kilde-meta{color:#71717a}
`

// A [n] points into the list while the list is collapsed, so the page carries
// what it takes to open it. The click is handled directly rather than left to
// the #kilde-n jump: inside the sandboxed preview the frame is an about:srcdoc
// document, where a fragment link does not navigate at all — the hash never
// changes, so neither :target nor hashchange ever fires. Clicking works in the
// downloaded file too, and the hash path stays for anyone arriving on a link.
const SOURCES_REVEAL = `(function(){`
  + `function show(el){var d=el.closest('details');if(d&&!d.open)d.open=true;`
  + `var p=document.querySelector('.kilder li.kilde-truffet');`
  + `if(p)p.classList.remove('kilde-truffet');el.classList.add('kilde-truffet');`
  + `el.scrollIntoView({block:'center'})}`
  + `function byHash(){var el=location.hash&&document.getElementById(location.hash.slice(1));`
  + `if(el)show(el)}`
  + `addEventListener('hashchange',byHash);addEventListener('load',byHash);`
  + `addEventListener('click',function(e){`
  + `var a=e.target&&e.target.closest&&e.target.closest('a[href^="#kilde-"]');if(!a)return;`
  + `var el=document.getElementById(a.getAttribute('href').slice(1));if(!el)return;`
  + `e.preventDefault();show(el)})})()`

// Every [n] in the page's own text becomes a link down to the list. Anything
// inside a tag, a script, a style or an existing link is left alone — which is
// why the page is walked as a DOM and not as a string.
function linkCitations(doc, known) {
  const texts = []
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!CITATION.test(n.nodeValue || '')) continue
    if (n.parentElement?.closest('a, script, style, textarea')) continue
    texts.push(n)
  }
  for (const node of texts) {
    const frag = doc.createDocumentFragment()
    for (const part of node.nodeValue.split(/(\[\d+(?:\s*[,\u2013-]\s*\d+)*\])/)) {
      if (!part) continue
      if (part[0] !== '[' || !CITATION.test(part)) { frag.append(part); continue }
      const tokens = part.slice(1, -1).split(/(\s*[,\u2013-]\s*)/)
      const hit = (tok) => tok.trim() !== '' && known.has(Number(tok))
      // A number no source answers to is left exactly as the page wrote it.
      if (!tokens.some(hit)) { frag.append(part); continue }
      // Only the number becomes a link. The brackets and whatever the page
      // wrapped them in stay put, so its own citation styling survives.
      frag.append('[')
      for (const tok of tokens) {
        if (!tok) continue
        if (!hit(tok)) { frag.append(tok); continue }
        const a = doc.createElement('a')
        a.href = `#kilde-${Number(tok)}`
        a.textContent = tok
        frag.append(a)
      }
      frag.append(']')
    }
    node.replaceWith(frag)
  }
}

function sourcesSection(doc, sources, docHref) {
  const section = doc.createElement('section')
  section.className = 'kilder'
  const style = doc.createElement('style')
  style.textContent = SOURCES_CSS
  const details = doc.createElement('details')
  const summary = doc.createElement('summary')
  summary.textContent = `Kilder (${sources.length})`
  const list = doc.createElement('ol')
  sources.forEach((src, i) => {
    const n = src.n ?? i + 1
    const li = doc.createElement('li')
    li.id = `kilde-${n}`
    li.value = n
    const name = src.tittel || src.filename || 'ukjent'
    const url = safeHref(src.deep_link) || docHref(src)
    if (url) {
      const a = doc.createElement('a')
      a.href = url
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.textContent = name
      li.append(a)
    } else li.append(name)
    const extra = [pageLocator(src.filename, src.page_number, { short: true }), src.publisert_av]
      .filter(Boolean).join(', ')
    if (extra) {
      const span = doc.createElement('span')
      span.className = 'kilde-meta'
      span.textContent = ` (${extra})`
      li.append(span)
    }
    list.append(li)
  })
  const reveal = doc.createElement('script')
  reveal.textContent = SOURCES_REVEAL
  details.append(summary, list)
  section.append(style, details, reveal)
  return section
}

// Parsing with DOMParser is inert — no script runs, nothing is fetched — and it
// hands back a document that is valid whatever the model wrote, fragment or
// whole page. If it fails, the page is used exactly as it came.
function withSources(html, sources, docHref) {
  if (!sources?.length) return html
  let doc
  try { doc = new DOMParser().parseFromString(html, 'text/html') } catch { doc = null }
  if (!doc?.body) return html
  if (doc.querySelector('section.kilder')) return html

  linkCitations(doc, new Set(sources.map((src, i) => src.n ?? i + 1)))
  doc.body.append(sourcesSection(doc, sources, docHref))

  // The titles are Norwegian, and a downloaded file is read off disk with no
  // Content-Type to say what it is.
  if (!doc.querySelector('meta[charset], meta[http-equiv="Content-Type" i]')) {
    const meta = doc.createElement('meta')
    meta.setAttribute('charset', 'utf-8')
    doc.head.prepend(meta)
  }
  return `<!doctype html>\n${doc.documentElement.outerHTML}\n`
}

function HtmlArtifact({ html, sources }) {
  const [tab, setTab] = useState('view')
  const [height, setHeight] = useState(420)
  const [copied, setCopied] = useState(false)
  const frameRef = useRef(null)
  const docHref = useDocHref()
  // Forhåndsvisning, Kode, Kopier and the download all show the one page,
  // sources and all, so what you read is what you get.
  const page = useMemo(() => withSources(html, sources, docHref), [html, sources, docHref])
  const title = (page.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '').trim() || 'HTML-side'
  const srcDoc = useMemo(() => artifactSrcDoc(page), [page])

  useEffect(() => {
    const onMsg = (e) => {
      if (e.source !== frameRef.current?.contentWindow) return
      const h = e.data?.artifactHeight
      if (typeof h === 'number' && h > 0) setHeight(Math.min(Math.max(h, 160), 6000))
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])

  const blobUrl = () => URL.createObjectURL(new Blob([page], { type: 'text/html;charset=utf-8' }))
  const download = () => {
    const url = blobUrl()
    const a = document.createElement('a')
    a.href = url; a.download = `${mdSlug(title) || 'side'}.html`
    document.body.appendChild(a); a.click(); a.remove()
    URL.revokeObjectURL(url)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(page)
      setCopied(true); setTimeout(() => setCopied(false), 1800)
    } catch { download() }
  }
  const tabBtn = (key, label) => (
    <button onClick={() => setTab(key)} aria-pressed={tab === key} style={{
      ...ui.smallBtn, background: tab === key ? C.accentBg : C.bg, color: tab === key ? C.accent : C.textMute,
      borderColor: tab === key ? C.accent : C.border, fontWeight: tab === key ? 600 : 500,
    }}>{label}</button>
  )

  return (
    <div style={{ border: `1px solid ${C.border}`, borderRadius: 10, overflow: 'hidden', margin: '4px 0 14px', background: C.surface }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', padding: '8px 10px', borderBottom: `1px solid ${C.border}`, background: C.bg }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: C.text, marginRight: 'auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
        {tabBtn('view', 'Forhåndsvisning')}
        {tabBtn('code', 'Kode')}
        <button onClick={copy} style={ui.smallBtn} title="Kopier HTML-koden">{copied ? 'Kopiert ✓' : 'Kopier kode'}</button>
        <button onClick={download} style={{ ...ui.smallBtn, display: 'inline-flex', alignItems: 'center', gap: 5 }}
          title="Last ned siden som HTML-fil — åpnes i nettleseren"><DownloadIcon size={14} />.html</button>
      </div>
      {tab === 'view' ? (
        <iframe ref={frameRef} title={title} sandbox="allow-scripts" srcDoc={srcDoc}
          style={{ display: 'block', width: '100%', height, border: 0, background: '#fff' }} />
      ) : (
        <pre style={{
          margin: 0, padding: '12px 14px', maxHeight: 520, overflow: 'auto', fontSize: 12, lineHeight: 1.55,
          background: C.surface, color: C.text, whiteSpace: 'pre', tabSize: 2,
        }}>{page}</pre>
      )}
    </div>
  )
}

// A skill's answer: Markdown, with an HTML page in it shown as a running artifact.
function SkillAnswer({ text, sources, onCite }) {
  const art = useMemo(() => splitArtifact(text), [text])
  if (!art) return <MarkdownText text={text} onCite={onCite} />
  return <>
    {art.before && <MarkdownText text={art.before} onCite={onCite} />}
    <HtmlArtifact html={art.html} sources={sources} />
    {art.after && <MarkdownText text={art.after} onCite={onCite} />}
  </>
}

// One question and its answer. In a samtale the sources fold away so the
// thread stays readable; a [n] in the answer opens them.
function SkillTurn({ data, inThread = false }) {
  const [sourcesOpen, setSourcesOpen] = useState(!inThread)
  const sources = data.sources || []
  const isLoading = data._loading
  const anchor = (n) => `skill-${data._id}-src-${n}`
  const cite = (n) => {
    setSourcesOpen(true)
    requestAnimationFrame(() => {
      const el = document.getElementById(anchor(n))
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      el.animate?.([{ background: C.accentBg }, { background: 'transparent' }], { duration: 1600 })
    })
  }
  const rewritten = inThread && data.search_query && data.search_query.trim() !== String(data.question || '').trim()
  return <>
    <div style={{ fontSize: inThread ? 16 : 17, fontWeight: 600, color: C.text, marginBottom: rewritten ? 4 : 10, lineHeight: 1.4 }}>{data.question}</div>
    {rewritten && (
      <div style={{ fontSize: 12, color: C.textFaint, marginBottom: 10 }} title="Oppfølgingsspørsmålet er skrevet om ut fra samtalen før søket">
        Søkte etter: «{data.search_query}»
      </div>
    )}
    {isLoading ? (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 0', color: C.textMute, fontSize: 14 }}>
        <LoadingDots /> Søker i dokumentbanken og skriver svar…
      </div>
    ) : data._error ? (
      <div style={{ fontSize: 14, color: C.danger }}>{data._error === true ? 'Søket feilet.' : data._error}</div>
    ) : (
      <div style={{ marginBottom: sources.length ? '1rem' : 0 }}>
        <SkillAnswer text={data.answer} sources={sources} onCite={cite} />
      </div>
    )}
    {!isLoading && sources.length > 0 && <>
      {inThread
        ? <SectionToggle open={sourcesOpen} onToggle={() => setSourcesOpen(p => !p)} label={`Kilder (${sources.length})`} />
        : <div style={{ ...metaLabel, marginBottom: 8 }}>Kilder ({sources.length})</div>}
      {sourcesOpen && sources.map((src, i) => <SourceItem key={i} src={src} id={anchor(src.n ?? i + 1)} />)}
    </>}
  </>
}

function SkillResultCard({ data, onDismiss }) {
  const bankName = useBankName()
  const docHref = useDocHref()
  const isLoading = data._loading
  const canExport = !isLoading && !data._error && data.answer
  return (
    <div style={{ ...card, padding: '1.25rem 1.5rem', marginBottom: '0.875rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <span style={{ ...metaLabel }}>Skill</span>
        <Tag tone="accent">{data.skill_label || data.skill}</Tag>
        {data.index_name && <Tag tone="neutral">{bankName(data.index_name)}</Tag>}
        {isLoading && <span style={{ fontSize: 12, color: C.accent, fontWeight: 500 }}>søker…</span>}
        {!isLoading && (
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
            {canExport && <MdExportButtons
              makeText={() => skillResultToMarkdown(data, { bankName, docHref })}
              filename={() => `${data.skill || 'skill'}-${mdSlug(data.question)}.md`} />}
            <DismissResult onDismiss={onDismiss} />
          </div>
        )}
      </div>
      <AppliedFilterTags filters={data.filters} />
      <SkillTurn data={data} />
    </div>
  )
}

// A samtale with a skill: every turn, newest first, so the latest answer is at
// the top under the question field. «Ny samtale» starts over; this one stays
// in the logg. (The Markdown export keeps the order it was asked in.)
function SkillSessionCard({ data, onDismiss, onNewSession, active }) {
  const bankName = useBankName()
  const docHref = useDocHref()
  const turns = data.turns || []
  const busy = turns.some(t => t._loading)
  const canExport = !busy && turns.some(t => !t._error && t.answer)
  return (
    <div style={{ ...card, padding: '1.25rem 1.5rem', marginBottom: '0.875rem', borderColor: active ? C.accentSoft : undefined }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <span style={{ ...metaLabel }}>Samtale</span>
        <Tag tone="accent">{data.skill_label || data.skill}</Tag>
        {data.index_name && <Tag tone="neutral">{bankName(data.index_name)}</Tag>}
        <span style={{ fontSize: 12, color: C.textMute }}>
          {turns.length} spørsmål{active ? ' · pågår' : ' · avsluttet'}
        </span>
        {!busy && (
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
            {canExport && <MdExportButtons what="samtalen"
              makeText={() => skillSessionToMarkdown(data, { bankName, docHref })}
              filename={() => `${data.skill || 'skill'}-samtale-${mdSlug(turns[0]?.question)}.md`} />}
            {onNewSession && <button onClick={onNewSession} title="Avslutt denne samtalen og start en ny — denne ligger fortsatt i samtaleloggen"
              style={{ ...ui.smallBtn, display: 'inline-flex', alignItems: 'center', gap: 5 }}><PlusIcon size={14} />Ny samtale</button>}
            <DismissResult onDismiss={onDismiss} />
          </div>
        )}
      </div>
      <AppliedFilterTags filters={data.filters} />
      {turns.map((t, i) => ({ t, no: i + 1 })).reverse().map(({ t, no }, i) => (
        <div key={t._id ?? no} style={{
          borderTop: i ? `1px solid ${C.border}` : 'none', paddingTop: i ? 16 : 0, marginTop: i ? 16 : 0,
        }}>
          <div style={{ fontSize: 11, color: C.textFaint, marginBottom: 4, fontWeight: 600 }}>Spørsmål {no}</div>
          <SkillTurn data={t} inThread />
        </div>
      ))}
    </div>
  )
}

function AggregateItem({ item, queryType }) {
  const isPersona = queryType === 'personas'
  return (
    <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 14, marginTop: 14 }}>
      <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6, color: C.text }}>{item.label}</div>
      <div style={{ fontSize: 14, color: C.textMute, lineHeight: 1.65, marginBottom: 8 }}>{item.description}</div>
      {isPersona && item.challenges?.length > 0 && (
        <div style={{ marginBottom: 8 }}>
          <div style={{ ...metaLabel, marginBottom: 6 }}>Utfordringer</div>
          {item.challenges.map((c, i) => (
            <div key={i} style={{ fontSize: 13, color: C.textMute, paddingLeft: 12, borderLeft: `2px solid ${C.accentSoft}`, marginBottom: 4 }}>{c}</div>
          ))}
        </div>
      )}
      {isPersona && item.needs?.length > 0 && (
        <div style={{ marginBottom: 8 }}>
          <div style={{ ...metaLabel, marginBottom: 6 }}>Behov</div>
          {item.needs.map((n, i) => (
            <div key={i} style={{ fontSize: 13, color: C.textMute, paddingLeft: 12, borderLeft: `2px solid ${C.success}`, marginBottom: 4 }}>{n}</div>
          ))}
        </div>
      )}
      <SourceTags sources={item.sources} />
    </div>
  )
}

// The server the results came from, so a document link it sent as a path can be
// opened against it.
const ServerContext = createContext('')

// Display names for the banks, {index_name: label}. The key is what every call
// to the server uses; the label is only what a person reads.
const BankLabelsContext = createContext({})

function useBankName() {
  const labels = useContext(BankLabelsContext)
  return (name) => (name && labels[name]) || name
}

// Where to open a document an analysis cites: its original source when it has
// one, otherwise the copy the analysis read — a path on the server.
// Document URLs come from the document list, which anyone with admin access
// can write: only http(s) is turned into a link, so a «javascript:» or
// «data:» URL is shown as plain text instead of running when clicked.
function safeHref(url) {
  const value = (url || '').trim()
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:' ? value : ''
  } catch { return '' }
}

function useDocHref() {
  const server = useContext(ServerContext).replace(/\/$/, '')
  // Stable, so it can sit in a dependency list without re-running the memo on
  // every render.
  return useCallback((obj) => {
    if (!obj || typeof obj !== 'object') return ''
    const url = (obj.kilde_url || '').trim()
    if (url) return safeHref(url)
    const link = (obj.doc_link || '').trim()
    return safeHref(link.startsWith('/') ? server + link : link)
  }, [server])
}

function SourceTags({ sources }) {
  const docHref = useDocHref()
  if (!sources?.length) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
      {sources.map((s, i) => {
        const isObj = s && typeof s === 'object'
        const tittel = isObj ? (s.tittel || '') : String(s)
        const pages  = isObj ? (s.pages || []) : []
        const url    = docHref(s)
        const label  = tittel + (pages.length ? ` (s. ${pages.join(', ')})` : '')
        const tag    = <Tag tone="neutral">{label}{url ? <ExternalIcon size={12} /> : null}</Tag>
        return url
          ? <a key={i} href={url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>{tag}</a>
          : <span key={i}>{tag}</span>
      })}
    </div>
  )
}

// ── Structured analysis rendering ─────────────────────────────────────────────
// Strategisk risiko and every template built in the veiviseren answer in a shape
// they declare themselves. These components draw whatever the declaration says,
// in the order it says it — so a new template renders without any code here
// learning its field names.

function LabeledList({ label, values, tint }) {
  const vals = (values || []).filter(v => String(v).trim())
  if (!vals.length) return null
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ ...metaLabel, marginBottom: 6 }}>{label}</div>
      {vals.map((v, i) => (
        <div key={i} style={{ fontSize: 13, color: C.textMute, paddingLeft: 12, borderLeft: `2px solid ${tint || C.accentSoft}`, marginBottom: 4, lineHeight: 1.5 }}>{v}</div>
      ))}
    </div>
  )
}

// The margin-stripe colour an author chose for a field. Legacy 'danger' → red.
function tintFor(field) {
  if (!field.tone) return undefined
  return field.tone === 'danger' ? C.danger : field.tone
}

// A .docx is split into sections, not printed pages, so its locator reads
// "Seksjon N"; PDFs keep page numbers. Returns null when there is no locator.
function pageLocator(filename, page, { short = false } = {}) {
  if (page == null || String(page).trim() === '') return null
  if (/\.docx$/i.test(filename || '')) return `Seksjon ${page}`
  return short ? `s. ${page}` : `Side ${page}`
}

function StructuredItem({ item, fields }) {
  return (
    <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 14, marginTop: 14 }}>
      <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6, color: C.text }}>{item.label}</div>
      {item.beskrivelse && <div style={{ fontSize: 14, color: C.textMute, lineHeight: 1.65, marginBottom: 8 }}>{item.beskrivelse}</div>}
      {fields.map(f => (
        <LabeledList key={f.key} label={f.label} values={item[f.key]} tint={tintFor(f)} />
      ))}
      <SourceTags sources={item.sources} />
    </div>
  )
}

// Matching a finding's source back to the document it came from: the synthesis
// and the per-document pass are separate LLM calls, so spacing and casing can't
// be relied on.
// Applied to whatever must not be touched while a job runs. Inert rather than
// hidden: you can still read what's there, it just can't be clicked. The style
// only blocks the mouse, so every container using it also gets the `inert`
// attribute (keyboard and assistive tech), and key controls `disabled`.
function lockedWhile(locked) {
  return locked ? { pointerEvents: 'none', opacity: 0.4, userSelect: 'none' } : null
}

// A server that is still loading its indexes refuses connections outright, so
// the fetch throws rather than returning a status. Both that and a 502/503/504
// mean «not up yet» — worth waiting for, unlike a 404 or a 400.
async function fetchWithRetry(url, options, { attempts = 5, onWait } = {}) {
  let delay = 800
  for (let i = 1; i <= attempts; i++) {
    let res = null
    try {
      res = await apiFetch(url, options)
      if (res.status !== 502 && res.status !== 503 && res.status !== 504) return res
    } catch (e) {
      if (i === attempts) throw e
    }
    if (i === attempts) return res
    onWait?.(i, attempts)
    await new Promise(r => setTimeout(r, delay))
    delay = Math.min(delay * 2, 6000)
  }
  return null
}

function normTitle(s) {
  // Words only, as the server matches them: the model may drop a dash or a quote.
  return (s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ')
}

// Passages from one document backing one finding. When the finding names pages,
// those win; otherwise everything the document contributed is shown, since
// narrowing further would be guesswork.
function chunksForPages(entry, pages) {
  const chunks = entry?.chunks || []
  if (!pages?.length) return chunks
  const want = new Set(pages.map(p => String(p).trim()))
  const hit = chunks.filter(c => want.has(String(c.page).trim()))
  return hit.length ? hit : chunks
}

// One document's contribution to one finding: what was pulled out of it, and
// the passages it was pulled from.
function FindingSource({ source, entry, spec }) {
  const [open, setOpen] = useState(false)
  const docHref = useDocHref()
  const isObj = source && typeof source === 'object'
  const tittel = isObj ? (source.tittel || '') : String(source)
  const pages = isObj ? (source.pages || []) : []

  if (!entry) {
    // The synthesis named a source the per-document pass didn't produce — say
    // so rather than drop the reference.
    return (
      <div style={{ fontSize: 12.5, color: C.textFaint, marginTop: 10, fontStyle: 'italic' }}>
        {tittel}{pages.length ? ` (s. ${pages.join(', ')})` : ''} — ingen utdrag tilgjengelig
      </div>
    )
  }

  const s = entry.structured || {}
  // A structured document comes back as an object, everything else as a plain
  // list of findings — both answer «what did this document contribute». Under a
  // finding there is room for one list, so it is the first field the template
  // declared: what the document was read for.
  const lead = spec?.docFields?.[0]
  const extracted = (lead && s[lead.key]?.length) ? s[lead.key] : (entry.findings || [])
  const leadNotes = (spec?.docNotes || []).filter(f => f.lead && s[f.key])
  const chunks = chunksForPages(entry, pages)
  const parts = [entry.tittel || entry.filename]
  if (entry.publisert_av) parts.push(entry.publisert_av)
  if (entry.publisert_arstall) parts.push(String(entry.publisert_arstall))
  const heading = parts.filter(Boolean).join(' · ')
  const url = docHref(entry)

  return (
    <div style={{ marginTop: 12, paddingLeft: 12, borderLeft: `3px solid ${C.accentSoft}` }}>
      <div style={{ fontWeight: 600, fontSize: 13, color: C.text, marginBottom: 4 }}>
        {url
          ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: C.accent, textDecoration: 'none' }}>{heading} ↗</a>
          : heading}
      </div>
      <LeadNotes notes={leadNotes} values={s} fontSize={12.5} gap={6} />
      <LabeledList label="Trukket ut fra dokumentet" values={extracted} />
      {chunks.length > 0 && (
        <div style={{ marginTop: 6 }}>
          <SectionToggle open={open} onToggle={() => setOpen(p => !p)} label={`Sitater (${chunks.length})`} />
          {open && chunks.map((c, i) => (
            <div key={i} style={{ fontSize: 12, color: C.textMute, marginTop: 6, paddingLeft: 12, borderLeft: `2px solid ${C.border}`, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
              {pageLocator(entry.filename, c.page) && <><Locator>{pageLocator(entry.filename, c.page)}</Locator>{' '}</>}«{c.excerpt}»
              {safeHref(c.deep_link) && <> <a href={safeHref(c.deep_link)} target="_blank" rel="noopener noreferrer" style={{ color: C.accent, whiteSpace: 'nowrap' }}>til sitatet</a></>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// The evidence half of a result: every finding followed by the documents behind
// it. Shared by all analysis types — only the shape of what each document
// contributed differs, and FindingSource absorbs that.
function FindingsBreakdown({ items, perDoc, spec }) {
  const [open, setOpen] = useState(false)
  const [leftoversOpen, setLeftoversOpen] = useState(false)
  const docHref = useDocHref()
  const byTitle = new Map()
  for (const e of perDoc) {
    const k = normTitle(e.tittel || e.filename)
    if (k && !byTitle.has(k)) byTitle.set(k, e)
  }
  const cited = new Set()
  for (const item of items) {
    for (const s of item.sources || []) {
      const k = normTitle(typeof s === 'object' ? s.tittel : s)
      if (byTitle.has(k)) cited.add(k)
    }
  }
  const leftovers = perDoc.filter(e => !cited.has(normTitle(e.tittel || e.filename)))
  const heading = { fontSize: 14, fontWeight: 500, color: C.text, margin: '4px 0 2px' }

  return (
    <>
      {/* A hard break: everything below is evidence for what's above. */}
      <div style={{ marginTop: 22, paddingTop: 18, borderTop: `3px solid ${C.borderHi}` }}>
        <div
          onClick={() => setOpen(o => !o)}
          style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none', width: 'fit-content' }}
        >
          <Chevron open={open} />
          <div style={heading}>Analyse per funn ({items.length})</div>
        </div>
        <div style={{ fontSize: 12.5, color: C.textMute, marginTop: 2, marginBottom: 2, paddingLeft: 19 }}>
          Hva som er trukket ut av hvert dokument bak det enkelte funnet.
        </div>
        {open && (items.length === 0
          ? <div style={{ fontSize: 14, color: C.textFaint, padding: '0.5rem 0' }}>Ingen funn å bryte ned.</div>
          : items.map((item, i) => <FindingDetail key={i} item={item} byTitle={byTitle} spec={spec} />))}
      </div>
      {leftovers.length > 0 && (
        <div style={{ marginTop: 22, paddingTop: 18, borderTop: `1px solid ${C.border}` }}>
          <div
            onClick={() => setLeftoversOpen(o => !o)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none', width: 'fit-content' }}
          >
            <Chevron open={leftoversOpen} />
            <div style={heading}>Dokumenter uten sitater i funnene over ({leftovers.length})</div>
          </div>
          <div style={{ fontSize: 12.5, color: C.textMute, marginTop: 2, marginBottom: 2, paddingLeft: 19 }}>
            Lest og analysert, men ingen av funnene over viser til dem som kilde.
          </div>
          {leftoversOpen && (
            <div style={{ marginTop: 8 }}>
              {leftovers.map((entry, i) => {
                const parts = [entry.tittel || entry.filename]
                if (entry.publisert_av) parts.push(entry.publisert_av)
                if (entry.publisert_arstall) parts.push(String(entry.publisert_arstall))
                const label = parts.filter(Boolean).join(' · ')
                const url = docHref(entry)
                return (
                  <div key={i} style={{
                    fontSize: 13, color: C.textMute, lineHeight: 1.6,
                    paddingLeft: 12, borderLeft: `2px solid ${C.border}`, marginBottom: 4,
                  }}>
                    {url
                      ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: C.accent, textDecoration: 'none' }}>{label} ↗</a>
                      : label}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </>
  )
}

// One finding with the documents behind it. Grouping by finding rather than by
// document puts a claim next to its evidence, instead of leaving the reader to
// reassemble it from every document section in turn.
function FindingDetail({ item, byTitle, spec }) {
  const sources = item.sources || []
  return (
    <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 14, marginTop: 14 }}>
      <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6, color: C.text }}>{item.label}</div>
      {(item.beskrivelse || item.description) && (
        <div style={{ fontSize: 14, color: C.textMute, lineHeight: 1.65, marginBottom: 4 }}>
          {item.beskrivelse || item.description}
        </div>
      )}
      {sources.length === 0
        ? <div style={{ fontSize: 12.5, color: C.textFaint, fontStyle: 'italic', marginTop: 8 }}>Ingen kilder er registrert for dette funnet.</div>
        : sources.map((s, i) => (
            <FindingSource key={i} source={s} spec={spec}
              entry={byTitle.get(normTitle(typeof s === 'object' ? s.tittel : s))} />
          ))}
    </div>
  )
}

// The assessments a template places before a document's lists. One reads as a
// line of its own; with several, each needs its label to be told apart.
function LeadNotes({ notes, values, fontSize, gap }) {
  if (!notes.length) return null
  const labelled = notes.length > 1
  return notes.map(f => (
    <div key={f.key} style={{ fontSize, color: C.textMute, marginBottom: gap, fontStyle: 'italic' }}>
      {labelled && <span style={{ fontWeight: 600, fontStyle: 'normal' }}>{f.label}: </span>}
      {values[f.key]}
    </div>
  ))
}

// One document's answer, field by field. Read-only: this is what the model
// returned, and the table only decides how it is laid out.
function DocAnswerTable({ rows }) {
  if (!rows.length) return null
  return (
    <div style={{
      display: 'grid', gridTemplateColumns: 'minmax(110px, 0.7fr) minmax(0, 3fr)',
      border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden', marginBottom: 8,
    }}>
      {rows.map((r, i) => (
        <div key={r.key} style={{ display: 'contents' }}>
          <div style={{
            padding: '7px 10px', background: C.bg, fontSize: 12, fontWeight: 600, color: C.text,
            borderTop: i === 0 ? 'none' : `1px solid ${C.border}`,
          }}>{r.label}</div>
          <div style={{
            padding: '7px 10px', borderTop: i === 0 ? 'none' : `1px solid ${C.border}`,
            borderLeft: `3px solid ${r.tint || 'transparent'}`,
          }}>
            {r.values.map((v, j) => (
              <div key={j} style={{
                fontSize: 13, color: C.textMute, lineHeight: 1.5,
                marginBottom: j === r.values.length - 1 ? 0 : 4,
              }}>{v}</div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// One document's full answer, in the shape its template asked for.
function StructuredDocAnalysis({ entry, spec }) {
  const [showChunks, setShowChunks] = useState(false)
  const docHref = useDocHref()
  const s = entry.structured || {}
  const parts = [entry.tittel || entry.filename]
  if (entry.publisert_av) parts.push(entry.publisert_av)
  if (entry.publisert_arstall) parts.push(String(entry.publisert_arstall))
  const heading = parts.filter(Boolean).join(' · ')
  const url = docHref(entry)
  const chunks = entry.chunks || []
  const notes = spec?.docNotes || []

  // One row per thing the template asked for, in the order it declared them:
  // the assessments shown before the lists, then the lists, then the rest.
  const rows = []
  const addNote = (f) => {
    if (s[f.key]) rows.push({ key: f.key, label: f.label, values: [String(s[f.key])] })
  }
  notes.filter(f => f.lead).forEach(addNote)
  for (const f of (spec?.docFields || [])) {
    const values = (s[f.key] || []).filter(v => String(v).trim())
    if (values.length) rows.push({ key: f.key, label: f.label, values, tint: tintFor(f) })
  }
  notes.filter(f => !f.lead).forEach(addNote)

  return (
    <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 14, marginTop: 14 }}>
      <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8, color: C.text }}>
        {url
          ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: C.accent, textDecoration: 'none' }}>{heading} ↗</a>
          : heading}
      </div>
      <DocAnswerTable rows={rows} />
      {/* Nothing declared, or nothing matched it — show what came back anyway. */}
      {rows.length === 0 && <LabeledList label="Funn" values={entry.findings} />}
      {chunks.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <SectionToggle open={showChunks} onToggle={() => setShowChunks(p => !p)} label={`Kildehenvisninger (${chunks.length})`} />
          {showChunks && chunks.map((c, i) => (
            <div key={i} style={{ fontSize: 12, color: C.textMute, marginTop: 6, paddingLeft: 12, borderLeft: `2px solid ${C.border}`, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
              {pageLocator(entry.filename, c.page) && <><Locator>{pageLocator(entry.filename, c.page)}</Locator>{' '}</>}{c.excerpt}
              {safeHref(c.deep_link) && <> <a href={safeHref(c.deep_link)} target="_blank" rel="noopener noreferrer" style={{ color: C.accent, whiteSpace: 'nowrap' }}>til sitatet</a></>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// The two «system» prompts carry the analytical instruction and are the point
// of this editor. The two others are templates that inject the document text
// and the collected findings — placeholders like {context} and {all_findings}
// are what make the analysis see anything at all, so a typo there silently
// produces an empty analysis. They are shown for transparency, not editing.
const PROMPT_FIELDS = [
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

// A textarea that grows with its content, so a long instruction isn't read
// through a four-line slot.
function AutoTextarea({ value, onChange, readOnly, ...rest }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])
  return <textarea ref={ref} value={value} onChange={onChange} readOnly={readOnly} {...rest} />
}

// Body only — the toggle lives in the toolbar next to Filtre and Analysedybde,
// so editing the instructions is its own choice rather than something buried
// under a settings drawer.
// Read-only view of what the selected analysetype is instructed to do.
// Editing lives in «Administrer analysemaler» — one editing surface for one set
// of fields, so a saved change can't leave a second view showing stale text.
function PromptsViewer({ queryType, defs }) {
  const cfg = defs?.[queryType]
  if (!cfg) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {PROMPT_FIELDS.map(({ key, label, hint, editable }) => (
        <div key={key}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
            <span style={{ ...metaLabel }}>{label}</span>
            {!editable && <Tag tone="neutral">FAST</Tag>}
          </div>
          {hint && <div style={{ fontSize: 11, color: C.textFaint, marginBottom: 5 }}>{hint}</div>}
          <AutoTextarea
            value={cfg[key] || ''}
            readOnly
            spellCheck={false}
            style={{
              // Height is managed, so a manual resize would only clip text.
              width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
              padding: '8px 12px', borderRadius: 8, fontSize: 12,
              border: `1px solid ${C.border}`, fontFamily: 'monospace',
              lineHeight: 1.5, outline: 'none',
              background: C.bg, color: C.textMute, cursor: 'default',
            }}
          />
        </div>
      ))}
      <div style={{ fontSize: 11, color: C.textFaint, lineHeight: 1.6 }}>
        Instruksjonene endres i «Administrer analysemaler» — åpne panelet fra
        ⚙ Innstillinger. Malene merket FAST kan ikke endres noe sted;
        plassholderne i dem ({'{context}'}, {'{all_findings}'}) er det som gir
        analysen noe å lese.
      </div>
    </div>
  )
}

function ProgressBar({ index, total, tittel, nodeMessage }) {
  const pct = total > 0 ? Math.round((index / total) * 100) : 0
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 13, color: C.textMute, marginBottom: 8 }}>{nodeMessage || 'Kjører…'}</div>
      <div style={{ height: 6, background: C.border, borderRadius: 99, overflow: 'hidden', marginBottom: 8 }}>
        <div style={{
          height: '100%', background: C.accent, borderRadius: 99,
          transform: `scaleX(${pct / 100})`, transformOrigin: 'left',
          transition: 'transform .3s ease-out',
        }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: C.textFaint }}>
        <span style={{ maxWidth: 560, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tittel || ''}</span>
        <span style={{ fontWeight: 500 }}>{pct}% · {index}/{total}</span>
      </div>
    </div>
  )
}

// Waits between retries of a failed aggregate poll; one entry per retry.
const POLL_RETRY_DELAYS = [800, 1600, 3200]
// A poll failure with a message meant for the user as is.
class PollFailed extends Error {}

// The report is generated from the finished job, which the server keeps in
// memory for an hour (JOB_TTL_SECONDS) and forgets on restart. Fetching it
// here rather than navigating lets an expired job be explained instead of
// leaving the user on a raw JSON error page.
// The server names the file after the question (query_server.py
// aggregate_report); the same name is built here when the browser can't read
// Content-Disposition (it must be in the server's CORS expose headers).
function reportFilename(question, fmt) {
  const slug = [...(question || 'rapport').slice(0, 40)].map(c => /[\p{L}\p{N}]/u.test(c) ? c : '_').join('')
  return `${slug || 'rapport'}.${fmt}`
}

function ReportDownloads({ jobId, question }) {
  const server = useContext(ServerContext).replace(/\/$/, '')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const download = async (e, href, fmt) => {
    e.preventDefault()
    if (busy) return
    setBusy(fmt); setError('')
    try {
      const res = await apiFetch(href)
      if (res.status === 404) {
        throw new Error('Rapporten er ikke lenger tilgjengelig: serveren tar vare på en analyse i én time, '
          + 'og glemmer den ved omstart. Kjør analysen på nytt for å laste ned rapporten.')
      }
      if (!res.ok) throw new Error(`Kunne ikke lage rapporten (feil ${res.status}). Prøv igjen om litt.`)
      const blob = await res.blob()
      const cd = res.headers.get('Content-Disposition') || ''
      const m = /filename\*=UTF-8''([^;]+)/i.exec(cd) || /filename="?([^";]+)"?/i.exec(cd)
      const name = m ? decodeURIComponent(m[1]) : reportFilename(question, fmt)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }
  return (
    <div style={{ marginTop: 18, paddingTop: 14, borderTop: `1px solid ${C.border}` }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {[
          { fmt: 'docx', query: '', label: 'Last ned rapport (.docx)' },
          { fmt: 'pdf', query: '?format=pdf', label: 'Last ned PDF' },
        ].map(({ fmt, query, label }) => {
          const href = `${server}/aggregate/report/${encodeURIComponent(jobId)}${query}`
          return (
            <a key={fmt}
              href={href}
              download
              aria-busy={busy === fmt || undefined}
              onClick={e => download(e, href, fmt)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                fontSize: 13, color: C.accent, textDecoration: 'none',
                padding: '7px 14px', border: `1px solid ${C.accentSoft}`, borderRadius: 8,
                background: C.accentBg, fontWeight: 500,
                opacity: busy && busy !== fmt ? 0.5 : 1,
              }}>
              {label}{busy === fmt && <LoadingDots />}
            </a>
          )
        })}
      </div>
      {error && <div role="alert" style={{ fontSize: 13, color: C.danger, marginTop: 8 }}>{error}</div>}
    </div>
  )
}

function AggregateResultCard({ data, onDismiss }) {
  const bankName = useBankName()
  const qt = QUERY_TYPES.find(q => q.key === data.query_type)
    || { key: data.query_type, label: data.query_type || 'Analyse' }
  const items = data[outputKeyFor(data.query_type)] || []
  const isLoading = data._loading
  // Structured templates answer in a shape they declare; everything else in the
  // flat finding list. The spec is what tells the two apart.
  const spec = specFor(data.query_type)
  const perDoc = data.per_doc_findings || []
  const sectionHeading = { fontSize: 14, fontWeight: 500, color: C.text, margin: '4px 0 2px' }
  return (
    <div style={{ ...card, padding: '1.25rem 1.5rem', marginBottom: '0.875rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <span style={{ ...metaLabel }}>Aggregert analyse</span>
        {data.index_name && <Tag tone="accent">{bankName(data.index_name)}</Tag>}
        <Tag tone="neutral">{qt.label}</Tag>
        {isLoading && <span style={{ fontSize: 12, color: C.accent, fontWeight: 500 }}>kjører…</span>}
        {!isLoading && <DismissResult onDismiss={onDismiss} />}
      </div>
      <div style={{ fontSize: 17, fontWeight: 600, color: C.text, marginBottom: 12, lineHeight: 1.4 }}>{data.question}</div>
      {isLoading && (
        <ProgressBar index={data._docIndex ?? 0} total={data._docTotal ?? 0}
          tittel={data._docTittel} nodeMessage={data._nodeMessage} />
      )}
      {!isLoading && data._error && (
        <div role="alert" style={{ fontSize: 14, color: C.danger }}>
          {data._error === true ? 'Analysen feilet.' : data._error}
        </div>
      )}
      {!isLoading && !data._error && (
        <div style={{ display: 'flex', gap: 32, marginBottom: 20, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <Figure value={data.documents_visited} label="dokumenter besøkt" accent />
          <Figure value={data.documents_with_findings} label="med funn" />
          {data.aggregated === false
            ? <div style={{ fontSize: 12, color: C.textMute, paddingBottom: 2 }}>analyse per dokument</div>
            : <Figure value={items.length} label={spec ? spec.itemsLabel : qt.label.toLowerCase()} />}
        </div>
      )}

      {!isLoading && !data._error && spec && (() => {
        const leadTop = spec.topFields.filter(f => f.lead)
        const tailTop = spec.topFields.filter(f => !f.lead)
        const hasTop  = spec.topFields.some(f => (data[f.key] || []).length > 0)
        return (
          <>
            {data.aggregated && (items.length > 0 || hasTop) && (
              <div style={{ marginBottom: 18 }}>
                <div style={sectionHeading}>Syntese på tvers av dokumentene</div>
                {leadTop.map(f => <LabeledList key={f.key} label={f.label} values={data[f.key]} tint={tintFor(f)} />)}
                {items.map((item, i) => <StructuredItem key={i} item={item} fields={spec.itemFields} />)}
                <div style={{ marginTop: 12 }}>
                  {tailTop.map(f => <LabeledList key={f.key} label={f.label} values={data[f.key]} tint={tintFor(f)} />)}
                </div>
              </div>
            )}
            {data.aggregated
              ? <FindingsBreakdown items={items} perDoc={perDoc} spec={spec} />
              : (
                <>
                  <div style={sectionHeading}>Analyse per dokument</div>
                  {perDoc.length === 0
                    ? <div style={{ fontSize: 14, color: C.textFaint, padding: '0.5rem 0' }}>Ingen dokumenter ga funn.</div>
                    : perDoc.map((entry, i) => <StructuredDocAnalysis key={i} entry={entry} spec={spec} />)}
                </>
              )}
          </>
        )
      })()}

      {!isLoading && !data._error && !spec && (
        data.aggregated === false ? (
          // No synthesis ran, so there are no findings to group documents under.
          <>
            <div style={sectionHeading}>Analyse per dokument</div>
            {perDoc.length === 0
              ? <div style={{ fontSize: 14, color: C.textFaint, padding: '0.5rem 0' }}>Ingen dokumenter ga funn.</div>
              : perDoc.map((entry, i) => (
                  <FindingSource key={i} source={{ tittel: entry.tittel || entry.filename }} entry={entry} />
                ))}
          </>
        ) : (
          <>
            {items.length === 0
              ? <div style={{ fontSize: 14, color: C.textFaint, padding: '0.5rem 0' }}>Ingen funn ble aggregert.</div>
              : items.map((item, i) => <AggregateItem key={i} item={item} queryType={data.query_type} />)}
            {perDoc.length > 0 && <FindingsBreakdown items={items} perDoc={perDoc} />}
          </>
        )
      )}
      {!isLoading && !data._error && data._job_id && <ReportDownloads jobId={data._job_id} question={data.question} />}
    </div>
  )
}

// ── Admin view ────────────────────────────────────────────────────────────────

const ADMIN_FIELDS = [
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

// The heading row and each document row are grids of their own, so they only
// line up if every column has a width that doesn't depend on its content. The
// last one holds the buttons and is the reason: sized `auto`, a row with an
// extra button squeezed its neighbours and the headings drifted.
const LIST_COLUMNS = 'minmax(0, 2fr) minmax(0, 1.5fr) minmax(0, 1.15fr) minmax(0, 1.15fr) 84px 332px'

// Every column heading narrows its own column. A column of free text gets a
// search box; one with a handful of repeated values gets those values to pick
// from; the source column has only the one distinction worth filtering on.
const LIST_FILTERS = [
  { key: 'tittel',            label: 'Tittel',   kind: 'text' },
  { key: 'kilde',             label: 'Kilde',    kind: 'source' },
  { key: 'dokumentkategori',  label: 'Kategori', kind: 'value' },
  { key: 'segment',           label: 'Segment',  kind: 'value' },
  { key: 'publisert_arstall', label: 'År',       kind: 'value' },
]
const NO_LIST_FILTER = Object.fromEntries(LIST_FILTERS.map(f => [f.key, '']))
const SOURCE_KINDS = [{ value: 'fil', label: 'Fil' }, { value: 'url', label: 'Nettside' }]
// Its own value, so «alt uten kategori» is something you can actually ask for.
const BLANK_VALUE = '\u0000tom'

// One column's filter against one document. Empty means the column asks nothing.
function listFilterMatch(entry, f, want) {
  if (!want) return true
  if (f.kind === 'text') {
    return String(entry?.[f.key] || '').toLowerCase().includes(want.toLowerCase())
  }
  if (f.kind === 'source') {
    return (entry?.url ? 'url' : 'fil') === want
  }
  const v = entry?.[f.key]
  const blank = v == null || String(v).trim() === ''
  return want === BLANK_VALUE ? blank : (!blank && String(v).trim() === want)
}

function entryKey(entry) { return entry.url || entry.filnavn || '' }
function entrySource(entry) {
  if (entry.url) return entry.url
  if (entry.filnavn) return entry.filnavn.split(/[\\/]/).pop()
  return '—'
}

// Documents the folder import will pick up; anything else in the folder is left
// alone. Matches what the single-document form accepts.
const IMPORTABLE_EXT = /\.(pdf|docx|pptx|ppt)$/i

function formatEta(seconds) {
  if (seconds < 45) return 'under ett minutt'
  const mins = Math.round(seconds / 60)
  if (mins < 60) return `ca. ${mins} min`
  const h = Math.floor(mins / 60)
  return `ca. ${h} t ${mins % 60} min`
}

function formatBytes(n) {
  if (!n) return ''
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} kB` : `${(n / 1024 / 1024).toFixed(1)} MB`
}

// Readable working title from a filename, so an imported row is never blank
// even when metadata derivation is off or fails.
function titleFromFilename(name) {
  return name
    .replace(IMPORTABLE_EXT, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// CSV for a Microsoft Teams / Lists import: comma-separated with RFC 4180
// quoting, CRLF line endings, and a UTF-8 BOM so both Lists and Excel read the
// Norwegian characters correctly instead of mojibake.
const CSV_COLUMNS = [
  { header: 'Tittel',           value: e => e.tittel || '' },
  { header: 'Kilde',            value: e => entrySource(e) },
  { header: 'Kildetype',        value: e => (e.url ? 'Nettside' : 'Fil') },
  { header: 'Segment',          value: e => e.segment || '' },
  { header: 'Dokumentkategori', value: e => e.dokumentkategori || '' },
  { header: 'Publisert av',     value: e => e.publisert_av || '' },
  { header: 'Årstall',          value: e => e.publisert_arstall ?? '' },
  { header: 'Type kilde',       value: e => e.type_kilde || '' },
  { header: 'Målgruppe',        value: e => e.malgruppe || '' },
  { header: 'Antall deltakere', value: e => e.antall_deltakere || '' },
  { header: 'Kilde-URL',        value: e => e.kilde_url || e.url || '' },
  { header: 'Oppsummering',     value: e => e.oppsummering || '' },
]

function csvCell(v) {
  const s = String(v ?? '')
  // A leading =, +, - or @ makes a spreadsheet read the text as a formula.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

function entriesToCsv(entries) {
  const rows = [CSV_COLUMNS.map(c => csvCell(c.header)).join(',')]
  for (const e of entries) rows.push(CSV_COLUMNS.map(c => csvCell(c.value(e))).join(','))
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}

function downloadEntriesCsv(entries, indexName) {
  const blob = new Blob([entriesToCsv(entries)], { type: 'text/csv;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = `${indexName || 'dokumentbank'}-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 0)
}

// Modal shell shared by the settings panel and the entry editor: a backdrop
// that closes on click, Escape to dismiss, and a scroll lock on the page behind
// so the overlay is the only thing that moves.
function Modal({ open, onClose, title, subtitle, width = 480, children }) {
  const dialogRef = useRef(null)
  const [expanded, setExpanded] = useState(false)

  // Each open starts at the default size — an expanded dialog left over from a
  // previous row is disorienting when a small one is expected. Adjusted during
  // render rather than in an effect, which would cost a second render pass.
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (!open) setExpanded(false)
  }

  // Escape closes. `onClose` is usually written inline by the caller, so its
  // identity changes on every render of that caller — this effect re-runs
  // constantly and must therefore do nothing but swap the listener.
  useEffect(() => {
    if (!open) return
    const onEsc = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onEsc)
    return () => document.removeEventListener('keydown', onEsc)
  }, [open, onClose])

  // Once per open: lock the page behind the dialog and put focus in it. Kept
  // apart from the listener above, since re-running this while typing pulls
  // focus out of the field one character at a time.
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    return () => { document.body.style.overflow = prevOverflow }
  }, [open])

  if (!open) return null

  return (
    <div
      // Only a press that both starts and ends on the backdrop closes — dragging
      // a text selection out of the dialog shouldn't dismiss it.
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{
        position: 'fixed', inset: 0, zIndex: 400,
        background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(2px)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        padding: expanded ? 16 : '8vh 16px 16px',
      }}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        style={{
          ...card,
          padding: '1.25rem 1.5rem', outline: 'none', textAlign: 'left',
          boxShadow: '0 18px 48px rgba(15,23,42,0.24)',
          // Expanded fills the viewport; otherwise the corner handle drags it to
          // any size the content needs. `resize` needs a non-visible overflow.
          overflow: 'auto',
          ...(expanded
            ? { width: '100%', maxWidth: 'none', height: '100%', maxHeight: 'none' }
            : {
                width: `min(${width}px, 100%)`, maxHeight: '84vh',
                resize: 'both', minWidth: 320, minHeight: 200,
              }),
        }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 18 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 600, color: C.text }}>{title}</div>
            {subtitle && (
              <div style={{ fontSize: 12, color: C.textFaint, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                title={subtitle}>{subtitle}</div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            <button
              onClick={() => setExpanded(v => !v)}
              aria-label={expanded ? 'Gjenopprett størrelse' : 'Utvid til hele vinduet'}
              title={expanded ? 'Gjenopprett størrelse' : 'Utvid til hele vinduet'}
              style={{
                border: 'none', background: 'transparent', cursor: 'pointer',
                color: C.textFaint, padding: '2px 4px', lineHeight: 0, fontFamily: 'inherit',
              }}>
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none"
                stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                {expanded
                  ? <><path d="M2 6h4V2" /><path d="M14 10h-4v4" /></>
                  : <><path d="M6 2H2v4" /><path d="M10 14h4v-4" /></>}
              </svg>
            </button>
            <button onClick={onClose} aria-label="Lukk" title="Lukk" style={{
              border: 'none', background: 'transparent', cursor: 'pointer',
              color: C.textFaint, fontSize: 20, lineHeight: 1, padding: 0, fontFamily: 'inherit',
            }}>×</button>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}

const CATEGORY_LIST_ID = 'dokumentkategori-forslag'

function AdminEntryRow({ entry, server, indexName, onSaved, onDeleted, onChanged, editingKey, setEditingKey, unbuilt, categories }) {
  const [draft, setDraft] = useState(entry)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deriving, setDeriving] = useState(false)
  const [err, setErr] = useState('')
  const replaceInputRef = useRef(null)

  const key = entryKey(entry)
  // Only one row edits at a time — driven by the parent's editingKey.
  const editing = editingKey === key

  const startEdit = () => { setDraft(entry); setEditingKey(key); setErr('') }
  const cancel    = () => { setEditingKey(null); setErr('') }

  // Derive metadata from the already-stored document (file or URL) and fill in
  // only the empty draft fields — never clobber what's already entered.
  const deriveMetadata = async () => {
    setDeriving(true); setErr('')
    try {
      const url = `${server.replace(/\/$/, '')}/admin/derive-metadata`
      const res = await apiFetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index_name: indexName, key }),
      })
      const data = await readJson(res)
      const m = data.metadata || {}
      setDraft(prev => {
        const next = { ...prev }
        for (const f of ADMIN_FIELDS) {
          const v = m[f.key]
          const empty = next[f.key] == null || next[f.key] === ''
          if (v != null && v !== '' && empty) next[f.key] = v
        }
        return next
      })
    } catch (e) {
      setErr(`Kunne ikke avlede metadata: ${e.message}`)
    } finally {
      setDeriving(false)
    }
  }

  // Replace a URL entry (e.g. one the server can't fetch because of a 403) with
  // an uploaded local copy. The backend carries over metadata and keeps the
  // original URL as kilde_url so citation links still work.
  const replaceWithFile = async (selFile) => {
    if (!selFile) return
    if (!confirm(`Erstatt URL-oppføringen «${entry.tittel || entrySource(entry)}» med filen «${selFile.name}»?\nDen opprinnelige URL-en beholdes som kilde_url for sitatlenker.`)) return
    setBusy(true); setErr('')
    try {
      const url = `${server.replace(/\/$/, '')}/admin/entries?index_name=${encodeURIComponent(indexName)}`
      const fd = new FormData()
      fd.append('file', selFile)
      fd.append('replace_key', key)
      const res = await apiFetch(url, { method: 'POST', body: fd })
      await readJson(res)
      onChanged?.()
    } catch (e) { setErr(e.message); setBusy(false) }
  }

  const save = async () => {
    setBusy(true); setErr('')
    try {
      const url = `${server.replace(/\/$/, '')}/admin/entries?index_name=${encodeURIComponent(indexName)}&key=${encodeURIComponent(key)}`
      const res = await apiFetch(url, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      })
      const data = await readJson(res)
      setEditingKey(null)
      onSaved(data.entry)
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  const remove = async () => {
    if (!confirm(`Slette «${entry.tittel || entrySource(entry)}» fra listen?\n(Innholdet forsvinner fra dokumentbanken neste gang du oppdaterer den. Selve filen blir liggende på serveren.)`)) return
    setBusy(true); setDeleting(true); setErr('')
    try {
      const url = `${server.replace(/\/$/, '')}/admin/entries?index_name=${encodeURIComponent(indexName)}&key=${encodeURIComponent(key)}`
      const res = await apiFetch(url, { method: 'DELETE' })
      await readJson(res)
      onDeleted(key)   // row unmounts here
    } catch (e) { setErr(e.message); setBusy(false); setDeleting(false) }
  }

  return (
    <tr style={{
      borderTop: `1px solid ${C.border}`, verticalAlign: 'top',
      opacity: deleting ? 0.5 : 1,
      background: deleting ? C.dangerBg : 'transparent',
      transition: 'opacity .15s',
    }}>
      <td colSpan={6} style={{ padding: 0 }}>
        <div style={{ padding: '10px 14px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: LIST_COLUMNS, gap: 12, alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                {deleting && <span title="Slettes…" style={{ color: C.textFaint, flexShrink: 0 }}><TrashIcon size={14} /></span>}
                {unbuilt && !deleting && (
                  <span title="Ikke bygget inn i dokumentbanken ennå"><Tag tone="warn">Ikke bygget</Tag></span>
                )}
                <span style={{
                  fontSize: 13, fontWeight: 500, color: C.text,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  textDecoration: deleting ? 'line-through' : 'none',
                }}>
                  {entry.tittel || <span style={{ color: C.textFaint, fontStyle: 'italic' }}>uten tittel</span>}
                </span>
              </div>
              <div style={{ fontSize: 12, color: C.textMute, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={entrySource(entry)}>
                {entry.url ? <Tag tone="accent">URL</Tag> : <Tag tone="neutral">FIL</Tag>}
                <span style={{ marginLeft: 6 }}>{entrySource(entry)}</span>
              </div>
              {/* Same order as the headings, which follow LIST_FILTERS. */}
              <div style={{ fontSize: 12, color: C.textMute, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                title={entry.dokumentkategori || ''}>{entry.dokumentkategori || '—'}</div>
              <div style={{ fontSize: 12, color: C.textMute, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                title={entry.segment || ''}>{entry.segment || '—'}</div>
              <div style={{ fontSize: 12, color: C.textMute }}>{entry.publisert_arstall ?? '—'}</div>
              <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
                {deleting && (
                  <span style={{ fontSize: 12, color: C.danger, fontWeight: 500, display: 'inline-flex', alignItems: 'center' }}>
                    Sletter<LoadingDots />
                  </span>
                )}
                {!deleting && !entry.url && (() => {
                  // The stored copy, not the original source: this is the file
                  // the analysis actually reads.
                  const src = `${server.replace(/\/$/, '')}/admin/file`
                    + `?index_name=${encodeURIComponent(indexName)}&key=${encodeURIComponent(key)}`
                  return (
                    <>
                      <button onClick={() => window.open(src, '_blank', 'noopener')} disabled={busy} style={btn.ghost}
                        title="Åpne dokumentet i nettleseren">Åpne ↗</button>
                      <a href={`${src}&download=1`} download
                        style={{ ...btn.ghost, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
                        title="Last ned dokumentet">↓ Last ned</a>
                    </>
                  )
                })()}
                {!deleting && entry.url && (
                  <>
                    <button onClick={() => { if (safeHref(entry.url)) window.open(safeHref(entry.url), '_blank', 'noopener') }} disabled={busy} style={btn.ghost}
                      title="Åpne/last ned kilden i nettleseren">Last ned ↗</button>
                    <input ref={replaceInputRef} type="file" accept=".pdf,.docx,.pptx,.ppt" style={{ display: 'none' }}
                      onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; replaceWithFile(f) }} />
                    <button onClick={() => replaceInputRef.current?.click()} disabled={busy} style={btn.ghost}
                      title="Last opp en lokal kopi og erstatt denne URL-oppføringen (for kilder serveren ikke får hentet)">Erstatt med fil</button>
                  </>
                )}
                {!deleting && <button onClick={startEdit} disabled={busy} style={btn.ghost}>Rediger</button>}
                {!deleting && <button onClick={remove} disabled={busy} title="Slett fra listen"
            style={{ ...btn.danger, display: 'inline-flex', alignItems: 'center', gap: 6 }}><TrashIcon size={14} />Slett</button>}
              </div>
            </div>

          <Modal
            open={editing}
            // Closing mid-save would leave the row showing stale values.
            onClose={() => { if (!busy && !deriving) cancel() }}
            title="Rediger dokument"
            subtitle={entrySource(entry)}
            width={720}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 14px' }}>
                {ADMIN_FIELDS.map(f => (
                  <div key={f.key} style={{ gridColumn: f.type === 'textarea' ? '1 / -1' : 'auto' }}>
                    <label style={{ display: 'block', fontSize: 11, color: C.textMute, marginBottom: 3, fontWeight: 500 }}>{f.label}</label>
                    {f.type === 'textarea' ? (
                      <textarea value={draft[f.key] ?? ''} rows={3}
                        onChange={e => setDraft({ ...draft, [f.key]: e.target.value })}
                        style={inp.textarea} />
                    ) : (
                      <input type={f.type} value={draft[f.key] ?? ''}
                        list={f.suggest ? CATEGORY_LIST_ID : undefined}
                        onChange={e => setDraft({ ...draft, [f.key]: f.type === 'number' ? (e.target.value === '' ? null : parseInt(e.target.value)) : e.target.value })}
                        style={inp.text} />
                    )}
                  </div>
                ))}
              </div>
              {/* Only the open dialog is mounted, so one fixed id is enough. */}
              <datalist id={CATEGORY_LIST_ID}>
                {(categories || []).map(c => <option key={c} value={c} />)}
              </datalist>
              {deriving && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 12, color: C.accent }}>
                  <LoadingDots /> Avleder metadata med AI…
                </div>
              )}
              {err && <div style={{ fontSize: 12, color: C.danger, marginTop: 8 }}>{err}</div>}
              <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                <button onClick={deriveMetadata} disabled={busy || deriving}
                  title="Les dokumentet og fyll ut tomme metadatafelt med AI"
                  style={{ ...btn.ghost, ...(busy || deriving ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}>
                  {deriving ? 'Avleder…' : 'Avled metadata'}
                </button>
                <button onClick={save}   disabled={busy || deriving} style={btn.primary}>{busy ? 'Lagrer…' : 'Lagre'}</button>
                <button onClick={cancel} disabled={busy} style={btn.ghost}>Avbryt</button>
              </div>
          </Modal>
        </div>
      </td>
    </tr>
  )
}

// Whatever the picker returns becomes one batch — a single document takes the
// same route as fifty, so the flow doesn't change shape with the file count.
function classifyPick(fileList) {
  const all = Array.from(fileList || [])
  const files = all.filter(f => IMPORTABLE_EXT.test(f.name))
  return {
    files,
    scanned: all.length,
    unsupported: all.length - files.length,
    err: all.length && !files.length ? 'Fant ingen PDF-, DOCX- eller PPTX-filer i valget.' : '',
  }
}

function AddEntryForm({ server, indexName, entries, initialFiles, onImported, onClose, onBusyChange }) {
  // The picker runs before the form opens, so the form only has to act on it.
  const [pick] = useState(() => classifyPick(initialFiles))

  return (
    <div style={{ ...card, padding: '1.25rem 1.5rem', marginBottom: 14, background: C.surface }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: C.text }}>Legg til dokument(er)</div>
        <button onClick={onClose} style={btn.ghost}>Lukk</button>
      </div>

      {pick.err && <div style={{ fontSize: 12, color: C.danger, marginBottom: 10 }}>{pick.err}</div>}

      {pick.files.length > 0 && (
        <BulkAddPanel
          server={server}
          indexName={indexName}
          entries={entries}
          files={pick.files}
          scanned={pick.scanned}
          unsupported={pick.unsupported}
          onImported={onImported}
          onClose={onClose}
          onBusyChange={onBusyChange}
        />
      )}
    </div>
  )
}

function ReindexPanel({ server, indexName, onDone, onBusyChange, onRepaired, toIngest = 0, toPrune = 0 }) {
  const [job, setJob] = useState(null)  // {status, events[]}
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [docFilter, setDocFilter] = useState('all')   // 'all' | 'new' | 'skipped' | 'failed'
  const [interrupted, setInterrupted] = useState(false)
  // Set when «Bygg» found a build of this bank already running and follows it.
  const [attached, setAttached] = useState(false)

  // Repairing the ingest manifest: a bank built before the manifest existed has
  // a full index and no record of it, so everything reads as unbuilt and an
  // update would re-embed the lot. This writes the record from what the index
  // already holds. It only ever adds, so it cannot mask real work.
  const [repairing, setRepairing] = useState(false)
  const [repairMsg, setRepairMsg] = useState('')

  const repairManifest = async () => {
    setRepairing(true); setRepairMsg(''); setErr('')
    try {
      const res = await apiFetch(
        `${server.replace(/\/$/, '')}/admin/reindex/backfill-manifest?index_name=${encodeURIComponent(indexName)}`,
        { method: 'POST' })
      const data = await readJson(res)
      const left = (data.still_unbuilt || []).length
      setRepairMsg(
        data.added > 0
          ? `Registrerte ${data.added} dokument(er) som allerede lå i dokumentbanken.${left ? ` ${left} er fortsatt ubygget.` : ''}`
          : data.recorded > 0
            ? `Bokføringen stemte allerede — ${data.recorded} dokument(er) var registrert fra før.`
            : 'Fant ingen av dokumentene i den bygde indeksen. De må bygges inn.'
      )
      await onRepaired?.()
    } catch (e) {
      setErr(`Kunne ikke reparere manifestet: ${e.message}`)
    } finally { setRepairing(false) }
  }
  const pollTimer = useRef(null)
  const eventCountRef = useRef(0)  // cumulative events received — used as poll cursor
  const storageKey = `digiung_lab:reindex_job:${indexName}`

  // Resume any in-flight or completed job persisted from a previous mount.
  // Server keeps reindex jobs in memory across panel mounts; we only need
  // to remember the job_id locally per index.
  useEffect(() => {
    if (pollTimer.current) { clearTimeout(pollTimer.current); pollTimer.current = null }
    setJob(null); setBusy(false); setErr(''); setDocFilter('all')
    eventCountRef.current = 0

    let cancelled = false
    let savedJobId = null
    try { savedJobId = localStorage.getItem(storageKey) } catch { savedJobId = null }
    if (!savedJobId) return () => { cancelled = true }

    ;(async () => {
      try {
        const base = server.replace(/\/$/, '')
        const res = await apiFetch(`${base}/admin/reindex/${savedJobId}?last=0`)
        if (cancelled) return
        if (res.status === 404) {
          try { localStorage.removeItem(storageKey) } catch { /* ignore */ }
          return
        }
        const data = await readJson(res)
        if (cancelled) return
        const initialEvents = data.events || []
        eventCountRef.current = initialEvents.length
        // The server's status is the truth: it turns 'done' only after the new
        // index is reloaded into memory, which comes after ingest's own
        // 'done' event — finishing on that event was too early.
        const effectiveStatus = data.status
        setJob({ status: effectiveStatus, events: initialEvents })
        if (effectiveStatus === 'running') {
          setBusy(true)
          pollTimer.current = setTimeout(() => poll(savedJobId), 700)
        } else {
          try { localStorage.removeItem(storageKey) } catch { /* ignore */ }
        }
      } catch (e) {
        if (!cancelled) setErr(e.message)
      }
    })()

    return () => {
      cancelled = true
      if (pollTimer.current) { clearTimeout(pollTimer.current); pollTimer.current = null }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indexName, server])

  const start = async (mode = 'incremental') => {
    if (mode === 'full' && !window.confirm(
      `Dette sletter eksisterende dokumentbank for «${indexName}» og bygger den om fra bunnen. Fortsette?`
    )) return

    if (pollTimer.current) { clearTimeout(pollTimer.current); pollTimer.current = null }
    eventCountRef.current = 0
    setBusy(true); setErr(''); setAttached(false); setJob({ status: 'running', events: [] })
    try {
      const base = server.replace(/\/$/, '')
      const url = `${base}/admin/reindex?index_name=${encodeURIComponent(indexName)}&mode=${mode}`
      const res = await apiFetch(url, { method: 'POST' })
      let jobId
      try {
        jobId = (await readJson(res)).job_id
      } catch (e) {
        if (e.data?.code !== 'build_running') throw e
        // The bank is busy. Only a real build (another tab or admin) is worth
        // following; the same marker also covers the URL download after the
        // bank was created and a bank delete, and following those would
        // report a build that never ran.
        const kind = e.data.job_kind
        if (kind === 'materialize') {
          throw new Error('Kildene til dokumentbanken lastes fortsatt ned fra nettet. '
            + 'Vent til nedlastingen er ferdig, og prøv å bygge igjen om litt.')
        }
        if (kind === 'delete') throw new Error('Dokumentbanken holder på å bli slettet, og kan ikke bygges.')
        if (kind !== 'build' || !e.data.job_id) throw e
        jobId = e.data.job_id
        setAttached(true)
      }
      setInterrupted(false)
      try { localStorage.setItem(storageKey, jobId) } catch { /* ignore */ }
      poll(jobId)
    } catch (e) { setErr(e.message); setBusy(false); setJob(null) }
  }

  const poll = async (jobId) => {
    try {
      const base = server.replace(/\/$/, '')
      const res = await apiFetch(`${base}/admin/reindex/${jobId}?last=${eventCountRef.current}`)
      if (res.status === 404) {
        // The server lost the job — almost always an instance restart. The work
        // isn't lost with it: the manifest is only written after each batch is
        // on disk, so a new run picks up exactly where this one stopped.
        try { localStorage.removeItem(storageKey) } catch { /* ignore */ }
        setInterrupted(true)
        setBusy(false)
        return
      }
      const data = await readJson(res)
      const newEvents = data.events || []
      eventCountRef.current += newEvents.length
      // Only the server's status ends the job (see the resume effect above).
      const effectiveStatus = data.status
      setJob(j => ({ status: effectiveStatus, events: [...(j?.events || []), ...newEvents] }))
      if (effectiveStatus === 'running') {
        pollTimer.current = setTimeout(() => poll(jobId), 700)
      } else {
        // Job finished — drop the saved pointer so we don't resume a stale "running" view
        try { localStorage.removeItem(storageKey) } catch { /* ignore */ }
        setBusy(false)
        if (effectiveStatus === 'done') onDone?.()
      }
    } catch (e) { setErr(e.message); setBusy(false) }
  }

  useEffect(() => { onBusyChange?.(busy) }, [busy, onBusyChange])

  // Safety net: keep `busy` in sync with job.status so the button can never
  // get stuck on "Kjører…" if a code path forgets to setBusy(false).
  useEffect(() => {
    if (job && job.status !== 'running' && busy) setBusy(false)
  }, [job, busy])

  const events = useMemo(() => job?.events || [], [job])
  const startEvt = events.find(e => e.event === 'start')
  const latestProgress = [...events].reverse().find(e => typeof e.index === 'number')
  const doneEvt = events.find(e => e.event === 'done')
  const total = startEvt?.total ?? latestProgress?.total ?? 0
  // Count only *completed* documents (terminal per-doc events), not started ones —
  // otherwise the bar jumps to 100% the moment the last/heaviest doc *begins*.
  const completedCount = events.filter(e =>
    e.event === 'doc_done' || e.event === 'doc_failed' ||
    e.event === 'doc_skipped' || e.event === 'skip'
  ).length
  const current = total > 0 ? Math.min(completedCount, total) : completedCount
  const remaining = Math.max(0, total - current)
  // A doc_start without a matching terminal event means that document is still
  // being processed right now.
  const lastStart = [...events].reverse().find(e => e.event === 'doc_start')
  const docInFlight = lastStart && completedCount <= (lastStart.index ?? 0)
  // Finalizing: every document is accounted for but the job hasn't emitted the
  // terminal 'done' yet (server is reloading the index + uploading to blob).
  const finalizing = job?.status === 'running' && total > 0 && current >= total

  // Time left, from how long the documents actually read so far have taken.
  // Entries already in the manifest emit an instant `skip`, so they are left
  // out of both the remaining count and the rate — including them would make
  // the estimate collapse toward zero on a mostly-unchanged dokumentbank.
  const ingestTotal = Math.max(0, total - (startEvt?.already_ingested ?? 0))
  const ingestDone = events.filter(e =>
    e.event === 'doc_done' || e.event === 'doc_failed' || e.event === 'doc_skipped'
  )
  const etaSeconds = (() => {
    if (finalizing || !ingestDone.length || ingestTotal <= ingestDone.length) return null
    const t0 = Date.parse(events.find(e => e.event === 'doc_start')?.ts || '')
    const t1 = Date.parse(ingestDone[ingestDone.length - 1]?.ts || '')
    if (!(t1 > t0)) return null
    const perDoc = (t1 - t0) / ingestDone.length
    return Math.round((perDoc * (ingestTotal - ingestDone.length)) / 1000)
  })()
  // Newest post-processing message to show during the finalizing tail.
  const finalizingMsg = [...events].reverse().find(e =>
    ['reload', 'blob_upload', 'synced', 'cleared'].includes(e.event) && e.message
  )?.message
  // Hold the bar just under full during finalizing so 100% means "truly done".
  // Nothing for an incremental run to do — a full rebuild is still allowed.
  const nothingToDo = toIngest === 0 && toPrune === 0

  const pct = total > 0
    ? (finalizing ? 99 : Math.round((current / total) * 100))
    : 0
  const docEvents = events.filter(e =>
    e.event === 'doc_done' || e.event === 'doc_failed' ||
    e.event === 'doc_skipped' || e.event === 'skip'
  ).slice().reverse()

  // Per-document outcome list, used for the summary table once a run completes.
  const docResults = useMemo(() => {
    const out = []
    for (const ev of events) {
      let status = null
      if (ev.event === 'doc_done')        status = 'new'
      else if (ev.event === 'doc_failed') status = 'failed'
      else if (ev.event === 'doc_skipped' || ev.event === 'skip') status = 'skipped'
      if (!status) continue
      out.push({
        status,
        tittel:  ev.tittel  || '',
        kilde:   ev.url || ev.kilde || ev.filnavn || '',
        message: ev.message || '',
      })
    }
    return out
  }, [events])

  const docCounts = {
    all:     docResults.length,
    new:     docResults.filter(d => d.status === 'new').length,
    skipped: docResults.filter(d => d.status === 'skipped').length,
    failed:  docResults.filter(d => d.status === 'failed').length,
  }
  const filteredDocs = docFilter === 'all' ? docResults : docResults.filter(d => d.status === docFilter)

  // ETA: average duration of *real* work (doc_done / doc_failed), ignoring near-instant skips
  const realWork = events.filter(e => e.event === 'doc_done' || e.event === 'doc_failed')
  let etaMs = null
  if (realWork.length >= 1 && startEvt?.ts && remaining > 0) {
    const startMs = new Date(startEvt.ts).getTime()
    const lastMs  = new Date(realWork[realWork.length - 1].ts).getTime()
    const remainingReal = events.filter(e => e.event === 'doc_start' || e.event === 'doc_done' || e.event === 'doc_failed').length
      ? Math.max(0, remaining)  // upper bound — assumes remaining docs need real work
      : remaining
    const avgMs = (lastMs - startMs) / realWork.length
    etaMs = avgMs * remainingReal
  }

  const fmtDur = (ms) => {
    if (ms == null) return '—'
    const s = Math.max(1, Math.round(ms / 1000))
    if (s < 60) return `~${s} sek`
    const m = Math.floor(s / 60)
    const rs = s % 60
    if (m < 60) return rs > 0 ? `~${m} min ${rs} sek` : `~${m} min`
    const h = Math.floor(m / 60)
    return `~${h} t ${m % 60} min`
  }

  return (
    <div style={{ ...card, padding: '1rem 1.25rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 12, color: C.textMute, lineHeight: 1.6, maxWidth: 460 }}>
          {nothingToDo ? (
            <span>Ingen endringer — dokumentbanken er i takt med listen.</span>
          ) : (
            <>
              <strong style={{ color: C.text, fontWeight: 600 }}>Oppdateringen vil:</strong>{' '}
              {[
                toIngest > 0 && `lese inn ${toIngest} ${toIngest === 1 ? 'dokument' : 'dokumenter'}`,
                toPrune > 0 && `fjerne ${toPrune} ${toPrune === 1 ? 'slettet dokument' : 'slettede dokumenter'}`,
              ].filter(Boolean).join(' og ')}.
            </>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={() => start('incremental')} disabled={busy || nothingToDo}
            title={nothingToDo ? 'Ingenting å oppdatere' : 'Les inn nye og endrede dokumenter'}
            style={{ ...btn.primary, ...(busy || nothingToDo ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}>
            {busy ? <>Kjører<LoadingDots /></> : 'Oppdater dokumentbanken'}
          </button>
          <button onClick={() => start('full')} disabled={busy} style={btn.ghost}>
            Bygg dokumentbanken på nytt
          </button>
          <button
            onClick={repairManifest}
            disabled={busy || repairing || !indexName}
            title="Registrer dokumenter som allerede ligger i dokumentbanken, men som mangler i bokføringen"
            style={{ ...btn.ghost, ...(busy || repairing || !indexName ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}>
            {repairing ? <>Reparerer<LoadingDots /></> : 'Reparer manifest'}
          </button>
          <InfoButton title={REINDEX_INFO.title} paragraphs={REINDEX_INFO.paragraphs} align="right" />
        </div>
      </div>

      {repairMsg && (
        <div style={{
          marginTop: 12, padding: '9px 12px', borderRadius: 8,
          background: C.successBg, border: `1px solid ${C.border}`,
          fontSize: 12.5, color: C.textMute, lineHeight: 1.6,
        }}>
          {repairMsg}
        </div>
      )}

      {attached && job?.status === 'running' && (
        <div style={{ fontSize: 12, color: C.textMute, marginTop: 10 }}>
          En bygging av denne dokumentbanken kjørte allerede. Viser fremdriften for den.
        </div>
      )}
      {err && <div style={{ fontSize: 12, color: C.danger, marginTop: 10 }}>{err}</div>}

      {interrupted && (
        <div style={{
          marginTop: 12, padding: '10px 12px', borderRadius: 8,
          background: C.warnBg, border: `1px solid ${C.border}`,
          fontSize: 12.5, color: C.textMute, lineHeight: 1.6,
        }}>
          <strong style={{ color: C.text }}>Byggingen ble avbrutt</strong> — serveren startet
          sannsynligvis på nytt. {current > 0 ? `${current} av ${total} dokumenter rakk å bli bygget inn, og de er lagret.` : 'Det som rakk å bli bygget inn er lagret.'}{' '}
          Kjør «Oppdater dokumentbanken» på nytt, så fortsetter den der den slapp.
        </div>
      )}

      {job && (
        <div style={{ marginTop: 14 }}>
          {job.status === 'running' && !startEvt && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, marginBottom: 12 }}>
              <LoadingDots />
              <span style={{ fontSize: 14, color: C.textMute }}>Initialiserer reindeksering — laster dokumentlisten…</span>
            </div>
          )}

          {job.status === 'running' && startEvt && (
            <div style={{ padding: '14px 16px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                <div style={{ fontSize: 28, fontWeight: 700, color: C.text, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
                  {current}<span style={{ color: C.textFaint, fontWeight: 500 }}> / {total}</span>
                </div>
                <div style={{ fontSize: 13, color: C.textMute }}>dokumenter fullført</div>
                {etaSeconds != null && (
                  <div style={{ fontSize: 13, color: C.textFaint }}>· {formatEta(etaSeconds)} igjen</div>
                )}
                <div style={{ marginLeft: 'auto', fontSize: 18, fontWeight: 700, color: C.accent, fontVariantNumeric: 'tabular-nums' }}>
                  {pct}%
                </div>
              </div>

              <div style={{ height: 12, background: C.border, borderRadius: 99, overflow: 'hidden', marginBottom: 12 }}>
                <div
                  className={finalizing ? 'reindex-bar-indeterminate' : undefined}
                  style={{
                    height: '100%',
                    width: `${pct}%`,
                    background: `linear-gradient(90deg, ${C.accent}, #60A5FA)`,
                    borderRadius: 99,
                    transition: 'width .4s ease-out',
                    minWidth: pct > 0 ? 8 : 0,
                  }}
                />
              </div>

              {finalizing ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: C.textMute }}>
                  <LoadingDots />
                  <span>Fullfører — lagrer og laster opp dokumentbank{finalizingMsg ? ` (${finalizingMsg})` : '…'}</span>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 13, marginBottom: docInFlight && lastStart?.tittel ? 8 : 0 }}>
                    <span style={{ color: C.text }}>
                      <strong style={{ color: remaining > 0 ? C.accent : C.success }}>{remaining}</strong> gjenstår
                    </span>
                    {etaMs != null && remaining > 0 && (
                      <span style={{ color: C.textMute }}>{fmtDur(etaMs)} igjen</span>
                    )}
                  </div>

                  {docInFlight && lastStart?.tittel && (
                    <div style={{ fontSize: 12, color: C.textFaint, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <LoadingDots />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        Behandler: {lastStart.tittel}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {job.status === 'done' && doneEvt && (() => {
            // Compute counts from the events we actually received instead of trusting
            // doneEvt.processed/total — the server occasionally double-counts processed
            // items, which would otherwise show e.g. "37/35".
            const newCount     = docCounts.new
            const failedCount  = docCounts.failed
            const skippedCount = docCounts.skipped
            const processed    = newCount + failedCount + skippedCount
            const totalDocs    = startEvt?.total ?? doneEvt.total ?? processed
            return (
              <div style={{ padding: '12px 16px', background: C.successBg, border: `1px solid ${C.success}`, borderRadius: 10, marginBottom: 12, fontSize: 13, color: C.success, fontWeight: 500 }}>
                ✓ Ferdig — {newCount} nye, {failedCount} feilet, {processed}/{totalDocs} totalt prosessert
              </div>
            )
          })()}
          {job.status === 'error' && (() => {
            const errEvt = events.find(e => e.event === 'error')
            return (
              <div style={{ padding: '12px 16px', background: C.dangerBg, border: `1px solid ${C.danger}`, borderRadius: 10, marginBottom: 12, fontSize: 13, color: C.danger, fontWeight: 500 }}>
                <div style={{ marginBottom: errEvt?.message ? 6 : 0 }}>Feil under reindeksering</div>
                {errEvt?.message && (
                  <pre style={{ margin: 0, fontFamily: 'inherit', fontWeight: 400, fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    {errEvt.message}
                  </pre>
                )}
              </div>
            )
          })()}

          {job.status === 'running' && docEvents.length > 0 && (
            <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, padding: '8px 12px', maxHeight: '50vh', overflowY: 'auto' }}>
              {docEvents.map((ev, i) => (
                <div key={i} style={{ fontSize: 12, color: ev.event === 'doc_failed' ? C.danger : ev.event === 'doc_skipped' ? C.warn : ev.event === 'doc_done' ? C.success : C.textMute, padding: '2px 0' }}>
                  <span style={{ fontFamily: 'monospace', marginRight: 6, color: C.textFaint }}>
                    {ev.event === 'doc_done' && '✓'}
                    {ev.event === 'doc_failed' && '✗'}
                    {ev.event === 'doc_skipped' && '~'}
                    {ev.event === 'skip' && '·'}
                    {ev.event === 'start' && '▶'}
                    {ev.event === 'done' && '■'}
                    {ev.event === 'reload' && '↻'}
                    {ev.event === 'error' && '!'}
                  </span>
                  {ev.tittel || ev.message || ev.event}
                </div>
              ))}
            </div>
          )}

          {(job.status === 'done' || job.status === 'error') && docResults.length > 0 && (
            <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden' }}>
              <div style={{ display: 'flex', gap: 6, padding: '8px 10px', borderBottom: `1px solid ${C.border}`, background: C.bg, flexWrap: 'wrap' }}>
                {[
                  { key: 'all',     label: 'Alle' },
                  { key: 'new',     label: 'Nye' },
                  { key: 'skipped', label: 'Hoppet over' },
                  { key: 'failed',  label: 'Feilet' },
                ].map(t => {
                  const n = docCounts[t.key]
                  const active = docFilter === t.key
                  return (
                    <button key={t.key} onClick={() => setDocFilter(t.key)} style={{
                      padding: '4px 10px', fontSize: 12, borderRadius: 6,
                      border: `1px solid ${active ? C.accent : C.border}`,
                      background: active ? C.accentBg : C.surface,
                      color: active ? C.accent : C.textMute,
                      cursor: 'pointer', fontFamily: 'inherit', fontWeight: 500,
                    }}>
                      {t.label} <span style={{ color: active ? C.accent : C.textFaint, marginLeft: 2 }}>({n})</span>
                    </button>
                  )
                })}
              </div>

              <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
                {filteredDocs.length === 0 ? (
                  <div style={{ padding: '14px', textAlign: 'center', fontSize: 12, color: C.textFaint }}>Ingen oppføringer i denne kategorien.</div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, tableLayout: 'fixed' }}>
                    <thead>
                      <tr style={{ background: C.bg }}>
                        <th style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, color: C.textMute, fontWeight: 500, borderBottom: `1px solid ${C.border}`, width: 110, position: 'sticky', top: 0, background: C.bg, zIndex: 1 }}>Status</th>
                        <th style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, color: C.textMute, fontWeight: 500, borderBottom: `1px solid ${C.border}`, position: 'sticky', top: 0, background: C.bg, zIndex: 1 }}>Tittel / Kilde</th>
                        <th style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, color: C.textMute, fontWeight: 500, borderBottom: `1px solid ${C.border}`, position: 'sticky', top: 0, background: C.bg, zIndex: 1 }}>Detalj</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDocs.map((d, i) => {
                        const palette = d.status === 'new'
                          ? { bg: C.successBg, fg: C.success, icon: '✓', label: 'Ny' }
                          : d.status === 'failed'
                          ? { bg: C.dangerBg,  fg: C.danger,  icon: '✗', label: 'Feilet' }
                          : { bg: C.warnBg,    fg: C.warn,    icon: '~', label: 'Hoppet' }
                        return (
                          <tr key={i} style={{ borderTop: i === 0 ? 'none' : `1px solid ${C.border}` }}>
                            <td style={{ padding: '6px 10px', verticalAlign: 'top' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 6, background: palette.bg, color: palette.fg, fontWeight: 600, fontSize: 11 }}>
                                <span style={{ fontFamily: 'monospace' }}>{palette.icon}</span> {palette.label}
                              </span>
                            </td>
                            <td style={{ padding: '6px 10px', verticalAlign: 'top' }}>
                              <div style={{ color: C.text, fontWeight: 500, wordBreak: 'break-word' }}>
                                {d.tittel || <span style={{ color: C.textFaint, fontStyle: 'italic' }}>uten tittel</span>}
                              </div>
                              {d.kilde && d.kilde !== d.tittel && (
                                <div style={{ color: C.textFaint, fontSize: 11, wordBreak: 'break-all', marginTop: 2 }}>{d.kilde}</div>
                              )}
                            </td>
                            <td style={{ padding: '6px 10px', verticalAlign: 'top', color: d.status === 'failed' ? C.danger : C.textMute, wordBreak: 'break-word' }}>
                              {d.message || (d.status === 'new' ? 'Lagt til' : d.status === 'skipped' ? 'Allerede indeksert' : '—')}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function QueryTypePicker({ selected, onToggle }) {
  return (
    <div style={{ border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg, marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderBottom: `1px solid ${C.border}` }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: C.textMute }}>
          Analyser ({selected.size}/{QUERY_TYPES.length} valgt)
        </span>
      </div>
      <div style={{ padding: 6 }}>
        {QUERY_TYPES.map(qt => {
          const on = selected.has(qt.key)
          return (
            <label key={qt.key} style={{
              display: 'flex', alignItems: 'flex-start', gap: 8, padding: '6px 8px', borderRadius: 6,
              cursor: 'pointer', background: on ? C.accentBg : 'transparent',
            }}>
              <input type="checkbox" checked={on} onChange={() => onToggle(qt.key)} style={{ marginTop: 2 }} />
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={{ fontSize: 13, color: C.text }}>{qt.label}</span>
                {qt.description && (
                  <span style={{ display: 'block', fontSize: 11, color: C.textFaint }}>{qt.description}</span>
                )}
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

function ReportPicker({ reports, selected, search, onSearch, onToggle, onSelectAll, onClear }) {
  const q = search.trim().toLowerCase()
  const filtered = (reports || []).filter(r =>
    !q || (r.tittel || '').toLowerCase().includes(q) || (r.key || '').toLowerCase().includes(q))

  return (
    <div style={{ border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg, marginBottom: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderBottom: `1px solid ${C.border}` }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: C.textMute }}>
          Rapporter{reports ? ` (${selected.size}/${reports.length} valgt)` : ''}
        </span>
        <input value={search} onChange={e => onSearch(e.target.value)} placeholder="Søk i rapporter…"
          style={{
            flex: 1, padding: '5px 8px', fontSize: 12, fontFamily: 'inherit',
            border: `1px solid ${C.border}`, borderRadius: 6, background: C.surface, color: C.text,
          }} />
        <button type="button" onClick={() => onSelectAll(filtered.map(r => r.key))} style={btn.ghost}>Velg alle</button>
        <button type="button" onClick={onClear} style={btn.ghost}>Fjern alle</button>
      </div>
      <div style={{ maxHeight: 260, overflowY: 'auto', padding: 6 }}>
        {reports == null ? (
          <div style={{ fontSize: 12, color: C.textFaint, padding: '10px 6px' }}>Laster rapporter…</div>
        ) : filtered.length === 0 ? (
          <div style={{ fontSize: 12, color: C.textFaint, padding: '10px 6px' }}>
            {reports.length === 0 ? 'Ingen eksisterende rapporter ennå.' : 'Ingen treff.'}
          </div>
        ) : filtered.map(r => {
          const on = selected.has(r.key)
          return (
            <label key={r.key} style={{
              display: 'flex', alignItems: 'flex-start', gap: 8, padding: '6px 8px', borderRadius: 6,
              cursor: 'pointer', background: on ? C.accentBg : 'transparent',
            }}>
              <input type="checkbox" checked={on} onChange={() => onToggle(r.key)} style={{ marginTop: 2 }} />
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Tag tone={r.kind === 'url' ? 'accent' : 'neutral'}>{r.kind === 'url' ? 'URL' : 'FIL'}</Tag>
                  <span style={{ fontSize: 13, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.tittel || r.key}
                  </span>
                </span>
                <span style={{ fontSize: 11, color: C.textFaint }}>i: {(r.indexes || []).join(', ')}</span>
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

// Bulk-add every document in a folder the user picks. Files already in the list
// are filtered out *before* anything is sent: the server writes an uploaded file
// to disk before it reports the duplicate, so posting a known filename would
// overwrite the stored copy even though the entry itself is kept.
// Adds many documents in one pass. It receives files already chosen in the add
// form and only decides what to do with them: anything already in the list is
// filtered out *before* upload, because the server writes an uploaded file to
// disk before it reports the duplicate — posting a known filename would
// overwrite the stored copy even though the entry itself is kept.
function BulkAddPanel({ server, indexName, entries, files, scanned, unsupported, onImported, onClose, onBusyChange }) {
  const [excluded, setExcluded] = useState(() => new Set())
  const [derive, setDerive]     = useState(true)
  const [running, setRunning]   = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0, current: '' })
  const [result, setResult]     = useState(null)
  const cancelRef = useRef(false)

  useEffect(() => { onBusyChange?.(running) }, [running, onBusyChange])

  const existing = useMemo(() => {
    const set = new Set()
    for (const e of entries || []) {
      const src = entrySource(e)
      if (src && src !== '—') set.add(src.toLowerCase())
    }
    return set
  }, [entries])

  const fresh   = useMemo(() => files.filter(f => !existing.has(f.name.toLowerCase())), [files, existing])
  const skipped = useMemo(() => files.filter(f => existing.has(f.name.toLowerCase())).map(f => f.name), [files, existing])
  const selectedFiles = fresh.filter(f => !excluded.has(f.name))

  const toggleFile = (name) => setExcluded(prev => {
    const next = new Set(prev)
    if (next.has(name)) next.delete(name); else next.add(name)
    return next
  })

  // Derive first, then create the entry with the metadata attached — the same
  // order the single-document form uses, and one round trip less than creating
  // the entry and patching it afterwards.
  const deriveFields = async (base, file) => {
    const fd = new FormData()
    fd.append('file', file)
    const res = await apiFetch(`${base}/admin/derive-metadata`, { method: 'POST', body: fd })
    const data = await readJson(res)
    return data.metadata || {}
  }

  const run = async () => {
    const base = server.replace(/\/$/, '')
    const queue = selectedFiles
    cancelRef.current = false
    setRunning(true)
    setProgress({ done: 0, total: queue.length, current: '' })

    const added = []
    const failed = []
    for (let i = 0; i < queue.length; i++) {
      if (cancelRef.current) break
      const file = queue[i]
      setProgress({ done: i, total: queue.length, current: file.name })
      try {
        let meta = {}
        if (derive) {
          // Metadata is a bonus — a file the LLM can't read is still worth adding.
          try { meta = await deriveFields(base, file) } catch { meta = {} }
        }
        const fd = new FormData()
        fd.append('file', file)
        ADMIN_FIELDS.forEach(f => {
          const v = meta[f.key]
          if (v != null && v !== '') fd.append(f.key, String(v))
        })
        if (!meta.tittel) fd.set('tittel', titleFromFilename(file.name))
        // No overwrite flag: a duplicate that slipped past the pre-filter is
        // reported back as failed rather than silently replacing what's there.
        const res = await apiFetch(`${base}/admin/entries?index_name=${encodeURIComponent(indexName)}`,
          { method: 'POST', body: fd })
        const data = await readJson(res)
        if (data.entry) added.push(data.entry)
      } catch (e) {
        failed.push({ name: file.name, error: e.message })
      }
    }

    setProgress(p => ({ ...p, done: p.total, current: '' }))
    setRunning(false)
    setResult({ added: added.length, alreadyInList: skipped.length, failed, cancelled: cancelRef.current })
    if (added.length) onImported(added)
  }

  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0

  if (running) {
    return (
      <div style={{ padding: '12px 14px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8 }}>
        <div style={{ fontSize: 13, color: C.text, fontWeight: 600, marginBottom: 6 }}>
          Legger til {Math.min(progress.done + 1, progress.total)} av {progress.total}
        </div>
        <div style={{ height: 6, borderRadius: 99, background: C.surface, overflow: 'hidden', marginBottom: 8 }}>
          <div style={{
            height: '100%', background: C.accent,
            transform: `scaleX(${pct / 100})`, transformOrigin: 'left',
            transition: 'transform .2s ease-out',
          }} />
        </div>
        <div style={{ fontSize: 12, color: C.textMute, marginBottom: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {progress.current}
        </div>
        <button onClick={() => { cancelRef.current = true }} style={btn.danger}>Avbryt</button>
      </div>
    )
  }

  if (result) {
    return (
      <div style={{ padding: '12px 14px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8 }}>
        <div style={{ fontSize: 13, color: C.text, fontWeight: 600, marginBottom: 6 }}>
          {result.cancelled ? 'Avbrutt' : 'Ferdig'}
        </div>
        <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6 }}>
          {result.added} lagt til
          {result.alreadyInList > 0 && ` · ${result.alreadyInList} fantes fra før`}
          {result.failed.length > 0 && ` · ${result.failed.length} feilet`}
        </div>
        {result.failed.length > 0 && (
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12, color: C.danger, lineHeight: 1.6, maxHeight: 140, overflowY: 'auto' }}>
            {result.failed.map((f, i) => <li key={i}>{f.name}: {f.error}</li>)}
          </ul>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button onClick={onClose} style={btn.primary}>Lukk</button>
        </div>
      </div>
    )
  }

  return (
    <div style={{ padding: '12px 14px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8 }}>
      <div style={{ fontSize: 12, color: C.textFaint, marginBottom: 8 }}>
        Valgte {scanned} {scanned === 1 ? 'fil' : 'filer'}
        {unsupported > 0 && ` · ${unsupported} av andre formater enn PDF/DOCX/PPTX`}
      </div>

      {fresh.length === 0 ? (
        <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6, marginBottom: 10 }}>
          Ingen nye dokumenter å legge til.
          {skipped.length > 0 && ` Alle ${skipped.length} ligger allerede i listen.`}
        </div>
      ) : (
        <>
          <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6, marginBottom: 8 }}>
            <strong style={{ color: C.text }}>{selectedFiles.length}</strong> av {fresh.length} nye {fresh.length === 1 ? 'dokument' : 'dokumenter'} legges til.
            {skipped.length > 0 && ` ${skipped.length} ligger i listen fra før og hoppes over.`}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <span style={{ ...metaLabel }}>Dokumenter</span>
            <button onClick={() => setExcluded(new Set())} style={{ ...btn.ghost, padding: '2px 8px', fontSize: 11 }}>Velg alle</button>
            <button onClick={() => setExcluded(new Set(fresh.map(f => f.name)))} style={{ ...btn.ghost, padding: '2px 8px', fontSize: 11 }}>Ingen</button>
          </div>
          <div style={{ maxHeight: 220, overflowY: 'auto', marginBottom: 10, border: `1px solid ${C.border}`, borderRadius: 8, background: C.surface }}>
            {fresh.map(f => (
              <label key={f.name} style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '5px 10px',
                fontSize: 12.5, color: C.text, cursor: 'pointer',
              }}>
                <input type="checkbox" checked={!excluded.has(f.name)} onChange={() => toggleFile(f.name)} />
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={f.name}>{f.name}</span>
                <span style={{ fontSize: 11, color: C.textFaint, flexShrink: 0 }}>{formatBytes(f.size)}</span>
              </label>
            ))}
          </div>
        </>
      )}

      {skipped.length > 0 && (
        <details style={{ marginBottom: 10 }}>
          <summary style={{ fontSize: 12, color: C.textFaint, cursor: 'pointer' }}>
            {skipped.length} ligger allerede i listen
          </summary>
          <div style={{ maxHeight: 120, overflowY: 'auto', marginTop: 6, fontSize: 12, color: C.textFaint, lineHeight: 1.7 }}>
            {skipped.map(n => <div key={n} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n}</div>)}
          </div>
        </details>
      )}

      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, color: C.textMute, cursor: 'pointer', marginBottom: 12 }}>
        <input type="checkbox" checked={derive} onChange={e => setDerive(e.target.checked)} style={{ marginTop: 2 }} />
        <span>
          Avled metadata med AI — leser hvert dokument og fyller ut tittel, segment, årstall
          og resten. Metadata avledes per dokument, og kan rettes i listen etterpå.
          {selectedFiles.length > 0 && ` Det blir ${selectedFiles.length} AI-kall.`}
        </span>
      </label>

      {selectedFiles.length > 20 && (
        <div style={{
          padding: '9px 12px', marginBottom: 10, borderRadius: 8,
          background: C.warnBg, border: `1px solid ${C.border}`,
          fontSize: 12.5, color: C.textMute, lineHeight: 1.6,
        }}>
          Dette er en stor import. Dokumentene lastes opp ett om gangen, og hvert
          av dem er lagret så snart det er lagt til — avbryter du underveis, eller
          faller nettforbindelsen, beholder du det som er kommet inn. Kjør importen
          på nytt etterpå, så hoppes de over automatisk.
        </div>
      )}

      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={run} disabled={!selectedFiles.length}
          style={{ ...btn.primary, ...(selectedFiles.length ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
          {selectedFiles.length
            ? `Legg til ${selectedFiles.length} ${selectedFiles.length === 1 ? 'dokument' : 'dokumenter'}`
            : 'Ingen valgt'}
        </button>
        <button onClick={onClose} style={btn.ghost}>Avbryt</button>
      </div>
    </div>
  )
}

// The admin view is a two-phase flow: a document is first registered in the
// list, and only becomes searchable once the dokumentbank is rebuilt. The
// numbered sections — badge plus a connecting rail down the left — keep that
// order visible instead of leaving it to the help text.
// A wait long enough to look broken deserves an explanation. The elapsed
// counter shows something is still happening, and after a few seconds the
// likely reason is named rather than left to guesswork.
function ListLoading() {
  const [secs, setSecs] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setSecs(s => s + 1), 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <div style={{ padding: '1.75rem 1.5rem', textAlign: 'center' }}>
      <div style={{ fontSize: 14, color: C.text, fontWeight: 600, display: 'inline-flex', alignItems: 'center' }}>
        Henter dokumentlisten<LoadingDots />
      </div>
      {secs >= 3 && (
        <div style={{ fontSize: 12.5, color: C.textMute, marginTop: 8, lineHeight: 1.6, maxWidth: 460, margin: '8px auto 0' }}>
          {secs}s. Rett etter en bygging laster serveren fortsatt opp dokumentbanken,
          og listen må vente på tur. Den kommer så snart opplastingen er ferdig.
        </div>
      )}
    </div>
  )
}

function StepSection({ step, title, description, action, children, locked, muted }) {
  return (
    <section style={{ marginBottom: 24 }} aria-busy={locked || undefined}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 10, flexWrap: 'wrap', ...lockedWhile(locked) }} inert={locked || undefined} aria-disabled={locked || undefined}>
        <div style={{
          flexShrink: 0, width: 26, height: 26, borderRadius: 999,
          boxSizing: 'border-box',
          // Muted marks a section that stands apart from the numbered sequence.
          background: muted ? C.bg : C.accent, color: muted ? C.textMute : C.onAccent,
          border: muted ? `1px solid ${C.border}` : 'none',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 13, fontWeight: 700, marginTop: 1,
        }}>{step}</div>
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: C.text }}>{title}</div>
          <div style={{ fontSize: 12.5, color: C.textMute, marginTop: 3, lineHeight: 1.5, maxWidth: 620 }}>{description}</div>
        </div>
        {action && <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{action}</div>}
      </div>
      <div style={{ marginLeft: 12, paddingLeft: 24, borderLeft: `2px solid ${C.border}`, ...lockedWhile(locked) }} inert={locked || undefined} aria-disabled={locked || undefined}>
        {children}
      </div>
    </section>
  )
}

// Drawn rather than typed: the pencil emoji lies flat on most platforms, and a
// pen that writes points up and to the right.
function PenIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11.4 1.9 14.1 4.6 5.4 13.3 2 14l.7-3.4z" />
      <path d="M9.9 3.4 12.6 6.1" />
    </svg>
  )
}

function BubbleIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 3h11v7.5h-6L4.5 13v-2.5h-2z" />
    </svg>
  )
}

// The suggestions offered on an empty analysis screen for one bank. Saved on
// their own, apart from the document list — they never need a rebuild.
function ExampleQuestions({ server, indexName, onChanged }) {
  const [saved, setSaved] = useState(null)      // null while loading
  const [draft, setDraft] = useState([])
  const [loadErr, setLoadErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const base = server.replace(/\/$/, '')

  useEffect(() => {
    let cancelled = false
    apiFetch(`${base}/admin/example-questions`)
      .then(readJson)
      .then(map => {
        if (cancelled) return
        const qs = Array.isArray(map?.[indexName]) ? map[indexName] : []
        setSaved(qs); setDraft(qs)
      })
      .catch(e => {
        if (cancelled) return
        setSaved([]); setDraft([])
        setLoadErr(e?.status === 404
          ? 'Serveren har ikke støtte for eksempelspørsmål ennå — den må deployes før endringer kan lagres.'
          : 'Kunne ikke hente de lagrede spørsmålene.')
      })
    return () => { cancelled = true }
  }, [base, indexName])

  const builtIn = EXAMPLE_QUESTIONS[indexName] || EXAMPLE_QUESTIONS._default
  const clean = draft.map(q => q.trim()).filter(Boolean)
  // Blank rows don't count: they are dropped on save anyway.
  const dirty = saved != null && JSON.stringify(clean) !== JSON.stringify(saved)
  const touched = saved != null && JSON.stringify(draft) !== JSON.stringify(saved)
  const full = draft.length >= MAX_EXAMPLE_QUESTIONS

  const edit = (fn) => { setDraft(fn); setMsg(''); setErr('') }

  const save = async () => {
    setBusy(true); setErr(''); setMsg('')
    try {
      const res = await apiFetch(`${base}/admin/example-questions/${encodeURIComponent(indexName)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questions: clean }),
      })
      const data = await readJson(res).catch(e => {
        if (e.status === 404 && !e.data) throw new ApiError('Serveren har ikke støtte for eksempelspørsmål ennå.', 404)
        throw e
      })
      setSaved(data.questions); setDraft(data.questions); setLoadErr('')
      setMsg(data.using_defaults
        ? 'Lagret. Analysen viser nå standardspørsmålene.'
        : `Lagret — ${data.questions.length} spørsmål.`)
      await onChanged?.()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  if (saved == null) {
    return <div style={{ fontSize: 12.5, color: C.textFaint }}>Henter spørsmålene<LoadingDots /></div>
  }

  const disabledLook = { opacity: 0.5, cursor: 'not-allowed' }

  return (
    <div style={{ maxWidth: 720 }}>
      {loadErr && <div style={{ fontSize: 12, color: C.textMute, marginBottom: 10 }}>{loadErr}</div>}

      {draft.length === 0 ? (
        <div style={{ fontSize: 12.5, color: C.textMute, marginBottom: 4 }}>
          <div style={{ marginBottom: 6 }}>Banken har ingen egne spørsmål. Analysen viser disse standardspørsmålene:</div>
          <ul style={{ margin: '0 0 10px', paddingLeft: 18, color: C.textFaint, lineHeight: 1.6 }}>
            {builtIn.map((q, i) => <li key={i}>{q}</li>)}
          </ul>
        </div>
      ) : draft.map((q, i) => (
        <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
          <input
            value={q}
            onChange={e => edit(d => d.map((v, j) => (j === i ? e.target.value : v)))}
            placeholder="Skriv et spørsmål…"
            maxLength={300}
            aria-label={`Eksempelspørsmål ${i + 1}`}
            style={{ ...inp.text, flex: 1 }}
          />
          <button
            onClick={() => edit(d => d.filter((_, j) => j !== i))}
            disabled={busy}
            title="Fjern spørsmålet"
            aria-label={`Fjern spørsmål ${i + 1}`}
            style={{ ...btn.danger, display: 'inline-flex', alignItems: 'center' }}><TrashIcon /></button>
        </div>
      ))}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
        {draft.length === 0 && (
          <button onClick={() => edit(() => [...builtIn])} disabled={busy} style={{ ...btn.ghost }}
            title="Kopier standardspørsmålene inn som utgangspunkt">
            Rediger disse
          </button>
        )}
        <button
          onClick={() => edit(d => [...d, ''])}
          disabled={busy || full}
          title={full ? `Maks ${MAX_EXAMPLE_QUESTIONS} spørsmål` : 'Legg til et spørsmål'}
          style={{ ...btn.ghost, ...(busy || full ? disabledLook : {}) }}>
          + Legg til spørsmål
        </button>
        <button onClick={save} disabled={busy || !dirty}
          style={{ ...btn.primary, ...(busy || !dirty ? disabledLook : {}) }}>
          {busy ? 'Lagrer…' : 'Lagre spørsmålene'}
        </button>
        <button onClick={() => edit(() => saved)} disabled={busy || !touched}
          style={{ ...btn.ghost, ...(busy || !touched ? disabledLook : {}) }}>
          Forkast endringer
        </button>
        {dirty && !busy && <span style={{ fontSize: 12, color: C.warn }}>Ikke lagret</span>}
        {msg && <span style={{ fontSize: 12, color: C.success }}>{msg}</span>}
      </div>
      {err && <div style={{ fontSize: 12, color: C.danger, marginTop: 8 }}>{err}</div>}
    </div>
  )
}

// Pull reports that already exist in other banks into this one. The catalogue
// entry carries the whole document_store record, so posting it as JSON reuses
// the file on disk — nothing is uploaded twice, and the same document can serve
// several banks.
function AddExistingReports({ server, indexName, entries, onAdded, onClose }) {
  const [reports, setReports]   = useState(null)
  const [selected, setSelected] = useState(() => new Set())
  const [search, setSearch]     = useState('')
  const [busy, setBusy]         = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [result, setResult]     = useState(null)

  useEffect(() => {
    let cancelled = false
    const base = server.replace(/\/$/, '')
    apiFetch(`${base}/admin/reports`)
      .then(readJson)
      .then(d => { if (!cancelled) setReports(d.reports || []) })
      .catch(() => { if (!cancelled) setReports([]) })
    return () => { cancelled = true }
  }, [server])

  // The catalogue keys on url-or-basename; match the bank's own entries the
  // same way so what's already here is filtered out rather than offered again.
  const already = useMemo(() => {
    const set = new Set()
    for (const e of entries || []) {
      const k = e.url || (e.filnavn || '').replace(/\\/g, '/').split('/').pop()
      if (k) set.add(k.toLowerCase())
    }
    return set
  }, [entries])

  const available = useMemo(
    () => (reports || []).filter(r => !already.has((r.key || '').toLowerCase())),
    [reports, already])

  const chosen = available.filter(r => selected.has(r.key))
  const urlCount = chosen.filter(r => r.kind === 'url').length

  const add = async () => {
    setBusy(true)
    setProgress({ done: 0, total: chosen.length })
    const base = server.replace(/\/$/, '')
    const added = []
    const failed = []
    let skipped = 0
    for (let i = 0; i < chosen.length; i++) {
      setProgress({ done: i, total: chosen.length })
      const r = chosen[i]
      try {
        const res = await apiFetch(`${base}/admin/entries?index_name=${encodeURIComponent(indexName)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(r.entry),
        })
        if (res.status === 409) { skipped++; continue }
        const data = await readJson(res)
        if (data.entry) added.push(data.entry)
      } catch (e) {
        failed.push({ name: r.tittel || r.key, error: e.message })
      }
    }
    setProgress(p => ({ ...p, done: p.total }))
    setBusy(false)
    setResult({ added: added.length, skipped, failed })
    if (added.length) onAdded(added)
  }

  if (busy) {
    const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
    return (
      <div>
        <div style={{ fontSize: 13, color: C.text, fontWeight: 600, marginBottom: 8 }}>
          Legger til {Math.min(progress.done + 1, progress.total)} av {progress.total}
        </div>
        <div style={{ height: 6, borderRadius: 99, background: C.bg, overflow: 'hidden' }}>
          <div style={{
            height: '100%', background: C.accent,
            transform: `scaleX(${pct / 100})`, transformOrigin: 'left',
            transition: 'transform .2s ease-out',
          }} />
        </div>
      </div>
    )
  }

  if (result) {
    return (
      <div>
        <div style={{ fontSize: 13, color: C.text, fontWeight: 600, marginBottom: 6 }}>Ferdig</div>
        <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6 }}>
          {result.added} lagt til
          {result.skipped > 0 && ` · ${result.skipped} fantes fra før`}
          {result.failed.length > 0 && ` · ${result.failed.length} feilet`}
        </div>
        {result.failed.length > 0 && (
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12, color: C.danger, lineHeight: 1.6, maxHeight: 140, overflowY: 'auto' }}>
            {result.failed.map((f, i) => <li key={i}>{f.name}: {f.error}</li>)}
          </ul>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <button onClick={onClose} style={btn.primary}>Lukk</button>
        </div>
      </div>
    )
  }

  if (reports === null) {
    return <div style={{ fontSize: 13, color: C.textMute, display: 'inline-flex', alignItems: 'center' }}>Henter rapporter<LoadingDots /></div>
  }

  return (
    <div>
      <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6, marginBottom: 12 }}>
        Dokumenter som allerede finnes i andre dokumentbanker. De deler samme fil
        på serveren, så ingenting lastes opp på nytt.
        {available.length === 0 && ' Alle tilgjengelige rapporter ligger allerede i denne banken.'}
      </div>

      <ReportPicker
        reports={available}
        selected={selected}
        search={search}
        onSearch={setSearch}
        onToggle={(key) => setSelected(prev => {
          const next = new Set(prev)
          if (next.has(key)) next.delete(key); else next.add(key)
          return next
        })}
        onSelectAll={(keys) => setSelected(new Set(keys))}
        onClear={() => setSelected(new Set())}
      />

      {urlCount > 0 && (
        <div style={{
          marginTop: 10, padding: '9px 12px', borderRadius: 8,
          background: C.warnBg, border: `1px solid ${C.border}`,
          fontSize: 12.5, color: C.textMute, lineHeight: 1.6,
        }}>
          {urlCount} av valget er nettsider. De legges inn som lenker og hentes på
          nytt ved hver bygging — i motsetning til nye dokumentbanker, der slike
          kilder lastes ned til en fil med én gang.
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
        <button onClick={add} disabled={!chosen.length}
          style={{ ...btn.primary, ...(chosen.length ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
          {chosen.length ? `Legg til ${chosen.length} ${chosen.length === 1 ? 'rapport' : 'rapporter'}` : 'Ingen valgt'}
        </button>
        <button onClick={onClose} style={btn.ghost}>Avbryt</button>
      </div>
    </div>
  )
}

// A bank's storage key from the name the user typed: kept as typed when it is
// already a valid key, otherwise lower-cased with æ/ø/å spelled out, other
// accents stripped and anything else collapsed to "_".
// How long the URL download after creating a bank is followed, and how many
// failed polls in a row end it.
const MATERIALIZE_TIMEOUT_MS = 15 * 60 * 1000
const MATERIALIZE_MAX_FAILURES = 5

function bankKeyFromLabel(label) {
  if (/^[A-Za-z0-9_-]+$/.test(label)) return label
  return label.toLowerCase()
    .replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'aa')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function AdminView({ server, indexName, indexes, onSelectIndex, onBackToSearch, onIndexCreated, onIndexDeleted, onBankRenamed, onPendingChange, onBusyChange, registerRollback, onExamplesChanged, onDocsChanged }) {
  const bankName = useBankName()
  const [entries, setEntries] = useState(null)
  const [err, setErr] = useState('')
  const [adding, setAdding] = useState(false)
  // Key of the single row currently in edit mode (only one at a time).
  const [editingKey, setEditingKey] = useState(null)
  const [creatingIndex, setCreatingIndex] = useState(false)
  const [newIndexName, setNewIndexName] = useState('')
  const [createBusy, setCreateBusy] = useState(false)
  const [createErr, setCreateErr] = useState('')
  const [materializeStatus, setMaterializeStatus] = useState('')  // progress of URL→PDF download
  // Existing reports the new index can be seeded from.
  const [allReports, setAllReports] = useState(null)
  const [selectedKeys, setSelectedKeys] = useState(() => new Set())
  const [reportSearch, setReportSearch] = useState('')
  // Which analysetyper (query types) the new index should expose. Starts with
  // all of them; untick what this bank has no use for.
  const [selectedQTs, setSelectedQTs] = useState(() => new Set(defaultQueryTypeKeys()))

  // Load the catalogue of existing reports when the create-index form opens.
  useEffect(() => {
    if (!creatingIndex) return
    let cancelled = false
    setAllReports(null); setSelectedKeys(new Set()); setReportSearch('')
    setSelectedQTs(new Set(defaultQueryTypeKeys()))
    const base = server.replace(/\/$/, '')
    apiFetch(`${base}/admin/reports`)
      .then(readJson)
      .then(d => { if (!cancelled) setAllReports(d.reports || []) })
      .catch(() => { if (!cancelled) setAllReports([]) })
    return () => { cancelled = true }
  }, [creatingIndex, server])

  // Poll a materialize (URL→PDF) background job until it finishes, streaming a
  // human-readable status line. Resolves with the final summary, or with
  // { status: 'error' } once the job is gone, the server keeps failing or it
  // takes too long, or { status: 'cancelled' } when the panel goes away.
  const materializeStopRef = useRef(null)
  useEffect(() => () => materializeStopRef.current?.(), [])
  useEffect(() => { if (!creatingIndex) materializeStopRef.current?.() }, [creatingIndex])
  const pollMaterialize = (jobId) => new Promise((resolve) => {
    const base = server.replace(/\/$/, '')
    const deadline = Date.now() + MATERIALIZE_TIMEOUT_MS
    let last = 0
    let failures = 0
    let timer = null
    let finished = false
    let final = { status: 'done', converted: 0, failed: 0 }
    const finish = (summary) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      materializeStopRef.current = null
      resolve(summary)
    }
    materializeStopRef.current = () => finish({ status: 'cancelled' })
    const tick = async () => {
      if (finished) return
      try {
        const r = await apiFetch(`${base}/admin/reindex/${encodeURIComponent(jobId)}?last=${last}`)
        if (finished) return
        if (r.status === 404) {
          finish({ status: 'error', message: 'nedlastingsjobben finnes ikke lenger på serveren (den kan ha startet på nytt)' })
          return
        }
        const d = await readJson(r)
        if (finished) return
        failures = 0
        last = d.total ?? last
        for (const ev of (d.events || [])) {
          if (ev.event === 'start') setMaterializeStatus(`Laster ned ${ev.total} URL-kilde(r) som filer…`)
          else if (ev.event === 'entry_start') setMaterializeStatus(`Laster ned ${ev.index}/${ev.total}: ${ev.tittel || ev.url}`)
          else if (ev.event === 'entry_done') setMaterializeStatus(`Lastet ned ${ev.index}/${ev.total}: ${ev.tittel || ev.url}`)
          else if (ev.event === 'entry_failed') setMaterializeStatus(`Hoppet over ${ev.index}/${ev.total}: ${ev.tittel || ev.url}`)
          else if (ev.event === 'done') final = { status: 'done', converted: ev.converted || 0, failed: ev.failed || 0 }
          else if (ev.event === 'error') final = { status: 'error', message: ev.message }
        }
        if (d.status === 'done' || d.status === 'error') { finish(final); return }
      } catch (e) {
        // Transient (a 502 or a dropped connection) — retry a few times.
        if (++failures > MATERIALIZE_MAX_FAILURES) {
          finish({ status: 'error', message: `får ikke kontakt med serveren (${e.message})` })
          return
        }
      }
      if (Date.now() > deadline) {
        finish({ status: 'error', message: 'nedlastingen tok for lang tid. Den kan fortsatt pågå på serveren — åpne panelet igjen senere og se på listen' })
        return
      }
      timer = setTimeout(tick, 800)
    }
    tick()
  })

  const submitNewIndex = async (e) => {
    e?.preventDefault?.()
    const label = newIndexName.trim().split(/\s+/).join(' ')
    if (!label) { setCreateErr('Navn må fylles ut'); return }
    // The key names the bank's folders and files on the server, so it is kept
    // to [A-Za-z0-9_-]; what the user typed becomes the name people see.
    const name = bankKeyFromLabel(label)
    if (!name) {
      setCreateErr('Navnet må inneholde minst én bokstav eller ett tall')
      return
    }
    // The server reserves keys starting with «_» for its own use.
    if (name.startsWith('_')) {
      setCreateErr('Navnet kan ikke begynne med understrek (_).')
      return
    }
    setCreateBusy(true); setCreateErr(''); setMaterializeStatus('')
    try {
      const base = server.replace(/\/$/, '')
      const chosen = (allReports || []).filter(r => selectedKeys.has(r.key)).map(r => r.entry)
      const query_types = QUERY_TYPES.filter(qt => selectedQTs.has(qt.key)).map(qt => qt.key)
      const res  = await apiFetch(`${base}/admin/indexes`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, entries: chosen, query_types }),
      })
      const data = await readJson(res)

      if (label !== name) {
        const lres = await apiFetch(`${base}/admin/bank-labels/${encodeURIComponent(name)}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ label }),
        })
        const ldata = await readJson(lres).catch(e => ({ error: e.message }))
        if (lres.ok) {
          onBankRenamed?.(name, ldata.label)
        } else {
          onIndexCreated?.(name)
          setCreateErr(`Dokumentbanken ble opprettet som «${name}», men visningsnavnet kunne ikke lagres: ${ldata.error || lres.statusText}`)
          return  // keep the dialog open so the message is visible
        }
      }

      // Seeded URL sources are downloaded into data/<index>/ as PDFs in the
      // background. Show progress, then finalize. The index exists regardless.
      if (data.materialize_job_id) {
        setMaterializeStatus('Forbereder nedlasting av URL-kilder…')
        const summary = await pollMaterialize(data.materialize_job_id)
        onIndexCreated?.(name)
        if (summary.status === 'cancelled') return
        if (summary.status === 'error') {
          setCreateErr(`Dokumentbanken ble opprettet, men nedlasting av URL-kilder feilet: ${summary.message}`)
          setMaterializeStatus('')
          return  // keep the dialog open so the message is visible
        }
        if (summary.failed > 0) {
          setMaterializeStatus(`Dokumentbanken ble opprettet. ${summary.converted} kilde(r) lastet ned, ${summary.failed} feilet (utilgjengelige for serveren — beholdes som URL). Bygg den med «Oppdater dokumentbanken».`)
          return  // keep the dialog open so the summary is visible
        }
      } else {
        onIndexCreated?.(name)
      }
      setCreatingIndex(false); setNewIndexName(''); setMaterializeStatus('')
    } catch (e) {
      setCreateErr(e.message)
    } finally {
      setCreateBusy(false)
    }
  }

  // What the next build would change, straight from the server's ingest
  // manifest. Session state would be a poorer answer: it can't see documents
  // left unbuilt in an earlier session, and would call a never-built bank
  // "unchanged".
  const [unbuiltKeys, setUnbuiltKeys] = useState(() => new Set())
  const [toPrune, setToPrune] = useState(0)
  const [listLoading, setListLoading] = useState(true)
  const [waiting, setWaiting] = useState('')

  const [seedOpen, setSeedOpen] = useState(false)

  // Deleting a bank: open, the name typed to confirm, and the in-flight state.
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteName, setDeleteName] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteErr, setDeleteErr]   = useState('')

  // Renaming a bank changes only the name people see; its key stays, since it
  // names the folders and file paths the bank is stored under.
  const [renameOpen, setRenameOpen]   = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [renameBusy, setRenameBusy]   = useState(false)
  const [renameErr, setRenameErr]     = useState('')

  const renameBank = async (e) => {
    e.preventDefault()
    setRenameBusy(true); setRenameErr('')
    try {
      const base = server.replace(/\/$/, '')
      const res = await apiFetch(`${base}/admin/bank-labels/${encodeURIComponent(indexName)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: renameValue }),
      })
      const data = await readJson(res)
      onBankRenamed?.(indexName, data.label)
      setRenameOpen(false)
    } catch (err) {
      setRenameErr(err.message)
    } finally {
      setRenameBusy(false)
    }
  }

  const deleteBank = async () => {
    setDeleteBusy(true); setDeleteErr('')
    try {
      const base = server.replace(/\/$/, '')
      const q = encodeURIComponent(indexName)
      // The endpoint wants the name twice — a mistargeted call fails instead of
      // wiping the wrong bank.
      const res = await apiFetch(`${base}/admin/indexes?index_name=${q}&confirm=${q}`, { method: 'DELETE' })
      const data = await readJson(res)
      setDeleteOpen(false)
      setDeleteName('')
      // The bank is gone, so nothing about it is pending any more.
      onPendingChange?.(false)
      baselineRef.current = null
      const kept = data.removed?.kept_files || 0
      if (kept > 0) {
        window.alert(`«${bankName(indexName)}» er slettet. ${kept} ${kept === 1 ? 'fil ble' : 'filer ble'} `
          + 'beholdt på serveren fordi andre dokumentbanker bruker dem.')
      }
      onIndexDeleted?.(indexName, data.removed)
    } catch (e) {
      setDeleteErr(e.message)
    } finally {
      setDeleteBusy(false)
    }
  }

  const refreshPending = useCallback(async () => {
    if (!indexName) { setUnbuiltKeys(new Set()); setToPrune(0); return }
    try {
      const base = server.replace(/\/$/, '')
      const res = await fetchWithRetry(
        `${base}/admin/reindex/pending?index_name=${encodeURIComponent(indexName)}`)
      if (!res?.ok) return
      const data = await readJson(res)
      setUnbuiltKeys(new Set(data.to_ingest || []))
      setToPrune(data.to_prune || 0)
    } catch { /* the panel still works without the flags */ }
  }, [server, indexName])

  const load = useCallback(async () => {
    // No bank at all — after deleting the last one. Show an empty list rather
    // than leaving the previous bank's rows on screen.
    // Only the latest request may touch state: a slow answer for the bank the
    // user just left must not land on (or become the snapshot of) this one.
    const seq = ++loadSeqRef.current
    const stale = () => seq !== loadSeqRef.current
    if (!indexName) { setEntries([]); setListLoading(false); setErr(''); return }
    const forIndex = indexName
    setErr('')
    setWaiting('')
    setListLoading(true)
    try {
      const base = server.replace(/\/$/, '')
      const res = await fetchWithRetry(
        `${base}/admin/entries?index_name=${encodeURIComponent(forIndex)}`,
        undefined,
        { onWait: (i, n) => { if (!stale()) setWaiting(`Får ikke kontakt med serveren — prøver igjen (${i}/${n})…`) } },
      )
      const data = await readJson(res).catch(e => e)
      if (stale()) return
      if (data instanceof Error) throw data
      const list = data.entries || []
      // The first list we see is the committed state. Closing without building
      // restores it, so the panel behaves like an edit session you can discard.
      // The snapshot carries its bank so a rollback can refuse any other.
      if (baselineRef.current === null) baselineRef.current = { index: forIndex, list }
      setEntries(list)
      setWaiting('')
    } catch (e) {
      if (stale()) return
      // The browser's own wording for an unreachable host says nothing useful.
      const offline = e instanceof ApiError && e.status === 0
      setErr(offline
        ? 'Får ikke kontakt med serveren. Den kan fortsatt være i ferd med å starte — prøv igjen om litt.'
        : e.message)
      setEntries([])
      setWaiting('')
    }
    finally { if (!stale()) setListLoading(false) }
  }, [server, indexName])

  // Switching bank starts a fresh session: the snapshot below belongs to one
  // list only, and reusing it across banks would restore the wrong documents.
  useEffect(() => {
    baselineRef.current = null
    touchedRef.current = new Set()
    setDirty(false)
  }, [indexName])

  useEffect(() => { load() }, [load])

  // Every mutation replaces the entries array, so this covers adds, edits and
  // deletes without each call site having to remember.
  useEffect(() => { refreshPending() }, [entries, refreshPending])

  // Undo the list changes this session made (adds, imports and deletes) since
  // the panel opened. Only the keys this session touched are considered, so
  // documents another admin added or edited meanwhile are left alone, and
  // metadata edits (which apply at once, see handleSaved) are kept.
  // Returns { ok, message }: the caller reports a failure instead of leaving.
  const rollback = useCallback(async () => {
    const snap = baselineRef.current
    const touched = [...touchedRef.current]
    if (!touched.length) return { ok: true }
    if (!snap || snap.index !== indexName) {
      return {
        ok: false,
        message: 'Endringene ble ikke angret: panelet vet ikke sikkert hvordan listen '
          + `i «${indexName}» så ut da du startet. Ingenting er endret på serveren. `
          + 'Kontroller listen, og kjør «Bygg dokumentbanken» eller rett opp for hånd.',
      }
    }
    const target = snap.index
    const base = server.replace(/\/$/, '')
    const entryUrl = (key) =>
      `${base}/admin/entries?index_name=${encodeURIComponent(target)}`
      + (key ? `&key=${encodeURIComponent(key)}` : '')

    let current
    try {
      const res = await apiFetch(entryUrl())
      const data = await readJson(res)
      current = data.entries || []
    } catch (e) {
      return {
        ok: false,
        message: `Kunne ikke hente dokumentlisten for å angre endringene (${e.message}). `
          + 'Ingenting er angret. Prøv å lukke panelet igjen om litt.',
      }
    }

    const baseMap = new Map(snap.list.map(e => [entryKey(e), e]))
    const curMap  = new Map(current.map(e => [entryKey(e), e]))
    const jobs = []
    for (const key of touched) {
      const was = baseMap.get(key)
      const now = curMap.get(key)
      if (now && !was) jobs.push({ kind: 'del', key, label: now.tittel || key })
      else if (was && !now) jobs.push({ kind: 'add', key, entry: was, label: was.tittel || key })
      // Deleted and added again under the same key (the same file name): put
      // the original entry back over the replacement.
      else if (was && now && JSON.stringify(was) !== JSON.stringify(now)) {
        jobs.push({ kind: 'put', key, entry: was, label: was.tittel || key })
      }
    }
    if (!jobs.length) { touchedRef.current = new Set(); return { ok: true } }

    const failed = []
    setRestoring({ done: 0, total: jobs.length })
    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i]
      setRestoring({ done: i, total: jobs.length })
      try {
        const res = job.kind === 'del'
          ? await apiFetch(entryUrl(job.key), { method: 'DELETE' })
          : await apiFetch(job.kind === 'put' ? entryUrl(job.key) : entryUrl(), {
            method: job.kind === 'put' ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(job.entry),
          })
        // Already undone (by an earlier attempt or another admin): the entry is
        // gone (404 on delete) or back (409 on re-add).
        const alreadyDone = (job.kind === 'del' && res.status === 404)
          || (job.kind === 'add' && res.status === 409)
        if (!res.ok && !alreadyDone) throw new Error(res.statusText || `HTTP ${res.status}`)
        touchedRef.current.delete(job.key)
      } catch {
        // Keep going — a partial restore beats stopping halfway — but say so.
        failed.push(job.label)
      }
    }
    setRestoring(null)
    // An upload under an existing file name replaced the file on the server;
    // the entry is back, but the file may be the new one.
    const replaced = jobs.filter(j => j.kind === 'put' && !failed.includes(j.label)).map(j => j.label)
    const notice = replaced.length
      ? 'Oppføringene er satt tilbake. Merk: disse ble lastet opp på nytt med samme filnavn, '
        + 'og filen på serveren kan være den nye:\n' + replaced.map(t => `• ${t}`).join('\n')
      : ''
    if (!failed.length) return { ok: true, notice }
    load()
    return {
      ok: false,
      message: `${failed.length} av ${jobs.length} endringer kunne ikke angres:\n`
        + failed.map(t => `• ${t}`).join('\n')
        + '\n\nPanelet blir stående åpent. Kontroller listen og prøv igjen.',
    }
  }, [server, indexName, load])

  // App owns the close button and the confirm, so it needs a handle on this.
  useEffect(() => {
    if (!registerRollback) return
    registerRollback(rollback)
    return () => registerRollback(null)
  }, [registerRollback, rollback])

  // The file picker runs first, straight off the button click, and its result
  // seeds the form — so adding a document never starts on an empty screen.
  const addFilesRef = useRef(null)
  const [pendingFiles, setPendingFiles] = useState(null)
  // AddEntryForm reads its files once, on mount — a fresh pick has to remount it.
  const [pickSeq, setPickSeq] = useState(0)
  // The OS file dialog can take a moment to appear, and .click() returns long
  // before it does — without this the button looks like it ignored the press.
  const [picking, setPicking] = useState(false)

  // The dialog closing is the only reliable end signal across browsers:
  // `cancel` isn't fired everywhere, but the window always regains focus. The
  // delay lets a file selection's own change event settle first.
  useEffect(() => {
    if (!picking) return
    let timer = null
    const onFocus = () => { timer = setTimeout(() => setPicking(false), 500) }
    window.addEventListener('focus', onFocus)
    // If the dialog never opened, the window never lost focus and no focus
    // event is coming — release the button rather than leave it stuck.
    const failsafe = setTimeout(() => setPicking(false), 60000)
    return () => {
      window.removeEventListener('focus', onFocus)
      clearTimeout(failsafe)
      if (timer) clearTimeout(timer)
    }
  }, [picking])

  const selectIndex = (name) => {
    if (name === indexName) return
    if (dirty && !window.confirm(
      `Endringene i «${indexName}» er ikke bygget inn i dokumentbanken.\n\n`
      + 'Bytter du nå, blir de stående som de er — de kan ikke angres senere.\n\n'
      + 'Bytte dokumentbank likevel?'
    )) return
    onPendingChange?.(false)
    onSelectIndex?.(name)
  }

  // The committed list, captured on first load as { index, list } — see rollback().
  const baselineRef = useRef(null)
  // Keys this session added or deleted: the only ones rollback() may touch.
  const touchedRef = useRef(new Set())
  const loadSeqRef = useRef(0)
  // Which long job is running, if any: 'build' | 'import'. Everything outside
  // the running job is locked so the two can't be started against each other.
  const [runningJob, setRunningJob] = useState(null)
  const onBuildBusy  = useCallback(b => setRunningJob(b ? 'build' : null), [])
  const onImportBusy = useCallback(b => setRunningJob(b ? 'import' : null), [])
  useEffect(() => { onBusyChange?.(!!runningJob) }, [runningJob, onBusyChange])

  // Mirrors what we've told App: changes the build hasn't picked up yet.
  const [dirty, setDirty] = useState(false)
  const markDirty = () => { setDirty(true); onPendingChange?.(true) }
  const [restoring, setRestoring] = useState(null)   // { done, total }

  // Metadata is labels, not text: the server writes an edit straight onto the
  // document's nodes, so it applies at once and nothing is left for the build.
  const handleSaved   = (updated) => {
    setEntries(es => es.map(e => entryKey(e) === entryKey(updated) ? updated : e))
  }

  // Pages per document, read off the built index. The list itself knows how
  // many documents there are, not how much material that is.
  const [pageStats, setPageStats] = useState(null)
  useEffect(() => {
    if (!indexName || !entries) return
    let cancelled = false
    const base = server.replace(/\/$/, '')
    apiFetch(`${base}/admin/entries/stats?index_name=${encodeURIComponent(indexName)}`)
      .then(readJson)
      .then(d => { if (!cancelled) setPageStats(d.pages || {}) })
      .catch(() => { if (!cancelled) setPageStats({}) })   // an older server, or none
    return () => { cancelled = true }
  }, [server, indexName, entries])

  // Narrowing the list is a way of reading it, not a change to it: the build,
  // the pending count and the warnings all keep working on the whole list.
  const [listFilter, setListFilter] = useState(NO_LIST_FILTER)

  // A filter from the previous bank would hide everything in this one. Cleared
  // during render rather than in an effect, which would show the empty list first.
  const [filterBank, setFilterBank] = useState(indexName)
  if (filterBank !== indexName) {
    setFilterBank(indexName)
    setListFilter(NO_LIST_FILTER)
  }

  const filterValues = useMemo(() => {
    const out = {}
    for (const f of LIST_FILTERS) {
      if (f.kind !== 'value') continue
      const seen = new Set()
      let blanks = false
      for (const e of (entries || [])) {
        const v = e?.[f.key]
        if (v == null || String(v).trim() === '') blanks = true
        else seen.add(String(v).trim())
      }
      const values = [...seen].sort((a, b) => (
        f.key === 'publisert_arstall' ? Number(b) - Number(a) : a.localeCompare(b, 'no')
      ))
      out[f.key] = { values, blanks }
    }
    return out
  }, [entries])

  const filterActive = LIST_FILTERS.some(f => listFilter[f.key])
  const shownEntries = useMemo(() => (entries || []).filter(e => (
    LIST_FILTERS.every(f => listFilterMatch(e, f, listFilter[f.key]))
  )), [entries, listFilter])

  // Counted over what the list shows, so a filtered list sums its own rows.
  const shownPages = useMemo(() => {
    let sum = 0
    let unknown = 0
    for (const e of shownEntries) {
      const p = pageStats?.[entryKey(e)]
      if (p > 0) sum += p
      else unknown++
    }
    return { sum, unknown }
  }, [pageStats, shownEntries])

  // The categories this bank already uses, offered while editing so the values
  // stay consistent without being locked to a fixed list.
  const categories = useMemo(() => [...new Set(
    (entries || []).map(e => (e.dokumentkategori || '').trim()).filter(Boolean)
  )].sort((a, b) => a.localeCompare(b, 'no')), [entries])
  const handleDeleted = (key) => {
    touchedRef.current.add(key)
    setEntries(es => es.filter(e => entryKey(e) !== key))
    // The document leaves the dokumentbank on the next build, so until then
    // this is a pending change like any other.
    markDirty()
  }

  const markNew = () => markDirty()
  const handleImported = (added)  => {
    for (const e of added) touchedRef.current.add(entryKey(e))
    setEntries(es => [...(es || []), ...added]); markNew()
  }

  return (
    <div>
      {restoring && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 500,
          background: 'rgba(15,23,42,0.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{ ...card, padding: '1.25rem 1.5rem', width: 'min(380px, 86vw)', textAlign: 'center' }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 8 }}>
              Tilbakestiller listen<LoadingDots />
            </div>
            <div style={{ fontSize: 12.5, color: C.textMute }}>
              {restoring.done} av {restoring.total} endringer angret
            </div>
          </div>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ fontSize: 20, fontWeight: 600, color: C.text }}>Administrer dokumentbank</div>
            <InfoButton
              title="Legge til et dokument"
              paragraphs={ADD_DOC_HELP.intro}
              steps={ADD_DOC_HELP.steps}
              footnote={ADD_DOC_HELP.footnote}
            />
          </div>
        </div>
        <button onClick={onBackToSearch} title="Lukk" aria-label="Lukk" disabled={!!runningJob} style={{
          border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
          borderRadius: 8, width: 28, height: 28, fontSize: 17, lineHeight: 1,
          flexShrink: 0, cursor: runningJob ? 'not-allowed' : 'pointer',
          opacity: runningJob ? 0.4 : 1,
        }}>×</button>
      </div>

      {/* Hidden while the new-bank form is up: picking a different bank there
          has no bearing on the one being created. */}
      {!creatingIndex && (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16, ...lockedWhile(!!runningJob) }} inert={!!runningJob || undefined} aria-disabled={!!runningJob || undefined}>
        <label htmlFor="admin-index" style={{ fontSize: 13, color: C.textMute }}>Dokumentbank:</label>
        <select
          id="admin-index"
          value={indexName || ''}
          onChange={e => selectIndex(e.target.value)}
          disabled={!indexes?.length}
          style={{
            padding: '6px 10px', fontSize: 13, fontFamily: 'inherit', fontWeight: 600,
            border: `1px solid ${C.border}`, borderRadius: 8,
            background: C.surface, color: C.text, cursor: 'pointer', maxWidth: 320,
          }}>
          {!indexName && <option value="">—</option>}
          {(indexes || []).map(n => <option key={n} value={n}>{bankName(n)}</option>)}
        </select>
        <span style={{ fontSize: 13, color: C.textFaint }}>
          {entries == null ? '' : `${entries.length} oppføringer`}
        </span>
        <button
          onClick={() => { setRenameOpen(true); setRenameValue(bankName(indexName)); setRenameErr('') }}
          disabled={!indexName}
          title={indexName ? 'Endre navnet dokumentbanken vises med' : 'Ingen dokumentbank valgt'}
          style={{ ...btn.ghost, ...(indexName ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
          Gi nytt navn
        </button>
        <button onClick={() => { setCreatingIndex(true); setCreateErr(''); setNewIndexName('') }} style={btn.ghost}>+ Ny dokumentbank</button>
        <button
          onClick={() => { setDeleteOpen(true); setDeleteName(''); setDeleteErr('') }}
          disabled={!indexName}
          title={indexName ? `Slett «${bankName(indexName)}» permanent` : 'Ingen dokumentbank valgt'}
          style={{ ...btn.danger, ...(indexName ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
          Slett dokumentbank
        </button>
      </div>
      )}

      <Modal
        open={renameOpen}
        onClose={() => { if (!renameBusy) setRenameOpen(false) }}
        title="Gi nytt navn"
        subtitle={bankName(indexName)}
        width={460}>
        <form onSubmit={renameBank}>
          <label htmlFor="rename-bank" style={{ display: 'block', fontSize: 13, color: C.textMute, marginBottom: 6 }}>
            Navnet dokumentbanken vises med:
          </label>
          <input
            id="rename-bank"
            autoFocus
            value={renameValue}
            onChange={e => setRenameValue(e.target.value)}
            disabled={renameBusy}
            maxLength={80}
            style={{
              width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8,
              border: `1.5px solid ${C.borderHi}`, background: C.surface, color: C.text,
              fontSize: 14, fontFamily: 'inherit', outline: 'none',
            }}
          />
          <div style={{ fontSize: 11.5, color: C.textFaint, marginTop: 6, lineHeight: 1.5 }}>
            Den tekniske nøkkelen <code>{indexName}</code> beholdes, så dokumenter, filer og tidligere
            analyser henger fortsatt sammen. Tomt felt gir banken nøkkelen som navn igjen.
          </div>
          {renameErr && <div style={{ fontSize: 12, color: C.danger, marginTop: 10 }}>{renameErr}</div>}
          <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
            <button type="submit" disabled={renameBusy} style={btn.primary}>
              {renameBusy ? <>Lagrer<LoadingDots /></> : 'Lagre'}
            </button>
            <button type="button" onClick={() => setRenameOpen(false)} disabled={renameBusy} style={btn.ghost}>Avbryt</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={seedOpen}
        onClose={() => setSeedOpen(false)}
        title="Legg til eksisterende rapporter"
        subtitle={bankName(indexName)}
        width={640}>
        {seedOpen && (
          <AddExistingReports
            server={server}
            indexName={indexName}
            entries={entries}
            onAdded={handleImported}
            onClose={() => setSeedOpen(false)}
          />
        )}
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => { if (!deleteBusy) setDeleteOpen(false) }}
        title="Slett dokumentbank"
        subtitle={bankName(indexName)}
        width={520}>
        <div style={{
          padding: '10px 12px', borderRadius: 8, marginBottom: 14,
          background: C.dangerBg, border: `1px solid ${C.danger}`,
          fontSize: 13, color: C.text, lineHeight: 1.6,
        }}>
          <strong>Dette kan ikke angres.</strong> Alt som hører til «{bankName(indexName)}» slettes permanent:
          <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
            <li>{entries == null ? 'alle' : entries.length} oppføringer i dokumentlisten</li>
            <li>opplastede filer på serveren som ingen annen dokumentbank bruker</li>
            <li>den bygde dokumentbanken (vektorindeksen) og kopiene i skylagringen</li>
          </ul>
        </div>

        <label htmlFor="delete-confirm" style={{ display: 'block', fontSize: 13, color: C.textMute, marginBottom: 6 }}>
          Skriv <strong style={{ color: C.text }}>{indexName}</strong> for å bekrefte:
        </label>
        <input
          id="delete-confirm"
          autoFocus
          value={deleteName}
          onChange={e => setDeleteName(e.target.value)}
          disabled={deleteBusy}
          spellCheck={false}
          style={{
            width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8,
            border: `1.5px solid ${C.borderHi}`, background: C.surface, color: C.text,
            fontSize: 14, fontFamily: 'monospace', outline: 'none',
          }}
        />

        {deleteErr && <div style={{ fontSize: 12, color: C.danger, marginTop: 10 }}>{deleteErr}</div>}

        <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
          <button
            onClick={deleteBank}
            disabled={deleteBusy || deleteName !== indexName}
            style={{
              ...btn.danger,
              ...(deleteBusy || deleteName !== indexName
                ? { opacity: 0.5, cursor: 'not-allowed' }
                : { background: C.danger, color: '#fff', borderColor: C.danger }),
            }}>
            {deleteBusy ? <>Sletter<LoadingDots /></> : 'Slett permanent'}
          </button>
          <button onClick={() => setDeleteOpen(false)} disabled={deleteBusy} style={btn.ghost}>Avbryt</button>
        </div>
      </Modal>

      {creatingIndex && (
        <form onSubmit={submitNewIndex} style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 8 }}>Ny dokumentbank</div>
          <div style={{ fontSize: 12, color: C.textMute, marginBottom: 10 }}>
            Gi dokumentbanken et navn, velg hvilke analyser den skal tilby, og eventuelt
            rapporter den skal inneholde fra eksisterende rapporter. Bygg den med «Oppdater dokumentbanken» etterpå.
          </div>
          <input
            autoFocus
            value={newIndexName}
            onChange={(e) => setNewIndexName(e.target.value)}
            placeholder="f.eks. Helsenorge-artikler"
            disabled={createBusy}
            style={{
              width: '100%', padding: '8px 10px', fontSize: 13, fontFamily: 'inherit',
              border: `1px solid ${C.border}`, borderRadius: 6, background: C.surface, color: C.text,
              marginBottom: 12,
            }}
          />

          {/* Pick which analysetyper this index should expose */}
          <QueryTypePicker
            selected={selectedQTs}
            onToggle={(key) => setSelectedQTs(prev => {
              const next = new Set(prev)
              if (next.has(key)) next.delete(key); else next.add(key)
              return next
            })}
          />

          {/* Pick existing reports to seed the index with */}
          <ReportPicker
            reports={allReports}
            selected={selectedKeys}
            search={reportSearch}
            onSearch={setReportSearch}
            onToggle={(key) => setSelectedKeys(prev => {
              const next = new Set(prev)
              if (next.has(key)) next.delete(key); else next.add(key)
              return next
            })}
            onSelectAll={(keys) => setSelectedKeys(new Set(keys))}
            onClear={() => setSelectedKeys(new Set())}
          />

          {createErr && <div style={{ fontSize: 12, color: C.danger, margin: '8px 0' }}>{createErr}</div>}
          {materializeStatus && <div style={{ fontSize: 12, color: C.textMute, margin: '8px 0' }}>{materializeStatus}</div>}
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button type="submit" disabled={createBusy} style={btn.primary}>
              {createBusy ? (materializeStatus ? 'Laster ned kilder…' : 'Oppretter…') : (selectedKeys.size ? `Opprett med ${selectedKeys.size} rapport(er)` : 'Opprett')}
            </button>
            <button type="button" onClick={() => { setCreatingIndex(false); setMaterializeStatus('') }} disabled={createBusy} style={btn.ghost}>
              {(!createBusy && (materializeStatus || createErr)) ? 'Lukk' : 'Avbryt'}
            </button>
          </div>
        </form>
      )}

      {/* Original-index editing — hidden while the new-index dialog is open so
          "Ny dokumentbank" shows only its own form. */}
      {!creatingIndex && (
        <>
          <StepSection
            locked={runningJob === 'build'}
            step={1}
            title="Registrer dokumentene"
            description="Legg til, rediger og slett oppføringer i listen. Her lagres dokumentet og metadataene om det — innholdet blir ikke søkbart før steg 2 er kjørt."
            action={
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
                <input
                  ref={addFilesRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx,.pptx,.ppt"
                  style={{ display: 'none' }}
                  onChange={e => {
                    const picked = Array.from(e.target.files || [])
                    e.target.value = ''
                    setPicking(false)
                    if (picked.length) {
                      setPendingFiles(picked)
                      setPickSeq(n => n + 1)
                      setAdding(true)
                    }
                  }}
                  onCancel={() => setPicking(false)}
                />
                <button
                  onClick={() => { setPicking(true); addFilesRef.current?.click() }}
                  disabled={picking || !indexName}
                  style={{
                    ...btn.primary,
                    ...(picking ? { opacity: 0.7, cursor: 'wait' } : {}),
                    ...(!indexName ? { opacity: 0.5, cursor: 'not-allowed' } : {}),
                  }}>
                  {picking ? <>Åpner filvelger<LoadingDots /></> : '+ Legg til dokument(er)'}
                </button>
                <button
                  onClick={() => setSeedOpen(true)}
                  disabled={!indexName}
                  title="Hent inn dokumenter som allerede finnes i andre dokumentbanker"
                  style={{ ...btn.ghost, ...(indexName ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
                  + Fra andre dokumentbanker
                </button>
              </div>
            }>
            {adding && (
              <AddEntryForm key={pickSeq} server={server} indexName={indexName} entries={entries}
                initialFiles={pendingFiles}
                onBusyChange={onImportBusy}
                onImported={handleImported}
                onClose={() => { setAdding(false); setPendingFiles(null) }} />
            )}

            {waiting && !err && (
              <div style={{
                ...card, padding: '0.75rem 1rem', marginBottom: 12,
                fontSize: 13, color: C.textMute, display: 'flex', alignItems: 'center', gap: 8,
              }}>
                <LoadingDots />{waiting}
              </div>
            )}
            {err && (
              <div style={{ ...card, padding: '0.75rem 1rem', marginBottom: 12, fontSize: 13, color: C.danger, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <span>Feil ved lasting: {err}</span>
                <button onClick={load} style={btn.ghost}>Prøv igjen</button>
              </div>
            )}

            <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '10px 14px', background: C.bg, borderBottom: `1px solid ${C.border}`,
                display: 'grid', gridTemplateColumns: LIST_COLUMNS, gap: 12, fontSize: 12, color: C.textMute, fontWeight: 500 }}>
                {LIST_FILTERS.map(f => {
                  const on = !!listFilter[f.key]
                  const set = e => setListFilter(prev => ({ ...prev, [f.key]: e.target.value }))
                  // The heading is uppercase with letter-spacing; the control
                  // inside it opts out, or the values become hard to read.
                  const control = {
                    width: '100%', marginTop: 5, padding: '3px 4px', boxSizing: 'border-box',
                    fontSize: 11.5, fontFamily: 'inherit', fontWeight: 500,
                    textTransform: 'none', letterSpacing: 0,
                    border: `1px solid ${on ? C.accent : C.border}`,
                    borderRadius: 6, background: C.surface,
                    color: on ? C.accent : C.text,
                  }
                  return (
                    <div key={f.key}>
                      <div>{f.label}</div>
                      {f.kind === 'text' ? (
                        <input
                          type="search"
                          value={listFilter[f.key]}
                          onChange={set}
                          disabled={!entries?.length}
                          placeholder="Søk…"
                          aria-label={`Søk i ${f.label.toLowerCase()}`}
                          title={`Vis bare dokumenter med dette i ${f.label.toLowerCase()}`}
                          style={control}
                        />
                      ) : (
                        <select
                          value={listFilter[f.key]}
                          onChange={set}
                          disabled={!entries?.length}
                          aria-label={`Filtrer på ${f.label.toLowerCase()}`}
                          title={`Filtrer listen på ${f.label.toLowerCase()}`}
                          style={{ ...control, cursor: entries?.length ? 'pointer' : 'not-allowed' }}>
                          <option value="">Alle</option>
                          {f.kind === 'source'
                            ? SOURCE_KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)
                            : filterValues[f.key].values.map(v => <option key={v} value={v}>{v}</option>)}
                          {f.kind === 'value' && filterValues[f.key].blanks && (
                            <option value={BLANK_VALUE}>(ikke satt)</option>
                          )}
                        </select>
                      )}
                    </div>
                  )
                })}
                <div style={{ textAlign: 'right' }}>Handling</div>
              </div>
              {listLoading && entries != null && (
                <div style={{
                  padding: '8px 14px', borderBottom: `1px solid ${C.border}`,
                  background: C.accentBg, fontSize: 12.5, color: C.accent, fontWeight: 500,
                  display: 'flex', alignItems: 'center',
                }}>
                  Oppdaterer listen<LoadingDots />
                </div>
              )}
              {entries == null ? (
                <ListLoading />
              ) : entries.length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: 13, color: C.textFaint }}>Ingen oppføringer ennå.</div>
              ) : shownEntries.length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: 13, color: C.textFaint }}>
                  Ingen dokumenter passer filteret.{' '}
                  <button onClick={() => setListFilter(NO_LIST_FILTER)} style={{
                    background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                    color: C.accent, fontSize: 13, fontFamily: 'inherit', textDecoration: 'underline',
                  }}>Nullstill filteret</button>
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <tbody>
                    {shownEntries.map((entry, i) => (
                      <AdminEntryRow key={entryKey(entry) || i}
                        entry={entry} server={server} indexName={indexName}
                        onSaved={handleSaved} onDeleted={handleDeleted} onChanged={load}
                        editingKey={editingKey} setEditingKey={setEditingKey}
                        categories={categories}
                        unbuilt={unbuiltKeys.has(entryKey(entry))} />
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, color: C.textMute }}>
                  {filterActive
                    ? `Viser ${shownEntries.length} av ${entries?.length ?? 0} dokumenter`
                    : `${shownEntries.length} ${shownEntries.length === 1 ? 'dokument' : 'dokumenter'}`}
                  {shownPages.sum > 0 && (
                    ` · anslagsvis ${shownPages.sum.toLocaleString('nb-NO')} sider`
                  )}
                  {shownPages.unknown > 0 && shownEntries.length > 0 && (
                    shownPages.sum > 0
                      ? ` (uten sidetall: ${shownPages.unknown})`
                      : ' · sidetall kommer når dokumentbanken er bygget'
                  )}
                </span>
                {filterActive && (
                  <button onClick={() => setListFilter(NO_LIST_FILTER)} style={btn.ghost}>Nullstill filter</button>
                )}
              </div>
              <button
                onClick={() => downloadEntriesCsv(shownEntries, indexName)}
                disabled={shownEntries.length === 0}
                title={filterActive
                  ? `Last ned de ${shownEntries.length} dokumentene filteret viser, som CSV`
                  : 'Last ned listen som CSV — klar for import som Teams-/Microsoft-liste'}
                style={{ ...btn.ghost, ...(shownEntries.length ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
                ⭳ Eksporter {filterActive ? 'utvalget' : 'listen'} til CSV
              </button>
            </div>
          </StepSection>

          <StepSection
            locked={runningJob === 'import'}
            step={2}
            title="Bygg dokumentbanken"
            description="Her tas endringene i listen i bruk: nye dokumenter leses, deles opp i tekstbiter og bygges inn i vektorindeksen, og slettede dokumenter fjernes fra den. Først når dette er gjort gjelder listen for analysene."
          >
            <ReindexPanel server={server} indexName={indexName}
              onBusyChange={onBuildBusy}
              onRepaired={refreshPending}
              toIngest={unbuiltKeys.size} toPrune={toPrune}
              onDone={() => {
                setAdding(false)
                setPendingFiles(null)
                setDirty(false)
                onPendingChange?.(false)
                baselineRef.current = null   // the build commits this list
                touchedRef.current = new Set()
                load()
                refreshPending()
                // The bank changed — refresh the analyses' filter list so a
                // just-built document shows up when the user goes back.
                onDocsChanged?.()
              }} />
          </StepSection>

          <StepSection
            locked={!!runningJob}
            muted
            step={<BubbleIcon />}
            title="Eksempelspørsmål"
            description="Forslagene som vises på en tom analyseskjerm for denne banken. De lagres for seg og krever ingen ny bygging. Lar du listen stå tom, vises standardspørsmålene."
          >
            {indexName
              ? <ExampleQuestions key={indexName} server={server} indexName={indexName} onChanged={onExamplesChanged} />
              : <div style={{ fontSize: 12.5, color: C.textFaint }}>Velg en dokumentbank først.</div>}
          </StepSection>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4, ...lockedWhile(!!runningJob) }} inert={!!runningJob || undefined} aria-disabled={!!runningJob || undefined}>
            <button onClick={onBackToSearch} style={btn.ghost} title="Lukk">Lukk og gå til analysen</button>
          </div>
        </>
      )}
    </div>
  )
}

// shared button + input styles for the admin view
// Getters for the same reason as `ui` above: fresh, current-palette objects.
const btn = {
  get primary() {
    return {
      padding: '8px 16px', borderRadius: 8, border: 'none',
      background: C.accent, color: C.onAccent, cursor: 'pointer',
      fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
    }
  },
  get ghost() {
    return {
      padding: '8px 14px', borderRadius: 8,
      border: `1px solid ${C.border}`, background: C.surface, color: C.textMute,
      cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', fontWeight: 500,
    }
  },
  get danger() {
    return {
      padding: '8px 14px', borderRadius: 8,
      border: `1px solid ${C.border}`, background: C.surface, color: C.danger,
      cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', fontWeight: 500,
    }
  },
}
const inp = {
  get text() {
    return {
      width: '100%', padding: '8px 10px', border: `1px solid ${C.border}`, borderRadius: 8,
      fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box', background: C.surface, color: C.text,
    }
  },
  get textarea() {
    return { ...inp.text, resize: 'vertical', minHeight: 60 }
  },
}

function EmptyState({ indexName, onPick }) {
  const examples = examplesFor(indexName)
  return (
    <div style={{ ...card, padding: '2rem 1.75rem', textAlign: 'center' }}>
      <div style={{ fontSize: 15, color: C.text, fontWeight: 600, marginBottom: 6 }}>
        Klar til å analysere på tvers av dokumentene
      </div>
      <div style={{ fontSize: 13, color: C.textMute, marginBottom: 18 }}>
        Skriv et spørsmål over, eller prøv et av disse
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 560, margin: '0 auto' }}>
        {examples.map((q, i) => (
          <button key={i} onClick={() => onPick(q)} style={{
            padding: '10px 14px', fontSize: 13, textAlign: 'left',
            background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8,
            color: C.text, cursor: 'pointer', fontFamily: 'inherit',
          }}>{q}</button>
        ))}
      </div>
    </div>
  )
}

// Settings sit in a modal overlay on top of the app: dismissed with the close
// button, a click on the backdrop, or Escape. The page behind it can't scroll
// while it is open.
function SettingsMenuRow({ title, description, onClick }) {
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left',
      padding: '12px 14px', borderRadius: 10, cursor: 'pointer',
      border: `1px solid ${C.border}`, background: C.surface, fontFamily: 'inherit',
    }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, color: C.text }}>{title}</span>
        <span style={{ display: 'block', fontSize: 12, color: C.textMute, lineHeight: 1.5, marginTop: 2 }}>
          {description}
        </span>
      </span>
      <span aria-hidden="true" style={{ fontSize: 16, color: C.textFaint }}>›</span>
    </button>
  )
}

// Everything administrative, behind one ⚙: the two settings open in place, the
// two panels take over the screen and close this on the way out.
// Every server change reruns the whole bootstrap, so the field keeps a draft
// and only hands over a complete http(s) URL once typing has paused (audit M4).
const SERVER_URL_DEBOUNCE_MS = 600
// A complete http(s) URL whose host has a dot or is localhost, so a pause
// while typing «https://lab» does not apply a half-typed host.
function isHttpUrl(value) {
  try {
    const u = new URL(value)
    const host = u.hostname
    return (u.protocol === 'http:' || u.protocol === 'https:')
      && (host === 'localhost' || (host.includes('.') && !host.startsWith('.') && !host.endsWith('.')))
  } catch { return false }
}
function ServerUrlField({ server, onServerChange }) {
  const [draft, setDraft] = useState(server)
  const valid = isHttpUrl(draft.trim())
  useEffect(() => {
    const value = draft.trim()
    if (value === server || !isHttpUrl(value)) return
    const t = setTimeout(() => onServerChange(value), SERVER_URL_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [draft, server, onServerChange])
  // Closing the settings before the pause is over still applies a valid URL.
  const latest = useRef({ draft, server, onServerChange })
  useEffect(() => { latest.current = { draft, server, onServerChange } })
  useEffect(() => () => {
    const { draft: d, server: cur, onServerChange: apply } = latest.current
    const value = d.trim()
    if (value !== cur && isHttpUrl(value)) apply(value)
  }, [])
  return (
    <>
      <input value={draft} onChange={e => setDraft(e.target.value)}
        aria-label="Server-URL" aria-invalid={!valid || undefined}
        style={{ width: '100%', padding: '8px 12px', border: `1px solid ${valid ? C.border : C.danger}`, borderRadius: 8, fontSize: 13, boxSizing: 'border-box', fontFamily: 'monospace', background: C.surface, color: C.text }} />
      <div style={{ fontSize: 12, marginTop: 6, color: valid ? C.textFaint : C.danger }}>
        {valid
          ? 'Tas i bruk når du slutter å skrive, og huskes i denne nettleseren.'
          : 'Skriv en full adresse som begynner med http:// eller https://, med et fullt vertsnavn (f.eks. server.example.no) eller localhost.'}
      </div>
      <button type="button"
        onClick={() => { setDraft(webserverEndPoint); onServerChange(webserverEndPoint) }}
        disabled={server === webserverEndPoint && draft.trim() === webserverEndPoint}
        style={{ ...btn.ghost, marginTop: 10 }}>
        Tilbakestill til standard
      </button>
    </>
  )
}

function SettingsModal({ open, onClose, server, onServerChange, themeName, onThemeChange, onOpenDocs, onOpenTemplates, onOpenSkills }) {
  const [pane, setPane] = useState('')   // '' is the menu itself

  // Each open starts at the menu — a pane left over from last time is not where
  // anyone expects to land. Adjusted during render, like Modal's own size.
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (!open) setPane('')
  }

  const back = (
    <button onClick={() => setPane('')} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 16,
      padding: '6px 12px', borderRadius: 8, cursor: 'pointer',
      border: `1px solid ${C.border}`, background: C.surface, color: C.textMute,
      fontSize: 12.5, fontFamily: 'inherit',
    }}>‹ Innstillinger</button>
  )

  return (
    <Modal open={open} onClose={onClose}
      title={pane === 'server' ? 'Server-URL' : pane === 'tema' ? 'Fargetema' : 'Innstillinger'}>
      {pane === '' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <SettingsMenuRow
            title="Server-URL"
            description="Hvilken server klienten henter dokumentbanker og analyser fra."
            onClick={() => setPane('server')} />
          <SettingsMenuRow
            title="Fargetema"
            description="Utseendet i appen."
            onClick={() => setPane('tema')} />
          <SettingsMenuRow
            title="Administrer dokumentbank"
            description="Legg til og rediger dokumenter, bygg banken, og sett eksempelspørsmålene."
            onClick={onOpenDocs} />
          <SettingsMenuRow
            title="Administrer analysemaler"
            description="Lag og rediger maler, og velg hvilke den enkelte banken tilbyr."
            onClick={onOpenTemplates} />
          <SettingsMenuRow
            title="Administrer skills"
            description="Prompter som svarer raskt ut fra ett søk i hele banken. Last opp som .md-filer, og slå dem på per bank."
            onClick={onOpenSkills} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
            <button onClick={onClose} style={{
              padding: '8px 18px', borderRadius: 8, border: `1px solid ${C.border}`,
              background: C.surface, color: C.text, cursor: 'pointer',
              fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
            }}>Lukk</button>
          </div>
        </div>
      )}

      {pane === 'server' && (
        <>
          {back}
          <div style={{ ...metaLabel, marginBottom: 8 }}>Server-URL</div>
        <ServerUrlField server={server} onServerChange={onServerChange} />

        </>
      )}

      {pane === 'tema' && (
        <>
        {back}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {THEME_LIST.map(t => {
            const selected = t.key === themeName
            return (
              <button key={t.key} onClick={() => onThemeChange(t.key)}
                title={t.label}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  padding: '6px 10px', borderRadius: 8, cursor: 'pointer',
                  border: `1px solid ${selected ? C.accent : C.border}`,
                  background: selected ? C.accentBg : C.surface,
                  color: selected ? C.accent : C.text,
                  fontSize: 13, fontWeight: 500, fontFamily: 'inherit',
                }}>
                <span style={{
                  width: 16, height: 16, borderRadius: 999,
                  background: t.swatch, border: `1.5px solid ${C.border}`,
                  display: 'inline-block',
                }} />
                {t.label}
              </button>
            )
          })}
        </div>

        </>
      )}
    </Modal>
  )
}

// ── App ───────────────────────────────────────────────────────────────────────
const SIDEBAR_TOP = 61  // height of the sticky top bar

// Sits next to ConversationSidebar and behaves the same way: a rail that
// expands into a working panel, so document admin opens alongside the analysis
// view instead of replacing it. Wider than the log — the document table needs
// the room.
// ── Veiviser for nye analysemaler ─────────────────────────────────────────────
// A template is two instructions and two JSON shapes, and writing all four as
// prose means keeping an instruction in step with an example further down it.
// The veiviser asks for the parts instead — what to ask each document, how to
// answer, which concepts to keep apart, and which fields to hand back — and the
// server writes the prompts from the answers. The answers are stored with the
// template, so reopening it shows the questions again rather than the prose.

const EMPTY_WIZARD = {
  rolle: '', oppdrag: '', svarstil: '', irrelevant_regel: '',
  begreper: [],
  doc_fields: [], doc_notes: [],
  agg_rolle: '', agg_oppdrag: '', agg_svarstil: '',
  agg_svarstil_lik: true,
  agg_regler: ['monstre', 'sla_sammen', 'kilder', 'ikke_nytt', 'begreper'],
  agg_item_fields: [], agg_top_fields: [],
  item_label: '', item_beskrivelse: '', items_label: '',
}

// How the synthesis merges findings. The sentences are the server's
// (WIZARD_AGG_RULES in query_server.py), shown verbatim: what is ticked is what
// the model reads. `begreper` is handled on its own, since it depends on step 2.
const AGG_RULES = [
  { key: 'monstre',      text: 'Identifiser mønstre som går igjen på tvers av dokumentene.' },
  { key: 'sla_sammen',   text: 'Slå sammen funn som overlapper eller beskriver det samme, i stedet for å gjenta dem.' },
  { key: 'kilder',       text: 'Oppgi for hvert funn hvilke dokumenter (titler) som peker i samme retning.' },
  { key: 'flere_kilder', text: 'Prioriter funn som støttes av flere dokumenter, og si tydelig fra når et funn bare bygger på ett.' },
  { key: 'sorter',       text: 'List de best underbygde funnene først.' },
  { key: 'ikke_nytt',    text: 'Ikke legg til funn som ikke finnes i analysene per dokument.' },
]

// Rules are editable free text ({text, on}). Seed the list from the built-in
// defaults for a set of ticked keys — used for new templates and to reopen
// older ones saved before the rules became editable.
function rulesFromKeys(keys) {
  const on = new Set(keys || [])
  return AGG_RULES.map(r => ({ text: r.text, on: on.has(r.key) }))
}

// Where the summary starts when nothing is written yet — the rules and fields
// below it do most of the work.
const DEFAULT_AGG_OPPDRAG = 'Du får analysene av hvert enkelt dokument og skal slå dem sammen til en samlet oversikt på tvers av dokumentene.'

// Strategisk risiko, as the veiviser would have been filled in to produce it.
// Offered as a starting point because it is the worked example people know: the
// quickest way to see what belongs in each box is to read one that is filled.
const RISK_EXAMPLE = {
  label: 'Strategisk risiko (kopi)',
  key: 'strategisk_risiko_kopi',
  description: 'Analysekjede per dokument: driver → sårbarhet → konsekvens → risiko',
  default_question: 'Hvilke strategiske drivere, sårbarheter, konsekvenser og risikoer fremgår av dokumentet?',
  wizard: {
    rolle: 'Du er en analyseassistent for strategisk risikoanalyse i Helsedirektoratet.',
    oppdrag: 'Du analyserer ett kildedokument om gangen (årsrapporter, tildelingsbrev, hovedinstruks, strategi, riksrevisjonsrapport o.l.) og utleder mulige strategiske risikoer.\nArbeid etter analysekjeden: kildefunn -> driver -> relevans -> sårbarhet -> konsekvens -> risiko -> avklaringsspørsmål.',
    svarstil: 'Bruk et nøkternt, presist og direktoratstilpasset språk. Unngå konsulentspråk, dramatisering og bastante konklusjoner. Ikke foreslå tiltak. Ikke forveksle drivere, sårbarheter, konsekvenser og risiko. Ikke gjør operative forhold strategiske uten å forklare hvorfor de har strategisk betydning.',
    irrelevant_regel: 'Hvis dokumentet ikke er relevant for strategisk risiko',
    begreper: [
      { term: 'Driver', definisjon: 'et eksternt utviklingstrekk, styringskrav eller rammevilkår som kan påvirke direktoratets oppdrag, handlingsrom, prioriteringer eller måloppnåelse over tid. En driver er IKKE en risiko i seg selv.' },
      { term: 'Sårbarhet', definisjon: 'et forhold ved direktoratets ansvar, rolle, kapasitet, kompetanse, styring, samhandling, data, teknologi, regelverksetterlevelse eller avhengigheter som kan svekke evnen til å møte en driver.' },
      { term: 'Konsekvens', definisjon: 'hva det kan bety for måloppnåelse, samfunnsoppdrag, ressursbruk, styring og kontroll, sikkerhet, beredskap, legitimitet eller tillit.' },
      { term: 'Risiko', definisjon: 'en usikkerhet som kan påvirke direktoratets evne til å ivareta samfunnsoppdrag, måloppnåelse, styringskrav eller prioriteringsevne over 3-5 år. Risiko oppstår når en driver møter en sårbarhet og kan gi vesentlig konsekvens.' },
    ],
    doc_notes: [
      { key: 'relevans', label: 'Relevans', beskrivelse: 'kort vurdering av dokumentets relevans for strategisk risiko', lead: true },
      { key: 'kildegrunnlag_styrke', label: 'Kildegrunnlagets styrke', beskrivelse: 'kort vurdering av hvor sterkt kildegrunnlaget er' },
    ],
    doc_fields: [
      { key: 'kildefunn', label: 'Kildefunn', beskrivelse: 'det dokumentet faktisk sier, direkte forankret i kilden' },
      { key: 'drivere', label: 'Drivere', beskrivelse: 'mulige strategiske drivere' },
      { key: 'sarbarheter', label: 'Mulige sårbarheter', beskrivelse: 'mulige sårbarheter som bør undersøkes, formulert som hypoteser/spørsmål' },
      { key: 'konsekvenser', label: 'Mulige konsekvenser', beskrivelse: 'mulige konsekvenser' },
      { key: 'risikoer', label: 'Foreløpige risikoer', beskrivelse: 'foreløpige strategiske risikoer, formulert som usikkerhet over 3-5 år' },
      { key: 'avklaringssporsmal', label: 'Avklaringsspørsmål', beskrivelse: 'spørsmål til videre avklaring' },
    ],
    agg_rolle: 'Du er analytiker i risikoteamet.',
    agg_oppdrag: 'Du får analyser per dokument og skal lage en syntese på tvers: en samlet oversikt over mulige strategiske risikoområder.',
    agg_regler: ['monstre', 'sla_sammen', 'kilder', 'ikke_nytt', 'begreper'],
    agg_svarstil_lik: false,
    agg_svarstil: 'Bruk et nøkternt, presist og direktoratstilpasset språk. Ikke foreslå tiltak.',
    agg_item_fields: [
      { key: 'drivere', label: 'Drivere', beskrivelse: 'drivere som støtter temaet' },
      { key: 'sarbarheter', label: 'Sårbarheter', beskrivelse: 'mulige sårbarheter som bør undersøkes' },
      { key: 'konsekvenser', label: 'Konsekvenser', beskrivelse: 'mulige konsekvenser' },
      { key: 'risikoer', label: 'Risikoer', beskrivelse: 'foreløpige strategiske risikoer', tone: 'danger' },
    ],
    agg_top_fields: [
      { key: 'monstre', label: 'Overordnede mønstre', beskrivelse: 'overordnede mønstre på tvers av dokumentene', lead: true },
      { key: 'usikkerhet_kunnskapshull', label: 'Usikkerhet og kunnskapshull', beskrivelse: 'usikkerhet og kunnskapshull' },
      { key: 'sporsmal_til_ledergruppen', label: 'Spørsmål til ledergruppen', beskrivelse: 'spørsmål til ledergruppen' },
    ],
    item_label: 'Kort navn på risikoområde/tema',
    item_beskrivelse: '1-3 setninger',
    items_label: 'risikoområder',
  },
}

// A JSON key suggested from the heading, so nobody has to invent one: Norwegian
// letters folded the way the existing field keys already spell them.
function slugKey(label) {
  return (label || '')
    .toLowerCase()
    .replace(/[æ]/g, 'ae').replace(/[ø]/g, 'o').replace(/[å]/g, 'a')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
}

// Names the answer format already uses for something else; the server refuses
// them as field names.
const RESERVED_KEYS = new Set(['relevant', 'label', 'beskrivelse', 'sources', 'temaer'])

// The JSON name for a heading: valid, not reserved, and not already taken —
// neither in this list nor in the one it shares the answer with.
function uniqueKey(label, taken) {
  const base = slugKey(label)
  const stem = base.length >= 2 ? base : 'felt'
  let key = stem
  for (let n = 2; taken.has(key) || RESERVED_KEYS.has(key); n++) {
    key = `${stem.slice(0, 36)}_${n}`
  }
  return key
}


function WizardArea({ value, onChange, placeholder, minHeight = 70 }) {
  return (
    <AutoTextarea
      value={value} onChange={onChange} placeholder={placeholder} spellCheck={false}
      style={{
        width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
        minHeight, padding: '8px 12px', borderRadius: 8, fontSize: 12.5,
        background: C.surface, color: C.text, border: `1px solid ${C.border}`,
        lineHeight: 1.6, outline: 'none', fontFamily: 'inherit',
      }} />
  )
}

// One row of a repeatable list, with the room its own controls need.
// A card per concept: a term and a definition are too long for a table row, so
// these keep a box each with the move and remove buttons in its header.
function RowShell({ children, title, onRemove, onUp, onDown }) {
  const mini = {
    border: `1px solid ${C.border}`, background: C.surface, color: C.textMute,
    borderRadius: 6, width: 24, height: 24, cursor: 'pointer', fontSize: 12, lineHeight: 1, padding: 0,
  }
  return (
    <div style={{
      border: `1px solid ${C.border}`, borderRadius: 10, background: C.surface,
      padding: '8px 10px 10px', marginBottom: 10,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <span style={{
          flex: 1, minWidth: 0, fontSize: 11, fontWeight: 600, letterSpacing: '.06em',
          textTransform: 'uppercase', color: C.textFaint,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>{title}</span>
        <button onClick={onUp} title="Flytt opp" style={mini}>↑</button>
        <button onClick={onDown} title="Flytt ned" style={mini}>↓</button>
        {onRemove && <button onClick={onRemove} title="Fjern" style={{ ...mini, color: C.danger }}>×</button>}
      </div>
      {children}
    </div>
  )
}

// The concepts the analysis must keep apart — the part of the risk template that
// does the most work, since most confusion in an answer is two of these merged.
function ConceptRows({ rows, onChange }) {
  const set = (i, patch) => onChange(rows.map((r, j) => j === i ? { ...r, ...patch } : r))
  const move = (i, d) => {
    const j = i + d
    if (j < 0 || j >= rows.length) return
    const next = [...rows]; [next[i], next[j]] = [next[j], next[i]]; onChange(next)
  }
  return (
    <div>
      {rows.map((row, i) => (
        <RowShell key={i}
          title={(row.term || '').trim() || `Begrep ${i + 1}`}
          onRemove={() => onChange(rows.filter((_, j) => j !== i))}
          onUp={() => move(i, -1)} onDown={() => move(i, 1)}>
          <input value={row.term} onChange={e => set(i, { term: e.target.value })}
            placeholder="Begrep, f.eks. Driver" style={{ ...inp.text, marginBottom: 6, fontWeight: 600 }} />
          <WizardArea value={row.definisjon} onChange={e => set(i, { definisjon: e.target.value })}
            placeholder="Hva begrepet betyr — og gjerne hva det ikke er" minHeight={52} />
        </RowShell>
      ))}
      <button onClick={() => onChange([...rows, { term: '', definisjon: '' }])} style={btn.ghost}>
        + Legg til begrep
      </button>
    </div>
  )
}

// Colours an author can put on a field's margin stripe. Fixed hexes so the
// stripe reads the same in light and dark; legacy 'danger' maps to the first.
const STRIPE_COLORS = ['#DC2626', '#EA580C', '#D97706', '#16A34A', '#0891B2', '#2563EB', '#7C3AED', '#DB2777']

// Pick the margin-stripe colour for a field (or none). Replaces the old
// "Marker som alvorlig" on/off checkbox with a small swatch row.
function TonePicker({ value, onChange, showLabel = true }) {
  const current = value === 'danger' ? STRIPE_COLORS[0] : (value || '')
  const swatch = { width: 16, height: 16, borderRadius: 4, cursor: 'pointer', padding: 0, boxSizing: 'border-box' }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: C.textMute }}
      title="Farget strek i margen — for feltet som beskriver risiko eller avvik">
      {showLabel && <span>Strekfarge</span>}
      <button type="button" onClick={() => onChange('')} title="Ingen strek"
        style={{ ...swatch, background: C.surface, color: C.textFaint, fontSize: 11, lineHeight: '12px',
          border: `1px solid ${!current ? C.text : C.border}` }}>∅</button>
      {STRIPE_COLORS.map(c => (
        <button key={c} type="button" onClick={() => onChange(c)} title={c}
          style={{ ...swatch, background: c,
            border: current === c ? `2px solid ${C.text}` : `1px solid ${C.border}` }} />
      ))}
    </span>
  )
}

// The fields that make up the JSON. A field per document, per finding and
// across findings are edited the same way; only a finding's fields are drawn
// with a stripe, so only they are offered a colour.
const ANCHOR = '__anchor__'

// `anchor` names what the fields are shown around — the findings, or the lists
// per document. It sits in the list as a row of its own: a field above it is
// shown before, a field below it after, so the order in the dialog is the order
// on screen. Position is stored as each field's `lead`.
function FieldRows({ rows, onChange, addLabel = '+ Legg til felt', anchor, itemName = 'Felt', tone = false, taken = [] }) {
  const list = anchor
    ? [...rows.filter(r => r.lead), ANCHOR, ...rows.filter(r => !r.lead)]
    : rows
  const commit = (next) => {
    if (!anchor) { onChange(next); return }
    const at = next.indexOf(ANCHOR)
    onChange(next.filter(r => r !== ANCHOR).map((r, i) => ({ ...r, lead: i < at })))
  }
  const set = (i, patch) => commit(list.map((r, j) => j === i ? { ...r, ...patch } : r))
  const move = (i, d) => {
    const j = i + d
    if (j < 0 || j >= list.length) return
    const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; commit(next)
  }
  // Numbered among the fields, so the anchor row doesn't shift the count.
  const numberOf = (i) => list.slice(0, i).filter(r => r !== ANCHOR).length + 1

  const head = {
    fontSize: 11, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase',
    color: C.textFaint, paddingBottom: 2,
  }
  const mini = {
    border: `1px solid ${C.border}`, background: C.surface, color: C.textMute,
    borderRadius: 6, width: 24, height: 24, cursor: 'pointer', fontSize: 12, lineHeight: 1, padding: 0,
  }
  // The last column holds the buttons and is fixed, so no row can push the
  // others out of line. Narrow screens scroll the table rather than crush it.
  const columns = [
    'minmax(140px, 1.1fr)',
    'minmax(200px, 2.2fr)',
    tone ? 'minmax(150px, auto)' : null,
    '84px',
  ].filter(Boolean).join(' ')

  // Every name the answer already uses: this list's own, plus the list it
  // shares the answer object with.
  const keysInUse = (exceptRow) => new Set([
    ...taken,
    ...list.filter(r => r !== ANCHOR && r !== exceptRow).map(r => (r.key || '').trim()).filter(Boolean),
  ])

  return (
    <div>
      <div style={{ overflowX: 'auto' }}>
        <div style={{
          display: 'grid', gridTemplateColumns: columns, gap: '8px 8px',
          alignItems: 'start', minWidth: tone ? 620 : 470,
        }}>
          <div style={head}>Overskrift i analysen</div>
          <div style={head}>Hva feltet skal inneholde</div>
          {tone && <div style={head}>Strekfarge</div>}
          <div />

          {list.map((row, i) => row === ANCHOR ? (
            // Not a field: the list these fields are shown around.
            <div key={i} style={{ display: 'contents' }}>
              <div style={{
                gridColumn: '1 / -2', padding: '7px 10px', borderRadius: 8,
                border: `1px dashed ${C.border}`, background: C.bg,
                fontSize: 12, color: C.textMute, lineHeight: 1.5,
              }}>
                <span style={{ fontWeight: 600, color: C.text }}>{anchor.label}</span>
                {' — felt over vises før, felt under vises etter'}
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button onClick={() => move(i, -1)} title="Flytt opp" style={mini}>↑</button>
                <button onClick={() => move(i, 1)} title="Flytt ned" style={mini}>↓</button>
              </div>
            </div>
          ) : (
            <div key={i} style={{ display: 'contents' }}>
              <input value={row.label}
                onChange={e => {
                  const label = e.target.value
                  // A field that already has a JSON name keeps it: renaming a
                  // heading must not rename what a saved template asks for, or
                  // an analysis already run no longer matches its own template.
                  set(i, row.keyTouched
                    ? { label }
                    : { label, key: uniqueKey(label, keysInUse(row)) })
                }}
                placeholder="Kildefunn"
                title={row.key ? `Svarer under «${row.key}» i JSON-en` : undefined}
                aria-label={`Overskrift for ${itemName.toLowerCase()} ${numberOf(i)}`}
                style={{ ...inp.text, fontWeight: 600 }} />
              <input value={row.beskrivelse || ''}
                onChange={e => set(i, { beskrivelse: e.target.value })}
                placeholder="Dette er teksten modellen får se"
                aria-label={`Innhold i ${itemName.toLowerCase()} ${numberOf(i)}`}
                style={inp.text} />
              {tone && (
                <div style={{ paddingTop: 7 }}>
                  <TonePicker value={row.tone} onChange={v => set(i, { tone: v })} showLabel={false} />
                </div>
              )}
              <div style={{ display: 'flex', gap: 4 }}>
                <button onClick={() => move(i, -1)} title="Flytt opp" style={mini}>↑</button>
                <button onClick={() => move(i, 1)} title="Flytt ned" style={mini}>↓</button>
                <button onClick={() => commit(list.filter((_, j) => j !== i))} title="Fjern"
                  style={{ ...mini, color: C.danger }}>×</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <button onClick={() => commit([...list, { key: '', label: '', beskrivelse: '' }])} style={btn.ghost}>
          {addLabel}
        </button>
      </div>
    </div>
  )
}

function WizardStepNav({ step, steps, onStep }) {
  return (
    <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
      {steps.map((s, i) => {
        const active = i === step
        return (
          <button key={s} onClick={() => onStep(i)} style={{
            padding: '6px 12px', borderRadius: 999, cursor: 'pointer',
            fontSize: 12, fontFamily: 'inherit', fontWeight: active ? 600 : 500,
            border: `1px solid ${active ? C.accent : C.border}`,
            background: active ? C.accentBg : C.surface,
            color: active ? C.accent : C.textMute,
          }}>{i + 1}. {s}</button>
        )
      })}
    </div>
  )
}

// Each editing block is its own titled card: a header band (title + hint on the
// tinted ground) over a white body, so the sections read as clearly separate
// units instead of running together down one column.
function WizardSection({ title, hint, children }) {
  return (
    <div style={{
      marginBottom: 14, borderRadius: 12, border: `1px solid ${C.border}`,
      background: C.surface, boxShadow: '0 1px 2px rgba(15,23,42,0.04)', overflow: 'hidden',
    }}>
      <div style={{ padding: '10px 16px', background: C.bg, borderBottom: `1px solid ${C.border}` }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: C.text }}>{title}</div>
        {hint && <div style={{ fontSize: 12, color: C.textMute, lineHeight: 1.55, marginTop: 3, maxWidth: 640 }}>{hint}</div>}
      </div>
      <div style={{ padding: '14px 16px' }}>{children}</div>
    </div>
  )
}

const WIZARD_STEPS = ['Om malen', 'Per dokument', 'Oppsummering', 'Se over']

// A row that arrives with a key keeps it: the key is what a stored answer is
// filed under, so editing the heading afterwards must not quietly rename it.
function adoptRows(rows) {
  return (rows || []).map(r => ({ ...r, keyTouched: !!(r.key || '').trim() }))
}

function adoptWizard(w) {
  const next = { ...EMPTY_WIZARD, ...(w || {}) }
  // Written before the summary had parts: the free text becomes the task and
  // nothing is added around it, so reopening doesn't change the instruction.
  if (w && w.agg_oppdrag == null) {
    next.agg_oppdrag = w.agg_instruksjon || ''
    next.agg_regler = []
    next.agg_svarstil_lik = false
  }
  delete next.agg_instruksjon
  // Rules became editable free text ({text, on}). Reopen the list from the new
  // shape when present, otherwise seed it from the old ticked keys. `begreper`
  // (carry concept definitions into the synthesis) is now its own flag.
  const agg_rules = Array.isArray(w?.agg_rules)
    ? w.agg_rules.map(r => ({ text: r.text || '', on: r.on !== false }))
    : rulesFromKeys(next.agg_regler)
  const agg_begreper = (w && 'agg_begreper' in w)
    ? !!w.agg_begreper
    : (next.agg_regler || []).includes('begreper')
  const { agg_regler: _agg_regler, ...rest } = next  // drop legacy keys from state
  return {
    ...rest,
    agg_rules,
    agg_begreper,
    begreper: [...(w?.begreper || [])],
    doc_fields: adoptRows(w?.doc_fields),
    doc_notes: adoptRows(w?.doc_notes),
    agg_item_fields: adoptRows(w?.agg_item_fields),
    agg_top_fields: adoptRows(w?.agg_top_fields),
  }
}

// `initial` reopens a template the veiviser built; absent, it starts a new one.
function TemplateWizard({ base, initial, onCancel, onDone }) {
  const [step, setStep] = useState(0)
  const [meta, setMeta] = useState(initial?.meta || { key: '', label: '', description: '', default_question: '' })
  const [w, setW] = useState(() => adoptWizard(initial?.wizard))
  const [preview, setPreview] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const editingKey = initial?.meta?.key || null

  const set = (patch) => setW(prev => ({ ...prev, ...patch }))

  const loadExample = () => {
    setW(adoptWizard(RISK_EXAMPLE.wizard))
    setMeta(m => ({
      key: m.key || RISK_EXAMPLE.key,
      label: m.label || RISK_EXAMPLE.label,
      description: m.description || RISK_EXAMPLE.description,
      default_question: m.default_question || RISK_EXAMPLE.default_question,
    }))
    setPreview(null)
    setErr('')
  }

  // Rows carry UI-only bookkeeping; the server gets the fields and nothing else.
  // `tone` is only written for the lists that can show one. A template saved
  // from here therefore sheds a colour, or an excluded field, left over from
  // when those were settings — rather than keeping a state with no control.
  const cleanRows = (rows, { tone = false } = {}) => (rows || [])
    .filter(r => (r.key || '').trim() || (r.label || '').trim())
    .map(r => {
      const out = { key: (r.key || '').trim(), label: (r.label || '').trim() }
      if ((r.beskrivelse || '').trim()) out.beskrivelse = r.beskrivelse.trim()
      if (r.lead) out.lead = true
      if (tone && r.tone) out.tone = r.tone
      return out
    })

  const payload = () => ({
    ...w,
    agg_rules: (w.agg_rules || [])
      .filter(r => (r.text || '').trim())
      .map(r => ({ text: r.text.trim(), on: r.on !== false })),
    begreper: (w.begreper || []).filter(b => (b.term || '').trim()),
    doc_fields: cleanRows(w.doc_fields),
    doc_notes: cleanRows(w.doc_notes),
    agg_item_fields: cleanRows(w.agg_item_fields, { tone: true }),
    agg_top_fields: cleanRows(w.agg_top_fields),
  })

  const compose = async () => {
    setBusy(true); setErr(''); setPreview(null)
    try {
      const res = await apiFetch(`${base}/admin/query-types/compose`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wizard: payload() }),
      })
      const data = await readJson(res)
      setPreview(data)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const goStep = (n) => {
    if (n === 2) {
      setW(prev => (prev.agg_oppdrag || '').trim() ? prev : { ...prev, agg_oppdrag: DEFAULT_AGG_OPPDRAG })
    }
    setStep(n)
    // Reaching the review by any route writes the text afresh from the answers.
    if (n === 3) compose()
  }

  const goReview = () => goStep(3)

  const setRule = (i, patch) => setW(prev => ({
    ...prev, agg_rules: prev.agg_rules.map((r, j) => (j === i ? { ...r, ...patch } : r)),
  }))
  const addRule = () => setW(prev => ({ ...prev, agg_rules: [...(prev.agg_rules || []), { text: '', on: true }] }))
  const removeRule = (i) => setW(prev => ({ ...prev, agg_rules: prev.agg_rules.filter((_, j) => j !== i) }))
  const conceptNames = (w.begreper || []).map(b => (b.term || '').trim()).filter(Boolean)
  const ruleRow = {
    display: 'flex', alignItems: 'flex-start', gap: 8,
    fontSize: 12.5, color: C.text, lineHeight: 1.5, cursor: 'pointer',
  }

  const save = async () => {
    setBusy(true); setErr('')
    try {
      const url = editingKey
        ? `${base}/admin/query-types/${encodeURIComponent(editingKey)}`
        : `${base}/admin/query-types`
      const res = await apiFetch(url, {
        method: editingKey ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...meta, wizard: payload() }),
      })
      await readJson(res)
      await onDone()
    } catch (e) { setErr(e.message); setBusy(false) }
  }

  const ready = meta.key.trim() && meta.label.trim()
    && w.oppdrag.trim() && w.agg_oppdrag.trim()
    && cleanRows(w.doc_fields).length && cleanRows(w.agg_item_fields).length

  return (
    <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>
          {editingKey ? `Rediger «${meta.label || editingKey}»` : 'Ny analysemal — veiviser'}
        </div>
        {!editingKey && (
          <button onClick={loadExample} style={btn.ghost}
            title="Fyller inn hele veiviseren med Strategisk risiko, som du kan endre">
            Fyll inn eksempel: Strategisk risiko
          </button>
        )}
      </div>
      <div style={{ fontSize: 12, color: C.textMute, lineHeight: 1.6, marginBottom: 14, maxWidth: 640 }}>
        Malen kjøres i to steg: først leses hvert dokument for seg, så slås funnene
        sammen på tvers. Du beskriver hva hvert steg skal gjøre og hvilke felt det
        skal svare med — instruksjonene skrives ut av det, og du ser dem før du lagrer.
      </div>

      <WizardStepNav step={step} steps={WIZARD_STEPS} onStep={goStep} />

      {step === 0 && (
        <>
          <WizardSection title="Navn og nøkkel">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 14px' }}>
              <div>
                <div style={ui.wzLabel}>Navn</div>
                <input value={meta.label} onChange={e => setMeta(m => ({ ...m, label: e.target.value }))}
                  placeholder="f.eks. Strategisk risiko" style={inp.text} />
              </div>
              <div>
                <div style={ui.wzLabel}>Nøkkel</div>
                <input value={meta.key} disabled={!!editingKey}
                  onChange={e => setMeta(m => ({ ...m, key: e.target.value }))}
                  placeholder="strategisk_risiko" spellCheck={false}
                  style={{ ...inp.text, fontFamily: 'monospace', ...(editingKey ? { opacity: 0.6 } : {}) }} />
                <div style={ui.wzHint}>
                  {editingKey
                    ? 'Nøkkelen er malens identitet og kan ikke endres.'
                    : 'Små bokstaver, tall og understrek. Kan ikke endres senere.'}
                </div>
              </div>
            </div>
          </WizardSection>

          <WizardSection title="Beskrivelse"
            hint="Vises under navnet når malen velges i analysevisningen.">
            <input value={meta.description} onChange={e => setMeta(m => ({ ...m, description: e.target.value }))}
              placeholder="Analysekjede per dokument: driver → sårbarhet → konsekvens → risiko" style={inp.text} />
          </WizardSection>

          <WizardSection title="Standardspørsmål"
            hint="Spørsmålet analysen kjører på når feltet over søkeboksen står tomt.">
            <input value={meta.default_question} onChange={e => setMeta(m => ({ ...m, default_question: e.target.value }))}
              placeholder="Hvilke strategiske drivere, sårbarheter, konsekvenser og risikoer fremgår av dokumentet?"
              style={inp.text} />
          </WizardSection>
        </>
      )}

      {step === 1 && (
        <>
          <WizardSection title="Hvem modellen er"
            hint="Valgfritt. Én setning om rollen analysen skal ha.">
            <WizardArea value={w.rolle} onChange={e => set({ rolle: e.target.value })}
              placeholder="Du er en analyseassistent for strategisk risikoanalyse i Helsedirektoratet."
              minHeight={44} />
          </WizardSection>

          <WizardSection title="Hva spørringen skal være"
            hint="Hva modellen skal gjøre med hvert enkelt dokument — oppdraget, og gjerne rekkefølgen det skal løses i."
          >
            <WizardArea value={w.oppdrag} onChange={e => set({ oppdrag: e.target.value })}
              placeholder={'Du analyserer ett kildedokument om gangen og utleder mulige strategiske risikoer.\nArbeid etter analysekjeden: kildefunn -> driver -> sårbarhet -> konsekvens -> risiko.'}
              minHeight={80} />
          </WizardSection>

          <WizardSection title="Svarstilen"
            hint="Hvordan svaret skal formuleres — og hva det ikke skal gjøre. Dette er stedet for «ikke foreslå tiltak» og «unngå dramatisering»."
          >
            <WizardArea value={w.svarstil} onChange={e => set({ svarstil: e.target.value })}
              placeholder="Bruk et nøkternt, presist og direktoratstilpasset språk. Ikke foreslå tiltak. Unngå konsulentspråk og bastante konklusjoner."
              minHeight={70} />
          </WizardSection>

          <WizardSection title="Sentrale begrep"
            hint="Begrepene analysen må holde adskilt. Definer dem her, så blandes de ikke sammen i svaret — det er dette som skiller en driver fra en risiko."
          >
            <ConceptRows rows={w.begreper} onChange={v => set({ begreper: v })} />
          </WizardSection>

          <WizardSection title="Hva som skal returneres per dokument"
            hint="Hvert felt blir en liste i JSON-svaret, og en overskrift i analysen — i rekkefølgen du setter dem. Det øverste feltet står for dokumentet: det er det som vises under hvert funn i «Analyse per funn» og i rapporten. Alle feltene sendes videre til oppsummeringen."
          >
            <FieldRows rows={w.doc_fields} onChange={v => set({ doc_fields: v })}
              taken={(w.doc_notes || []).map(f => f.key)} />
          </WizardSection>

          <WizardSection title="Vurderinger per dokument"
            hint="Valgfritt. Felt som svarer med én tekst i stedet for en liste — en relevansvurdering, en vurdering av kildegrunnlaget. Rekkefølgen her er rekkefølgen i resultatet. Vurderinger over «Listene per dokument» vises også under hvert funn i «Analyse per funn»."
          >
            <FieldRows rows={w.doc_notes} onChange={v => set({ doc_notes: v })}
              anchor={{ label: 'Listene per dokument' }} itemName="Vurdering"
              taken={(w.doc_fields || []).map(f => f.key)}
              addLabel="+ Legg til vurdering" />
          </WizardSection>

          <WizardSection title="Når dokumentet ikke er relevant"
            hint="Innledningen til regelen som lar modellen si fra at et dokument ikke hører hjemme i analysen.">
            <input value={w.irrelevant_regel} onChange={e => set({ irrelevant_regel: e.target.value })}
              placeholder="Hvis dokumentet ikke er relevant for strategisk risiko" style={inp.text} />
            <div style={ui.wzHint}>Settes sammen til: «… , svar: {'{"relevant": false}'}».</div>
          </WizardSection>
        </>
      )}

      {step === 2 && (
        <>
          <div style={{ fontSize: 12, color: C.textMute, lineHeight: 1.6, marginBottom: 16, maxWidth: 640 }}>
            Oppsummeringen får analysene fra alle dokumentene og slår dem sammen til
            én liste. Instruksjonen for den skrives av svarene under, på samme måte
            som instruksjonen per dokument.
          </div>

          <WizardSection title="Hvem modellen er"
            hint="Valgfritt. Rollen i oppsummeringen — den kan godt være en annen enn den som leser dokumentene.">
            <WizardArea value={w.agg_rolle} onChange={e => set({ agg_rolle: e.target.value })}
              placeholder="Du er analytiker i risikoteamet." minHeight={44} />
          </WizardSection>

          <WizardSection title="Hva oppsummeringen skal gjøre"
            hint="Hva modellen skal lage av analysene per dokument.">
            <WizardArea value={w.agg_oppdrag} onChange={e => set({ agg_oppdrag: e.target.value })}
              placeholder="Du får analyser per dokument og skal lage en syntese på tvers: en samlet oversikt over mulige strategiske risikoområder."
              minHeight={60} />
          </WizardSection>

          <WizardSection title="Hvordan funnene slås sammen"
            hint="Reglene står i instruksjonen slik de er skrevet her. Hak av hvilke som gjelder, endre teksten, slett dem du ikke vil ha, eller legg til egne.">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {(w.agg_rules || []).map((r, i) => {
                const on = r.on !== false
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input type="checkbox" checked={on} onChange={() => setRule(i, { on: !on })}
                      title="Ta med denne regelen i oppsummeringen"
                      style={{ cursor: 'pointer', flexShrink: 0 }} />
                    <input value={r.text} onChange={e => setRule(i, { text: e.target.value })}
                      placeholder="Skriv en regel for hvordan funnene slås sammen"
                      style={{ ...inp.text, flex: 1, opacity: on ? 1 : 0.55 }} />
                    <button type="button" onClick={() => removeRule(i)} title="Slett regelen"
                      style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 6, cursor: 'pointer',
                        border: `1px solid ${C.border}`, background: C.surface, color: C.textFaint,
                        fontSize: 13, lineHeight: 1 }}>✕</button>
                  </div>
                )
              })}
              {!(w.agg_rules || []).length && (
                <div style={{ fontSize: 12, color: C.textFaint, fontStyle: 'italic' }}>
                  Ingen regler ennå — oppsummeringen styres da bare av teksten over.
                </div>
              )}
              <button type="button" onClick={addRule} style={{ ...btn.ghost, alignSelf: 'flex-start', marginTop: 2 }}>
                + Legg til regel
              </button>

              <label style={{ ...ruleRow, marginTop: 6, ...(conceptNames.length ? {} : { opacity: 0.55, cursor: 'not-allowed' }) }}>
                <input type="checkbox"
                  checked={conceptNames.length > 0 && !!w.agg_begreper}
                  disabled={!conceptNames.length}
                  onChange={() => set({ agg_begreper: !w.agg_begreper })} style={{ marginTop: 3, cursor: 'inherit' }} />
                <span>
                  Hold de sentrale begrepene adskilt
                  <span style={{ display: 'block', fontSize: 11, color: C.textFaint, marginTop: 1 }}>
                    {conceptNames.length
                      ? `Definisjonene fra «Per dokument» tas med: ${conceptNames.join(', ')}.`
                      : 'Ingen begrep er definert under «Per dokument».'}
                  </span>
                </span>
              </label>
            </div>
          </WizardSection>

          <WizardSection title="Svarstilen"
            hint="Hvordan oppsummeringen skal formuleres — og hva den ikke skal gjøre.">
            <label style={{ ...ruleRow, marginBottom: 8 }}>
              <input type="checkbox" checked={!!w.agg_svarstil_lik}
                onChange={() => set({ agg_svarstil_lik: !w.agg_svarstil_lik })}
                style={{ marginTop: 3, cursor: 'pointer' }} />
              <span>Samme som per dokument</span>
            </label>
            {w.agg_svarstil_lik ? (
              <div style={{
                fontSize: 12, color: C.textMute, lineHeight: 1.6, whiteSpace: 'pre-wrap',
                padding: '8px 12px', border: `1px dashed ${C.border}`, borderRadius: 8,
              }}>
                {w.svarstil.trim() || 'Ingen svarstil er skrevet under «Per dokument», så oppsummeringen får ingen heller.'}
              </div>
            ) : (
              <WizardArea value={w.agg_svarstil} onChange={e => set({ agg_svarstil: e.target.value })}
                placeholder="Bruk et nøkternt og presist språk. Ikke foreslå tiltak." minHeight={60} />
            )}
          </WizardSection>

          <WizardSection title="Felt per funn"
            hint="Hvert funn i oppsummeringen får et navn, en beskrivelse og kildene sine automatisk. Feltene her kommer i tillegg, og er det funnet faktisk består av."
          >
            <FieldRows rows={w.agg_item_fields} onChange={v => set({ agg_item_fields: v })} tone
              taken={(w.agg_top_fields || []).map(f => f.key)} />
          </WizardSection>

          <WizardSection title="Felt på tvers av funnene"
            hint="Valgfritt. Lister som hører til oppsummeringen som helhet i stedet for til ett funn — mønstre, kunnskapshull, spørsmål å ta videre. Rekkefølgen her er rekkefølgen i resultatet."
          >
            <FieldRows rows={w.agg_top_fields} onChange={v => set({ agg_top_fields: v })}
              anchor={{ label: 'Listen med funn' }}
              taken={(w.agg_item_fields || []).map(f => f.key)} />
          </WizardSection>

          <WizardSection title="Hva et funn heter">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <div>
                <div style={ui.wzLabel}>I opptellingen</div>
                <input value={w.items_label} onChange={e => set({ items_label: e.target.value })}
                  placeholder="risikoområder" style={inp.text} />
                <div style={ui.wzHint}>Flertall, liten forbokstav: «12 risikoområder».</div>
              </div>
              <div>
                <div style={ui.wzLabel}>Navnet på ett funn</div>
                <input value={w.item_label} onChange={e => set({ item_label: e.target.value })}
                  placeholder="Kort navn på risikoområde/tema" style={inp.text} />
                <div style={ui.wzHint}>Beskriver for modellen hva overskriften skal være.</div>
              </div>
              <div>
                <div style={ui.wzLabel}>Beskrivelsen av ett funn</div>
                <input value={w.item_beskrivelse} onChange={e => set({ item_beskrivelse: e.target.value })}
                  placeholder="1-3 setninger" style={inp.text} />
              </div>
            </div>
          </WizardSection>
        </>
      )}

      {step === 3 && (
        <>
          <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6, marginBottom: 12, maxWidth: 640 }}>
            Dette er instruksjonene svarene dine ble til — teksten analysen faktisk
            kjører på. Er noe feil, gå tilbake og endre svaret, så skrives den om.
          </div>
          {busy && !preview && <div style={{ fontSize: 13, color: C.textMute }}>Skriver instruksjonene<LoadingDots /></div>}
          {preview && [
            ['Instruksjon per dokument', preview.extract_system],
            ['Instruksjon for oppsummeringen', preview.aggregate_system],
          ].map(([label, text]) => (
            <div key={label} style={{ marginBottom: 12 }}>
              <div style={ui.wzLabel}>{label}</div>
              <AutoTextarea value={text || ''} readOnly spellCheck={false} style={{
                width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
                padding: '8px 12px', borderRadius: 8, fontSize: 12,
                border: `1px solid ${C.border}`, fontFamily: 'monospace', lineHeight: 1.5,
                outline: 'none', background: C.bg, color: C.textMute, cursor: 'default',
              }} />
            </div>
          ))}
          {preview && (
            <div style={ui.wzHint}>
              Doble klammer i oppsummeringen er riktig — teksten kjøres gjennom en
              mal før den sendes, og modellen ser enkle klammer.
            </div>
          )}
        </>
      )}

      {err && <div style={{ fontSize: 12, color: C.danger, margin: '10px 0', lineHeight: 1.6 }}>{err}</div>}

      <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
        {step > 0 && <button onClick={() => goStep(step - 1)} disabled={busy} style={btn.ghost}>← Tilbake</button>}
        {step < 2 && <button onClick={() => goStep(step + 1)} style={btn.primary}>Neste →</button>}
        {step === 2 && (
          <button onClick={goReview} disabled={busy} style={btn.primary}>
            {busy ? 'Skriver…' : 'Se over →'}
          </button>
        )}
        {step === 3 && (
          <button onClick={save} disabled={busy || !ready || !preview}
            title={ready ? undefined : 'Fyll inn navn, nøkkel, begge instruksjonene og minst ett felt hvert sted'}
            style={{ ...btn.primary, ...(busy || !ready || !preview ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}>
            {busy ? 'Lagrer…' : (editingKey ? 'Lagre endringer' : 'Opprett analysemal')}
          </button>
        )}
        <button onClick={onCancel} disabled={busy} style={btn.ghost}>Avbryt</button>
      </div>
    </div>
  )
}

// Create and edit analysetyper. Built-in types can have their instructions
// changed and reset; types made here can also be renamed and deleted.
//
// Two ways to make one: the veiviser, which builds a structured template that
// answers in fields it declares, and the simple form, which produces the generic
// {label, description, sources} finding shape from two instructions.
// A skill as the Markdown file it is passed around as: front matter for what
// the panel shows, the prompt as the body. The server reads the same shape.
function skillToMarkdown(s) {
  const one = (v) => String(v ?? '').replace(/\n+/g, ' ').trim()
  return `---\nname: ${one(s.label)}\ndescription: ${one(s.description)}\ntop_k: ${s.top_k ?? 10}\n${s.dialog ? 'dialog: true\n' : ''}---\n\n${s.prompt || ''}\n`
}

function downloadText(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  URL.revokeObjectURL(url)
}

const EMPTY_SKILL = { label: '', description: '', top_k: 10, dialog: false, prompt: '' }

function SkillsAdmin({ server, indexes, currentIndex, onBackToSearch, onChanged, editKey }) {
  const bankName = useBankName()
  const base = server.replace(/\/$/, '')
  const [skills, setSkills]   = useState(null)
  const [err, setErr]         = useState('')
  const [msg, setMsg]         = useState('')
  const [busy, setBusy]       = useState(false)
  // null when closed; '' for a new skill, otherwise the key being edited.
  const [editing, setEditing] = useState(null)
  const [draft, setDraft]     = useState(EMPTY_SKILL)
  const [bank, setBank]       = useState(currentIndex || '')
  const [bankPick, setBankPick] = useState(new Set())
  const fileRef = useRef(null)

  const load = useCallback(async () => {
    setErr('')
    try {
      const res = await apiFetch(`${base}/admin/skills`)
      const data = await readJson(res)
      setSkills(data.skills || [])
    } catch (e) { setErr(e.message); setSkills([]) }
  }, [base])

  useEffect(() => { load() }, [load])
  useEffect(() => { setBank(currentIndex || '') }, [currentIndex])
  useEffect(() => {
    setBankPick(new Set((skills || []).filter(s => (s.banks || []).includes(bank)).map(s => s.key)))
  }, [skills, bank])

  const call = async (url, method, body) => {
    const res = await apiFetch(url, {
      method, headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await readJson(res)
    return data
  }

  const run = async (fn, done) => {
    setBusy(true); setErr(''); setMsg('')
    try { await fn(); await load(); await onChanged?.(); if (done) setMsg(done) }
    catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  const saveBank = () => run(
    () => call(`${base}/admin/index-skills/${encodeURIComponent(bank)}`, 'PUT', { skills: [...bankPick] }),
    `Lagret. «${bankName(bank)}» tilbyr ${bankPick.size} ${bankPick.size === 1 ? 'skill' : 'skills'}.`)

  const saveDraft = () => run(async () => {
    const topK = Number(draft.top_k)
    if (!Number.isInteger(topK) || topK < 1 || topK > 50) {
      throw new Error('Antall tekstbiter må være et heltall fra 1 til 50.')
    }
    const body = { label: draft.label, description: draft.description, top_k: topK, dialog: !!draft.dialog, prompt: draft.prompt }
    if (editing) await call(`${base}/admin/skills/${encodeURIComponent(editing)}`, 'PUT', body)
    else await call(`${base}/admin/skills`, 'POST', { ...body, banks: bank ? [bank] : [] })
    setEditing(null)
  }, editing ? 'Skillen er lagret.' : (bank ? `Skillen er opprettet og slått på for «${bankName(bank)}».` : 'Skillen er opprettet.'))

  const remove = (s) => {
    if (!confirm(`Slette skillen «${s.label}»? Den forsvinner fra alle dokumentbanker.`)) return
    run(() => call(`${base}/admin/skills/${encodeURIComponent(s.key)}`, 'DELETE'), 'Skillen er slettet.')
  }

  // Each file becomes a skill of its own, switched on for the bank in view.
  const upload = (files) => run(async () => {
    for (const f of files) {
      const markdown = await f.text()
      const label = f.name.replace(/\.(md|markdown|txt)$/i, '')
      await call(`${base}/admin/skills`, 'POST', { markdown, banks: bank ? [bank] : [], ...(/^---/.test(markdown.trim()) || /^#\s/m.test(markdown) ? {} : { label }) })
    }
  }, files.length === 1 ? 'Skillen er lastet opp.' : `${files.length} skills er lastet opp.`)

  const startEdit = (s) => {
    setEditing(s.key)
    setDraft({ label: s.label, description: s.description || '', top_k: s.top_k, dialog: !!s.dialog, prompt: s.prompt })
    setMsg(''); setErr('')
  }

  // Opened from the pencil on a skill tile: open that skill as soon as the list
  // has arrived. Once per opening, so closing the editor doesn't reopen it.
  const jumpedTo = useRef('')
  useEffect(() => {
    if (!editKey) { jumpedTo.current = ''; return }
    if (!skills || jumpedTo.current === editKey) return
    const s = skills.find(r => r.key === editKey)
    if (!s) return
    jumpedTo.current = editKey
    startEdit(s)
  })

  const field = { ...inp.text, marginBottom: 10 }
  const lbl = { display: 'block', fontSize: 12, fontWeight: 600, color: C.textMute, marginBottom: 4 }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <div style={{ fontSize: 20, fontWeight: 600, color: C.text }}>Administrer skills</div>
        <button onClick={onBackToSearch} title="Lukk" aria-label="Lukk" style={{
          border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
          borderRadius: 8, width: 28, height: 28, fontSize: 17, lineHeight: 1, cursor: 'pointer',
        }}>×</button>
      </div>
      <div style={{ fontSize: 13, color: C.textMute, lineHeight: 1.6, marginBottom: 18 }}>
        En skill er en prompt som svarer på et spørsmål ut fra ett søk i hele dokumentbanken — raskere enn
        en analysemal, som leser hvert dokument for seg. Skills lagres som Markdown-filer: navn, beskrivelse
        og antall tekstbiter i toppen mellom <code>---</code>-linjer, og prompten under.
      </div>

      {err && <div style={{ fontSize: 13, color: C.danger, marginBottom: 12 }}>{err}</div>}
      {msg && <div style={{ fontSize: 13, color: C.success || C.accent, marginBottom: 12 }}>{msg}</div>}

      {/* Which skills the bank offers */}
      <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>Skills i dokumentbanken</div>
          <select value={bank} onChange={e => setBank(e.target.value)} style={{
            padding: '6px 10px', fontSize: 13, fontFamily: 'inherit', fontWeight: 600,
            border: `1px solid ${C.border}`, borderRadius: 8, background: C.surface, color: C.text, maxWidth: 320,
          }}>
            <option value="">Velg dokumentbank…</option>
            {(indexes || []).map(n => <option key={n} value={n}>{bankName(n)}</option>)}
          </select>
        </div>
        {!bank ? (
          <div style={{ fontSize: 13, color: C.textFaint }}>Velg en dokumentbank for å slå skills av og på.</div>
        ) : skills == null ? (
          <div style={{ fontSize: 13, color: C.textFaint }}>Henter<LoadingDots /></div>
        ) : skills.length === 0 ? (
          <div style={{ fontSize: 13, color: C.textFaint }}>Ingen skills ennå. Last opp en .md-fil eller lag en ny under.</div>
        ) : (
          <>
            {skills.map(s => (
              <label key={s.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '5px 0', cursor: 'pointer', fontSize: 13 }}>
                <input type="checkbox" checked={bankPick.has(s.key)} style={{ marginTop: 3 }}
                  onChange={e => setBankPick(prev => {
                    const next = new Set(prev)
                    e.target.checked ? next.add(s.key) : next.delete(s.key)
                    return next
                  })} />
                <span><strong>{s.label}</strong>{s.description && <span style={{ color: C.textMute }}> — {s.description}</span>}</span>
              </label>
            ))}
            <button onClick={saveBank} disabled={busy} style={{ ...btn.primary, marginTop: 10 }}>Lagre for denne banken</button>
          </>
        )}
      </div>

      {/* The skills themselves */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <button onClick={() => { setEditing(''); setDraft(EMPTY_SKILL); setMsg(''); setErr('') }} disabled={busy} style={btn.ghost}>+ Ny skill</button>
        <button onClick={() => fileRef.current?.click()} disabled={busy} style={btn.ghost}>↑ Last opp .md</button>
        <input ref={fileRef} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" multiple hidden
          onChange={e => { const files = [...(e.target.files || [])]; e.target.value = ''; if (files.length) upload(files) }} />
      </div>

      {editing !== null && (
        <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 10 }}>
            {editing ? `Rediger «${draft.label || editing}»` : 'Ny skill'}
          </div>
          <label style={lbl}>Navn</label>
          <input value={draft.label} onChange={e => setDraft(d => ({ ...d, label: e.target.value }))} style={field} placeholder="f.eks. Klinisk ammeveiledning" />
          <label style={lbl}>Beskrivelse (vises på ruten i søket)</label>
          <input value={draft.description} onChange={e => setDraft(d => ({ ...d, description: e.target.value }))} style={field} />
          <label style={lbl}>Antall tekstbiter fra banken (1–30)</label>
          <input type="number" min={1} max={50} value={draft.top_k}
            onChange={e => setDraft(d => ({ ...d, top_k: e.target.value }))} style={{ ...field, width: 100 }} />
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 12, cursor: 'pointer' }}>
            <input type="checkbox" checked={!!draft.dialog} style={{ marginTop: 3 }}
              onChange={e => setDraft(d => ({ ...d, dialog: e.target.checked }))} />
            <span>
              <span style={{ fontSize: 13, color: C.text }}>Dialogbasert</span>
              <span style={{ display: 'block', fontSize: 12, color: C.textMute, lineHeight: 1.5 }}>
                Skillen kjører alltid som en samtale: den husker det som er spurt og svart, og kan stille
                oppklarende spørsmål tilbake når spørsmålet er uklart eller søket ikke finner noe.
              </span>
            </span>
          </label>
          <label style={lbl}>Prompt</label>
          <AutoTextarea value={draft.prompt} onChange={e => setDraft(d => ({ ...d, prompt: e.target.value }))}
            spellCheck={false} style={{
              width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden', minHeight: 220,
              padding: '8px 12px', borderRadius: 8, fontSize: 12.5, lineHeight: 1.6, fontFamily: 'inherit',
              background: C.surface, color: C.text, border: `1px solid ${C.border}`, outline: 'none',
            }} />
          <div style={{ fontSize: 11.5, color: C.textFaint, marginTop: 6, lineHeight: 1.5 }}>
            Serveren legger selv til at svaret skal bygge på utdragene fra banken, vise til dem som [1], [2] …,
            og si fra når de ikke er nok. Det trenger ikke stå i prompten.
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button onClick={saveDraft} disabled={busy} style={btn.primary}>{busy ? <>Lagrer<LoadingDots /></> : 'Lagre'}</button>
            <button onClick={() => setEditing(null)} disabled={busy} style={btn.ghost}>Avbryt</button>
          </div>
        </div>
      )}

      {(skills || []).map(s => (
        <div key={s.key} style={{ ...card, padding: '0.85rem 1.1rem', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{s.label}</div>
              {s.description && <div style={{ fontSize: 12.5, color: C.textMute, marginTop: 2 }}>{s.description}</div>}
              <div style={{ fontSize: 11.5, color: C.textFaint, marginTop: 4 }}>
                {s.top_k} tekstbiter · {s.dialog ? 'dialogbasert · ' : ''}{(s.banks || []).length
                  ? `på i ${(s.banks || []).map(bankName).join(', ')}`
                  : 'ikke slått på i noen bank'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => startEdit(s)} disabled={busy} style={btn.ghost}>Rediger</button>
              <button onClick={() => downloadText(`${s.key}.md`, skillToMarkdown(s))} style={btn.ghost} title="Last ned som Markdown-fil">↓ .md</button>
              <button onClick={() => remove(s)} disabled={busy} style={btn.danger}>Slett</button>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function AnalysisAdmin({ server, indexes, currentIndex, onBackToSearch, onChanged, editKey }) {
  const bankName = useBankName()
  const [types, setTypes]   = useState(null)
  const [err, setErr]       = useState('')
  const [busy, setBusy]     = useState(false)
  const [editing, setEditing] = useState(null)   // key being edited
  const [draft, setDraft]   = useState({})
  const [creating, setCreating] = useState(false)
  // null when closed; otherwise {meta, wizard} — the answers the veiviser opens on.
  const [wizard, setWizard] = useState(null)
  const [form, setForm]     = useState({
    key: '', label: '', description: '', copy_from: '',
    extract_system: '', aggregate_system: '', default_question: '',
  })
  const [suggesting, setSuggesting] = useState(false)

  // Copying supplies the instructions; starting blank means writing them, and
  // the description is the one thing the author has already put into words.
  const suggest = async () => {
    setSuggesting(true); setErr('')
    try {
      const res = await apiFetch(`${base}/admin/query-types/suggest`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: form.label, description: form.description }),
      })
      const data = await readJson(res)
      setForm(f => ({
        ...f,
        extract_system: data.extract_system || f.extract_system,
        aggregate_system: data.aggregate_system || f.aggregate_system,
        default_question: data.default_question || f.default_question,
      }))
    } catch (e) { setErr(e.message) } finally { setSuggesting(false) }
  }

  // Which templates each bank offers. An absent entry means the bank follows
  // each template's own default rule rather than an explicit list.
  const [bankMap, setBankMap] = useState(null)
  const [bank, setBank]       = useState('')
  const [bankPick, setBankPick] = useState(null)   // null until a bank is chosen
  const [bankMsg, setBankMsg] = useState('')

  const base = server.replace(/\/$/, '')

  const load = useCallback(async () => {
    setErr('')
    try {
      const res = await apiFetch(`${base}/admin/query-types`)
      const data = await readJson(res)
      setTypes((data.query_types || []).map(r => ({
        ...r,
        editable: r.editable ?? (!!r.custom && !r.builtin),
      })))
    } catch (e) { setErr(e.message); setTypes([]) }
  }, [base])

  useEffect(() => { load() }, [load])

  // What a bank offers today - either its pinned list, or, with no list, every
  // mal. "Every mal" has to be the catalogue this panel loaded: the module
  // array QUERY_TYPES holds only the innebygde maler until /query-types lands,
  // and saving off that would quietly unpin every egen mal the bank had.
  const pickFor = (name, map, catalogue) => {
    const pinned = map?.[name]
    return new Set(Array.isArray(pinned) ? pinned : (catalogue || []).map(r => r.key))
  }

  const loadBankMap = useCallback(async () => {
    try {
      const res = await apiFetch(`${base}/admin/index-query-types`)
      const map = res.ok ? (await readJson(res)) : {}
      setBankMap(map)
    } catch { setBankMap({}) }
  }, [base])

  useEffect(() => { loadBankMap() }, [loadBankMap])

  // The bank being edited is the one selected at the top of the screen — follow
  // it rather than making the user pick a bank again here.
  useEffect(() => {
    if (bankMap == null || types == null) return
    setBank(currentIndex || '')
    setBankPick(currentIndex ? pickFor(currentIndex, bankMap, types) : null)
    setBankMsg('')
  }, [currentIndex, bankMap, types])

  const selectBank = (name) => {
    setBank(name)
    setBankMsg('')
    setBankPick(name && types ? pickFor(name, bankMap, types) : null)
  }

  const saveBank = async () => {
    if (!bank || !bankPick) return
    setBusy(true); setErr(''); setBankMsg('')
    try {
      const res = await apiFetch(`${base}/admin/index-query-types/${encodeURIComponent(bank)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query_types: [...(bankPick || [])] }),
      })
      const data = await readJson(res)
      setBankMsg(data.using_defaults
        ? 'Lagret. Banken bruker nå standardreglene for hver mal.'
        : `Lagret. Banken tilbyr ${data.query_types.length} ${data.query_types.length === 1 ? 'mal' : 'maler'}.`)
      await loadBankMap()
      await onChanged?.()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const after = async () => { await load(); await loadBankMap(); await onChanged?.() }

  const create = async () => {
    setBusy(true); setErr('')
    try {
      const res = await apiFetch(`${base}/admin/query-types`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      await readJson(res)
      setCreating(false)
      setForm({
        key: '', label: '', description: '', copy_from: '',
        extract_system: '', aggregate_system: '', default_question: '',
      })
      await after()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const save = async () => {
    setBusy(true); setErr('')
    try {
      const res = await apiFetch(`${base}/admin/query-types/${encodeURIComponent(editing)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      })
      await readJson(res)
      setEditing(null)
      await after()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  // Moving a template into the standard set locks it; moving it back is what
  // makes it editable again, so neither direction is a one-way door.
  const setBuiltin = async (row, builtin) => {
    setBusy(true); setErr('')
    try {
      const res = await apiFetch(`${base}/admin/query-types/${encodeURIComponent(row.key)}/builtin`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ builtin }),
      })
      await readJson(res)
      await after()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const remove = async (row) => {
    const what = row.editable
      ? `Slette analysemalen «${row.label || row.key}»?\n\nDette kan ikke angres.`
      : `Tilbakestille «${row.label || row.key}» til instruksjonene som følger med?`
    if (!window.confirm(what)) return
    setBusy(true); setErr('')
    try {
      const res = await apiFetch(`${base}/admin/query-types/${encodeURIComponent(row.key)}`, { method: 'DELETE' })
      await readJson(res)
      await after()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  // A template the veiviser built is reopened there, in the terms it was written
  // in. Everything else opens in the instruction editor.
  const startEdit = (row) => {
    if (row.wizard) {
      setCreating(false)
      setErr('')
      setWizard({
        meta: {
          key: row.key, label: row.label, description: row.description,
          default_question: row.default_question,
        },
        wizard: row.wizard,
      })
      return
    }
    setEditing(row.key)
    setDraft({
      label: row.label, description: row.description,
      default_question: row.default_question,
      extract_system: row.extract_system, aggregate_system: row.aggregate_system,
    })
  }

  // A built-in can be read, not changed.
  const [viewing, setViewing] = useState(null)

  // Opened as a shortcut from the analysis view: open that template as soon as
  // the list has arrived. Once per key, so closing the editor doesn't reopen it.
  const jumpedTo = useRef('')
  useEffect(() => {
    if (!editKey || !types) return
    if (jumpedTo.current === editKey) return
    const row = types.find(r => r.key === editKey)
    if (!row || !row.editable) return
    jumpedTo.current = editKey
    startEdit(row)
  })

  const field = (k) => draft[k] ?? ''
  const setField = (k, v) => setDraft(d => ({ ...d, [k]: v }))
  const editRow = types?.find(r => r.key === editing)
  // While a template is being written, it is the only thing on the panel.
  const composing = creating || !!wizard

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ fontSize: 20, fontWeight: 600, color: C.text }}>Administrer analysemaler</div>
        <button onClick={onBackToSearch} title="Lukk" aria-label="Lukk" style={{
          border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
          borderRadius: 8, width: 28, height: 28, cursor: 'pointer', fontSize: 17, lineHeight: 1, flexShrink: 0,
        }}>×</button>
      </div>

      {!composing && (
        <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6, marginBottom: 16, maxWidth: 620 }}>
          Analysemalene bestemmer hva en aggregert analyse ser etter. Innebygde maler
          kan få nye instruksjoner og tilbakestilles; egne maler kan i tillegg
          omdøpes og slettes.
        </div>
      )}

      {!creating && !wizard && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={() => { setWizard({}); setErr('') }} style={btn.primary}>
              + Ny analysemal (veiviser)
            </button>
            <button onClick={() => { setCreating(true); setErr('') }} style={btn.ghost}>
              + Enkel mal
            </button>
          </div>
          <div style={{ fontSize: 11.5, color: C.textFaint, marginTop: 6, lineHeight: 1.6, maxWidth: 620 }}>
            Veiviseren spør hva analysen skal se etter og hvilke felt den skal svare
            med, og skriver instruksjonene av svarene — som Strategisk risiko.
            «Enkel mal» er to instruksjoner skrevet for hånd, med én liste som svar.
          </div>
        </div>
      )}

      {wizard && (
        <TemplateWizard
          base={base}
          initial={wizard.meta ? wizard : null}
          onCancel={() => { setWizard(null); setErr('') }}
          onDone={async () => { setWizard(null); await after() }}
        />
      )}

      {creating && (
        <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 10 }}>Ny analysemal</div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 14px', marginBottom: 12 }}>
            <div>
              <div style={{ ...metaLabel, marginBottom: 4 }}>Navn</div>
              <input value={form.label} onChange={e => setForm(f => ({ ...f, label: e.target.value }))}
                placeholder="f.eks. Tiltak og anbefalinger" style={inp.text} />
            </div>
            <div>
              <div style={{ ...metaLabel, marginBottom: 4 }}>Nøkkel</div>
              <input value={form.key} onChange={e => setForm(f => ({ ...f, key: e.target.value }))}
                placeholder="tiltak" spellCheck={false}
                style={{ ...inp.text, fontFamily: 'monospace' }} />
              <div style={{ fontSize: 11, color: C.textFaint, marginTop: 3 }}>
                Små bokstaver, tall og understrek. Kan ikke endres senere.
              </div>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ ...metaLabel, marginBottom: 4 }}>Beskrivelse</div>
              <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Vises under navnet når analysetypen velges" style={inp.text} />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ ...metaLabel, marginBottom: 4 }}>Bygg på en eksisterende mal</div>
              <select value={form.copy_from} onChange={e => setForm(f => ({ ...f, copy_from: e.target.value }))}
                style={{ ...inp.text, cursor: 'pointer' }}>
                <option value="">Start tom</option>
                {(types || []).map(r => (
                  <option key={r.key} value={r.key}>{r.label || r.key}</option>
                ))}
              </select>
              <div style={{ fontSize: 11, color: C.textFaint, marginTop: 3 }}>
                Kopierer instruksjonene fra malen du velger, så du kan justere dem
                i stedet for å skrive dem fra bunnen.
              </div>
            </div>
          </div>

          {!form.copy_from && (
            <div style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                <button
                  onClick={suggest}
                  disabled={suggesting || !form.description.trim()}
                  title={form.description.trim()
                    ? 'La AI skrive et utkast ut fra beskrivelsen'
                    : 'Skriv en beskrivelse først — den er grunnlaget for forslaget'}
                  style={{ ...btn.ghost, ...(suggesting || !form.description.trim() ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}>
                  {suggesting ? <>Foreslår<LoadingDots /></> : 'Foreslå instruksjoner'}
                </button>
                <span style={{ fontSize: 11.5, color: C.textFaint }}>
                  Utkast basert på beskrivelsen. Les gjennom og juster før du oppretter.
                </span>
              </div>

              <div style={{ ...metaLabel, marginBottom: 3 }}>Instruksjon per dokument</div>
              <AutoTextarea value={form.extract_system}
                onChange={e => setForm(f => ({ ...f, extract_system: e.target.value }))}
                spellCheck={false} style={{
                  width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
                  minHeight: 70, padding: '8px 12px', borderRadius: 8, fontSize: 12,
                  background: C.surface, color: C.text, border: `1px solid ${C.border}`,
                  fontFamily: 'monospace', lineHeight: 1.5, outline: 'none', marginBottom: 10,
                }} />

              <div style={{ ...metaLabel, marginBottom: 3 }}>Instruksjon for oppsummeringen</div>
              <AutoTextarea value={form.aggregate_system}
                onChange={e => setForm(f => ({ ...f, aggregate_system: e.target.value }))}
                spellCheck={false} style={{
                  width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
                  minHeight: 70, padding: '8px 12px', borderRadius: 8, fontSize: 12,
                  background: C.surface, color: C.text, border: `1px solid ${C.border}`,
                  fontFamily: 'monospace', lineHeight: 1.5, outline: 'none',
                }} />
              <div style={{ fontSize: 11, color: C.textFaint, marginTop: 4, lineHeight: 1.6 }}>
                Må be om JSON på formen {'{{"items": [{{"label": …, "description": …, "sources": […]}}]}}'} —
                med doble klammer, siden teksten kjøres gjennom en mal før den sendes til modellen.
              </div>
            </div>
          )}

          {err && <div style={{ fontSize: 12, color: C.danger, marginBottom: 10 }}>{err}</div>}

          <div style={{ display: 'flex', gap: 8 }}>
            {(() => {
              // Either copy the instructions from somewhere, or supply them.
              const ready = form.key.trim() && form.label.trim() &&
                (form.copy_from || (form.extract_system.trim() && form.aggregate_system.trim()))
              return (
                <button onClick={create} disabled={busy || !ready}
                  title={ready ? undefined : 'Fyll inn navn, nøkkel og enten en mal å bygge på eller begge instruksjonene'}
                  style={{ ...btn.primary, ...(busy || !ready ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}>
                  {busy ? 'Oppretter…' : 'Opprett'}
                </button>
              )
            })()}
            <button onClick={() => { setCreating(false); setErr('') }} disabled={busy} style={btn.ghost}>Avbryt</button>
          </div>
        </div>
      )}

      {!composing && (
        <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 4 }}>
            Malene, og hvilke av dem dokumentbanken tilbyr
          </div>
          <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6, marginBottom: 12 }}>
            Kryss av malene banken skal tilby i analysevisningen. Innebygde maler er
            en del av standardoppsettet og kan bare leses; egne maler kan redigeres,
            slettes — eller flyttes til de innebygde når de er ferdige.
          </div>

          {(indexes || []).length > 0 && (
            <select
              value={bank}
              onChange={e => selectBank(e.target.value)}
              disabled={types === null}
              style={{
                padding: '7px 10px', fontSize: 13, fontFamily: 'inherit', fontWeight: 600,
                border: `1px solid ${C.border}`, borderRadius: 8,
                background: C.surface, color: C.text, maxWidth: 340,
                cursor: types === null ? 'not-allowed' : 'pointer',
              }}>
              <option value="">Velg dokumentbank…</option>
              {(indexes || []).map(n => <option key={n} value={n}>{bankName(n)}</option>)}
            </select>
          )}

          <div style={{ fontSize: 11, color: C.textFaint, margin: '10px 0 6px' }}>
            {!bank
              ? 'Velg en dokumentbank for å styre hvilke maler den tilbyr. Malene under finnes uansett.'
              : Array.isArray(bankMap?.[bank])
                ? 'Banken har en egen liste i dag.'
                : 'Banken følger standardreglene i dag — lagrer du her, får den sin egen liste.'}
          </div>

          {types === null ? (
            <div style={{ fontSize: 13, color: C.textMute, display: 'inline-flex', alignItems: 'center' }}>
              Henter analysemaler<LoadingDots />
            </div>
          ) : (
            <div style={{ border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg, overflow: 'hidden' }}>
              {types.map((r, i) => (
                <div key={r.key} style={{
                  display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px',
                  borderTop: i === 0 ? 'none' : `1px solid ${C.border}`, flexWrap: 'wrap',
                }}>
                  <input
                    type="checkbox"
                    checked={!!bankPick?.has(r.key)}
                    disabled={!bankPick}
                    title={bankPick ? `Tilbys av ${bank}` : 'Velg en dokumentbank først'}
                    onChange={() => setBankPick(prev => {
                      const next = new Set(prev)
                      if (next.has(r.key)) next.delete(r.key); else next.add(r.key)
                      return next
                    })}
                    style={{ marginTop: 4, cursor: bankPick ? 'pointer' : 'not-allowed' }}
                  />
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 2 }}>
                      <span style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{r.label || r.key}</span>
                      <Tag tone={r.editable ? 'success' : 'neutral'}>{r.editable ? 'EGEN' : 'INNEBYGD'}</Tag>
                      {r.structured && <Tag tone="accent">STRUKTURERT</Tag>}
                      <span style={{ fontSize: 11, color: C.textFaint, fontFamily: 'monospace' }}>{r.key}</span>
                    </div>
                    {r.description && (
                      <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.5 }}>{r.description}</div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {r.editable ? (
                      <>
                        <button onClick={() => startEdit(r)} disabled={busy} style={btn.ghost}>Rediger</button>
                        <button onClick={() => setBuiltin(r, true)} disabled={busy} style={btn.ghost}
                          title="Flytt malen til de innebygde: den blir en del av standardoppsettet og låses for redigering">
                          Gjør innebygd
                        </button>
                        <button onClick={() => remove(r)} disabled={busy} style={btn.danger}>Slett</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => setViewing(r)} style={btn.ghost}>Se instruksjonene</button>
                        {r.custom && (
                          <button onClick={() => setBuiltin(r, false)} disabled={busy} style={btn.ghost}
                            title="Flytt malen tilbake til egne maler, slik at den kan redigeres igjen">
                            Gjør redigerbar
                          </button>
                        )}
                        {r.has_override && (
                          <button onClick={() => remove(r)} disabled={busy} style={btn.danger}
                            title="Fjern en tidligere endring og bruk instruksjonene som følger med">
                            Tilbakestill
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {bank && bankPick && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
              <button onClick={saveBank} disabled={busy} style={btn.primary}>
                {busy ? 'Lagrer…' : 'Lagre for denne banken'}
              </button>
              <button onClick={() => selectBank(bank)} disabled={busy} style={btn.ghost}>Forkast endringer</button>
              {bankMsg && <span style={{ fontSize: 12, color: C.success }}>{bankMsg}</span>}
            </div>
          )}
        </div>
      )}

      {err && !composing && <div style={{ fontSize: 12, color: C.danger, marginBottom: 10 }}>{err}</div>}

      <Modal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title="Instruksjonene i malen"
        subtitle={viewing?.label || viewing?.key}
        width={720}>
        {viewing && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 12, color: C.textMute, lineHeight: 1.6 }}>
              Dette er teksten analysen kjører på. Innebygde maler kan ikke endres —
              vil du ha en variant, lag en egen mal som bygger på denne.
            </div>
            {[['Instruksjon per dokument', viewing.extract_system],
              ['Instruksjon for oppsummeringen', viewing.aggregate_system]].map(([label, text]) => (
              <div key={label}>
                <div style={{ ...metaLabel, marginBottom: 4 }}>{label}</div>
                <AutoTextarea value={text || ''} readOnly spellCheck={false} style={{
                  width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
                  padding: '8px 12px', borderRadius: 8, fontSize: 12,
                  border: `1px solid ${C.border}`, fontFamily: 'monospace', lineHeight: 1.5,
                  outline: 'none', background: C.bg, color: C.textMute, cursor: 'default',
                }} />
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => setViewing(null)} style={btn.ghost}>Lukk</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!editing}
        onClose={() => { if (!busy) setEditing(null) }}
        title={editRow?.custom ? 'Rediger analysemal' : 'Rediger instruksjoner'}
        subtitle={editRow?.label || editing}
        width={720}>
        {editRow && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {editRow.custom && (
              <>
                <div>
                  <div style={{ ...metaLabel, marginBottom: 4 }}>Navn</div>
                  <input value={field('label')} onChange={e => setField('label', e.target.value)} style={inp.text} />
                </div>
                <div>
                  <div style={{ ...metaLabel, marginBottom: 4 }}>Beskrivelse</div>
                  <input value={field('description')} onChange={e => setField('description', e.target.value)} style={inp.text} />
                </div>
                <div>
                  <div style={{ ...metaLabel, marginBottom: 4 }}>Standardspørsmål</div>
                  <input value={field('default_question')} onChange={e => setField('default_question', e.target.value)} style={inp.text} />
                  <div style={{ fontSize: 11, color: C.textFaint, marginTop: 3 }}>
                    Brukes når analysen kjøres uten at du skriver inn et spørsmål.
                  </div>
                </div>
              </>
            )}

            <div>
              <div style={{ ...metaLabel, marginBottom: 3 }}>Instruksjon per dokument</div>
              <div style={{ fontSize: 11, color: C.textFaint, marginBottom: 5 }}>
                Styrer hva som hentes ut av hvert enkelt dokument.
              </div>
              <AutoTextarea value={field('extract_system')} onChange={e => setField('extract_system', e.target.value)}
                spellCheck={false} style={{
                  width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
                  padding: '8px 12px', borderRadius: 8, fontSize: 12, background: C.surface, color: C.text,
                  border: `1px solid ${C.border}`, fontFamily: 'monospace', lineHeight: 1.5, outline: 'none',
                }} />
            </div>

            <div>
              <div style={{ ...metaLabel, marginBottom: 3 }}>Instruksjon for oppsummeringen</div>
              <div style={{ fontSize: 11, color: C.textFaint, marginBottom: 5 }}>
                Styrer hvordan funnene fra alle dokumentene settes sammen. Må be om
                JSON på formen {'{"items": [{"label": …, "description": …, "sources": […]}]}'} —
                det er den formen visningen tegner.
              </div>
              <AutoTextarea value={field('aggregate_system')} onChange={e => setField('aggregate_system', e.target.value)}
                spellCheck={false} style={{
                  width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
                  padding: '8px 12px', borderRadius: 8, fontSize: 12, background: C.surface, color: C.text,
                  border: `1px solid ${C.border}`, fontFamily: 'monospace', lineHeight: 1.5, outline: 'none',
                }} />
            </div>

            {err && <div style={{ fontSize: 12, color: C.danger }}>{err}</div>}

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button onClick={save} disabled={busy} style={btn.primary}>{busy ? 'Lagrer…' : 'Lagre'}</button>
              <button onClick={() => setEditing(null)} disabled={busy} style={btn.ghost}>Avbryt</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

// Opened from Innstillinger, and modal: while a dokumentbank or its templates
// are being edited, the analysis behind is deliberately out of reach, so the two
// can't be operated against each other mid-edit.
//
// Escape is deliberately not bound. The panels hold dialogs of their own that do
// close on Escape, and one keypress must not close both.
function AdminDrawer({ open, onClose, children }) {
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prevOverflow }
  }, [open])

  if (!open) return null

  return (
    <div
      // Only a press that both starts and ends on the backdrop closes — dragging
      // a text selection out of the panel shouldn't dismiss it.
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{
        position: 'fixed', inset: 0, zIndex: 400,
        background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(2px)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        padding: '4vh 16px 16px',
      }}>
      <aside style={{
        ...card, width: 'min(1100px, 100%)', maxHeight: '92vh', overflowY: 'auto',
        padding: '1.25rem 1.5rem 2rem', boxShadow: '0 24px 60px rgba(15,23,42,0.28)',
      }}>
        {children}
      </aside>
    </div>
  )
}

// `locked` while a run is active: opening an entry then would replace the
// run's placeholder card and orphan its result (audit H8).
function ConversationSidebar({ open, onToggle, history, activeId, onSelect, onDelete, onClear, user, locked }) {
  const frame = {
    position: 'sticky', top: SIDEBAR_TOP, alignSelf: 'flex-start',
    height: `calc(100vh - ${SIDEBAR_TOP}px)`,
    borderRight: `1px solid ${C.border}`, background: C.surface,
    display: 'flex', flexDirection: 'column', flexShrink: 0,
  }

  if (!open) {
    return (
      <div style={{ ...frame, width: 40, alignItems: 'center', padding: '10px 0' }}>
        <button onClick={onToggle} title="Vis samtalelogg" style={{
          border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
          borderRadius: 8, width: 28, height: 28, cursor: 'pointer', fontSize: 15, lineHeight: 1,
        }}><ChevronRightIcon /></button>
        <div style={{
          writingMode: 'vertical-rl', marginTop: 12, fontSize: 11, letterSpacing: '.08em',
          textTransform: 'uppercase', color: C.textFaint, userSelect: 'none',
        }}>Samtalelogg{history.length ? ` · ${history.length}` : ''}</div>
      </div>
    )
  }

  return (
    <aside style={{ ...frame, width: 280, overflow: 'hidden' }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '10px 12px', borderBottom: `1px solid ${C.border}`,
      }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: C.text }}>Samtalelogg</div>
          <div style={{ fontSize: 11, color: C.textFaint, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 210 }}
            title={user ? `Logget inn som ${user} — loggen følger deg på tvers av enheter` : 'Ikke innlogget — loggen lagres kun i denne nettleseren'}>
            {user
                ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><UserIcon size={14} />{user}</span>
                : 'Kun denne nettleseren'}
          </div>
        </div>
        <button onClick={onToggle} title="Skjul panel" style={{
          border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
          borderRadius: 8, width: 28, height: 28, cursor: 'pointer', fontSize: 15, lineHeight: 1,
        }}><ChevronLeftIcon /></button>
      </div>

      {locked && history.length > 0 && (
        <div style={{ fontSize: 11.5, color: C.textMute, padding: '6px 12px 0' }}>
          Loggen er låst mens analysen kjører.
        </div>
      )}
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px', ...lockedWhile(locked) }}
        inert={locked || undefined} aria-disabled={locked || undefined}>
        {history.length === 0 ? (
          <div style={{ fontSize: 12, color: C.textFaint, padding: '12px 8px', lineHeight: 1.5 }}>
            Ingen samtaler ennå. Søk eller kjør en analyse, så dukker den opp her.
          </div>
        ) : history.map(entry => {
          const active = entry.id === activeId
          return (
            <div key={entry.id} onClick={() => { if (!locked) onSelect(entry) }} title={conversationTitle(entry)}
              style={{
                position: 'relative', padding: '8px 26px 8px 10px', marginBottom: 4,
                borderRadius: 8, cursor: 'pointer',
                background: active ? C.accentBg : 'transparent',
                border: `1px solid ${active ? C.accent : 'transparent'}`,
              }}
              onMouseEnter={e => { if (!active) e.currentTarget.style.background = C.bg }}
              onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent' }}>
              <div style={{
                fontSize: 13, color: active ? C.accent : C.text, fontWeight: active ? 600 : 500,
                lineHeight: 1.35, overflow: 'hidden', textOverflow: 'ellipsis',
                display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
              }}>{conversationTitle(entry)}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 11, color: C.textFaint }}>
                <span style={{
                  padding: '1px 6px', borderRadius: 99, background: C.bg, border: `1px solid ${C.border}`,
                  maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>{entry.index || '—'}</span>
                {entry.result?._type === 'skill_session' && (
                  <span title="Samtale med oppfølgingsspørsmål" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <ThreadIcon size={13} />{entry.turns || entry.result.turns?.length || 1}</span>
                )}
                <span>{relTime(entry.ts)}</span>
              </div>
              <button disabled={locked} onClick={e => {
                e.stopPropagation()
                if (window.confirm(`Slette «${conversationTitle(entry)}» fra samtaleloggen? Dette kan ikke angres.`)) onDelete(entry.id)
              }} title="Slett samtale"
                style={{
                  position: 'absolute', top: 6, right: 6, width: 18, height: 18, padding: 0,
                  border: 'none', background: 'transparent', color: C.textFaint,
                  cursor: 'pointer', fontSize: 15, lineHeight: 1, borderRadius: 4,
                }}
                onMouseEnter={e => { e.currentTarget.style.color = C.danger }}
                onMouseLeave={e => { e.currentTarget.style.color = C.textFaint }}>×</button>
            </div>
          )
        })}
      </div>

      {history.length > 0 && (
        <div style={{ borderTop: `1px solid ${C.border}`, padding: '8px 12px' }}>
          <button onClick={onClear} disabled={locked} style={{
            width: '100%', padding: '7px 10px', borderRadius: 8, ...lockedWhile(locked),
            border: `1px solid ${C.border}`, background: C.bg, color: C.danger,
            cursor: 'pointer', fontSize: 12, fontWeight: 600, fontFamily: 'inherit',
          }}>Tøm hele loggen</button>
        </div>
      )}
    </aside>
  )
}

export default function App() {
  const [server, setServer]             = useState(() => {
    try {
      const saved = window.localStorage.getItem(SERVER_STORAGE_KEY)
      if (saved && isHttpUrl(saved)) return saved
    } catch { /* private window */ }
    return webserverEndPoint
  })
  // Remembered only while it differs from the build's default, so a later
  // deploy with a new default is not overridden by a stale copy.
  useEffect(() => {
    try {
      if (server === webserverEndPoint) window.localStorage.removeItem(SERVER_STORAGE_KEY)
      else window.localStorage.setItem(SERVER_STORAGE_KEY, server)
    } catch { /* private window */ }
  }, [server])
  const [settingsOpen, setSettingsOpen] = useState(false)
  // Set by the pencil on a template card: which template the analysemaler panel
  // should open for editing. Cleared when the panel closes, or reopening it
  // from Innstillinger would jump straight back into that editor.
  const [editTemplateKey, setEditTemplateKey] = useState('')
  const [editSkillKey, setEditSkillKey] = useState('')
  const closeSettings = useCallback(() => setSettingsOpen(false), [])

  const closeAnalyses = useCallback(() => {
    setAnalysesOpen(false)
    setEditTemplateKey('')
  }, [])

  // The pencil on a template card: straight into that template's editor.
  const openTemplateEditor = useCallback((key) => {
    setSettingsOpen(false)
    setSidebarOpen(false)
    setSkillsOpen(false); setEditSkillKey('')
    setEditTemplateKey(key)
    setAnalysesOpen(true)
  }, [])

  // The pencil on a skill tile: straight into that skill's editor.
  const closeSkills = useCallback(() => {
    setSkillsOpen(false)
    setEditSkillKey('')
  }, [])
  const openSkillEditor = useCallback((key) => {
    setSettingsOpen(false)
    setSidebarOpen(false)
    closeAnalyses()
    setEditSkillKey(key)
    setSkillsOpen(true)
  }, [closeAnalyses])

  // Set while the document list holds changes step 2 hasn't built in yet. Lives
  // here rather than in AdminView so it survives switching to search and back.
  const [adminPending, setAdminPending] = useState(false)
  // A build or import is running in the panel. Leaving would discard the list
  // changes the job is in the middle of committing.
  const [adminBusy, setAdminBusy] = useState(false)
  // The analyses panel. Kept separate from `view` so the documents panel's own
  // guards and rollback stay untouched; they overlay the same area, so opening
  // one closes the other.
  const [analysesOpen, setAnalysesOpen] = useState(false)
  const [skillsOpen, setSkillsOpen]     = useState(false)
  // AdminView hands us its undo function so the confirm below can discard the
  // session's changes before the panel goes away.
  const adminRollbackRef = useRef(null)
  const registerRollback = useCallback((fn) => { adminRollbackRef.current = fn }, [])
  // Resolves true once the panel is closed. A second call while the first is
  // still rolling back is ignored (review B #4): it would run the rollback
  // twice and report the second run's 404/409s as failures.
  const leavingAdminRef = useRef(false)
  const leaveAdmin = useCallback(async () => {
    if (adminBusy || leavingAdminRef.current) return false
    if (adminPending) {
      if (!window.confirm(
        'Dokumentlisten er endret uten at dokumentbanken er oppdatert.\n\n'
        + 'Lukker du nå, forkastes endringene og listen settes tilbake slik den var '
        + 'da du åpnet panelet. Vil du beholde dem, kjør steg 2 «Bygg dokumentbanken» først.\n\n'
        + 'Lukke og forkaste endringene?'
      )) return false
      leavingAdminRef.current = true
      let outcome
      try { outcome = await adminRollbackRef.current?.() }
      catch (e) { outcome = { ok: false, message: `Endringene kunne ikke angres: ${e.message}` } }
      finally { leavingAdminRef.current = false }
      if (outcome && !outcome.ok) {
        // Stay in the panel: the list is not what the user was promised.
        window.alert(outcome.message)
        return false
      }
      if (outcome?.notice) window.alert(outcome.notice)
      setAdminPending(false)
    }
    setView('search')
    return true
  }, [adminPending, adminBusy])
  const [themeName, setThemeName]       = useState(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
      if (saved && THEMES[saved]) return saved
    } catch { /* ignore */ }
    return DEFAULT_THEME
  })

  // Apply synchronously during render so children see the fresh palette on
  // the same render that themeName changes. useEffect would run too late.
  applyTheme(themeName)

  useEffect(() => {
    try { window.localStorage.setItem(THEME_STORAGE_KEY, themeName) } catch { /* ignore */ }
  }, [themeName])
  const [view, setView]                 = useState('search')   // 'search' | 'admin'
  // Conversation log (left panel). Identity comes from App Service Easy Auth via
  // /me; when present the log is mirrored server-side (/history) so it follows the
  // user across devices. Without identity it stays per-browser in localStorage.
  const [currentUser, setCurrentUser]   = useState(null)
  const userRef                         = useRef(null)
  userRef.current = currentUser
  const serverSyncRef                   = useRef(false)  // true only when the API sees our identity
  const [history, setHistory]           = useState(() => loadHistory(null))
  const [activeConvId, setActiveConvId] = useState(null)
  const [sidebarOpen, setSidebarOpen]   = useState(() => {
    try { return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) !== '0' } catch { return true }
  })
  useEffect(() => {
    try { window.localStorage.setItem(SIDEBAR_STORAGE_KEY, sidebarOpen ? '1' : '0') } catch { /* ignore */ }
  }, [sidebarOpen])

  // Resolve identity, then load that user's log (server first, local cache fallback).
  // Two possible identity sources:
  //   1. API /me  — works when the App Service receives the principal (same origin
  //      or a Static Web Apps linked backend). Enables cross-device server sync.
  //   2. Static Web Apps /.auth/me — same origin as this SPA; gives the signed-in
  //      user even when the API can't see it, but only for per-browser namespacing.
  useEffect(() => {
    const base = server.replace(/\/$/, '')
    let cancelled = false
    ;(async () => {
      let user = null
      let serverBacked = false
      try {
        const r = await apiFetch(`${base}/me`, { cache: 'no-store' })
        if (r.ok) { const u = (await readJson(r)).user; if (u) { user = u; serverBacked = true } }
      } catch { /* auth off or unreachable */ }
      if (!user) {
        try {
          const r = await apiFetch('/.auth/me', { cache: 'no-store' })
          if (r.ok) { const cp = (await readJson(r)).clientPrincipal; if (cp?.userDetails) user = cp.userDetails }
        } catch { /* no SWA auth */ }
      }
      if (cancelled) return
      userRef.current = user
      serverSyncRef.current = serverBacked
      setCurrentUser(user)
      let list = loadHistory(user)
      if (serverBacked) {
        try {
          const r = await apiFetch(`${base}/history`, { cache: 'no-store' })
          if (r.ok) {
            const srv = (await readJson(r)).history
            if (Array.isArray(srv)) { list = srv; persistHistory(srv, user) }
          }
        } catch { /* keep local cache */ }
      }
      if (!cancelled) setHistory(list)
    })()
    return () => { cancelled = true }
  }, [server])

  // Mirror the full log to the server (fire-and-forget) — only when the API can
  // actually attribute it to this user; otherwise it stays per-browser.
  const syncServer = useCallback((list) => {
    if (!serverSyncRef.current) return
    const base = server.replace(/\/$/, '')
    apiFetch(`${base}/history`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ history: list }),
    }).catch(() => {})
  }, [server])

  const saveConversation = useCallback((entry) => {
    setHistory(prev => {
      const next = persistHistory([entry, ...prev.filter(c => c.id !== entry.id)], userRef.current)
      syncServer(next)
      return next
    })
    setActiveConvId(entry.id)
  }, [syncServer])
  const deleteConversation = useCallback((id) => {
    setHistory(prev => {
      const next = persistHistory(prev.filter(c => c.id !== id), userRef.current)
      syncServer(next)
      return next
    })
    setActiveConvId(cur => (cur === id ? null : cur))
  }, [syncServer])
  const clearHistory = useCallback(() => {
    if (!window.confirm('Slette hele samtaleloggen?')) return
    setHistory(() => { const next = persistHistory([], userRef.current); syncServer(next); return next })
    setActiveConvId(null)
  }, [syncServer])
  const openConversation = useCallback((entry) => {
    setView('search')
    setResults(entry.result ? [entry.result] : [])
    setActiveConvId(entry.id)
    // The entry belongs to its bank: continuing it (or re-running the question)
    // on whatever bank happens to be selected would answer from other documents.
    const entryIndex = entry.index || entry.result?.index_name || ''
    // Only a loaded bank list can say a bank is gone: before /indexes has
    // answered (or when it failed) the list is empty, not authoritative.
    const banksKnown = indexesRef.current.length > 0
    const bankGone = banksKnown && !!entryIndex && !indexesRef.current.includes(entryIndex)
    if (entryIndex && !bankGone && entryIndex !== selectedIndexRef.current) {
      selectedIndexRef.current = entryIndex
      setSelectedIndex(entryIndex)
    }
    if (entry.queryType) setQueryType(entry.queryType)
    setActiveSkill(entry.skill || '')
    if (bankGone && entry.result?._type === 'skill_session') {
      // Nowhere to continue it: show it read-only and say why.
      setSkillSessionId(null)
      setActiveSkill('')
      setQuestion('')
      setStatusErr(true)
      setStatus(`Dokumentbanken «${entryIndex}» finnes ikke lenger, så samtalen kan bare leses.`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    // A samtale picks up where it was left: the next question continues it.
    if (entry.result?._type === 'skill_session') {
      setSkillSessionId(entry.result._id)
      setSkillChatState(true)
      try { localStorage.setItem('skillChat', '1') } catch { /* private window */ }
      setQuestion('')
    } else {
      setQuestion(entry.question || '')
    }
    if (bankGone) {
      // The question is restored, but a new run would use the selected bank.
      setStatusErr(true)
      setStatus(`Dokumentbanken «${entryIndex}» finnes ikke lenger. Kjører du spørsmålet på nytt, brukes den valgte dokumentbanken.`)
    } else {
      setStatus('')
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])
  const [question, setQuestion]         = useState('')
  const [loading, setLoading]           = useState(false)
  const [status, setStatus]             = useState('')
  const [statusErr, setStatusErr]       = useState(false)
  // Server index-load readiness (polled from /health). Querying is blocked
  // until every index has finished loading — no silent fallback to another one.
  const [health, setHealth]             = useState({ state: 'loading', message: 'Kobler til serveren…', loaded: [], expected: [], failed: {} })
  const healthRef                       = useRef(health)
  healthRef.current = health
  const cancelRef                       = useRef({ controller: null, jobId: null, cancelled: false })
  const [results, setResults]           = useState([])
  const resultsRef                      = useRef(results)
  resultsRef.current = results
  // Samtalemodus for skills: follow-up questions continue the open samtale.
  // The choice is remembered per browser; the samtale itself is the
  // skill_session result whose _id is skillSessionId.
  const [skillChat, setSkillChatState]  = useState(() => {
    try { return localStorage.getItem('skillChat') === '1' } catch { return false }
  })
  const setSkillChat = useCallback((on) => {
    setSkillChatState(on)
    try { localStorage.setItem('skillChat', on ? '1' : '0') } catch { /* private window */ }
  }, [])
  const [skillSessionId, setSkillSessionId] = useState(null)
  // Ends the open samtale: it leaves the screen but stays in the samtalelogg.
  const newSkillSession = useCallback(() => {
    setResults(prev => prev.filter(r => r._type !== 'skill_session'))
    setSkillSessionId(null)
    setQuestion('')
    setActiveConvId(null)
    setStatusErr(false)
    setStatus('Ny samtale — skriv det første spørsmålet.')
    document.getElementById('analysis-question')?.focus()
  }, [])
  // Clears one result off the screen. The run itself stays in the samtalelogg.
  const dismissResult = useCallback((i) => {
    setResults(prev => prev.filter((_, j) => j !== i))
  }, [])
  const [indexes, setIndexes]           = useState([])
  const indexesRef                      = useRef(indexes)
  indexesRef.current = indexes
  const [bankLabels, setBankLabels]     = useState({})
  // { indexName: [keys] }, or null while /admin/index-query-types is out. The
  // two are not interchangeable: {} says "no bank pins anything", which offers
  // every mal, so an unanswered call must not be able to look like one.
  const [indexQueryTypes, setIndexQueryTypes] = useState(null)
  const [selectedIndex, setSelectedIndex] = useState('')
  const selectedIndexRef                = useRef('')
  const [options, setOptions]           = useState({})
  const [entries, setEntries]           = useState([])
  const [optionsErr, setOptionsErr]     = useState('')
  // null until /query-types has answered - same reasoning as indexQueryTypes.
  const [queryTypeDefs, setQueryTypeDefs] = useState(null)
  // Two sources, two errors: one answering fine must not wipe the other's.
  const [catalogErr, setCatalogErr] = useState('')       // /query-types
  const [bankPinsErr, setBankPinsErr] = useState('')     // /admin/index-query-types
  const queryTypesErr = catalogErr || bankPinsErr
  // /indexes failed: without it there is no bank selector at all (audit M14).
  const [indexesErr, setIndexesErr] = useState('')
  // Bumped when the stored questions change, so the empty state re-renders.
  const [, setExamplesVersion] = useState(0)
  const [filtersOpen, setFiltersOpen]   = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [promptsOpen, setPromptsOpen]   = useState(false)
  const [queryType, setQueryType]       = useState('free')
  // Frozen snapshot of the last-used report type, read once at mount. We can't
  // init queryType from it directly: until the bank and the malkatalog are both
  // known, that report type may not be "available" yet and the reset effect
  // below would wipe it. It is restored once availableQueryTypes exists.
  const [savedQueryType] = useState(() => {
    try { return window.localStorage.getItem(QUERYTYPE_STORAGE_KEY) || '' } catch { return '' }
  })

  // Only the analysetyper the selected dokumentbank offers - null while we
  // still lack the pieces to say. Both calls must be in: queryTypesForIndex
  // filters the QUERY_TYPES catalogue by the bank's pinned keys, so running it
  // on a half-loaded catalogue drops every mal the bank pinned that
  // /query-types hasn't delivered yet, leaving 'Fri analyse' standing alone.
  const availableQueryTypes = useMemo(
    () => (indexQueryTypes && queryTypeDefs
      ? queryTypesForIndex(selectedIndex, indexQueryTypes)
      : null),
    // queryTypeDefs isn't read here, but registerQueryTypes refills the module
    // array QUERY_TYPES when it lands, and that has to recompute this.
    [selectedIndex, indexQueryTypes, queryTypeDefs]
  )

  // The skills the selected bank offers, and the one picked instead of an
  // analysemal ('' when an analysemal runs).
  const [bankSkills, setBankSkills] = useState([])
  // Which bank bankSkills belongs to: right after a bank switch it still holds
  // the previous bank's list, which must not decide anything about this one.
  const [bankSkillsFor, setBankSkillsFor] = useState(null)
  const [activeSkill, setActiveSkill] = useState('')
  const refreshBankSkills = useCallback(async () => {
    const index = selectedIndex
    if (!index) { setBankSkills([]); setBankSkillsFor(index); return }
    let list = null
    try {
      const res = await apiFetch(`${server.replace(/\/$/, '')}/skills?index_name=${encodeURIComponent(index)}`)
      list = await readJson(res)
    } catch { list = null }
    if (selectedIndexRef.current !== index) return   // a newer bank's list is on its way
    setBankSkills(Array.isArray(list) ? list : [])
    // A failed fetch says nothing about which skills the bank offers: leave
    // bankSkillsFor unset so an open samtale is not ended for it.
    setBankSkillsFor(Array.isArray(list) ? index : null)
  }, [server, selectedIndex])
  useEffect(() => { refreshBankSkills() }, [refreshBankSkills])
  // A skill switched off for this bank — or a bank without it — falls back to
  // the analysemaler. An open samtale with it cannot be continued; say so
  // rather than let the next question quietly start an analysis.
  useEffect(() => {
    if (bankSkillsFor !== selectedIndex) return
    if (activeSkill && !bankSkills.some(s => s.key === activeSkill)) {
      setActiveSkill('')
      if (skillSessionId != null) {
        setSkillSessionId(null)
        setStatusErr(true)
        setStatus(`Skillen «${activeSkill}» er ikke slått på for denne dokumentbanken, så samtalen kan ikke fortsettes. Et nytt spørsmål starter en analyse.`)
      }
    }
  }, [bankSkills, bankSkillsFor, selectedIndex, activeSkill, skillSessionId])

  // Restore the last-used analysetype the first time we know what the bank
  // offers, then keep the selection inside that list.
  const queryTypeRestored = useRef(false)
  useEffect(() => {
    if (!availableQueryTypes) return
    const offers = (key) => availableQueryTypes.some(qt => qt.key === key)
    if (!queryTypeRestored.current) {
      queryTypeRestored.current = true
      if (savedQueryType && offers(savedQueryType)) { setQueryType(savedQueryType); return }
    }
    if (!offers(queryType)) setQueryType(availableQueryTypes[0]?.key || 'free')
  }, [availableQueryTypes, queryType, savedQueryType])

  // Persist report type so the app resumes where the user left off - but not
  // before the list is known, or the fallback above writes 'free' over the
  // stored choice while the bank's maler are still on their way.
  useEffect(() => {
    if (!availableQueryTypes) return
    try { window.localStorage.setItem(QUERYTYPE_STORAGE_KEY, queryType) } catch { /* ignore */ }
  }, [availableQueryTypes, queryType])
  const [nPersonas, setNPersonas]       = useState(3)
  const [chunksPerDoc, setChunksPerDoc] = useState(8)
  const [includeAggregate, setIncludeAggregate] = useState(true)
  const [language, setLanguage] = useState('no')

  const [draft, setDraft]                   = useState({})
  const draftRef                            = useRef({})
  const [activeFilters, setActiveFilters]   = useState({})
  const activeFiltersRef                    = useRef({})

  // Reload the filter options from document_store.json. Called on index/server
  // change and again whenever the bank is rebuilt, so a just-added document shows
  // up without having to switch index or reload the page. Keeps the user's active
  // filter selection intact — only the available options are refreshed.
  const refreshFilters = useCallback((signal) => {
    const base = server.replace(/\/$/, '')
    const qs   = selectedIndex ? `?index_name=${encodeURIComponent(selectedIndex)}` : ''
    return apiFetch(`${base}/document-store/filter-options${qs}`, signal ? { signal } : undefined)
      .then(readJson)
      .then(({ _entries = [], ...fields }) => { setEntries(_entries); setOptions(fields); setOptionsErr('') })
      .catch(err => { if (err.name !== 'AbortError') setOptionsErr('Kunne ikke laste filtervalg fra serveren') })
  }, [server, selectedIndex])

  useEffect(() => {
    // Switching index or server starts from a clean slate; a refresh does not.
    draftRef.current = {}
    activeFiltersRef.current = {}
    setDraft({})
    setActiveFilters({})
    setOptions({})

    const controller = new AbortController()
    refreshFilters(controller.signal)
    return () => controller.abort()
  }, [refreshFilters])

  const refreshExamples = useCallback(() => {
    const base = server.replace(/\/$/, '')
    return apiFetch(`${base}/admin/example-questions`)
      .then(readJson)
      .then(map => { registerExampleQuestions(map); setExamplesVersion(v => v + 1) })
      .catch(() => {})
  }, [server])

  const refreshQueryTypes = useCallback(() => {
    const base = server.replace(/\/$/, '')
    return apiFetch(`${base}/query-types`)
      .then(readJson)
      .then(defs => { registerQueryTypes(defs); setQueryTypeDefs(defs); setCatalogErr('') })
      // Say so rather than carrying on: swallowing this used to leave
      // QUERY_TYPES holding only the innebygde maler for the whole session.
      .catch(() => setCatalogErr('Kunne ikke laste analysemalene fra serveren.'))
  }, [server])

  // Per-index analysetype overrides ({ indexName: [keys] }); needed before we
  // can decide which types a (newly created) index actually exposes.
  const refreshIndexQueryTypes = useCallback(() => {
    const base = server.replace(/\/$/, '')
    return apiFetch(`${base}/admin/index-query-types`)
      .then(readJson)
      .then(map => {
        const m = map && typeof map === 'object' ? map : {}
        setIndexQueryTypes(m); setBankPinsErr('')
        return m
      })
      // Deliberately not {} - that reads as "no bank pins anything" and would
      // offer every mal as though nothing had ever been saved.
      .catch(() => {
        setBankPinsErr('Kunne ikke laste hvilke analysemaler banken tilbyr.')
        return null
      })
  }, [server])

  useEffect(() => {
    const base = server.replace(/\/$/, '')
    // The analysetype is no longer restored here: it needs the malkatalog as
    // well, and these calls land in whatever order the network gives them.
    // The effect above does it once both are in.
    apiFetch(`${base}/indexes`)
      .then(readJson)
      .then(list => {
        setIndexesErr('')
        setIndexes(list)
        if (list.length && !selectedIndexRef.current) {
          // Restore the last-used index when it still exists, else default to first.
          let saved = ''
          try { saved = window.localStorage.getItem(INDEX_STORAGE_KEY) || '' } catch { /* ignore */ }
          const initial = list.includes(saved) ? saved : list[0]
          selectedIndexRef.current = initial
          setSelectedIndex(initial)
        }
      })
      .catch(e => setIndexesErr(`Kunne ikke laste dokumentbankene fra serveren. ${e.message}`))
    refreshIndexQueryTypes()
    refreshQueryTypes()
    refreshExamples()
    // Without labels every bank shows its key, so a failure here is cosmetic.
    apiFetch(`${base}/bank-labels`)
      .then(readJson)
      .then(map => setBankLabels(map && typeof map === 'object' ? map : {}))
      .catch(() => {})
  }, [server, refreshQueryTypes, refreshIndexQueryTypes, refreshExamples])

  // Remember the selected index across sessions (mirrors theme persistence).
  useEffect(() => {
    if (selectedIndex) {
      try { window.localStorage.setItem(INDEX_STORAGE_KEY, selectedIndex) } catch { /* ignore */ }
    }
  }, [selectedIndex])

  // Poll /health until the server reports all indexes loaded. Keeps polling
  // (slower) while not ready so a recovery (e.g. after reindex) is picked up.
  useEffect(() => {
    const base = server.replace(/\/$/, '')
    let cancelled = false
    let timer = null
    const poll = async () => {
      try {
        const r = await apiFetch(`${base}/health`, { cache: 'no-store' })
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
      } catch {
        if (cancelled) return
        // Unreachable almost always means the server is still cold-starting and
        // loading its document banks — an Azure App Service instance spun up after
        // idle can take a couple of minutes. Treat it as "starting up" (not a hard
        // error) and keep polling; it recovers on its own.
        setHealth({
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

  const handleDraftChange = (field, vals) => {
    const next = { ...draftRef.current, [field]: vals }
    draftRef.current = next
    setDraft(next)
  }

  const applyFilters = useCallback(() => {
    const applied = {}
    Object.entries(draftRef.current).forEach(([key, vals]) => {
      if (vals?.length) applied[key] = vals
    })
    activeFiltersRef.current = applied
    setActiveFilters(applied)
    setFiltersOpen(false)
  }, [])

  const clearFilters = () => {
    draftRef.current = {}
    activeFiltersRef.current = {}
    setDraft({})
    setActiveFilters({})
  }

  const removeValue = (field, val) => {
    const next = (activeFiltersRef.current[field] || []).filter(v => v !== val)
    const updated = { ...activeFiltersRef.current }
    if (next.length) updated[field] = next
    else delete updated[field]
    activeFiltersRef.current = updated
    draftRef.current = { ...draftRef.current, [field]: next }
    setActiveFilters({ ...updated })
    setDraft({ ...draftRef.current })
  }

  const activeCount = Object.values(activeFilters).flat().length

  const cascadingOptions = useMemo(() => {
    if (!entries.length) return options
    const result = {}
    Object.keys(options).forEach(field => {
      const filtered = entries.filter(entry =>
        Object.entries(draft).every(([key, vals]) => {
          if (key === field || !vals?.length) return true
          const raw = String(entry[key] ?? '').trim()
          return vals.some(v => raw.split(';').map(s => s.trim()).includes(v))
        })
      )
      const vals = new Set()
      filtered.forEach(entry => {
        String(entry[field] ?? '').trim().split(';').forEach(p => { p = p.trim(); if (p) vals.add(p) })
      })
      result[field] = [...vals].sort()
    })
    return result
  }, [entries, options, draft])

  // Starting a run locks the question field (inert), which drops its focus to
  // the page. Move it to the status line, which reports the run's progress.
  // Not to «Avbryt»: the Enter that started the run (or its auto-repeat)
  // would then press it.
  const statusRef = useRef(null)
  useEffect(() => { if (loading) statusRef.current?.focus({ preventScroll: true }) }, [loading])

  const cancelRun = async () => {
    cancelRef.current.cancelled = true
    const { controller, jobId } = cancelRef.current
    if (controller) {
      try { controller.abort() } catch { /* ignore */ }
    }
    if (jobId) {
      try {
        await apiFetch(`${server.replace(/\/$/, '')}/aggregate/cancel/${jobId}`, { method: 'POST' })
      } catch { /* ignore */ }
    }
    setStatus('Avbryter…')
  }

  const runQuery = async (overrideQuestion) => {
    const q = (overrideQuestion ?? question).trim()
    // No early return on an empty question: the analysis then runs driven by
    // the query type's system prompt alone.
    // Block until the server has loaded all indexes — avoids querying the wrong
    // (or no) index while loading is still in progress.
    if (healthRef.current.state !== 'ready') {
      setStatusErr(true)
      setStatus(healthRef.current.message || 'Serveren er ikke klar ennå — vent til dokumentbankene er lastet.')
      return
    }
    if (overrideQuestion) setQuestion(overrideQuestion)
    if (activeSkill) return runSkill(q)
    setLoading(true)
    setStatus('Analyserer dokumenter — dette tar 1–3 min…')
    setStatusErr(false)

    const convId = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

    const controller = new AbortController()
    cancelRef.current = { controller, jobId: null, cancelled: false }

    const filters = activeFiltersRef.current
    const filtersToSend = Object.keys(filters).length
      ? Object.fromEntries(Object.entries(filters).map(([k, vals]) => [k, vals.join(';')]))
      : undefined

    try {
      const body = {
        question: q, query_type: queryType,
        chunks_per_doc: chunksPerDoc, index_name: selectedIndexRef.current,
        include_aggregate: includeAggregate,
        language,
        // Only «Personas» has a place to put this, and it is the only template
        // with a slider for it. Sending it everywhere made it look like a
        // setting every analysis has.
        ...(queryType === 'personas' ? { n_personas: nPersonas } : {}),
      }
      if (filtersToSend) body.filters = filtersToSend

      const placeholderId = Date.now()
      setResults(prev => [{
        _type: 'aggregate', _id: placeholderId, _loading: true,
        question: q, query_type: queryType, index_name: selectedIndexRef.current,
        documents_visited: 0, documents_with_findings: 0,
      }, ...prev])

      const res = await apiFetch(`${server.replace(/\/$/, '')}/aggregate/stream`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      })
      const { job_id } = await readJson(res)
      cancelRef.current.jobId = job_id

      const patch = (p) => setResults(prev => prev.map(r => r._id === placeholderId ? { ...r, ...p } : r))
      patch({ _job_id: job_id })

      let last = 0
      let done = false
      let failures = 0
      while (!done) {
        await new Promise(r => setTimeout(r, failures ? POLL_RETRY_DELAYS[failures - 1] : 600))
        if (cancelRef.current.cancelled && failures) throw new DOMException('Avbrutt', 'AbortError')
        let poll
        try {
          const pollRes = await apiFetch(`${server.replace(/\/$/, '')}/aggregate/stream/${job_id}?last=${last}`)
          // The job store lives in server memory: a 404 means it is gone
          // (restart, or expired) and retrying cannot bring it back.
          if (pollRes.status === 404) {
            throw new PollFailed('Analysejobben finnes ikke lenger på serveren (serveren kan ha startet på nytt). Start analysen på nytt.')
          }
          poll = await readJson(pollRes)
        } catch (e) {
          if (e instanceof PollFailed) throw e
          // A 502/504 from the front end or a dropped connection is often
          // momentary while the job keeps running — retry a few times.
          if (failures >= POLL_RETRY_DELAYS.length) {
            throw new PollFailed(`Nettverksfeil: mistet kontakten med serveren under analysen (${e.message})`)
          }
          failures++
          continue
        }
        failures = 0

        for (const evt of poll.events) {
          if (evt.event === 'node') {
            patch({ _currentNode: evt.node, _nodeMessage: evt.message })
            setStatus(evt.message)
          } else if (evt.event === 'doc_start') {
            patch({ _docIndex: evt.index, _docTotal: evt.total, _docTittel: evt.tittel })
            setStatus(`Behandler «${evt.tittel}»…`)
          } else if (evt.event === 'doc_done') {
            // Extraction runs in parallel, so completions arrive out of order —
            // use the server's monotonic `completed` count for a stable progress
            // number (falling back to index+1 for older servers).
            const visited = evt.completed ?? (evt.index + 1)
            patch({ documents_visited: visited })
            setStatus(`${visited}/${evt.total} dokumenter ferdig`)
          } else if (evt.event === 'result') {
            const items = evt[outputKeyFor(queryType)] || []
            // With the synthesis skipped the item list is empty by design, and
            // reporting "0 resultater" made a successful run look like a failure.
            setStatus(evt.aggregated === false
              ? `${evt.documents_visited} dokumenter · ${evt.documents_with_findings} med funn · analysert per dokument`
              : `${evt.documents_visited} dokumenter · ${evt.documents_with_findings} med funn · ${items.length} resultater`)
            patch({ ...evt, _loading: false, _type: 'aggregate' })
            saveConversation({
              id: convId, ts: Date.now(), mode: 'aggregate', queryType,
              index: selectedIndexRef.current, question: q,
              result: {
                _type: 'aggregate', _id: placeholderId, _loading: false,
                question: q, query_type: queryType, index_name: selectedIndexRef.current, ...evt,
              },
            })
            done = true
          } else if (evt.event === 'cancelled') {
            setStatusErr(true)
            setStatus(`Avbrutt: ${evt.message || 'av bruker'}`)
            patch({ _loading: false, _cancelled: true })
            done = true
          } else if (evt.event === 'error') {
            setStatusErr(true)
            setStatus(`Feil: ${evt.message}`)
            patch({ _loading: false })
            done = true
          }
        }
        last = poll.total
        if (poll.status === 'done' || poll.status === 'error' || poll.status === 'cancelled') done = true
      }
    } catch (e) {
      if (e.name === 'AbortError' || cancelRef.current.cancelled) {
        setStatusErr(true)
        setStatus('Avbrutt av bruker')
        setResults(prev => prev.map(r => r._loading ? { ...r, _loading: false, _cancelled: true } : r))
      } else {
        const message = e instanceof PollFailed || e instanceof ApiError ? e.message : `Nettverksfeil: ${e.message}`
        setStatusErr(true)
        setStatus(message)
        setResults(prev => prev.map(r => r._loading ? { ...r, _loading: false, _error: message } : r))
      }
    } finally {
      cancelRef.current = { controller: null, jobId: null, cancelled: false }
      setLoading(false)
    }
  }

  // One search across the bank and one answer — no job to poll. In samtalemodus
  // the answer joins the open samtale and the earlier turns go along as history;
  // the server keeps no session, so the samtale lives here (and in the logg).
  const runSkill = async (q) => {
    const skill = bankSkills.find(s => s.key === activeSkill)
    if (!q) {
      setStatusErr(true)
      setStatus('Skriv et spørsmål — en skill svarer på spørsmålet ditt.')
      return
    }
    setLoading(true)
    setStatusErr(false)
    const controller = new AbortController()
    cancelRef.current = { controller, jobId: null, cancelled: false }
    const filters = activeFiltersRef.current
    const placeholderId = Date.now()
    const index = selectedIndexRef.current
    const head = {
      _type: 'skill', _id: placeholderId, question: q, index_name: index,
      skill: activeSkill, skill_label: skill?.label || activeSkill,
    }
    // The samtale to continue: only the open one, and only while it is about
    // the same skill and bank — switching either starts a fresh one.
    let session = null
    if (skillChat || skill?.dialog) {
      session = resultsRef.current.find(r => r._type === 'skill_session' && r._id === skillSessionId
        && r.skill === activeSkill && r.index_name === index) || null
      if (!session) {
        session = {
          _type: 'skill_session', _id: placeholderId + 1, convId: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          index_name: index, skill: activeSkill, skill_label: skill?.label || activeSkill, turns: [],
        }
        const fresh = session
        setResults(prev => [fresh, ...prev])
        setSkillSessionId(fresh._id)
      }
    }
    const priorTurns = session ? session.turns.filter(t => !t._loading && !t._error && t.answer) : []
    const convId = session ? session.convId : 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
    const sessionId = session?._id
    setStatus(priorTurns.length
      ? `Oppfølgingsspørsmål ${priorTurns.length + 1} i samtalen med «${skill?.label || activeSkill}»…`
      : `Søker med «${skill?.label || activeSkill}»…`)
    const patch = sessionId
      ? (p) => setResults(prev => prev.map(r => r._id !== sessionId ? r
          : { ...r, turns: r.turns.map(t => t._id === placeholderId ? { ...t, ...p } : t) }))
      : (p) => setResults(prev => prev.map(r => r._id === placeholderId ? { ...r, ...p } : r))
    if (sessionId) {
      setResults(prev => prev.map(r => r._id === sessionId ? { ...r, turns: [...r.turns, { ...head, _loading: true }] } : r))
    } else {
      setResults(prev => [{ ...head, _loading: true }, ...prev])
    }
    try {
      const body = { skill: activeSkill, question: q, index_name: index, language }
      if (Object.keys(filters).length) {
        body.filters = Object.fromEntries(Object.entries(filters).map(([k, vals]) => [k, vals.join(';')]))
      }
      if (priorTurns.length) body.history = priorTurns.map(t => ({ question: t.question, answer: t.answer }))
      const res = await apiFetch(`${server.replace(/\/$/, '')}/skill/query`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: controller.signal,
      })
      const data = await readJson(res)
      const result = { ...head, ...data, _loading: false }
      patch(result)
      setStatus(`${(data.sources || []).length} tekstbiter fra banken`)
      if (sessionId) {
        setQuestion('')
        const base = session
        saveConversation({
          id: convId, ts: Date.now(), mode: 'skill', skill: activeSkill, index,
          question: priorTurns[0]?.question || q, turns: priorTurns.length + 1,
          result: { ...base, filters: base.filters || data.filters, turns: [...priorTurns, result] },
        })
      } else {
        saveConversation({
          id: convId, ts: Date.now(), mode: 'skill', skill: activeSkill,
          index, question: q, result,
        })
      }
    } catch (e) {
      setStatusErr(true)
      if (e.name === 'AbortError' || cancelRef.current.cancelled) {
        setStatus('Avbrutt av bruker')
        patch({ _loading: false, _cancelled: true, _error: 'Avbrutt.' })
      } else {
        setStatus(`Feil: ${e.message}`)
        patch({ _loading: false, _error: e.message })
      }
    } finally {
      cancelRef.current = { controller: null, jobId: null, cancelled: false }
      setLoading(false)
    }
  }

  // The samtale the next skill question continues, if any — what the input,
  // the button and «Ny samtale» are shown for.
  // A dialogbasert skill is always a samtale, whatever the checkbox says.
  const skillIsDialog = !!bankSkills.find(s => s.key === activeSkill)?.dialog
  const chatOn = skillChat || skillIsDialog
  const openSkillSession = activeSkill && chatOn
    ? results.find(r => r._type === 'skill_session' && r._id === skillSessionId
        && r.skill === activeSkill && r.index_name === selectedIndex && (r.turns || []).length > 0)
    : null
  const placeholder = openSkillSession
    ? (skillIsDialog ? 'Svar eller spør videre — samtalen så langt huskes…' : 'Still et oppfølgingsspørsmål — samtalen så langt huskes…')
    : activeSkill
    ? (bankSkills.find(s => s.key === activeSkill)?.description || 'Skriv et spørsmål…') + ' (skriv spørsmålet ditt)'
    : (QUERY_TYPES.find(q => q.key === queryType)?.description || 'Skriv et spørsmål…')
      + ''

  return (
    <BankLabelsContext.Provider value={bankLabels}>
    <div style={{
      minHeight: '100vh',
      background: C.bg,
      fontFamily: '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      color: C.text,
    }}>
      {/* Top bar */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: C.headerBg, backdropFilter: 'blur(8px)',
        borderBottom: `1px solid ${C.border}`,
      }}>
        <div style={{ maxWidth: 1440, margin: '0 auto', padding: '12px 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {/* A page with a folded corner, checked: documents, and the
                analysis run across them. Two strokes, so it stays legible at 32px. */}
            <div style={{
              width: 32, height: 32, borderRadius: 8, flexShrink: 0,
              background: `linear-gradient(135deg, ${C.accent}, #60A5FA)`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff"
                strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M13.5 3.5H8A2 2 0 0 0 6 5.5v13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8z" />
                <path d="M13.5 3.5V8H18" />
                <path d="M9.5 13.8l1.9 1.9L15 12" />
              </svg>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ fontSize: 16, fontWeight: 600, color: C.text, lineHeight: 1.2 }}>DokumentLab</div>
                <InfoButton
                  title={APP_INFO.title}
                  paragraphs={APP_INFO.paragraphs}
                  steps={APP_INFO.steps}
                  footnote={APP_INFO.footnote}
                />
              </div>
              <div style={{ fontSize: 13, color: C.textMute, lineHeight: 1.2 }}>Hele samlingen, dokument for dokument</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {indexes.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
                <span style={{ fontSize: 12, color: C.textFaint }}>Dokumentbank:</span>
                <select
                  value={selectedIndex}
                  disabled={loading}
                  onChange={e => {
                    selectedIndexRef.current = e.target.value
                    setSelectedIndex(e.target.value)
                    // Switching index always proposes "Fri analyse" first.
                    setQueryType('free')
                  }}
                  style={{
                    padding: '6px 10px', fontSize: 13, fontFamily: 'inherit',
                    border: `1px solid ${C.border}`, borderRadius: 8,
                    background: C.surface, color: C.text, cursor: 'pointer',
                  }}>
                  {indexes.map(name => <option key={name} value={name}>{bankLabels[name] || name}</option>)}
                </select>
              </div>
            )}
            <button
              onClick={() => setSettingsOpen(true)}
              title="Innstillinger"
              aria-haspopup="dialog"
              style={{
                padding: '7px 9px', borderRadius: 8, border: `1px solid ${C.border}`,
                background: settingsOpen ? C.accentBg : C.surface, cursor: 'pointer', fontSize: 15,
                color: settingsOpen ? C.accent : C.textMute, lineHeight: 1,
              }}
            ><SettingsIcon /></button>
          </div>
        </div>
      </header>

      <div style={{ display: 'flex', alignItems: 'flex-start' }}>
        <ConversationSidebar
          open={sidebarOpen}
          onToggle={() => setSidebarOpen(o => !o)}
          history={history}
          activeId={activeConvId}
          onSelect={openConversation}
          onDelete={deleteConversation}
          onClear={clearHistory}
          user={currentUser}
          locked={loading}
        />
        <AdminDrawer open={view === 'admin'} onClose={leaveAdmin}>
          <AdminView
            server={server}
            indexName={selectedIndex}
            indexes={indexes}
            onSelectIndex={(name) => {
              selectedIndexRef.current = name
              setSelectedIndex(name)
              setQueryType('free')
            }}
            onBackToSearch={leaveAdmin}
            onPendingChange={setAdminPending}
            onBusyChange={setAdminBusy}
            registerRollback={registerRollback}
            onExamplesChanged={refreshExamples}
            onDocsChanged={() => refreshFilters()}
            onIndexCreated={(name) => {
              setIndexes(prev => prev.includes(name) ? prev : [...prev, name].sort())
              selectedIndexRef.current = name
              setSelectedIndex(name)
              // A fresh index always defaults to "Fri analyse" — the only type
              // guaranteed to apply before any per-index types are pinned.
              setQueryType('free')
              // Pick up the analysetyper just pinned to the new index.
              refreshIndexQueryTypes()
            }}
            onBankRenamed={(name, label) => {
              setBankLabels(prev => {
                const next = { ...prev }
                if (label && label !== name) next[name] = label
                else delete next[name]
                return next
              })
            }}
            onIndexDeleted={(name) => {
              setBankLabels(prev => { const next = { ...prev }; delete next[name]; return next })
              const next = indexes.filter(n => n !== name)
              setIndexes(next)
              // Fall back to whatever bank is left, or none at all.
              const fallback = next[0] || ''
              selectedIndexRef.current = fallback
              setSelectedIndex(fallback)
              setQueryType('free')
              setResults([])
              refreshIndexQueryTypes()
            }}
          />
        </AdminDrawer>

        <AdminDrawer open={skillsOpen} onClose={closeSkills}>
          <SkillsAdmin
            server={server}
            indexes={indexes}
            currentIndex={selectedIndex}
            onBackToSearch={closeSkills}
            onChanged={refreshBankSkills}
            editKey={editSkillKey}
          />
        </AdminDrawer>

        <AdminDrawer open={analysesOpen} onClose={closeAnalyses}>
          <AnalysisAdmin
            server={server}
            indexes={indexes}
            currentIndex={selectedIndex}
            editKey={editTemplateKey}
            onBackToSearch={closeAnalyses}
            onChanged={async () => { await refreshQueryTypes(); await refreshIndexQueryTypes() }}
          />
        </AdminDrawer>
        <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ maxWidth: 1440, margin: '0 auto', padding: '32px 32px 64px' }}>

        {indexesErr && (
          <div role="alert" style={{
            ...card, padding: '0.9rem 1.25rem', marginBottom: 16,
            border: `1px solid ${C.danger}`, background: C.dangerBg, color: C.danger, fontSize: 13.5,
          }}>
            {indexesErr} Last siden på nytt, eller kontroller Server-URL under Innstillinger.
          </div>
        )}

        {/* Index-load readiness banner — querying is blocked until ready */}
        {health.state !== 'ready' && (
          <div style={{
            ...card, padding: '0.9rem 1.25rem', marginBottom: 16,
            border: `1px solid ${health.state === 'error' ? C.danger : C.borderHi}`,
            background: health.state === 'error' ? C.dangerBg : C.accentBg,
          }}>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4,
              color: health.state === 'error' ? C.danger : C.text }}>
              {health.state === 'error' ? 'Serveren er ikke klar'
                : health.state === 'connecting' ? 'Serveren starter opp…'
                : 'Laster inn dokumentbanker…'}
            </div>
            <div style={{ fontSize: 13, color: C.textMute }}>
              {health.message || (health.state === 'error'
                ? 'Kunne ikke laste alle dokumentbankene.'
                : 'Venter på at alle dokumentbanker er lastet inn før analyse kan kjøres.')}
            </div>
            {health.expected.length > 0 && (
              <div style={{ fontSize: 12, color: C.textFaint, marginTop: 6 }}>
                {health.loaded.length}/{health.expected.length} dokumentbanker lastet
                {(() => {
                  const remaining = health.expected.filter(
                    n => !health.loaded.includes(n) && !(health.failed || {})[n])
                  return remaining.length > 0 ? ` · gjenstår: ${remaining.join(', ')}` : ''
                })()}
                {Object.keys(health.failed || {}).length > 0 &&
                  ` · feilet: ${Object.keys(health.failed).join(', ')}`}
              </div>
            )}
          </div>
        )}
        {/* Analysetype */}
        <div style={{ marginBottom: 16, ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
          {!availableQueryTypes ? (
            <div style={{
              padding: '12px 14px', borderRadius: 10, fontSize: 13, lineHeight: 1.5,
              border: `1px solid ${queryTypesErr ? C.danger : C.border}`,
              background: queryTypesErr ? C.dangerBg : C.surface,
              color: queryTypesErr ? C.danger : C.textMute,
            }}>
              {queryTypesErr
                ? `${queryTypesErr} Last siden på nytt — hvilke maler banken tilbyr kan ikke vises uten.`
                : <>Henter analysemaler<LoadingDots /></>}
            </div>
          ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            {availableQueryTypes.map(qt => {
              const active = !activeSkill && queryType === qt.key
              // A template made here can be edited; a built-in is read-only, and
              // the server says which is which.
              const cfg = queryTypeDefs[qt.key]
              const editable = !!cfg?.custom && !cfg?.builtin
              return (
                // The card is a button, so the pencil has to sit beside it
                // rather than inside it.
                <div key={qt.key} style={{ position: 'relative', display: 'flex' }}>
                  <button disabled={loading} onClick={() => { setQueryType(qt.key); setActiveSkill('') }} style={{
                    flex: 1, minWidth: 0,
                    padding: '16px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
                    border: `1px solid ${C.border}`,
                    boxShadow: active ? `inset 0 0 0 1px ${C.accent}` : 'none',
                    background: active ? C.accentBg : C.surface,
                    fontFamily: 'inherit', transition: 'background-color .15s ease-out, box-shadow .15s ease-out',
                  }}>
                    <div style={{ fontSize: 14, fontWeight: 500, color: C.text, marginBottom: 4, paddingRight: editable ? 48 : 20 }}>{qt.label}</div>
                    <div style={{ fontSize: 13, color: C.textMute, lineHeight: 1.45 }}>{qt.description}</div>
                  </button>
                  <div aria-hidden="true" style={{
                    position: 'absolute', top: 16, right: 16,
                    width: 8, height: 8, borderRadius: 99,
                    background: active ? C.accent : 'transparent',
                    border: `1px solid ${active ? C.accent : C.borderHi}`,
                  }} />
                  {editable && (
                    <button
                      disabled={loading}
                      onClick={() => openTemplateEditor(qt.key)}
                      title={`Rediger «${qt.label}»`}
                      aria-label={`Rediger analysemalen ${qt.label}`}
                      style={{
                        position: 'absolute', top: 12, right: 32,
                        border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
                        borderRadius: 6, width: 22, height: 22, lineHeight: 0,
                        cursor: 'pointer', padding: 0,
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                      }}><PenIcon /></button>
                  )}
                </div>
              )
            })}
          </div>
          )}
          {bankSkills.length > 0 && (
            <>
              <div style={{ ...metaLabel, margin: '16px 0 8px' }}>Skills — raskt svar fra ett søk i hele banken</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                {bankSkills.map(s => {
                  const active = activeSkill === s.key
                  return (
                    <div key={s.key} style={{ position: 'relative', display: 'flex' }}>
                      <button disabled={loading} onClick={() => setActiveSkill(s.key)} style={{
                        flex: 1, minWidth: 0,
                        padding: '16px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
                        border: `1px dashed ${C.borderHi}`,
                        boxShadow: active ? `inset 0 0 0 1px ${C.accent}` : 'none',
                        background: active ? C.accentBg : C.surface, fontFamily: 'inherit',
                        transition: 'background-color .15s ease-out, box-shadow .15s ease-out',
                      }}>
                        <div style={{ fontSize: 14, fontWeight: 500, color: C.text, marginBottom: 4, paddingRight: 30 }}>{s.label}</div>
                        <div style={{ fontSize: 13, color: C.textMute, lineHeight: 1.45 }}>{s.description}</div>
                      </button>
                      <button
                        onClick={() => openSkillEditor(s.key)}
                        title={`Rediger «${s.label}»`}
                        aria-label={`Rediger skillen ${s.label}`}
                        style={{
                          position: 'absolute', top: 12, right: 12,
                          border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
                          borderRadius: 6, width: 22, height: 22, lineHeight: 0,
                          cursor: 'pointer', padding: 0,
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        }}><PenIcon /></button>
                    </div>
                  )
                })}
              </div>
            </>
          )}
          {activeSkill && (
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 12, cursor: skillIsDialog ? 'default' : 'pointer', ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
            <input type="checkbox" checked={chatOn} disabled={skillIsDialog} onChange={e => setSkillChat(e.target.checked)} style={{ marginTop: 3 }} />
            <span>
              <span style={{ fontSize: 13, color: C.text }}>
                {skillIsDialog ? 'Dialog — skillen husker samtalen og kan spørre tilbake' : 'Samtalemodus — still oppfølgingsspørsmål'}
              </span>
              <span style={{ display: 'block', fontSize: 12, color: C.textMute, lineHeight: 1.5 }}>
                {skillIsDialog
                  ? 'Denne skillen er dialogbasert: svarene samles i én samtale, og den stiller oppklarende spørsmål når den trenger det. Start en ny samtale når du bytter tema.'
                  : 'Svarene samles i én samtale, og skillen husker det som er spurt og svart når du spør videre. Start en ny samtale når du bytter tema. Uten dette er hvert spørsmål et nytt, frittstående søk.'}
              </span>
            </span>
          </label>
          )}
          {!activeSkill && (
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 12, cursor: 'pointer' }}>
            <input type="checkbox" checked={includeAggregate} onChange={e => setIncludeAggregate(e.target.checked)} style={{ marginTop: 3 }} />
            <span>
              <span style={{ fontSize: 13, color: C.text }}>Slå sammen funn til én liste på tvers av dokumentene</span>
              <span style={{ display: 'block', fontSize: 12, color: C.textMute, lineHeight: 1.5 }}>
                Funn som går igjen i flere dokumenter slås sammen til en samlet liste.
                Uten dette får du kun analysen av hvert dokument for seg — det går raskere.
              </span>
            </span>
          </label>
          )}
        </div>

        {/* Search input — large, prominent */}
        <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 6, ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
            <label htmlFor="analysis-question" style={{ ...metaLabel }}>Spørsmål til dokumentene</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label htmlFor="analysis-language" style={{ ...metaLabel }}>Svarspråk</label>
              <select
                id="analysis-language"
                value={language}
                onChange={e => setLanguage(e.target.value)}
                style={{
                  padding: '4px 8px', borderRadius: 8,
                  border: `1px solid ${C.borderHi}`, background: C.surface,
                  fontSize: 12.5, color: C.text, fontFamily: 'inherit', cursor: 'pointer',
                }}>
                {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1, position: 'relative', display: 'flex', ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
              <input
                id="analysis-question"
                value={question}
                onChange={e => setQuestion(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !loading && runQuery()}
                placeholder={placeholder}
                style={{
                  flex: 1, padding: '12px 16px', borderRadius: 10,
                  border: `1px solid ${C.borderHi}`, background: C.surface,
                  fontSize: 15, outline: 'none', fontFamily: 'inherit', color: C.text,
                  transition: 'border-color .15s ease-out, box-shadow .15s ease-out',
                }}
                onFocus={e => {
                  e.target.style.borderColor = C.accent
                  e.target.style.boxShadow = `0 0 0 3px ${C.accentSoft}`
                }}
                onBlur={e => {
                  e.target.style.borderColor = C.borderHi
                  e.target.style.boxShadow = 'none'
                }}
              />
            </div>
            <button onClick={() => runQuery()} disabled={loading || health.state !== 'ready'} style={{
              padding: '12px 24px', borderRadius: 10, border: 'none',
              background: loading || health.state !== 'ready' ? C.borderHi : C.accent,
              color: C.onAccent, cursor: loading || health.state !== 'ready' ? 'not-allowed' : 'pointer',
              fontSize: 15, fontWeight: 500, whiteSpace: 'nowrap', fontFamily: 'inherit',
              minWidth: 110,
            }}>
              {loading ? <LoadingDots /> : openSkillSession ? 'Spør videre' : activeSkill ? 'Spør' : 'Analyser'}
            </button>
            {openSkillSession && !loading && (
              <button onClick={newSkillSession} title="Avslutt samtalen og begynn på nytt — den ligger fortsatt i samtaleloggen" style={{
                padding: '12px 16px', borderRadius: 10,
                border: `1px solid ${C.borderHi}`, background: C.surface, color: C.text,
                cursor: 'pointer', fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', fontFamily: 'inherit',
              }}>
                <PlusIcon size={14} /> Ny samtale
              </button>
            )}
            {loading && (
              <button onClick={cancelRun} style={{
                padding: '12px 18px', borderRadius: 10,
                border: `1px solid ${C.danger}`, background: C.surface, color: C.danger,
                cursor: 'pointer', fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap',
                fontFamily: 'inherit',
              }}>
                Avbryt
              </button>
            )}
          </div>

          {/* Options row: filters + advanced */}
          <div style={{ display: 'flex', gap: 18, marginTop: 14, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
              <SectionToggle open={filtersOpen} onToggle={() => setFiltersOpen(p => !p)} label="Filtre" badge={activeCount} />
              <SectionToggle open={advancedOpen} onToggle={() => setAdvancedOpen(p => !p)} label="Analysedybde" />
              <SectionToggle open={promptsOpen} onToggle={() => setPromptsOpen(p => !p)} label="Se instruksjonene" />
            </div>
            {/* Outside the locked area: run progress and errors must stay
                readable for screen readers while a run is active. */}
            {status && (
              <div ref={statusRef} tabIndex={-1} role="status" aria-live="polite" style={{
                marginLeft: 'auto',
                fontSize: 12,
                color: statusErr ? C.danger : C.textMute,
                background: statusErr ? C.dangerBg : C.bg,
                padding: '4px 10px', borderRadius: 6,
                border: `1px solid ${statusErr ? C.danger : C.border}`,
                maxWidth: 480, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {status}
              </div>
            )}
          </div>

          {/* Filters and analysis depth apply to the next run, so they are
              locked while one is active. */}
          <div style={lockedWhile(loading) || undefined} inert={loading || undefined} aria-disabled={loading || undefined}>
          {/* Filters drawer */}
          {optionsErr && <div style={{ fontSize: 12, color: C.danger, marginTop: 6 }}>{optionsErr}</div>}
          {filtersOpen && (
            <FilterPanel
              draft={draft}
              onChangeDraft={handleDraftChange}
              onApply={applyFilters}
              onClear={clearFilters}
              options={cascadingOptions}
              entries={entries}
            />
          )}
          <ActiveFilterTags filters={activeFilters} onRemoveValue={removeValue} />

          {/* Analysedybde drawer */}
          {advancedOpen && (
            <div style={{ marginTop: 14, padding: '14px 16px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
                {queryType === 'personas' && (
                  <ParamSlider label="Antall personas" min={1} max={8} step={1} value={nPersonas} onChange={setNPersonas} format={v => v} />
                )}
                <ParamSlider label="Chunks per doc" min={1} max={16} step={1} value={chunksPerDoc} onChange={setChunksPerDoc} format={v => v} info={PARAM_INFO.chunks_per_doc} />
              </div>
            </div>
          )}
          </div>

          {/* Instructions drawer — sits below, as its own thing */}
          {promptsOpen && (
            <div style={{ marginTop: 14, padding: '14px 16px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10 }}>
              <PromptsViewer queryType={queryType} defs={queryTypeDefs} />
            </div>
          )}
        </div>

        {/* Results */}
        {results.length === 0 && !loading && (
          <EmptyState indexName={selectedIndex} onPick={q => runQuery(q)} />
        )}
        <ServerContext.Provider value={server}>
          {/* Keyed by id: new results are prepended, and an index key would hand
              the old first card's UI state to the new one. Old log entries
              without an id fall back to their position. */}
          {results.map((data, i) =>
            data._type === 'aggregate'
              ? <AggregateResultCard key={data._id ?? `i${i}`} data={data} onDismiss={() => dismissResult(i)} />
              : data._type === 'skill'
                ? <SkillResultCard key={data._id ?? `i${i}`} data={data} onDismiss={() => dismissResult(i)} />
              : data._type === 'skill_session'
                ? <SkillSessionCard key={data._id} data={data}
                    active={chatOn && data._id === skillSessionId}
                    onNewSession={chatOn && data._id === skillSessionId ? newSkillSession : null}
                    onDismiss={() => { dismissResult(i); if (data._id === skillSessionId) setSkillSessionId(null) }} />
                : <QueryResultCard key={data._id ?? `i${i}`} data={data} onDismiss={() => dismissResult(i)} />
          )}
        </ServerContext.Provider>

      </div>
        </div>

      </div>

      <SettingsModal
        open={settingsOpen}
        onClose={closeSettings}
        server={server}
        onServerChange={setServer}
        themeName={themeName}
        onThemeChange={setThemeName}
        onOpenDocs={() => {
          setSettingsOpen(false); setSidebarOpen(false); setAnalysesOpen(false); setSkillsOpen(false); setEditSkillKey(''); setView('admin')
        }}
        onOpenTemplates={async () => {
          setSettingsOpen(false); setSidebarOpen(false)
          // The documents panel may refuse to close (a build running, the
          // rollback declined or failed); then stay there.
          if (!(await leaveAdmin())) return
          setSkillsOpen(false); setEditSkillKey(''); setAnalysesOpen(true)
        }}
        onOpenSkills={async () => {
          setSettingsOpen(false); setSidebarOpen(false)
          if (!(await leaveAdmin())) return
          closeAnalyses(); setSkillsOpen(true)
        }}
      />
    </div>
    </BankLabelsContext.Provider>
  )
}
