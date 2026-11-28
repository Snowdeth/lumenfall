// Every sound in Lumenfall is an oscillator or a scrap of filtered noise: nothing is loaded,
// nothing is fetched. Each rock rings in its own voice — stone is a dull crunch, red clay is soft
// and damp, blue rock rings metallic, wood knocks, a crystal shatters into a chime and a lamp
// answers like a small bell. A picked seed climbs a pitch ladder, a step or two brighter for
// every light already carried.
export function createAudio() {
  let ctx = null;
  let master = null;
  let grains = null;

  function ensure() {
    if (!ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = 0.45;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone({ freq, end = freq, dur = 0.15, type = 'sine', volume = 0.14, delay = 0 }) {
    const c = ensure();
    if (!c) return;
    const start = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), start);
    if (end !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), start + Math.min(0.012, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  /** A band of white noise, swept down through a filter: the grit of a block breaking. */
  function crunch({ dur = 0.1, volume = 0.08, freq = 900, end = 300, q = 0.8, delay = 0 }) {
    const c = ensure();
    if (!c) return;
    if (!grains) {
      const length = Math.floor(c.sampleRate * 0.4);
      grains = c.createBuffer(1, length, c.sampleRate);
      const channel = grains.getChannelData(0);
      for (let i = 0; i < length; i += 1) channel[i] = Math.random() * 2 - 1;
    }
    const start = c.currentTime + delay;
    const source = c.createBufferSource();
    source.buffer = grains;
    source.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(120, freq), start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, end), start + dur);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
    source.stop(start + dur + 0.03);
  }

  function chord(notes, volume, delayStep) {
    notes.forEach((freq, index) => tone({ freq, dur: 0.3, volume, delay: index * delayStep, type: 'sine' }));
  }

  return {
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume();
    },
    click() {
      tone({ freq: 520, end: 340, dur: 0.07, type: 'triangle', volume: 0.07 });
    },
    /** One voice per material, so four blocks never sound alike. */
    mine(block) {
      if (block === 'wood') {
        tone({ freq: 210, end: 118, dur: 0.1, type: 'triangle', volume: 0.11 });
        tone({ freq: 96, end: 62, dur: 0.17, type: 'sine', volume: 0.09, delay: 0.004 });
        crunch({ dur: 0.06, volume: 0.04, freq: 1700, end: 900, q: 1.5 });
      } else if (block === 'crystal') {
        tone({ freq: 1180, end: 900, dur: 0.18, type: 'sine', volume: 0.07 });
        tone({ freq: 1770, end: 1330, dur: 0.22, type: 'sine', volume: 0.05, delay: 0.012 });
        tone({ freq: 2640, end: 2150, dur: 0.24, type: 'sine', volume: 0.028, delay: 0.03 });
        crunch({ dur: 0.05, volume: 0.028, freq: 3400, end: 2400, q: 2 });
      } else if (block === 'lamp') {
        tone({ freq: 660, dur: 0.34, type: 'sine', volume: 0.09 });
        tone({ freq: 990, dur: 0.3, type: 'sine', volume: 0.045, delay: 0.02 });
        tone({ freq: 1320, dur: 0.26, type: 'sine', volume: 0.028, delay: 0.04 });
        tone({ freq: 330, end: 260, dur: 0.2, type: 'sine', volume: 0.05 });
      } else if (block === 'clay') {
        tone({ freq: 132, end: 76, dur: 0.14, type: 'triangle', volume: 0.1 });
        crunch({ dur: 0.14, volume: 0.075, freq: 520, end: 180, q: 0.6 });
      } else if (block === 'bluerock') {
        tone({ freq: 540, end: 350, dur: 0.16, type: 'triangle', volume: 0.075 });
        tone({ freq: 810, end: 540, dur: 0.12, type: 'sine', volume: 0.042, delay: 0.008 });
        crunch({ dur: 0.08, volume: 0.05, freq: 2500, end: 1200, q: 1.2 });
      } else {
        tone({ freq: 155, end: 62, dur: 0.12, type: 'square', volume: 0.07 });
        crunch({ dur: 0.11, volume: 0.085, freq: 1100, end: 360, q: 0.7 });
      }
    },
    place() {
      tone({ freq: 250, end: 360, dur: 0.06, type: 'triangle', volume: 0.08 });
    },
    /** Each seed is plucked a step or two higher than the last, and higher than any block. */
    pickup(index) {
      const step = Math.min(Math.max(index, 1), 12);
      const base = 640 * Math.pow(2, (step * 1.5) / 12);
      tone({ freq: base, dur: 0.16, volume: 0.085, type: 'sine' });
      tone({ freq: base * 1.5, dur: 0.2, volume: 0.06, type: 'sine', delay: 0.06 });
      tone({ freq: base * 2, dur: 0.24, volume: 0.042, type: 'sine', delay: 0.12 });
      crunch({ dur: 0.05, volume: 0.024, freq: 4200, end: 3200, q: 2.4, delay: 0.02 });
    },
    fall() {
      tone({ freq: 340, end: 45, dur: 0.7, type: 'sawtooth', volume: 0.1 });
      tone({ freq: 170, end: 30, dur: 0.9, type: 'sine', volume: 0.1, delay: 0.05 });
    },
    win() {
      chord([523, 659, 784, 1046], 0.07, 0.11);
    },
    lose() {
      tone({ freq: 220, end: 70, dur: 1.1, type: 'triangle', volume: 0.12 });
      tone({ freq: 130, end: 40, dur: 1.4, type: 'sine', volume: 0.1, delay: 0.15 });
    },
  };
}
