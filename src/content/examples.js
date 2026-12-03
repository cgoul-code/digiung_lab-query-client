// Example questions per index name. `_default` is used for any index without
// a tailored set.
export const EXAMPLE_QUESTIONS = {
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
export const MAX_EXAMPLE_QUESTIONS = 8
