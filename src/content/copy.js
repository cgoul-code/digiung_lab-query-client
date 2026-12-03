// Copy behind the info button next to the «DokumentLab» title — what the tool
// does, and the order you do it in.
export const APP_INFO = {
  title: 'Om DokumentLab',
  paragraphs: [
    'DokumentLab leser gjennom en dokumentsamling systematisk og oppsummerer funn på tvers. Et vanlig søk plukker ut de tekstbitene som ligner mest på spørsmålet ditt; her går analysen i stedet gjennom hvert dokument for seg, henter ut det som er relevant, og slår deretter funnene sammen til én liste. Dekningsgraden er poenget — derfor står det «X dokumenter besøkt · Y med funn» over resultatet.',
    'To ting styrer hva du får: hvilken dokumentbank du analyserer, og hvilken analysemal du bruker. Dokumentbanken er samlingen av dokumenter. Analysemalen bestemmer hva som skal hentes ut av hvert dokument — problemer, tiltak, risikoområder, eller noe du definerer selv. Begge deler administreres fra ⚙ Innstillinger øverst til høyre.',
    'En analyse av en dokumentbank med noen få dokumenter tar vanligvis under ett minutt; store banker tar lengre tid. De fleste malene kan kjøres uten at du skriver noe: da er det malens egen instruks og standardspørsmål som styrer jobben. «Fri dybdeanalyse» trenger et spørsmål. Skriver du et spørsmål, spisser det analysen mot akkurat det.',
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

// Copy for the info buttons on the sliders in the «Analysedybde» drawer.
export const PARAM_INFO = {
  chunks_per_doc: [
    'Chunks per doc styrer hvor mange tekstbiter som hentes fra hvert enkelt dokument før ekstraksjonen kjøres. Aggregert analyse besøker alle dokumentene uansett, så denne innstillingen bestemmer dybden per dokument — ikke bredden i materialet. Bitene velges fortsatt etter relevans, men innenfor ett dokument om gangen.',
    'Høy verdi gir et mer fullstendig bilde av hvert dokument, men analysen tar lengre tid og koster mer, siden hele materialet gjennomgås. Standard er 8. Lange rapporter tåler en høyere verdi; er dokumentene korte, er det lite å hente på å skru opp.',
  ],
  skill_top_k: [
    'Antall utdrag er hvor mange tekstbiter skillen søker opp i hele dokumentbanken og leser før den svarer. Bitene velges etter hvor godt de passer til spørsmålet, uansett hvilket dokument de står i, og hver bit kan bli en nummerert kilde i svaret.',
    'Flere utdrag gir et bredere grunnlag, men svaret tar lengre tid, og flere av bitene passer dårlig til spørsmålet — det kan gi mer støy i svaret. Færre utdrag gir et raskere og mer spisset svar. Standardverdien er den skillen er satt opp med, og den gjelder igjen når du bytter skill eller dokumentbank.',
  ],
}

// Step-by-step help for the admin view. Two phases matter here: registering the
// entry, and rebuilding the index — a document is not searchable until both.
export const ADD_DOC_HELP = {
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
export const REINDEX_INFO = {
  title: 'Bygge dokumentbanken',
  paragraphs: [
    '«Oppdater dokumentbanken» prosesserer bare oppføringene som ikke er bygget inn ennå. Dokumenter du nettopp har lagt til blir lest, delt opp i tekstbiter og gjort søkbare, mens alt som allerede ligger i banken røres ikke. Dette er den du bruker til daglig, og den tar kort tid fordi bare det nye behandles.',
    '«Bygg dokumentbanken på nytt» sletter hele banken og bygger den opp fra bunnen av samtlige oppføringer. Det tar mye lengre tid og trengs normalt ikke — bruk den bare hvis banken har blitt inkonsistent, eller etter endringer som må slå gjennom på alt innhold. Dokumentene i listen forsvinner ikke; det er kun det innebygde søkeinnholdet som bygges om.',
  ],
}

// Asked before an unsaved form is thrown away: a whole admin panel, or one
// editor dialog inside it.
export const DISCARD_PANEL = 'Du har endringer som ikke er lagret.\n\nLukke panelet og forkaste endringene?'
export const DISCARD_EDIT = 'Du har endringer som ikke er lagret.\n\nLukke og forkaste endringene?'
