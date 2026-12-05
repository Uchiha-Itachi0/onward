# Submission

**Project title**
Onward: shared autos that wait for your Pune Metro train, built on Gemini

**Project description**
Pune Metro is fast and cheap, but the last two kilometres are not. At the exit, riders face crowds, autos asking ₹100, or a long walk, so many still drive. Onward turns the auto stand into a shared, timetabled feeder for the Metro.

Riders book a seat by voice in English, Hindi or Marathi with the Gemini Live API. Gemini with Google Maps grounding finds the exact drop-off. Onward pools riders from the same train going the same way, up to four per auto. Each rider gets a bay, a pickup code and a fixed shared fare. Drivers need no app: they scan a QR code at the stand, and Gemini Live reads each ride offer aloud in Marathi. The stand screen announces pickups with Gemini text-to-speech.

Onward also covers the hard cases:
- Riders without a smartphone can talk to the stand screen.
- Gemini vision reads a driver's permit, so riders see "Permit checked".
- Spoken complaints become structured reports the RTO can act on.
- When a train runs late, every waiting auto holds at its bay.
- Riders who need help boarding get the bay nearest the exit.
- Women-only autos, share-trip and SOS are built in.

For Maha Metro and PMPML, a live dashboard shows where riders really go after the station. From the same data, Gemini drafts feeder-bus proposals and a daily station brief.

Every Gemini feature has a plain-rules backup, so the stand keeps working offline. Built solo.

**Public code repo:** https://github.com/Uchiha-Itachi0/onward
**Deployed link:** https://onward-six-eta.vercel.app
**Demo video:** docs/demo/onward-demo.mp4
