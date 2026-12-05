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
