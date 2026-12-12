// Synthesized sound: no audio files, everything is oscillators + noise through one master gain.
// A slow bell-and-pad ambience loops under combat; effects are short pitched blips per fx kind.
let ctx = null, master = null, musicGain = null, musicTimer = null;
export const settings = { sound: true, music: true, volume: 0.7, shake: true };

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = settings.volume;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.16;
    musicGain.connect(master);
    return true;
  } catch { return false; }
}
export function setVolume(v) { settings.volume = v; if (master) master.gain.value = v; }

function tone(freq, dur, type = 'sine', gain = 0.2, slideTo = null, when = 0) {
  if (!settings.sound || !ensure()) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(master);
  osc.start(t); osc.stop(t + dur + 0.02);
}
function noise(dur, gain = 0.15, freq = 1200) {
  if (!settings.sound || !ensure()) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(t);
}

export function sfx(kind) {
  switch (kind) {
    case 'play': tone(520, 0.08, 'triangle', 0.12, 760); break;
    case 'hit': noise(0.12, 0.22, 900); tone(160, 0.14, 'square', 0.1, 70); break;
    case 'hurt': tone(220, 0.2, 'sawtooth', 0.14, 90); break;
    case 'block': tone(340, 0.12, 'triangle', 0.14, 430); break;
    case 'blockHit': noise(0.08, 0.14, 2400); break;
    case 'heal': tone(523, 0.25, 'sine', 0.14); tone(784, 0.3, 'sine', 0.12, null, 0.1); break;
    case 'gold': tone(1320, 0.09, 'square', 0.07); tone(1760, 0.14, 'square', 0.07, null, 0.07); break;
    case 'energy': tone(880, 0.12, 'triangle', 0.12, 1320); break;
    case 'buff': tone(392, 0.16, 'triangle', 0.13); tone(587, 0.2, 'triangle', 0.13, null, 0.09); break;
    case 'debuff': tone(330, 0.2, 'triangle', 0.12, 196); break;
    case 'brine': noise(0.18, 0.1, 600); break;
    case 'thorns': noise(0.1, 0.16, 3200); break;
    case 'die': tone(392, 0.4, 'sawtooth', 0.1, 65); noise(0.3, 0.12, 500); break;
    case 'click': tone(700, 0.05, 'triangle', 0.08); break;
    case 'turn': tone(440, 0.1, 'sine', 0.1); tone(440, 0.1, 'sine', 0.1, null, 0.14); break;
    case 'victory': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.15, null, i * 0.13)); break;
    case 'defeat': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'sine', 0.16, null, i * 0.2)); break;
    case 'bell': bell(196, 0.5); break;
  }
}
function bell(freq, gain = 0.2, dest = null) {
  if (!ensure()) return;
  const t = ctx.currentTime;
  for (const [mult, g] of [[1, 1], [2.02, 0.5], [2.74, 0.32], [3.76, 0.18], [5.4, 0.08]]) {
    const osc = ctx.createOscillator(), gn = ctx.createGain();
    osc.type = 'sine'; osc.frequency.value = freq * mult;
    gn.gain.setValueAtTime(gain * g, t);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    osc.connect(gn); gn.connect(dest || master);
    osc.start(t); osc.stop(t + 3);
  }
}

// Ambient loop: a low bell toll every few seconds over a slow minor pad, act-tinted root note.
export function startMusic(act = 0) {
  if (!settings.music || !ensure() || musicTimer) return;
  const roots = [98, 87.3, 110];
  const root = roots[act % roots.length];
  const toll = () => {
    if (!settings.music) return;
    bell(root * 2, 0.1, musicGain);
    for (const mult of [1, 1.5, 2.4]) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.value = root * mult;
      const t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 1.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 5.2);
      osc.connect(g); g.connect(musicGain);
      osc.start(t); osc.stop(t + 5.4);
    }
  };
  toll();
  musicTimer = setInterval(toll, 5200);
}
export function stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }
