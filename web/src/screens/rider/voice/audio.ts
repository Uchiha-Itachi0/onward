/**
 * Microphone capture (16 kHz PCM16, what Gemini Live expects) and playback of the model's
 * 24 kHz PCM16 audio. Both run in AudioWorklets (web/public/worklets).
 */
const INPUT_RATE = 16_000
const OUTPUT_RATE = 24_000
const CHUNK_SAMPLES = 512 // 32 ms at 16 kHz

function int16ToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

function base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  const pcm = new Int16Array(bytes.buffer, 0, bytes.byteLength >> 1)
  return Float32Array.from(pcm, (s) => s / 32768)
}

export interface Mic {
  stop(): Promise<void>
  /** 0..1 input level for the waveform. */
  level(): number
}

export async function startMic(onChunk: (base64Pcm16k: string) => void): Promise<Mic> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot use the microphone.')
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  } catch {
    throw new Error('Microphone permission was denied. Allow it in the browser to talk.')
  }
  const ctx = new AudioContext()
  await ctx.audioWorklet.addModule('/worklets/capture-16k.js')
  const node = new AudioWorkletNode(ctx, 'capture-16k', { processorOptions: { targetRate: INPUT_RATE, chunkSamples: CHUNK_SAMPLES } })
  let level = 0
  node.port.onmessage = (e: MessageEvent<Int16Array>) => {
    const peak = e.data.reduce((m, s) => Math.max(m, Math.abs(s)), 0) / 32768
    level = level * 0.7 + peak * 0.3
    onChunk(int16ToBase64(e.data))
  }
  ctx.createMediaStreamSource(stream).connect(node)
  return {
    level: () => level,
    stop: async () => {
      stream.getTracks().forEach((t) => t.stop())
      await ctx.close()
    },
  }
}

export interface Player {
  play(base64Pcm24k: string): void
  interrupt(): void
  close(): Promise<void>
}

/** Create inside a click handler so the browser allows audio playback. */
export async function createPlayer(): Promise<Player> {
  const ctx = new AudioContext({ sampleRate: OUTPUT_RATE })
  await ctx.audioWorklet.addModule('/worklets/pcm-player.js')
  const node = new AudioWorkletNode(ctx, 'pcm-player')
  node.connect(ctx.destination)
  await ctx.resume()
  return {
    play: (b64) => node.port.postMessage(base64ToFloat32(b64)),
    interrupt: () => node.port.postMessage('interrupt'),
    close: () => ctx.close(),
  }
}
