// A template is two instructions and two JSON shapes, and writing all four as
// prose means keeping an instruction in step with an example further down it.
// The veiviser asks for the parts instead — what to ask each document, how to
// answer, which concepts to keep apart, and which fields to hand back — and the
// server writes the prompts from the answers. The answers are stored with the
// template, so reopening it shows the questions again rather than the prose.

export const EMPTY_WIZARD = {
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
export const AGG_RULES = [
  { key: 'monstre',      text: 'Identifiser mønstre som går igjen på tvers av dokumentene.' },
  { key: 'sla_sammen',   text: 'Slå sammen funn som overlapper eller beskriver det samme, i stedet for å gjenta dem.' },
  { key: 'kilder',       text: 'Oppgi for hvert funn hvilke dokumenter (titler) som peker i samme retning.' },
  { key: 'flere_kilder', text: 'Prioriter funn som støttes av flere dokumenter, og si tydelig fra når et funn bare bygger på ett.' },
  { key: 'sorter',       text: 'List de best underbygde funnene først.' },
  { key: 'ikke_nytt',    text: 'Ikke legg til funn som ikke finnes i analysene per dokument.' },
]

// Where the summary starts when nothing is written yet — the rules and fields
// below it do most of the work.
export const DEFAULT_AGG_OPPDRAG = 'Du får analysene av hvert enkelt dokument og skal slå dem sammen til en samlet oversikt på tvers av dokumentene.'

// Strategisk risiko, as the veiviser would have been filled in to produce it.
// Offered as a starting point because it is the worked example people know: the
// quickest way to see what belongs in each box is to read one that is filled.
export const RISK_EXAMPLE = {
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

// Colours an author can put on a field's margin stripe. Fixed hexes so the
// stripe reads the same in light and dark; legacy 'danger' maps to the first.
export const STRIPE_COLORS = ['#DC2626', '#EA580C', '#D97706', '#16A34A', '#0891B2', '#2563EB', '#7C3AED', '#DB2777']

// Marks the anchor's own row in FieldRows' list.
export const ANCHOR = '__anchor__'

export const WIZARD_STEPS = ['Om malen', 'Per dokument', 'Oppsummering', 'Se over']
