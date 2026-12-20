# RaahRakshak

**When fog hits the school run, the first bus warns the rest.**

RaahRakshak (राह रक्षक, "guardian of the road") gives a school's transport in-charge a fog board for every bus route, built from three signals:
- the visibility forecast;
- the nearest airport's live reading;
- one-tap reports from bus attendants.

Each signal shows where it came from and how old it is. The in-charge makes the call. That decision reaches drivers as a spoken Hindi message and parents as a plain status update.

- **Live app:** https://main.d2fs452f9p8xxu.amplifyapp.com (opens on a replay of the foggy morning of Dec 18, 2026, in Lucknow)
- **API:** https://pou6qfle0a.execute-api.ap-south-1.amazonaws.com (try `/health` or `/board`)

Built for AWS x WeMakeDevs Winter Hacks 2026. RaahRakshak is a decision-support prototype, not a safety system. A person always decides, and the app never says a road is safe.

## The problem

It is 5:15 on a December morning in Lucknow, and a private school's buses leave between 5:45 and 6:30. The forecast says visibility is fine. The airport is reporting 50 m. Bus 1's attendant, at the canal bridge, can see it is not fine. Those three facts sit in three different places, and the drivers who leave later hear none of them.

- **The forecast misses fog.** At six North Indian airports, dense fog (under 200 m) hit the 05:00-09:00 school run on 82 of 328 mornings in December 2025 and January 2026. The best forecast a school could have had at 5 AM caught 52 of them, and about 2 in 5 of its alerts were false. The GFS model caught none. Adding the airport's own reading, as RaahRakshak does, flags 71 by 5 AM. See [the backtest](#evidence-the-backtest).
- **Dec 18, 2026 was one of those mornings.** The forecast for Lucknow said 4.7 to 5.4 km; the airport reported 50 m at 6 AM.
- **Fog crashes involve school buses:** Jhajjar, Dec 14, 2025 (one student killed, 31 injured); Shahjahanpur, Dec 11, 2025; Hanumangarh, Dec 5, 2026 (fog suspected). In 2023, 14,617 people died in road crashes in India in foggy or misty weather.
- **Schools already change plans for fog.** Bareilly closed classes 1 to 8 on Dec 17 and 18, 2026, and Samastipur and Tarn Taran moved school timings. On Dec 23, 2025, Punjab told schools not to pressure drivers over fog delays.
- **Every CBSE school bus must carry an attendant,** so every route already has someone who can say what the road looks like.

Links are under [Sources](#sources).

## Who uses it

| Role | Device | What they do |
|---|---|---|
| Transport in-charge | Laptop or phone | Reads the board, refreshes it, and sets each bus on time, delayed (with minutes) or cancelled, with a reason. The app never decides for them. |
| Bus attendant | Phone | At a stop, taps one of four big buttons: Dense fog, Poor visibility, Light fog or Clear, labelled in Hindi and English |
| Driver | Phone in a dashboard holder | Taps Start route once, parked at the depot, then only listens. The screen shows one colour and one word. |
| Parents | Any browser | Look up the bus by its number and can play the message in Hindi. No account, no live location, no child names. |

## The web app

| Page | For | What it does |
|---|---|---|
| `/` Board | Transport in-charge | See [Board](#board) below |
| `/attendant` | Bus attendant | Pick the bus, then the stretch, then tap one of four big buttons. A location is optional and read once, never tracked. |
| `/driver` | Driver | See [Driver voice mode](#driver-voice-mode) below |
| `/parent/2` | Parents | The bus's status and reason in Hindi and English, with Listen in Hindi and Listen in English. It says "Status updates only; this is not live bus tracking." |
| `/evidence` | Schools and reviewers | The backtest, the Dec 18 miss, rules v2 and the limits |

### Board

- **Map:** every stretch is coloured by risk on an OpenStreetMap base. Unknown is drawn dashed, so colour is never the only signal.
- **Reasons:** select a stretch to see its score and each reason, with source, age and the forecast's model run.
- **Refresh:** re-scores every stretch.
- **Bus status:** on time, delayed with minutes, or cancelled, with a reason.
- **Notification centre:** lists alerts and whether each email reached Amazon SNS.
- **Demo controls:** a key-protected panel to switch live or replay, move the replay clock, or reset.

### Driver voice mode

- **Set up while parked at the depot:** pick the bus and Hindi or English, then tap Start route. The page says not to touch or read the phone while driving (Motor Vehicles Act, section 184).
- **What it says, and when:**
  - the start-of-route briefing, naming only the MODERATE or HIGH stretches on that route, in route order;
  - any stretch on the route that turns HIGH;
  - any status change the in-charge makes for that bus.
- **How:** it checks for new messages every 20 seconds. HIGH and status messages play twice, five seconds apart. The screen stays awake.
- **The screen** shows one colour and one word: the in-charge's decision if there is one (रुकें, wait; रद्द, cancelled), otherwise the worst stretch ahead (सावधान, धीरे, सामान्य, or जानकारी नहीं when there is no data).

Every message comes from a fixed template in `packages/shared/src/voice.ts`; only the route, stretch, minutes and reason change. For example:

| Moment | Hindi | English |
|---|---|---|
| A stretch turns HIGH | ध्यान दें: नहर पुल वाले हिस्से पर घना कोहरा, 8 मिनट पहले बताया गया। | Attention: dense fog on the Canal bridge stretch, reported 8 minutes ago. |
| Bus status, to the driver | रूट 2 की बस 30 मिनट देर से चलेगी। डिपो पर ही रुकें। | Route 2's bus will leave 30 minutes late. Wait at the depot. |
| Bus status, to parents | विंटर डेमो स्कूल: बस 2 कोहरे के कारण 30 मिनट देर से चलेगी। | Winter Demo School: Bus 2 will run 30 minutes late because of fog. |

## Architecture

```mermaid
flowchart LR
    users["In-charge, attendant,<br/>driver and parents<br/>in any browser"]
    subgraph aws ["AWS, Mumbai (ap-south-1), one SAM template"]
        amplify["Amplify Hosting<br/>web app"]
        apigw["API Gateway<br/>HTTP API"]
        api["Lambda<br/>raahrakshak-api"]
        evaluate["Lambda<br/>raahrakshak-evaluate"]
        voice["Lambda<br/>raahrakshak-voice"]
        ddb[("DynamoDB<br/>one table")]
        sns["SNS<br/>email"]
        polly["Amazon Polly<br/>Kajal, neural"]
        s3[("S3<br/>private clips")]
        cw["CloudWatch<br/>logs and alarms"]
    end
    subgraph weather ["Weather data"]
        meteo["Open-Meteo<br/>ECMWF forecast"]
        metar["aviationweather.gov<br/>airport reports"]
    end
    inbox["In-charge and<br/>test parent inbox"]

    users --> amplify
    amplify -->|the app calls| apigw
    apigw --> api
    apigw -->|Refresh| evaluate
    apigw --> voice
    api -->|after each report| evaluate
    evaluate --> weather
    api --> ddb
    evaluate --> ddb
    voice --> ddb
    voice --> polly
    voice --> s3
    api --> sns
    evaluate --> sns
    cw -->|alarms| sns
    sns --> inbox
```

| AWS service | Job |
|---|---|
| Amplify Hosting | Serves the web app. It is built locally and uploaded with `npm run deploy:web`, so it uses no build minutes. |
| API Gateway (HTTP API) | One entry point for every page. Browsers may call it only from the app's own address or local development, and it is rate-limited to 5 requests a second. |
| Lambda `raahrakshak-api` | Saves attendant reports and bus status with the server's time, creates notifications and driver announcements, runs the replay clock |
| Lambda `raahrakshak-evaluate` | Fetches the forecast and the airport reading, applies rules v2, and saves each stretch's risk with its reasons. The API function invokes it after every report. |
| Lambda `raahrakshak-voice` | Has Polly speak an announcement or a parent message once, keeps the clip in S3 and returns a link that works for 10 minutes. It only speaks text the server built from its templates, never text sent by a browser. |
| Amazon Polly | The voice: Kajal (neural), in Hindi or Indian English |
| S3 | Private, encrypted store for the clips, which are deleted after 30 days |
| DynamoDB | One table: routes, shared road stretches, reports, risk, bus status, notifications, announcements and daily usage counters |
| SNS | Emails the in-charge on a new HIGH and on status changes; a test parent inbox gets status changes only. The CloudWatch alarms use the same topic. |
| CloudWatch | Logs kept for 7 days; alarms on failed evaluations, API errors, voice errors and unusual traffic |
| AWS SAM (CloudFormation) | Everything above is one template, `infra/template.yaml`, deployed in Mumbai (ap-south-1) |

### What happens when an attendant taps Dense fog

1. The phone sends `POST /routes/route-1/reports`. The API function saves the report with the server's time and invokes the evaluate function.
2. The evaluate function re-scores the stretch. The canal bridge is on both routes, so one report updates both.
3. A stretch that newly turns HIGH creates one notification, emailed through SNS, and one spoken announcement for each route that uses it.
4. Each driver's phone picks up the announcement within 20 seconds and asks the voice function for the clip. Polly speaks each message once; after that the stored clip is reused.
5. When the in-charge sets Bus 2 to delayed, its driver hears it, the parent page shows it with the same message to play, and the test parent inbox gets an email.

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
| `GET /routes/{routeId}/announcements/{announcementId}/audio?lang=` | A 10-minute link to the message spoken by Polly; `lang` is `hi` or `en` |
| `GET /parent/{busNumber}` | Parent status page: status and the message in Hindi and English |
| `GET /parent/{busNumber}/audio?lang=` | The parent message as a spoken clip |
| `GET /notifications` | The in-charge's notification centre |
| `GET /mode`; `POST /mode`, `POST /demo/reset`, `POST /demo/seed` | Live or replay clock; changing it needs the `x-demo-key` header |
| `POST /demo/simulate-report` | A labelled, simulated dense-fog report through the normal report path |

Errors come back as `{ "error": { "code", "message" } }` with status 400, 403, 404, 429 or 503.

### Keeping the cost at zero

- **DynamoDB** uses fixed capacity of 5 read and 5 write units (the always-free tier covers 25 of each). Old live data expires on its own.
- **The API** is throttled to 5 requests a second. A CloudWatch alarm fires at 3,000 calls in an hour, far above normal demo use.
- **Emails** are capped at 25 a day in code. SNS email is free up to 1,000 a month.
- **Polly** speaks each distinct message once, and replays reuse the stored clip. New speech is capped in code at 20,000 characters a day; a message is usually under 150.
- **S3** holds only small clips, deleted after 30 days.
- **Amplify Hosting** serves a site of about 0.5 MB and never builds in the cloud.
- **Logs** are kept for 7 days. There are 4 alarms (10 are free).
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

The rules are one pure, unit-tested function: `calculateSegmentRisk()` in `packages/shared/src/risk-engine.ts`.

## Evidence: the backtest

We scored the forecast a school could really have had at 5 AM against what six North Indian airports (Delhi, Lucknow, Amritsar, Varanasi, Patna and Jaipur) reported during the school run, 05:00 to 08:59 IST, on 328 mornings in December 2025 and January 2026.
- **Forecasts:** archived model runs from Open-Meteo, counted only if they had been published by that hour, so there is no hindsight.
- **Truth:** the lowest visibility each airport reported (METAR, from the Iowa Environmental Mesonet archive). Airports stand in for school routes.
- **RaahRakshak row:** what the board has by 5 AM, before any attendant report: the 5 AM forecast plus the airport's latest reading from before 05:00, scored with rules v2.

| Rule | Dense fog (under 200 m), 82 mornings: caught / missed / false alarms | Under 500 m, 117 mornings: caught / missed / false alarms |
|---|---|---|
| **RaahRakshak by 5 AM, before any attendant report: forecast plus airport reading, flagged MODERATE or HIGH** | **71 / 11 / 41** | **80 / 37 / 32** |
| Forecast alone: ECMWF run published by 5 AM, under 1 km | 52 / 30 / 36 | 59 / 58 / 29 |
| Forecast alone: run published around 6 PM the evening before | 49 / 33 / 32 | 56 / 61 / 25 |
| UK Met Office day-ahead run, under 1 km | 37 / 45 / 23 | 44 / 73 / 16 |
| GFS, even its freshest run, under 1 km | 0 / 82 / 0 | 0 / 117 / 0 |
| Fog reported at the airport the morning before | 42 / 40 / 37 | 71 / 46 / 40 |
| 5 AM forecast, or fog the morning before | 64 / 18 / 63 | 91 / 26 / 58 |
| Upper bound: the freshest ECMWF run, which is published too late to use | 61 / 21 / 50 | 73 / 44 / 38 |

The single-signal rows leave out the airport reading because it is the truth being measured. The RaahRakshak row uses only the reading from before 05:00 and is scored from 05:00 on; because it comes from the same airport, it is optimistic for routes up to 25 km away. Attendant reports cannot be replayed from archives. They are for the 11 dense-fog mornings with nothing flagged by 5 AM, and for stretches where the fog differs from the airport's.

To rerun it (Python 3, standard library only; downloads are cached in `analysis/data`):

```bash
cd analysis
python fog_backtest.py --start 2025-12-01 --end 2026-01-31
```

## Demo

### Demo data

- **Winter Demo School is fictional.**
  - Its two routes run on real roads south-west of Lucknow airport.
  - Both cross the canal bridges on Kanpur Road (NH-27), so a report from Bus 1 also protects Bus 2.
- **The replay of Thu Dec 18, 2026 (05:00-08:30 IST) uses real archived data:**
  - Forecast: the ECMWF runs a dispatcher could have had that morning, which said about 5.4 km.
  - Airport: Lucknow airport's reports, which said 50 m from 04:00 to 06:00 IST.
  - Attendant reports in the replay are simulated and are labelled that way.

### Try it

The live app starts on the replay at 05:30 IST.
1. **Board:** every stretch is MODERATE from the airport reading alone (Lucknow airport, 50 m), and each reason shows its source and age.
2. **Driver page,** on a phone: choose Bus 2 and tap Start route. It speaks the briefing.
3. **Attendant page,** on another phone or tab: Bus 1, the canal-bridge stretch, Dense fog. The shared stretch turns HIGH on both routes, and Bus 2's driver phone speaks the alert.
4. **Board:** set Bus 2 to delayed, 30 minutes, because of fog. The driver phone says it twice.
5. **Parent page** (`/parent/2`): shows the delay, and Listen in Hindi plays the same message.

## Development

Requires Node.js 22.12 or later.

```bash
npm install
npm test            # unit, API and web tests
npm run typecheck   # TypeScript, all packages and scripts
npm run dev:api     # the API on http://localhost:3001 with an in-memory table
npm run dev:web     # the web app on http://localhost:5173, talking to the local API
```

The local API starts on the Dec 18 replay at 05:30 IST.
- **Replay mode** works offline.
- **Live mode** calls Open-Meteo and aviationweather.gov.
- **No emails or voice** locally. Voice needs the deployed API with Polly; without it, the parent page still shows the message as text and the driver screen still shows its colour and word.
- **The demo key** is `local-demo-key`, unless you set `DEMO_KEY`.

### Deploying to AWS

Needs the AWS CLI with credentials for `ap-south-1` and the AWS SAM CLI.

```bash
npm run build:api                                     # bundles the three Lambda functions
cp infra/samconfig.toml.example infra/samconfig.toml  # then set the inboxes and a long random demo key
cd infra
sam deploy                                            # shows the change set and asks before creating anything
cd ..
npm run deploy:web                                    # builds the web app against the new API and publishes it to Amplify
```

Then load the demo data once:

```bash
curl -X POST <ApiUrl>/demo/seed -H "x-demo-key: <your demo key>"
```

The stack's outputs list `WebUrl` and `ApiUrl`. AWS emails each inbox a link that must be clicked before notifications arrive.

To delete everything RaahRakshak created in AWS:

```bash
npm run teardown            # lists what would be deleted
npm run teardown -- --yes   # deletes it
```

To regenerate the demo data (needs internet):

```bash
npm run demo:geometry   # road geometry from OpenStreetMap via OSRM
npm run demo:replay     # Dec 18 forecast runs and airport reports
```

## Limits

- **Decision support only.** The transport in-charge decides; RaahRakshak never says a road is safe.
- **Fog is patchy.** An airport up to 25 km away and a 9 km forecast grid can both miss a stretch, which is why reports count most.
- **Reports age.** A report is what one person saw at one moment. It loses weight with age and stops counting after two hours.
- **No sign-in yet.** Anyone with the link can file a report or change a bus's status; only the demo controls need a key. Sign-in for each role (Amazon Cognito) is the next step.
- **Driving advice stays general** and follows NHAI's fog advisory: slow down, lights on low beam. It never tells a driver to stop on a highway or what speed is safe.
- **Not built, on purpose:** live bus tracking, child data, automatic decisions, voice input, and SMS (which in India needs DLT registration first).
- **Demo data:** Winter Demo School is fictional. Its routes run on real roads near Lucknow airport, and replay reports are simulated.

## Repository layout

```text
apps/web/          React web app (Vite, Tailwind, React Router, TanStack Query, React Leaflet)
  src/features/        board, attendant, driver, parent, evidence and notification centre
  src/lib/api.ts       API client; the base URL comes from VITE_API_URL
  src/lib/voice-player.ts  Plays clips in turn after the Start tap and keeps the screen awake
packages/shared/   Code used by both the API and the web app
  src/risk-engine.ts   Risk rules v2: one pure function, calculateSegmentRisk()
  src/risk-input.ts    Turns a segment's forecast, airport reading and latest report into the engine's input
  src/voice.ts         The fixed message templates Polly speaks
  src/schemas.ts       Zod schemas for every request
  src/api-types.ts     Shapes of every API response
  src/metar.ts         Reads visibility from raw airport reports (METAR)
  src/demo/            Winter Demo School, its two routes and the Dec 18 replay data
services/api/      The backend
  src/handlers/        Lambda entry points: api.ts, evaluate.ts and voice.ts
  src/services/        Evaluation, reports, status, briefings, voice clips, the live and replay data sources, SNS email
  src/store/           Single-table DynamoDB access, with an in-memory twin for tests and local runs
  src/local/server.ts  The same API on an in-memory table, for building the web app without AWS
infra/template.yaml  AWS SAM template for everything RaahRakshak runs on in AWS
scripts/           Demo data generators, deploy-web.ts (publish to Amplify) and teardown.ts
analysis/          The fog backtest behind the evidence page (Python)
```

## Data and credits

- Road geometry © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), routed with the [OSRM](https://project-osrm.org/) demo server.
- Weather forecasts from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), model ECMWF IFS. The backtest uses Open-Meteo's [archived model runs](https://open-meteo.com/en/docs/previous-runs-api).
- Airport reports (METAR) from the [aviationweather.gov Data API](https://aviationweather.gov/data/api/); the backtest's archive is from the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/request/download.phtml).
- Voice by Amazon Polly.

## Sources

- **Road deaths in fog:** [MoRTH, Road Accidents in India 2023](https://morth.gov.in/backend/documents/uploaded/Road-Accident-in-India-2023-Publications.pdf).
- **School-bus crashes:** [Jhajjar (Hindustan Times)](https://www.hindustantimes.com/cities/chandigarh-news/haryana-3-killed-over-50-injured-in-fog-triggered-road-crashes-101765739478985.html), [Shahjahanpur (Amar Ujala)](https://www.amarujala.com/uttar-pradesh/shahjahanpur/dumper-truck-collided-with-school-bus-on-the-lucknow-delhi-highway-due-to-fog-in-shahjahanpur-2025-12-11), [Hanumangarh (Times of India)](https://timesofindia.indiatimes.com/city/jaipur/two-killed-12-children-hurt-as-school-bus-hits-truck-in-hanumangarh/articleshow/136486569.cms).
- **Schools and fog:** [closures and new timings, Dec 18, 2026 (India Today)](https://www.indiatoday.in/education-today/news/story/school-holiday-december-18-closures-winter-vacations-revised-timings-state-wise-list-3063821-2026-12-18); [Punjab's fog directive (Times of India)](https://timesofindia.indiatimes.com/city/chandigarh/punjab-govt-enforces-safe-school-vehicle-policy-during-fog/articleshow/126126626.cms).
- **Rules:**
  - [Motor Vehicles (Amendment) Act 2019, section 184](https://egazette.gov.in/WriteReadData/2019/210413.pdf#page=34).
  - CBSE school-bus circulars of [2016](https://saras.cbse.gov.in/saras/Circulars/%5C2017-18Circular%5CCircular%5Ccircular%20no.%204.PDF) and [2017](https://www.cbse.gov.in/cbsenew/Examination_Circular/2017/38_CIRCULAR.pdf).
  - [NHAI fog advisory (PIB)](https://pib.gov.in/PressReleasePage.aspx?PRID=2204143).
  - [TRAI advice to SMS senders](https://trai.gov.in/advice-to-senders).

## License

[MIT](LICENSE)
