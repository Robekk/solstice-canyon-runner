// audio.js — synthesized sound only: a radial-engine hum tied to the
// throttle, wind that rises with speed, ring chimes, a parachute
// flutter, and the thud of a landing judged kindly or not.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 52;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const noiseLen = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function tone(freq, seconds, type = 'sine', gain = 0.16, slideTo = null) {
    if (!ensure() || muted) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.connect(g).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
      return muted;
    },
    update(s) {
      if (!ctx || muted) return;
      const flying = s.mode === 'flying' || s.onGround;
      engineOsc.frequency.value = 48 + s.throttle * 74 + (s.stalled ? -8 : 0);
      engineGain.gain.value = flying ? 0.02 + s.throttle * 0.055 : 0;
      windGain.gain.value = s.mode === 'flying' ? Math.min(0.09, s.speed * 0.0016) : 0;
    },
    ring() {
      tone(880, 0.18, 'sine', 0.14);
      setTimeout(() => tone(1318, 0.24, 'sine', 0.12), 70);
    },
    drop() {
      tone(520, 0.3, 'triangle', 0.1, 240);
    },
    touchdown(firm) {
      tone(firm ? 82 : 110, 0.28, 'sine', 0.22, 46);
    },
    crash() {
      tone(140, 0.5, 'sawtooth', 0.2, 38);
    },
    score() {
      tone(660, 0.16, 'sine', 0.12);
      setTimeout(() => tone(880, 0.2, 'sine', 0.12), 110);
      setTimeout(() => tone(1108, 0.3, 'sine', 0.12), 220);
    },
  };
}
