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
| 2. Backend on AWS | API Gateway, Lambda, DynamoDB, SNS and CloudWatch, deployed with AWS SAM in Mumbai (ap-south-1) | Next |
| 3. Web app | Dispatcher board with map, attendant one-tap reports, evidence page | |
| 4. Voice and public pages | Amazon Polly announcements, driver voice mode, parent status page, Amplify Hosting | |

## Repository layout

```text
packages/shared/   Code used by both the API and the web app
  src/risk-engine.ts   Risk rules v2: one pure function, calculateSegmentRisk()
  src/risk-input.ts    Turns a segment's forecast, airport reading and latest report into the engine's input
  src/voice.ts         The fixed message templates Polly will speak (no AI-written text)
  src/schemas.ts       Zod schemas for every request body
  src/metar.ts         Reads visibility from raw airport reports (METAR)
  src/demo/            Winter Demo School, its two routes and the Dec 18 replay data
  tests/               Vitest unit tests
scripts/           Generators for the demo geometry and the replay data
```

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
npm test            # unit tests
npm run typecheck   # TypeScript, all packages and scripts
```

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
