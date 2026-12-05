/** Simple RMS / frequency meter over a MediaStream for silence / voice activity. */
export function createAudioMeter(stream: MediaStream) {
  const audioContext = new AudioContext();
  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.55;
  source.connect(analyser);

  const timeData = new Uint8Array(analyser.fftSize);
  const freqData = new Uint8Array(analyser.frequencyBinCount);

  function rms(): number {
    analyser.getByteTimeDomainData(timeData);
    let sum = 0;
    for (let i = 0; i < timeData.length; i++) {
      const v = (timeData[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / timeData.length);
  }

  /** 0–1 levels across `count` bands, biased toward speech frequencies. */
  function bands(count: number): number[] {
    analyser.getByteFrequencyData(freqData);
    // ~80Hz–4kHz at typical 44.1/48k sample rates with fftSize 2048.
    const start = 2;
    const end = Math.min(freqData.length, 96);
    const span = Math.max(1, end - start);
    const out: number[] = new Array(count);

    for (let i = 0; i < count; i++) {
      const a = start + Math.floor((i * span) / count);
      const b = start + Math.floor(((i + 1) * span) / count);
      let sum = 0;
      const n = Math.max(1, b - a);
      for (let j = a; j < b; j++) sum += freqData[j];
      const avg = sum / n / 255;
      // Ease mid values up so quiet speech still moves the bars.
      out[i] = Math.min(1, Math.pow(avg, 0.65) * 1.45);
    }
    return out;
  }

  async function close() {
    source.disconnect();
    await audioContext.close().catch(() => {});
  }

  return { rms, bands, close, audioContext };
}
