# Onward

Your ride from the metro, booked before you arrive. Riders tell Onward (by voice or text, in English, Marathi or Hindi) their Pune Metro trip and where they're going after the station. Riders arriving on the same train and heading the same way are pooled into one shared auto, the first auto in the stand's queue gets the ride, and Maha Metro / PMPML get live last-mile demand data.

## Live demo

- App: https://onward-six-eta.vercel.app (rider `#/rider`, driver `#/driver`, exit board `#/board?station=maan`, dashboard `#/ops?station=maan`)
- API: https://onward-api-eu.onrender.com/api/health

The API runs on Render's free plan, which sleeps after ~15 minutes idle; open the app a minute before a demo to wake it.

## What's in the box

| Folder | What it is |
|---|---|
| `shared/` | Pure TypeScript used by both sides: the full Pune Metro network (Purple, Aqua, Pink: 53 stations with real coordinates), journey planner, timetable model, metro + auto fares, pooling rules, API contract (zod) |
| `server/` | Node + Express API, WebSocket live updates, SQLite (Node's built-in driver), dispatcher, Gemini (Live tokens, chat, planning answers), demo simulator |
| `web/` | React + Vite app: landing page, rider app, driver app, exit board, planning dashboard |
| `research/` | Sources for the network data and the Gemini Live API notes |

## Demo video

[`docs/demo/onward-demo.mp4`](docs/demo/onward-demo.mp4) (3 min, under 10 MB). Rebuild it with `scripts/demo-video/record.mjs` (Playwright, against `npm run dev`) and `scripts/demo-video/compose.py` (ffmpeg).

## Run it locally

```bash
npm install
cp server/.env.example server/.env   # add GEMINI_API_KEY for live voice (optional)
npm run dev
```

- Web app: http://localhost:5173 (Vite, proxies `/api` and `/ws` to the server)
- API: http://localhost:8790

`npm test` runs the test suite (shared logic, server flow). `npm run build` builds both; `npm start` serves the built app and API from one process.

### Check Gemini before a demo
```bash
npm run check:gemini
```
Calls every Gemini feature with your key (Live token + session, chat with tools, Grounding with Google Maps, speech) and prints PASS/FAIL for each.

### Without a Gemini key
Everything works. Typed chat uses a rule-based assistant ("from Vanaz to Maan", then a place name), and the mic uses the browser's own speech-to-text (Chrome / Edge). Add `GEMINI_API_KEY` (from https://aistudio.google.com/apikey) to turn on Gemini Live two-way voice, Gemini chat with tools, and Gemini answers on the dashboard.

## Screens (no login)

| URL | Who | What |
|---|---|---|
| `/#/` | Everyone | Landing page with the live dashboard embedded |
| `/#/rider` | Rider | Pick From/To on the full metro map (or just say it), talk or type with the assistant, choose the drop point (search or drop a pin), hold a seat, follow it live |
| `/#/driver` | Auto driver | Check in at any station's stand (name + plate), see your place in line, get ride offers, accept by tap or voice |
| `/#/board?station=maan` | Auto stand screen | Next trains, bays, queue, announcements, updated live |
| `/#/ops?station=maan` | Maha Metro / PMPML | Last-mile demand on an H3 hex map, hourly chart, areas, feeder-bus suggestion, ask Gemini |
| `/#/trip?id=…` | Rider's family | Live, read-only view of one ride, opened from the rider's "Share trip" link |

## Features
- **Both directions.** Morning: the auto waits at your exit station. Evening: it picks you up at the office in time to catch a chosen train home.
- **Women-only pools.** Riders can choose to share only with other women riders (self-declared).
- **Help boarding.** Riders who use a wheelchair or walking aid, older riders, or anyone with heavy bags can ask for help (a switch, or just say so to Gemini). Their auto takes 3 riders instead of 4, gets bay 1 nearest the exit, and waits 2 extra minutes. The driver's offer, the exit board and its announcements say so.
- **Safety.** Every pass has Share trip (a live link for family) and SOS 112; riders and drivers match on a pickup code.
- **Feedback.** Riders give the ride a thumbs up or down; the dashboard shows the rating.
- **Proof it's worth it.** Each pass shows rupees saved versus a solo auto and minutes saved versus walking, plus a monthly total.
- **Permit check.** A driver photographs their auto permit, RC or number plate. Gemini reads it (vision, JSON schema); plain rules check the plate matches and the date is valid. Riders then see "Permit checked" on their pass.
- **Talk to the board.** Riders without a smartphone tap "No app? Talk to the board" on the stand screen, speak or tap their area (English, मराठी, हिंदी), and are seated in an auto already at a bay with a free seat. The board says the bay, fare and pickup code out loud.
- **Spoken complaints.** "He asked ₹80" in any language becomes a structured report (category, amount asked, plate, severity) on the station dashboard, ready for the RTO. Max three per ride.
- **Late-train hold.** The control room marks a train +3/+5 min late; every auto waiting for it holds at its bay, the rider's pass, the driver's sheet and the exit board all say so.
- **Daily brief.** One click on the dashboard: Gemini writes the day's brief for Maha Metro from the live numbers (riders, autos, reports, delays, next steps).
- **Gemini everywhere a person talks.** Riders book by voice (Gemini Live), drivers hear offers and accept by voice (Gemini Live), the exit board makes Marathi and English announcements (Gemini TTS), places come from Google Maps (Gemini grounding), and planners get a PMPML feeder-bus proposal (Gemini, structured output).

## How it works

1. **Trip.** `planJourney` finds the fastest route over the three lines (changes at District Court; it won't change at stations that aren't open yet). `timeJourney` puts the rider on a real train from the timetable model (06:00–23:00, 5 min peak headways) and gives the arriving train id.
2. **Drop point.** Place search (OpenStreetMap Nominatim, bounded to ~6 km around the exit station, cached and throttled) or a pin on the map. Must be within 8 km of the station.
3. **Pooling.** Riders on the same arriving train whose drops fall in the same or a touching H3 cell (res 8, ~0.7 km²) share an auto, up to 4. The meter fare is the Pune RTA tariff (₹30 for the first 1.5 km, ₹20/km after, +25% midnight–5 am, from 1 Sep 2026); the driver gets 25% more than a solo trip, split between riders and rounded up to ₹5.
4. **Dispatch.** Six minutes before the train arrives, the pool is offered to the first auto in line (20 s to accept). Skipping sends that auto to the back. On accept the pool gets a bay; at arrival it's "board now"; three minutes later it departs.
5. **Live.** Every change is pushed over `/ws` to the rider's pass, the driver's phone and the station board.

## Gemini

- **Live voice:** the browser asks `POST /api/live/token`; the server mints a one-use ephemeral token (`ai.authTokens.create`) with the model (`gemini-4-live`), prompt, language and tools locked in. The API key never reaches the browser. Mic audio is captured at 16 kHz PCM in an AudioWorklet; replies play at 24 kHz.
- **Tools** (`plan_trip`, `find_drop_point`, `book_ride`) run in the browser during voice, and on the server during typed chat (`gemini-3.5-flash-lite`).
- **Places:** Gemini with Grounding with Google Maps finds the gate or office near the station (OpenStreetMap when there's no key). Google Maps sources are shown with the results.
- **Driver voice:** a second Live session per offer reads the ride in Marathi or English and accepts or skips on the driver's spoken answer (tools `accept_ride`, `skip_ride`).
- **Speech:** `POST /api/voice/speak` returns Gemini TTS audio (cached) for offers and platform announcements.
- **Vision:** `POST /api/drivers/:id/permit` sends the photo (JPEG, ≤1024 px) to Gemini as inline data with a JSON schema; `judgePermit` decides.
- **Structured outputs:** rider reports (`POST /api/bookings/:id/report`), walk-up matching (`POST /api/board/:station/walkup`) and the daily brief (`POST /api/ops/:station/brief`). Each has a rule-based fallback (keywords in en/hi/mr, word matching, a templated brief) and is marked `source: gemini | rules`.
- **Dashboard:** "Ask" sends the station's 24-hour aggregates with the question; "Draft proposal" returns a structured PMPML feeder-bus proposal (JSON schema), printable.

## Configuration (`server/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `GEMINI_API_KEY` | unset | Turns on Gemini features |
| `GEMINI_LIVE_MODEL` / `GEMINI_TEXT_MODEL` / `GEMINI_TTS_MODEL` | `gemini-4-live` / `gemini-3.5-flash-lite` / `gemini-3.8-flash-tts` | Model overrides |
| `DEMO_CLOCK` | unset | `HH:MM` IST start time for a virtual clock (demo outside metro hours) |
| `SIMULATE` | `on` | Synthetic riders/drivers at `SIM_STATIONS` so stands look busy. Dashboard shows real vs simulated counts |
| `PORT` | `8790` | API port |
| `DB_PATH` | `data/onward.db` | SQLite file |

## Deploy: Vercel (web) + Render (API)

- **Render:** New → Blueprint → this repo. `render.yaml` creates `onward-api-eu` in Frankfurt (Gemini rejects server calls from Render's Singapore region). Add `GEMINI_API_KEY` under the service's Environment. `ALLOWED_ORIGINS` lists the web origins allowed to call the API.
- **Vercel:** import the repo with preset *Other*; `vercel.json` builds only `web/`. Set `VITE_API_URL` (type *Config*) to the Render URL, then redeploy.

## Deploy to Cloud Run

```bash
gcloud run deploy onward --source . --region asia-south1 --allow-unauthenticated \
  --set-env-vars DEMO_CLOCK=09:30,SIMULATE=on \
  --set-secrets GEMINI_API_KEY=gemini-api-key:latest \
  --min-instances 1 --max-instances 1 --session-affinity
```

One instance keeps WebSockets, the dispatcher and SQLite consistent. For more than one instance, move the store to Firestore and fan out updates with Pub/Sub; the store is behind one module (`server/src/store.ts`).

## Production notes

- Inputs validated with zod on every endpoint; per-route rate limits; JSON body limit 32 kB; security headers; driver actions need a per-driver secret token; riders can only cancel their own booking.
- Errors: user-friendly messages to the client, full detail in server logs.
- Data honesty: simulated riders are flagged in the database and the dashboard reports real riders separately.
- Known limits: the timetable is a headway model, not the operators' GTFS; Maha Metro fare slabs are reconstructed (see `research/pune-metro-network.md`); four Pink Line stations are marked not open.
