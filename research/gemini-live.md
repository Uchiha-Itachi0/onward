# Gemini Live API + `@google/genai`: verified notes (2026-12-05)

How this was checked:
- `npm view @google/genai version` returned **3.7.0**, published 2026-12-03 (release notes dated 2026-12-02). I installed it under `/private/tmp/genai-probe` and read `dist/genai.d.ts`, `dist/web/web.d.ts` and the compiled `dist/web/index.mjs`.
- Every TypeScript snippet below **passes `tsc --strict` against SDK 3.7.0**. The browser files were checked with the `browser` export condition, so they resolve to `web.d.ts`. The server files resolve to `node.d.ts`.
- The docs are the official `ai.google.dev` pages, fetched as `.md.txt` on 2026-12-05. Source URLs are at the bottom.
- **Not run live.** No API key was used, so no real session was opened. Items marked UNVERIFIED are ones only a real call would settle.

---

## 1. SDK

```bash
npm i @google/genai@3.7.0   # latest on 2026-12-05
```

These names were confirmed in the `.d.ts` files:

| Need | Exact name (SDK 3.7.0) |
|---|---|
| Client | `new GoogleGenAI({ apiKey, httpOptions: { apiVersion } })` |
| Open Live session | `ai.live.connect({ model, config, callbacks })` returns `Promise<Session>` |
| Callbacks | `onopen?()`, `onmessage(e: LiveServerMessage)` (required), `onerror?(e: ErrorEvent)`, `onclose?(e: CloseEvent)` |
| Mic audio / typed text | `session.sendRealtimeInput({ audio?, text?, video?, audioStreamEnd?, activityStart?, activityEnd? })` |
| Ordered turns / history | `session.sendClientContent({ turns?, turnComplete? })` |
| Tool results | `session.sendToolResponse({ functionResponses: FunctionResponse[] \| FunctionResponse })` |
| Mid-session prompt/tool swap | `session.sendContextUpdate({ systemInstruction?, tools? })` (gemini-4-live) |
| Close | `session.close()` |
| Ephemeral token | `ai.authTokens.create({ config: CreateAuthTokenConfig })` returns `AuthToken { name, expireTime, newSessionExpireTime, uses }` |
| Text chat | `ai.models.generateContent({ model, contents, config })` |

Note: the doc comments inside the SDK still say `ai.tokens.create`. That property does not exist. The real property is `ai.authTokens` (`readonly authTokens: Tokens`).

---

## 2. Model IDs

### Live (native audio)

| Model ID | Status | Notes |
|---|---|---|
| **`gemini-4-live`** | **Stable**, released 2026-12-02 | Recommended. The fast mode is the default: leave `thinkingLevel` unset or set `MINIMAL`. It has 2,000+ preset voices, supports `languageCode`, `sendContextUpdate`, and both BLOCKING and NON_BLOCKING tools. Input limit 131,072 tokens, output limit 65,536. |
| `gemini-3.8-live` | Stable / GA since 2026-09-15 | Previous generation. Use it as a fallback if 4 Live misbehaves. It has 30 voices and supports `languageCode`. |
| `gemini-3.8-live-extended-thinking` | Stable | Async (NON_BLOCKING) tools only. |
| `gemini-3.1-flash-live-preview` | Preview (legacy) | Tools are synchronous only. |
| `gemini-2.5-flash-native-audio-preview-12-2025` | Preview (legacy) | Does not support `languageCode`; the language is detected automatically. |
| `gemini-4-live-translate` | Stable | Speech-to-speech translation only. It is not an assistant. |

**Hindi and Marathi.** The Live API supported-languages table (99 languages, applies to all Live models) lists **Hindi as `hi`** and **Marathi as `mr`**. **`hi-IN` and `mr-IN` are not listed.** The only regional variants listed are English ones (`en-IN` and others). For this reason the snippets use `hi` and `mr`. Whether `hi-IN` and `mr-IN` are accepted is UNVERIFIED.

Docs tips for the reply language:
- Set `speechConfig.languageCode`. If you leave it out, voices default to `en-US` conditioning.
- Add this to the system instruction: `RESPOND IN {LANG}. YOU MUST RESPOND UNMISTAKABLY IN {LANG}.`

### Text fallback via `generateContent`

| Model ID | Status | Why |
|---|---|---|
| **`gemini-3.5-flash-lite`** | Stable | The docs call it the "Fastest" general model. Thinking defaults to `minimal`. Price is $0.30 in / $2.50 out per 1M tokens. It supports Maps grounding, function calling and structured output. |
| `gemini-4-hydrogen` | Stable | Higher quality but slower: thinking defaults to `high`. Price is $1.50 / $7.50. |

Also note:
- `gemini-2.5-flash` is deprecated and now auto-routes to `gemini-3.5-flash-lite`.
- The docs now call `generateContent` "legacy" but say it is "fully supported". The Interactions API (`ai.interactions.create`) is the recommended interface for new projects.

---

## 3. Browser connection

### Audio formats (from the docs)
- **Input:** raw 16-bit PCM, little-endian, mono, 16 kHz. The mimeType is **`audio/pcm;rate=16000`**. The server will resample other rates if the mimeType gives the rate, but the docs say to resample 44.1/48 kHz down to 16 kHz yourself.
- **Output:** raw 16-bit PCM, little-endian, **24 kHz**. It arrives base64-encoded in `serverContent.modelTurn.parts[].inlineData.data`. The `LiveServerMessage.data` getter also concatenates it.
- **Chunk size:** send 20–40 ms per chunk. Do not buffer around 1 s.

### Where things arrive (`LiveServerMessage`)
| Field | Meaning |
|---|---|
| `serverContent.modelTurn.parts[].inlineData.data` | Audio from the model (base64 PCM at 24 kHz) |
| `serverContent.inputTranscription.text` | What the user said (needs `inputAudioTranscription: {}`) |
| `serverContent.outputTranscription.text` | What the model said (needs `outputAudioTranscription: {}`) |
| `serverContent.interrupted` | The user barged in. Flush your playback queue now. |
| `serverContent.turnComplete` | The model's turn is finished |
| `serverContent.generationComplete` | Generation is done; playback may still be running |
| `serverContent.interactionStatus` | `IN_PROGRESS` / `IDLE`. Only needed when `thinkingLevel` is LOW, MEDIUM or HIGH. |
| `toolCall.functionCalls[]` | `{ id, name, args }` |
| `toolCallCancellation` | Calls cancelled because of an interruption |
| `sessionResumptionUpdate` | `{ newHandle, resumable }` |
| `goAway.timeLeft` | The connection will close soon |
| `setupComplete` | The session is ready |

On 3.x and 4 models, **one message can carry several parts at once** (audio and transcript, for example). Process every part.

### Typed text in the same voice session
- **Use `session.sendRealtimeInput({ text })`.** This is the docs' "Sending text" method and works with server VAD.
- `sendClientContent({ turns, turnComplete })` appends ordered `Content` turns. Use it for seeding history. Use `turnComplete: false` to add context without starting a turn.
  - On 3.8 and 3.1 models, `turnComplete: true` always interrupts the current generation.
  - On 3.8 and 3.1, seeding history before audio requires `historyConfig.initialHistoryInClientContent: true`.

### `shared/live-config.ts` (used by both server and client)
```ts
import {
  Behavior,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveConnectConfig,
} from '@google/genai';

// gemini-4-live: Stable, released 2026-12-02. Fallback: gemini-3.8-live (GA 2026-09-15).
export const LIVE_MODEL = 'gemini-4-live';

// Codes exactly as listed in the Live API supported-languages table (hi, mr, en-IN).
// 'hi-IN' / 'mr-IN' are not listed there; untested.
export type AssistantLanguage = 'hi' | 'mr' | 'en-IN';

const LANGUAGE_NAMES: Record<AssistantLanguage, string> = {
  hi: 'Hindi',
  mr: 'Marathi',
  'en-IN': 'English',
};

export const findNearbyPlaces: FunctionDeclaration = {
  name: 'find_nearby_places',
  description: 'Find places near the user, e.g. pharmacies or ATMs.',
  behavior: Behavior.BLOCKING, // model waits for the result (simplest for a demo)
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: { type: Type.STRING, description: 'What to look for, in English.' },
    },
    required: ['query'],
  },
};

export function buildLiveConfig(language: AssistantLanguage): LiveConnectConfig {
  const languageName = LANGUAGE_NAMES[language];
  return {
    responseModalities: [Modality.AUDIO], // native-audio models only accept AUDIO
    speechConfig: {
      voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
      languageCode: language, // BCP-47; supported on gemini-4-live / 3.8-live
    },
    systemInstruction: {
      parts: [
        {
          text:
            `You are a helpful voice assistant. ` +
            `RESPOND IN ${languageName}. YOU MUST RESPOND UNMISTAKABLY IN ${languageName}.`,
        },
      ],
    },
    inputAudioTranscription: { languageCodes: [language] }, // hint only
    outputAudioTranscription: {},
    tools: [{ functionDeclarations: [findNearbyPlaces] }],
    contextWindowCompression: { slidingWindow: {} }, // lifts the 15-min audio cap
  };
}
```

### `client/live-session.ts` (browser)
```ts
import {
  GoogleGenAI,
  type FunctionCall,
  type FunctionResponse,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import { buildLiveConfig, type AssistantLanguage } from '../shared/live-config';

const INPUT_MIME = 'audio/pcm;rate=16000';

export interface LiveHandlers {
  onAudioChunk: (base64Pcm24k: string) => void; // 16-bit LE PCM @ 24 kHz
  onInterrupted: () => void; // flush the playback queue immediately
  onUserTranscript: (text: string) => void;
  onModelTranscript: (text: string) => void;
  onTurnComplete: () => void;
  onResumeHandle: (handle: string) => void;
  onGoAway: (timeLeft: string | undefined) => void;
  onClose: (reason: string) => void;
  runTool: (call: FunctionCall) => Promise<Record<string, unknown>>;
}

interface TokenEnvelope {
  success: boolean;
  data: { token: string; model: string } | null;
  error: string | null;
}

async function fetchLiveToken(language: AssistantLanguage): Promise<{ token: string; model: string }> {
  const res = await fetch('/api/live-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language }),
  });
  const body = (await res.json()) as TokenEnvelope;
  if (!res.ok || !body.success || !body.data) throw new Error(body.error ?? 'Token request failed');
  return body.data;
}

async function answerToolCalls(session: Session, calls: FunctionCall[], handlers: LiveHandlers) {
  const functionResponses: FunctionResponse[] = await Promise.all(
    calls.map(async (call) => {
      try {
        return { id: call.id, name: call.name, response: { output: await handlers.runTool(call) } };
      } catch (err) {
        return { id: call.id, name: call.name, response: { error: String(err) } };
      }
    }),
  );
  // id + name + response are all required at runtime by the SDK (Gemini API).
  session.sendToolResponse({ functionResponses });
}

function dispatch(msg: LiveServerMessage, getSession: () => Session | undefined, h: LiveHandlers) {
  const content = msg.serverContent;
  if (content?.interrupted) h.onInterrupted();
  // One event can carry several parts (audio + transcript) on 3.x/4 models: walk them all.
  for (const part of content?.modelTurn?.parts ?? []) {
    if (part.inlineData?.data) h.onAudioChunk(part.inlineData.data);
  }
  if (content?.inputTranscription?.text) h.onUserTranscript(content.inputTranscription.text);
  if (content?.outputTranscription?.text) h.onModelTranscript(content.outputTranscription.text);
  if (content?.turnComplete) h.onTurnComplete();

  const calls = msg.toolCall?.functionCalls;
  const session = getSession();
  if (calls?.length && session) void answerToolCalls(session, calls, h);

  const update = msg.sessionResumptionUpdate;
  if (update?.resumable && update.newHandle) h.onResumeHandle(update.newHandle);
  if (msg.goAway) h.onGoAway(msg.goAway.timeLeft);
}

export async function openLiveSession(
  language: AssistantLanguage,
  handlers: LiveHandlers,
  resumeHandle?: string,
) {
  const { token, model } = await fetchLiveToken(language);
  const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: 'v1beta' } });
  let session: Session | undefined;

  session = await ai.live.connect({
    model,
    // Fields set in buildLiveConfig are locked by the token (client copy is ignored).
    // sessionResumption is not locked: {} starts a new session, {handle} resumes one.
    config: { ...buildLiveConfig(language), sessionResumption: resumeHandle ? { handle: resumeHandle } : {} },
    callbacks: {
      onopen: () => console.info('[live] socket open'),
      onmessage: (msg) => dispatch(msg, () => session, handlers),
      onerror: (e) => console.error('[live] socket error', e.message),
      onclose: (e) => handlers.onClose(e.reason),
    },
  });

  return {
    /** base64 of 16-bit little-endian mono PCM at 16 kHz, ~20-40 ms per chunk */
    sendAudio: (base64Pcm16k: string) =>
      session?.sendRealtimeInput({ audio: { data: base64Pcm16k, mimeType: INPUT_MIME } }),
    /** mic muted/stopped: lets server VAD close the turn */
    endAudio: () => session?.sendRealtimeInput({ audioStreamEnd: true }),
    /** typed chat message into the same voice session */
    sendText: (text: string) => session?.sendRealtimeInput({ text }),
    close: () => session?.close(),
  };
}
```
To keep the system prompt out of the client bundle, the client can pass only `{ sessionResumption }`. The token supplies the locked fields.

### `client/audio-io.ts` (microphone capture and playback)
```ts
// Main-thread side of mic capture (16 kHz PCM16 out) and playback (24 kHz PCM16 in).
const INPUT_RATE = 16000;
const OUTPUT_RATE = 24000;

function int16ToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const pcm = new Int16Array(bytes.buffer, 0, bytes.byteLength >> 1); // little-endian on all browsers
  return Float32Array.from(pcm, (s) => s / 32768);
}

export async function startMic(onChunk: (base64Pcm16k: string) => void) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  // Context runs at the device rate (usually 48 kHz); the worklet downsamples to 16 kHz.
  const ctx = new AudioContext();
  await ctx.audioWorklet.addModule('/worklets/capture-16k.js');
  const node = new AudioWorkletNode(ctx, 'capture-16k', {
    processorOptions: { targetRate: INPUT_RATE, chunkSamples: 512 }, // 512 @16k = 32 ms
  });
  node.port.onmessage = (e: MessageEvent<Int16Array>) => onChunk(int16ToBase64(e.data));
  ctx.createMediaStreamSource(stream).connect(node);
  return async () => {
    stream.getTracks().forEach((t) => t.stop());
    await ctx.close();
  };
}

export async function createPlayer() {
  const ctx = new AudioContext({ sampleRate: OUTPUT_RATE });
  await ctx.audioWorklet.addModule('/worklets/pcm-player.js');
  const node = new AudioWorkletNode(ctx, 'pcm-player');
  node.connect(ctx.destination);
  return {
    play: (base64Pcm24k: string) => node.port.postMessage(base64ToFloat32(base64Pcm24k)),
    interrupt: () => node.port.postMessage('interrupt'), // call on serverContent.interrupted
    resume: () => ctx.resume(), // call from a user gesture (autoplay policy)
    close: () => ctx.close(),
  };
}
```

### `public/worklets/capture-16k.js` (AudioWorklet, plain JS)
I tested this in Node with a stub for `AudioWorkletProcessor`. A 440 Hz sine fed in at 48 kHz and at 44.1 kHz comes out at 16 kHz with a DFT peak of exactly 440 Hz. Chunks are 512 samples, which is 32 ms.
```js
// Downsamples the context rate (globalThis.sampleRate, e.g. 48000/44100) to 16 kHz
// with linear interpolation, converts to Int16, and posts fixed-size chunks.
class Capture16k extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const { targetRate = 16000, chunkSamples = 512 } = options.processorOptions ?? {};
    this.step = sampleRate / targetRate; // input samples per output sample
    this.pos = 0; // fractional read position into `this.tail + input`
    this.tail = 0; // last input sample of the previous block (for interpolation)
    this.chunk = new Int16Array(chunkSamples);
    this.fill = 0;
  }

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    // Virtual buffer: index 0 = previous tail, 1..n = current block.
    const at = (i) => (i === 0 ? this.tail : input[i - 1]);
    while (this.pos + 1 <= input.length) {
      const i = Math.floor(this.pos);
      const frac = this.pos - i;
      const s = at(i) + (at(i + 1) - at(i)) * frac;
      const clamped = Math.max(-1, Math.min(1, s));
      this.chunk[this.fill++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      if (this.fill === this.chunk.length) {
        this.port.postMessage(this.chunk.slice()); // copy; keeps our buffer reusable
        this.fill = 0;
      }
      this.pos += this.step;
    }
    this.pos -= input.length;
    this.tail = input[input.length - 1];
    return true;
  }
}
registerProcessor('capture-16k', Capture16k);
```

### `public/worklets/pcm-player.js`
```js
class PcmPlayer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.queue = [];
    this.offset = 0;
    this.port.onmessage = (e) => {
      if (e.data === 'interrupt') {
        this.queue = [];
        this.offset = 0;
      } else if (e.data instanceof Float32Array) {
        this.queue.push(e.data);
      }
    };
  }

  process(_inputs, outputs) {
    const out = outputs[0][0];
    let i = 0;
    while (i < out.length && this.queue.length > 0) {
      const buf = this.queue[0];
      const n = Math.min(out.length - i, buf.length - this.offset);
      out.set(buf.subarray(this.offset, this.offset + n), i);
      i += n;
      this.offset += n;
      if (this.offset >= buf.length) {
        this.queue.shift();
        this.offset = 0;
      }
    }
    out.fill(0, i); // silence when starved
    return true;
  }
}
registerProcessor('pcm-player', PcmPlayer);
```

---

## 4. Function calling inside Live

- **Declare tools** in the config: `tools: [{ functionDeclarations: [...] }]`. This can be combined with `{ googleSearch: {} }`.
- **Calls arrive** in `LiveServerMessage.toolCall.functionCalls[]`, each `{ id, name, args }`.
- **Reply with** `session.sendToolResponse({ functionResponses: [{ id, name, response: {...} }] })`.
  - The SDK throws if `name` or `response` is missing.
  - On the Gemini API it also throws if `id` is missing.
- **No automatic handling.** The Live API never runs tools automatically. You must answer every call yourself.
- **Behavior on `gemini-4-live`:**
  - The default is **`NON_BLOCKING`**: the model keeps talking while your tool runs.
  - Set `behavior: Behavior.BLOCKING` to make the model wait. The snippet does this because it is the simplest option for a demo.
  - BLOCKING is only allowed when `thinkingLevel` is unset or `MINIMAL`.
- **Scheduling (NON_BLOCKING responses only).** Values are `SILENT`, `WHEN_IDLE` (the default) and `INTERRUPT`.
  - **Docs conflict:** the API reference and the SDK type put `scheduling` as a **top-level field of `FunctionResponse`**, for example `{ id, name, response, scheduling: FunctionResponseScheduling.INTERRUPT }`. The Live tools guide puts it **inside `response`**. I would follow the API reference and the type. UNVERIFIED which one the server actually honours.
- **Not available in Live:** Google Maps, code execution and URL context. Every Live model's docs list these as "Not supported".
- **Cancellation:** when the user interrupts, pending calls are cancelled. The server sends `toolCallCancellation` with their ids.

---

## 5. Ephemeral tokens

### Server (Express): `server/live-token.ts`
```ts
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { LIVE_MODEL, buildLiveConfig, type AssistantLanguage } from '../shared/live-config.js';

const TOKEN_TTL_MS = 30 * 60 * 1000; // max time to keep sending messages
const NEW_SESSION_WINDOW_MS = 60 * 1000; // client must open the socket within 1 min
const SUPPORTED_LANGUAGES: readonly AssistantLanguage[] = ['hi', 'mr', 'en-IN'];

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error('GEMINI_API_KEY is not set');

// Docs + Google's official example use v1beta for ephemeral tokens.
const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } });

function isSupportedLanguage(value: unknown): value is AssistantLanguage {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

export const liveTokenRouter = express.Router();

// Put your own auth/rate-limit middleware in front of this route.
liveTokenRouter.post('/api/live-token', async (req: Request, res: Response) => {
  const language = req.body?.language ?? 'hi';
  if (!isSupportedLanguage(language)) {
    res.status(400).json({ success: false, data: null, error: 'Unsupported language' });
    return;
  }
  try {
    const now = Date.now();
    const token = await ai.authTokens.create({
      config: {
        uses: 1, // default; resuming a session does not count as a use
        expireTime: new Date(now + TOKEN_TTL_MS).toISOString(),
        newSessionExpireTime: new Date(now + NEW_SESSION_WINDOW_MS).toISOString(),
        // Locks the model + every field set in buildLiveConfig(); the browser's
        // values for those fields are ignored. lockAdditionalFields: [] leaves
        // unset fields (e.g. sessionResumption.handle) free for the client.
        liveConnectConstraints: { model: LIVE_MODEL, config: buildLiveConfig(language) },
        lockAdditionalFields: [],
      },
    });
    if (!token.name) throw new Error('authTokens.create returned no token name');
    res.json({
      success: true,
      data: { token: token.name, model: LIVE_MODEL, expiresAt: token.expireTime ?? null },
      error: null,
    });
  } catch (err) {
    console.error('[live-token] create failed', err);
    res.status(502).json({ success: false, data: null, error: 'Could not start a voice session' });
  }
});
```
```ts
// server/app.ts
import express from 'express';
import { liveTokenRouter } from './live-token.js';

const PORT = Number(process.env.PORT ?? 3000);
const app = express();
app.use(express.json({ limit: '32kb' }));
app.use(express.static('public')); // serves /worklets/*.js
app.use(liveTokenRouter);
app.listen(PORT, () => console.info(`listening on :${PORT}`));
```

### `CreateAuthTokenConfig` fields (from the SDK types)
| Field | Meaning |
|---|---|
| `uses` | Default 1. Resuming a session does not count as a use. |
| `expireTime` | ISO string. Defaults to now + 30 min; must be less than 20 h. After this, messages are rejected. |
| `newSessionExpireTime` | ISO string. Defaults to now + 60 s; must be less than 20 h. After this, new sessions are rejected. |
| `liveConnectConstraints` | `{ model?, config?: LiveConnectConfig }`. Setting it locks those fields. |
| `lockAdditionalFields` | `string[]`. If unset while constraints are set, **all** config fields are locked. If set to `[]`, only the fields you set in the constraints are locked. |

The docs' JS example passes `newSessionExpireTime` as a `Date` object. The type is `string`, so use `.toISOString()`.

### Client side
- **What to pass:** `new GoogleGenAI({ apiKey: token.name, httpOptions: { apiVersion: 'v1beta' } })`. `token.name` looks like `auth_tokens/...`.
- **What the SDK does with it.** When the key starts with `auth_tokens/`, the SDK:
  - switches to the WebSocket method `BidiGenerateContentConstrained`, and
  - sends the token as the `access_token` query parameter instead of `key=`.
- **Live only.** Calling any non-Live method with that token throws `"Ephemeral tokens are only supported by the live API."`

### Which `apiVersion`: `v1beta` (docs) or `v1alpha` (SDK comments)
- **Current docs say `v1beta`.** Their wording: tokens work "only with the `v1beta` version of the API". The WebSocket guide and Google's official example repo (`gemini-live-ephemeral-tokens-websocket`) also use `v1beta`.
- **The SDK 3.7.0 doc comments still say "v1alpha only".** `live.connect` prints a `console.warn` if the version isn't `v1alpha`. It is only a warning: the connection still proceeds with whatever `apiVersion` you set.
- **Recommendation:** use `v1beta` and expect that one-time warning. If `v1beta` fails at runtime, try `v1alpha` on both the server client and the browser client. Which one actually works is UNVERIFIED (no live call was made).

---

## 6. Limits and gotchas for a demo

### Session limits
- **Session length:** audio-only sessions are limited to **15 min**, audio+video to **2 min**. Context window compression (`contextWindowCompression: { slidingWindow: {} }`) removes this limit.
- **Connection length:** each WebSocket connection lasts **about 10 min**. You get `goAway.timeLeft` before it closes. Reconnect with `sessionResumption: { handle }`; handles stay valid for 2 h after the session ends. Fetching a fresh token for each reconnect is the simplest approach.
- **Context:** 128k tokens for native-audio models.

### Rate limits and pricing
- **TPM for `gemini-4-live`:**

  | Tier | TPM |
  |---|---|
  | Free | 65,000 |
  | Tier 1 | 250,000 |
  | Tier 2 | 600,000 |
  | Tier 3 | 15,000,000 |

  RPM and RPD are "Not set".
- **Concurrent sessions:** **not published** for the Gemini Developer API. Firebase docs say the limit "varies by usage tier"; check AI Studio's rate-limit page. The Vertex / Agent Platform limit is 1,000 concurrent sessions per project, but that does not apply to this API.
- **Pricing (paid tier):** audio in costs $3.00 per 1M tokens (about $0.005/min); audio out costs $12.00 per 1M tokens (about $0.018/min). The free tier is free of charge.

### Audio capture and playback
- **Mic sample rate:** browsers usually capture at 44.1 or 48 kHz, so you must downsample to 16 kHz. Two ways:
  - The worklet above downsamples itself. It uses linear interpolation with no anti-alias filter, which is fine for speech.
  - Google's official example instead creates `new AudioContext({ sampleRate: 16000 })` and lets the browser resample. Whether that works in Firefox is UNVERIFIED.
  - Either way, use an **AudioWorklet**. ScriptProcessorNode is deprecated.
- **Barge-in:** on `serverContent.interrupted`, flush the playback queue immediately. Otherwise the assistant keeps talking over the user.
- **Autoplay policy:** create or resume the playback `AudioContext` inside the click handler that starts the session.
- **Echo:** keep `echoCancellation: true`. Without it the model can hear itself through the speakers and interrupt itself.

### Model and config details
- **Response modality:** native-audio models accept only `responseModalities: [AUDIO]`. For text output, use `outputAudioTranscription`.
- **Affective dialog:** `enableAffectiveDialog` is **removed** on 4 Live and 3.8 Live. Omit it.
- **Thinking:**
  - On `gemini-4-live`, setting `thinkingLevel` to LOW, MEDIUM or HIGH forces NON_BLOCKING tools and means you track `interactionStatus`. For a demo, leave it unset.
  - `thinkingBudget` and `XHIGH` are not supported on 4 Live.
- **Voices:** "Kore" is used in the docs' 4 Live example. With `languageCode` set and no voice, the default voice is "Zephyr".

---

## 7. Maps grounding in `generateContent`

- **Config shape:** `config.tools: [{ googleMaps: {} }]`. Optional user location goes in `config.toolConfig.retrievalConfig.latLng: { latitude, longitude }`.
- **Supported models** include `gemini-3.5-flash-lite`, `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon` and `gemini-3.8-flash`. **No Live model supports it.**
- **Maps + function calling:** **yes, on Gemini 3 and 4 models.** The feature is called "tool combination" and is in **Preview**.
  - You must set `toolConfig.includeServerSideToolInvocations: true`.
  - Pass the returned `candidates[0].content` back unchanged in the history; it carries `toolCall`, `toolResponse` and thought signatures.
  - Function calling runs in `VALIDATED` mode; `AUTO` is not supported with this flag.
- **Maps + JSON output (`responseMimeType` + `responseJsonSchema`): not documented.**
  - "Structured outputs with tools" (Preview, Gemini 3 and 4) lists Search, URL Context, Code Execution, File Search and Function Calling. **It does not list Maps.**
  - Treat it as UNVERIFIED. The safer pattern is a grounded call first, then a second call that formats the result as JSON, or have a function call carry the structured payload.
- **Language caveat:** the Interactions-API version of the Maps page says it "currently only supports English language prompts and responses". The `generateContent` version of the page doesn't repeat this. For Hindi and Marathi, plan to send the Maps query in English and translate the answer.
- **Display requirement:** you must display the Google Maps sources (`groundingMetadata.groundingChunks[].maps.{title,uri}`) right after the grounded text, with the attribution "Google Maps" (not translated).
- **Pricing (Gemini 3+):** 5,000 free queries per month, then $14 per 1,000 search queries.

### `server/chat-fallback.ts`
```ts
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type GenerateContentResponse,
} from '@google/genai';

// Stable. "Fastest" general model per docs; thinking defaults to MINIMAL.
export const TEXT_MODEL = 'gemini-3.5-flash-lite';

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
const ai = new GoogleGenAI({ apiKey });

export interface LatLng {
  latitude: number;
  longitude: number;
}

/** Plain fast chat turn (no tools). */
export async function chatTurn(history: Content[], systemPrompt: string): Promise<string> {
  const response = await ai.models.generateContent({
    model: TEXT_MODEL,
    contents: history,
    config: {
      systemInstruction: systemPrompt,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
    },
  });
  return response.text ?? '';
}

/** Maps grounding + a custom function in one call (tool combination, Preview). */
export async function groundedTurn(
  history: Content[],
  userLocation: LatLng | undefined,
): Promise<GenerateContentResponse> {
  return ai.models.generateContent({
    model: TEXT_MODEL,
    contents: history,
    config: {
      tools: [
        { googleMaps: {} },
        {
          functionDeclarations: [
            {
              name: 'save_place',
              description: 'Save a place to the user list.',
              parameters: {
                type: Type.OBJECT,
                properties: { placeName: { type: Type.STRING } },
                required: ['placeName'],
              },
            },
          ],
        },
      ],
      toolConfig: {
        includeServerSideToolInvocations: true, // required to combine built-in + custom tools
        retrievalConfig: userLocation ? { latLng: userLocation } : undefined,
      },
    },
  });
}

/** Extract Google Maps citations you are required to display. */
export function mapsSources(response: GenerateContentResponse) {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  return chunks.flatMap((c) => (c.maps?.uri ? [{ title: c.maps.title ?? '', uri: c.maps.uri }] : []));
}
```

---

## Not verified (needs one real call with an API key)
1. Whether `v1beta` works for ephemeral tokens with SDK 3.7.0. The docs say yes; the SDK's comments say `v1alpha` only.
2. Whether `languageCode: 'hi-IN'` or `'mr-IN'` is accepted. The docs only list `hi` and `mr`.
3. Whether a session-resumption `handle` sent by the client is honoured when the token uses `lockAdditionalFields: []` and `sessionResumption` is left out of the constraints. This comes from the SDK's field-mask code, not from the docs.
4. Whether `FunctionResponse.scheduling` goes at the top level (API reference and types) or inside `response` (Live tools guide).
5. Whether Maps grounding works together with `responseJsonSchema` (not documented).
6. How Maps grounding handles Hindi and Marathi prompts (one docs page says English only).
7. The concurrent-session limit for `gemini-4-live` on the Developer API (not published).

## Sources
- SDK: `npm view @google/genai` (3.7.0); https://github.com/googleapis/js-genai/releases/tag/v3.7.0 ; local `node_modules/@google/genai/dist/genai.d.ts`, `dist/web/index.mjs`
- https://ai.google.dev/gemini-api/docs/live
- https://ai.google.dev/gemini-api/docs/live-guide (same content as /docs/live-api/capabilities)
- https://ai.google.dev/gemini-api/docs/live-api/tools
- https://ai.google.dev/gemini-api/docs/live-api/session-management
- https://ai.google.dev/gemini-api/docs/live-api/best-practices
- https://ai.google.dev/gemini-api/docs/live-api/get-started-websocket
- https://ai.google.dev/gemini-api/docs/ephemeral-tokens (same content as /docs/live-api/ephemeral-tokens)
- https://ai.google.dev/api/live (WebSocket reference) and https://ai.google.dev/api/caching (FunctionResponse.scheduling)
- https://ai.google.dev/gemini-api/docs/models ; /docs/models/gemini-4-live ; /docs/models/gemini-3.8-live ; /docs/models/gemini-3.5-flash-lite ; /docs/models/gemini-4-hydrogen ; /docs/choosing-a-model
- https://ai.google.dev/gemini-api/docs/rate-limits ; /docs/changelog (2026-12-02 Gemini 4 Live release, 2026-09-15 3.8 Live GA)
- https://ai.google.dev/gemini-api/docs/maps-grounding?generate-content=true ; /docs/tool-combination?generate-content=true ; /docs/structured-output?generate-content=true ; /docs/interactions
- https://github.com/google-gemini/gemini-live-api-examples/tree/main/gemini-live-ephemeral-tokens-websocket (frontend/mediaUtils.js, audio-processors/*.worklet.js, server.py)
- https://firebase.google.com/docs/ai-logic/live-api/limits-and-specs (concurrency notes)
- https://discuss.ai.google.dev/t/official-concurrent-session-rps-limits-for-gemini-live-api-where-are-they-documented/174664 (community: limits not published)
