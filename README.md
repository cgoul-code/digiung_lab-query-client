# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Tester og API-adresse

### `VITE_API_BASE_URL`

Klienten henter alt fra API-et på `VITE_API_BASE_URL`. Uten variabelen brukes
de gamle standardverdiene: `http://localhost:80` under `npm run dev` og
Azure-tjenesten i produksjonsbygg. Variabelen leses ved bygging, så sett den
før `npm run dev` eller `npm run build`, for eksempel i `.env.local`:

```
VITE_API_BASE_URL=https://min-api.example.org
```

Feltet «Server-URL» under Innstillinger starter på denne verdien og kan
fortsatt overstyre den mens appen kjører (lagres ikke). Lenkene for å laste ned
rapporter bruker alltid byggeverdien.

### Kjøre testene

- `npm test` kjører enhets- og integrasjonstestene (Vitest, Testing Library og
  MSW i jsdom). API-et mockes i `src/test/mocks/`, med svar formet etter
  `query_server.py`.
- `npm run test:watch` kjører de samme testene på nytt ved endringer.
- `npm run test:e2e` bygger appen mot `http://api.test`, starter
  `vite preview` og kjører Playwright-røyktestene i `e2e/`. API-kallene
  besvares av `page.route()` med de samme dataene, så ingen backend trengs.
- `npm run lint` kjører ESLint.

Testene i `src/test/app/` låser oppførselen til hele appen og ble skrevet før
`App.jsx` ble delt opp.
Tester merket `it.fails` beskriver kjente feil: de viser ønsket oppførsel og
forventes å feile til feilen er rettet. Da skal `it.fails` byttes til `it`.

## Kodestruktur

Avhengighetene går nedover i lista: `features/` kan bruke alt under seg, men
`lib/`, `api/`, `content/` og `theme/` importerer ikke komponenter.

- `src/app/` – rotkomponenten `App`, toppfeltet, adminpanelene og de delte
  kontekstene.
- `src/api/` – `fetch`-hjelpere (`apiFetch`, `fetchWithRetry`) og én modul per
  API-område. Funksjonene tar server-URL-en som første argument og returnerer
  `Response`.
- `src/lib/` – rene hjelpefunksjoner (formatering, CSV, Markdown, historikk,
  lagring). Har egne enhetstester i `src/test/unit/`.
- `src/content/` – tekster, spørringstyper, felter og eksempler.
- `src/theme/` – fargetemaer og felles stilobjekter.
- `src/components/` – små gjenbrukbare komponenter og ikoner.
- `src/hooks/` – tilstand og effekter som `App` bruker (tema, historikk,
  katalog, filtre, kjøring av analyser).
- `src/features/` – én mappe per del av appen: `query` (spørsmål og filtre),
  `results`, `history`, `settings` og administrasjonssidene `admin-docs`,
  `admin-templates` og `admin-skills`.

En `.jsx`-fil eksporterer bare komponenter (krav fra ESLint/react-refresh).
Hjelpefunksjoner ligger i `.js`-filer ved siden av.
