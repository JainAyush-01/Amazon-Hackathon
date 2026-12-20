# RaahRakshak

**When fog hits the school run, the first bus warns the rest.**

RaahRakshak (राह रक्षक, "guardian of the road") gives a school's transport in-charge a fog board for every bus route, built from three signals:
- the visibility forecast;
- the nearest airport's live reading;
- one-tap reports from bus attendants.

Each signal shows where it came from and how old it is. The in-charge makes the call. That decision reaches drivers as a spoken Hindi message and parents as a plain status update.

Built for AWS x WeMakeDevs Winter Hacks 2026. RaahRakshak is a decision-support prototype, not a safety system. A person always decides, and the app never says a road is safe.

## Build status

The code is written in four parts:

| Part | What it adds | State |
|---|---|---|
| 1. Core | Shared types, request schemas, risk rules v2, Hindi and English voice templates, demo routes, Dec 18 replay data, tests | Done |
| 2. Backend on AWS | API Gateway, two Lambda functions, DynamoDB, SNS and CloudWatch, defined in AWS SAM, plus a local server | Done; live in Mumbai (ap-south-1) |
| 3. Web app | Dispatcher board with map, risk reasons, bus status, notification centre, attendant one-tap reports, evidence page | Done |
| 4. Voice and public pages | Amazon Polly announcements, driver voice mode, parent status page, Amplify Hosting | Next |

The API is live at `https://pou6qfle0a.execute-api.ap-south-1.amazonaws.com`. Try `GET /health` or `GET /board`.

## The web app

| Page | For | What it does |
|---|---|---|
| `/` Board | Transport in-charge | See [Board](#board) below |
| `/attendant` | Bus attendant, on a phone | Pick the bus, then the stretch, then tap one of four big buttons in Hindi and English. A location is optional and read once, never tracked. |
| `/evidence` | Judges and schools | The backtest table, the Dec 18 miss, rules v2 and the limits |

### Board

- **Map:** every stretch is coloured by risk on an OpenStreetMap base. Unknown is drawn dashed, so colour is never the only signal.
- **Reasons:** select a stretch to see its score and each reason, with source, age and the forecast's model run.
- **Refresh:** re-scores every stretch.
- **Bus status:** on time, delayed with minutes, or cancelled, with a reason.
- **Notification centre:** lists alerts and whether each email reached Amazon SNS.
- **Demo controls:** a key-protected panel to switch live or replay, move the replay clock, or reset.

## Repository layout

```text
apps/web/          React web app (Vite, Tailwind, React Router, TanStack Query, React Leaflet)
  src/features/        board, attendant, evidence and notification centre
  src/lib/api.ts       API client; the base URL comes from VITE_API_URL
packages/shared/   Code used by both the API and the web app
  src/risk-engine.ts   Risk rules v2: one pure function, calculateSegmentRisk()
  src/risk-input.ts    Turns a segment's forecast, airport reading and latest report into the engine's input
  src/voice.ts         The fixed message templates Polly will speak (no AI-written text)
  src/schemas.ts       Zod schemas for every request body
  src/api-types.ts     Shapes of every API response
  src/metar.ts         Reads visibility from raw airport reports (METAR)
  src/demo/            Winter Demo School, its two routes and the Dec 18 replay data
services/api/      The backend
  src/handlers/        Lambda entry points: api.ts (routes, reports, status, messages) and evaluate.ts (risk evaluation)
  src/services/        Evaluation, reports, status, briefings, the live and replay data sources, SNS email
  src/store/           Single-table DynamoDB access, with an in-memory twin for tests and local runs
  src/local/server.ts  The same API on an in-memory table, for building the web app without AWS
infra/template.yaml  AWS SAM template for everything the backend runs on
scripts/           Generators for the demo geometry and the replay data
```

## How the backend works

| AWS service | Job |
|---|---|
| API Gateway (HTTP API) | One entry point for every view, rate-limited to 5 requests a second |
| Lambda `raahrakshak-api` | Saves attendant reports and bus status with the server's time, creates notifications and driver announcements, runs the replay clock |
| Lambda `raahrakshak-evaluate` | Fetches the forecast and the airport reading, applies rules v2, saves each segment's risk with its reasons; the API function invokes it after every report |
| DynamoDB | One table: routes, shared road segments, reports, risk, bus status, notifications, announcements |
| SNS | Emails the in-charge on a new HIGH and on status changes; a test parent inbox receives status changes only |
| CloudWatch | Logs kept for 7 days; alarms on failed evaluations, API errors and unusual traffic |

One report on a shared stretch updates every route that uses it. A segment that newly turns HIGH sends one notification and queues a spoken alert for each of those routes' drivers.

### API

| Method and path | What it does |
|---|---|
| `GET /board` | Everything the dispatcher board needs: clock, school, segments, routes with status, risk per segment |
| `GET /routes`, `GET /routes/{routeId}` | Route summaries, or one route with its segments in order |
| `POST /routes/{routeId}/reports` | Attendant one-tap report `{ segmentId, reportType }`; the server stamps the time and re-scores the stretch |
| `POST /routes/{routeId}/status` | `ON_TIME`, `DELAYED` (with `delayMinutes`) or `CANCELLED`, with `reasonCode` `FOG` or `OTHER` |
| `POST /evaluate`, `POST /routes/{routeId}/evaluate` | Refresh: fetch fresh data and re-score |
| `POST /routes/{routeId}/briefing` | Driver taps Start: queues the start-of-route briefing |
| `GET /routes/{routeId}/announcements?after=` | Driver phone polls for new spoken messages |
| `GET /parent/{busNumber}` | Parent status page: status and the message in Hindi and English |
| `GET /notifications` | The in-charge's notification centre |
| `GET /mode`; `POST /mode`, `POST /demo/reset`, `POST /demo/seed` | Live or replay clock; changing it needs the `x-demo-key` header |
| `POST /demo/simulate-report` | A labelled, simulated dense-fog report through the normal report path |

Errors come back as `{ "error": { "code", "message" } }` with status 400, 403, 404 or 503.

### Staying inside AWS's free allowances

- **DynamoDB** uses fixed capacity of 5 read and 5 write units (the always-free tier covers 25 of each). Old live data expires on its own.
- **The API** is throttled to 5 requests a second. A CloudWatch alarm fires at 3,000 calls in an hour, far above normal demo use.
- **Emails** are capped at 25 a day in code. SNS email is free up to 1,000 a month.
- **Logs** are kept for 7 days. There are 3 alarms (10 are free).
- **Not used:** no VPC, NAT gateway, KMS key, Secrets Manager or custom domain.

## Risk rules v2

Each road segment starts at 0. The parts below are added and the total is kept between 0 and 100.
- **Levels:** HIGH at 60 or more, MODERATE from 30 to 59, LOW below 30.
- **Reasons:** every input appears on screen as a reason, with its source and age.

| Input | Points |
|---|---|
| Forecast visibility, ECMWF IFS 9 km via Open-Meteo, counted only if fetched in the last 60 minutes | under 1 km +70; 1-3 km +40; 3-5 km +15 |
| Nearest airport within 25 km, counted only if the report is under 60 minutes old | under 200 m +40; 200-499 m +25; 500-999 m +10 |
| Latest attendant report, by age (0-15 min / 16-60 min / 61-120 min) | Dense fog +60/+45/+25; Poor visibility +40/+30/+15; Light fog +15/+10/+5; Clear -20/-10/0 |

**UNKNOWN** appears when there is no fresh forecast, airport reading or report. If the forecast fails but a fresh observation exists, the observation is scored and the board says the forecast is unavailable. It never falls back to a silent LOW.

## Demo data

- **Winter Demo School is fictional.**
  - Its two routes run on real roads south-west of Lucknow airport.
  - Both cross the canal bridges on Kanpur Road (NH-27), so a report from Bus 1 also protects Bus 2.
- **The replay of Thu Dec 18, 2026 (05:00-08:30 IST) uses real archived data:**
  - Forecast: the ECMWF runs a dispatcher could have had that morning, which said about 5.4 km.
  - Airport: Lucknow airport's reports, which said 50 m from 04:00 to 06:00 IST.
  - Attendant reports in the replay are simulated and are labelled that way.

## Development

Requires Node.js 22.12 or later.

```bash
npm install
npm test            # unit, API and web tests
npm run typecheck   # TypeScript, all packages and scripts
npm run dev:api     # the API on http://localhost:3001 with an in-memory table
npm run dev:web     # the web app on http://localhost:5173, talking to the local API
```

To point the web app at the deployed API instead, create `apps/web/.env.local` (git-ignored) containing `VITE_API_URL=https://pou6qfle0a.execute-api.ap-south-1.amazonaws.com`. The deployed API accepts requests from `http://localhost:5173`.

The local API starts on the Dec 18 replay at 05:30 IST.
- **Replay mode** works offline.
- **Live mode** calls Open-Meteo and aviationweather.gov.
- **No emails** are sent locally.
- **The demo key** is `local-demo-key`, unless you set `DEMO_KEY`.

### Deploying to AWS

Needs the AWS CLI with credentials for `ap-south-1` and the AWS SAM CLI.

```bash
npm run build:api                                     # bundles both Lambda functions
cp infra/samconfig.toml.example infra/samconfig.toml  # then set the inboxes and a long random demo key
cd infra
sam deploy                                            # shows the change set and asks before creating anything
```

Then load the demo data once:

```bash
curl -X POST <ApiUrl>/demo/seed -H "x-demo-key: <your demo key>"
```

AWS emails each inbox a link that must be clicked before notifications arrive.

To regenerate the demo data (needs internet):

```bash
npm run demo:geometry   # road geometry from OpenStreetMap via OSRM
npm run demo:replay     # Dec 18 forecast runs and airport reports
```

## Data and credits

- Road geometry © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), routed with the [OSRM](https://project-osrm.org/) demo server.
- Weather forecasts from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), model ECMWF IFS.
- Airport reports (METAR) from the [aviationweather.gov Data API](https://aviationweather.gov/data/api/).

## License

[MIT](LICENSE)
