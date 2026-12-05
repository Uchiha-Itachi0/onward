# Submission

**Project title**
Onward: an airport-style shared auto stand for every Pune Metro station, built on Gemini

**Project description** (243 words)
Pune Metro is fast and cheap, but the last two kilometres are not. At the exit, riders face crowds, autos asking ₹100 for a ₹35 ride, or a long walk. Airports solved this years ago with a prepaid taxi counter. Metro stations never got one. Onward is that counter for every metro station, and its data shows the city where to run buses.

Riders book a seat by voice in Marathi, Hindi or English with the Gemini Live API, and Gemini with Google Maps grounding finds the drop-off. Onward pools riders from the same train going the same way, up to four per auto, at a fixed share of the official fare. Each rider gets a bay and a pickup code. Drivers need no app: they scan a QR code at the stand, join a first-come queue, and hear each offer read aloud in Marathi.

Onward also covers the hard cases:
- No smartphone? Talk to the stand screen.
- Gemini vision checks a driver's permit photo.
- Spoken complaints become evidence the RTO can act on.
- If a train runs late, waiting autos hold at their bays.
- Help-boarding priority, women-only autos and SOS are built in.

For Maha Metro and PMPML, a live dashboard maps where riders really go. From that data, Gemini drafts feeder-bus proposals and a daily station brief.

Gemini handles language, voice and vision. Fares and assignments stay rule-based, and every feature works without AI. Built solo.

**Public code repo:** https://github.com/Uchiha-Itachi0/onward
**Deployed link:** https://onward-six-eta.vercel.app
**Demo video:** docs/demo/onward-demo.mp4 (8.9 MB, 3:02)
