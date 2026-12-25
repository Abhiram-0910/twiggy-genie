/** Runs in the audio thread: brings the microphone to 16,000 samples a second in 16 bits and hands out pieces of 40 ms. */
const RATE = 16000;

class VoiceMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.piece = new Int16Array(RATE * 0.04);
    this.filled = 0;
    this.sum = 0;
    this.count = 0;
    this.left = sampleRate / RATE;
  }

  process([input]) {
    // Each sample at 16 kHz is the mean of those that fall into its time.
    for (const sample of input[0] ?? []) {
      this.sum += sample;
      this.count += 1;
      this.left -= 1;
      if (this.left > 0) continue;
      this.left += sampleRate / RATE;
      this.piece[this.filled++] = Math.max(-1, Math.min(1, this.sum / this.count)) * 32767;
      this.sum = this.count = 0;
      if (this.filled < this.piece.length) continue;
      this.port.postMessage(this.piece.slice());
      this.filled = 0;
    }
    return true;
  }
}
registerProcessor('voice-mic', VoiceMic);
