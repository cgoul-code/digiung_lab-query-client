// No template names a dokumentbank. What a bank offers is its own saved list,
// set in «Administrer analysemaler» — a template tied to a bank name would
// vanish with that bank, and nothing in the app could offer it again.
export const BUILTIN_QUERY_TYPES = [
  { key: 'problems', label: 'Problemer',         description: 'Hvilke problemer sliter unge med?' },
  { key: 'moments',  label: 'Kritiske øyeblikk', description: 'Vendepunkter i unges liv' },
  { key: 'personas', label: 'Personas',          description: 'Syntetiser personas basert på funn' },
  { key: 'free',     label: 'Fri dybdeanalyse',       description: 'Åpent spørsmål på tvers av alle dokumenter' },
  { key: 'strategisk_risiko', label: 'Strategisk risiko', description: 'Analysekjede per dokument: driver → sårbarhet → konsekvens → risiko' },
  // Compliance-svar mot WHO-koden / Baby-Friendly: Konklusjon + begrunnelse +
  // henvisning.
  { key: 'who_kode', label: 'WHO-kode compliance', description: 'Regelverkssjekk: Tillatt/Ikke tillatt + begrunnelse + henvisning til artikkel/resolusjon/BFHI-trinn' },
]
