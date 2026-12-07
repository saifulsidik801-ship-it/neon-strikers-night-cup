// Audio: every sound is synthesized with WebAudio, so the game ships no
// audio files and loads nothing over the network.
export function createAudio() {
  let ctx = null;
  let muted = false;
  function ac() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    try {
      const c = ac();
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(gain || 0.12, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.connect(g).connect(c.destination);
      o.start();
      o.stop(c.currentTime + dur);
    } catch (e) { /* audio is a garnish, never a blocker */ }
  }
  function noise(dur, gain, filterFreq) {
    if (muted) return;
    try {
      const c = ac();
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = filterFreq || 900;
      const g = c.createGain();
      g.gain.value = gain || 0.2;
      src.connect(f).connect(g).connect(c.destination);
      src.start();
    } catch (e) { /* see above */ }
  }
  return {
    unlock() { ac(); },
    setMuted(m) { muted = m; },
    kick() { noise(0.09, 0.3, 300); tone(160, 0.09, 'triangle', 0.18, 70); },
    pass() { noise(0.06, 0.16, 700); },
    whistle(long) {
      tone(2350, 0.16, 'square', 0.05);
      setTimeout(() => tone(2350, long ? 0.5 : 0.16, 'square', 0.05), 190);
      if (long) setTimeout(() => tone(2350, 0.5, 'square', 0.05), 420);
    },
    cheer() {
      noise(1.6, 0.32, 1100);
      setTimeout(() => noise(1.2, 0.2, 1400), 150);
    },
    click() { tone(660, 0.05, 'sine', 0.08); },
  };
}
