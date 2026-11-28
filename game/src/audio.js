// Every sound in Lumenfall is an oscillator with a short envelope: nothing is loaded, nothing is
// fetched. Mining rings differently for stone, wood, crystal and lamp; a seed is a bright pluck;
// falling is a long slide down into the dark.
export function createAudio() {
  let ctx = null;
  let master = null;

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
    mine(block) {
      if (block === 'wood') tone({ freq: 190, end: 90, dur: 0.12, type: 'triangle', volume: 0.1 });
      else if (block === 'crystal') tone({ freq: 760, end: 420, dur: 0.16, type: 'sine', volume: 0.08 });
      else if (block === 'lamp') tone({ freq: 420, end: 240, dur: 0.14, type: 'sine', volume: 0.08 });
      else tone({ freq: 150, end: 58, dur: 0.11, type: 'square', volume: 0.07 });
    },
    place() {
      tone({ freq: 250, end: 360, dur: 0.06, type: 'triangle', volume: 0.08 });
    },
    pickup(index) {
      const base = 620 + Math.min(index, 12) * 22;
      tone({ freq: base, dur: 0.16, volume: 0.08, type: 'sine' });
      tone({ freq: base * 1.5, dur: 0.2, volume: 0.06, type: 'sine', delay: 0.06 });
      tone({ freq: base * 2, dur: 0.24, volume: 0.045, type: 'sine', delay: 0.12 });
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
