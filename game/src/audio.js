// Every sound is synthesised on the spot with WebAudio: no audio files, nothing to download.
// A short noise buffer is the raw material for breaking and crumbling; oscillators carry the
// shard chimes, the gravity whoop, the win chord and the fall.
export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;

  function makeNoise(context) {
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.6), context.sampleRate);
    const channel = buffer.getChannelData(0);
    let seed = 0x2f6e2b1;
    for (let i = 0; i < channel.length; i += 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      channel[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    return buffer;
  }

  function ensure() {
    if (!ctx) {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      noise = makeNoise(ctx);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone({ freq, to = freq, dur = 0.15, type = 'sine', gain = 0.18, delay = 0 }) {
    const context = ensure();
    if (!context) return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + dur);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.02, dur * 0.2));
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(amp).connect(master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  function burst({ dur = 0.16, gain = 0.12, filter = 1200, q = 0.8, type = 'lowpass', sweepTo = null, delay = 0 }) {
    const context = ensure();
    if (!context) return;
    const start = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = noise;
    const shaper = context.createBiquadFilter();
    shaper.type = type;
    shaper.frequency.setValueAtTime(filter, start);
    if (sweepTo) shaper.frequency.exponentialRampToValueAtTime(sweepTo, start + dur);
    shaper.Q.value = q;
    const amp = context.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    source.connect(shaper).connect(amp).connect(master);
    source.start(start);
    source.stop(start + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    mine(hard = false) {
      burst({ dur: hard ? 0.2 : 0.13, gain: hard ? 0.16 : 0.11, filter: hard ? 520 : 900, sweepTo: 220 });
      tone({ freq: hard ? 120 : 190, to: hard ? 62 : 110, dur: 0.1, type: 'triangle', gain: 0.1 });
    },
    place() {
      tone({ freq: 260, to: 150, dur: 0.1, type: 'triangle', gain: 0.13 });
      burst({ dur: 0.06, gain: 0.05, filter: 2400, type: 'highpass' });
    },
    crumble() {
      burst({ dur: 0.24, gain: 0.1, filter: 700, sweepTo: 180 });
    },
    shard() {
      const notes = [784, 1046, 1318, 1568];
      notes.forEach((freq, i) => tone({ freq, dur: 0.22, type: 'triangle', gain: 0.11, delay: i * 0.07 }));
      burst({ dur: 0.3, gain: 0.05, filter: 4200, type: 'highpass' });
    },
    flip() {
      tone({ freq: 90, to: 520, dur: 0.62, type: 'sawtooth', gain: 0.1 });
      tone({ freq: 55, to: 42, dur: 0.35, type: 'sine', gain: 0.22 });
      burst({ dur: 0.55, gain: 0.12, filter: 300, sweepTo: 3600, q: 1.2 });
    },
    step(hard = false) {
      burst({ dur: 0.05, gain: hard ? 0.03 : 0.018, filter: 500 });
    },
    win() {
      [523, 659, 784, 1046, 1318].forEach((freq, i) => tone({ freq, dur: 0.9, type: 'triangle', gain: 0.1, delay: i * 0.11 }));
      burst({ dur: 1.0, gain: 0.045, filter: 5000, type: 'highpass' });
    },
    lose() {
      tone({ freq: 340, to: 60, dur: 1.1, type: 'sawtooth', gain: 0.13 });
      burst({ dur: 0.9, gain: 0.06, filter: 900, sweepTo: 120 });
    },
    click() {
      tone({ freq: 620, to: 700, dur: 0.05, type: 'square', gain: 0.05 });
    },
  };
}
