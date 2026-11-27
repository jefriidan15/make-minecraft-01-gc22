// All of Skyfall's sound is synthesized on the spot with WebAudio: no audio files at all. A wind
// bed runs under play, and every event — a block giving way, a shard taken, the gravity flip — gets
// a short shaped tone or filtered noise burst of its own.
export function createAudio() {
  let context = null;
  let master = null;
  let wind = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    context = new AudioCtx();
    master = context.createGain();
    master.gain.value = 0.5;
    master.connect(context.destination);
    return context;
  }

  /** Call from a user gesture: browsers keep audio asleep until then. */
  function unlock() {
    const ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    startWind(ctx);
  }

  function startWind(ctx) {
    if (wind) return;
    const length = Math.floor(ctx.sampleRate * 2.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      // Brown-ish noise reads as wind far better than white.
      last = (last + (Math.random() * 2 - 1) * 0.06) * 0.995;
      data[i] = last * 2.4;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const gain = ctx.createGain();
    gain.gain.value = 0.16;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    wind = { source, gain, filter };
  }

  function tone(freq, duration, type, volume, endFreq) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type ?? 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume ?? 0.2, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  function noise(duration, volume, from, to, type) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type ?? 'lowpass';
    filter.frequency.setValueAtTime(from ?? 1200, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, to ?? 300), now + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume ?? 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  return {
    unlock,
    mine() { noise(0.11, 0.18, 900, 220); tone(150, 0.07, 'square', 0.06, 90); },
    place() { tone(320, 0.08, 'square', 0.1, 240); noise(0.06, 0.09, 1800, 700); },
    crumble() { noise(0.42, 0.22, 600, 90); tone(90, 0.3, 'sawtooth', 0.05, 44); },
    shard() {
      [740, 988, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.16), i * 70));
    },
    flip() {
      noise(0.9, 0.3, 180, 2400, 'bandpass');
      tone(70, 0.9, 'sine', 0.16, 220);
      setTimeout(() => tone(660, 0.4, 'sine', 0.08, 330), 260);
    },
    win() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.42, 'triangle', 0.18), i * 130));
    },
    lose() { tone(320, 0.9, 'sawtooth', 0.16, 48); noise(0.7, 0.14, 700, 70); },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = value ? 0 : 0.5;
    },
  };
}
