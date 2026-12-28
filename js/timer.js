// Rest timer, chime and screen wake lock. Stores an end time, never a countdown,
// because iOS pauses JavaScript while the phone is locked.
const KEY = 'blocklog.timer';
const FORGET_AFTER = 15 * 60; // seconds past zero before the bar clears itself

let rest = null; // { end, label, rang }
let audio = null;
let lock = null;
let onChange = () => {};
let soundOn = () => true;

export function initTimer({ change, sound }) {
  onChange = change;
  soundOn = sound;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Number.isFinite(saved.end) && typeof saved.label === 'string') rest = saved;
  } catch { /* no saved timer */ }
  if (rest && secondsLeft() <= 0) rest.rang = true;
  setInterval(beat, 250);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    // Zero passed while the phone was locked: show it, but do not ring late.
    if (rest && secondsLeft() < -2) rest.rang = true;
    holdScreen();
    beat();
  });
  holdScreen();
  beat();
}

export const secondsLeft = () => (rest ? Math.ceil((rest.end - Date.now()) / 1000) : null);
export const currentRest = () => rest;

// Call from a tap, so iOS allows the sound and the wake lock.
export function startRest(seconds, label) {
  unlockAudio();
  rest = { end: Date.now() + seconds * 1000, label, rang: false };
  changed();
}

export function adjustRest(seconds) {
  if (!rest) return;
  unlockAudio();
  const base = seconds > 0 ? Math.max(rest.end, Date.now()) : rest.end;
  rest.end = base + seconds * 1000;
  rest.rang = rest.end <= Date.now();
  changed();
}

export function stopRest() {
  rest = null;
  changed();
}

function changed() {
  try {
    if (rest) localStorage.setItem(KEY, JSON.stringify(rest));
    else localStorage.removeItem(KEY);
  } catch { /* the timer still runs in memory */ }
  holdScreen();
  onChange();
}

function beat() {
  if (!rest) return;
  const left = secondsLeft();
  if (left < -FORGET_AFTER) return stopRest();
  if (left <= 0 && !rest.rang) {
    rest.rang = true;
    if (soundOn()) chime();
    changed();
  } else {
    onChange();
  }
}

async function holdScreen() {
  const want = !!rest && secondsLeft() > 0 && document.visibilityState === 'visible';
  if (!('wakeLock' in navigator)) return;
  try {
    if (want && !lock) {
      lock = 'pending';
      const got = await navigator.wakeLock.request('screen');
      lock = got;
      got.addEventListener('release', () => { if (lock === got) lock = null; });
      if (!rest || secondsLeft() <= 0) holdScreen();
    } else if (!want && lock && lock !== 'pending') {
      const old = lock;
      lock = null;
      await old.release();
    }
  } catch {
    lock = null;
  }
}

function unlockAudio() {
  try {
    if (!audio) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // do not stop other music
      audio = new Ctx();
    }
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch { /* the visual cue stands alone */ }
}

function chime() {
  if (!audio || audio.state !== 'running') return;
  const t = audio.currentTime;
  for (const [freq, at] of [[659.3, 0], [880, 0.18]]) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t + at);
    gain.gain.exponentialRampToValueAtTime(0.22, t + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.7);
    osc.connect(gain).connect(audio.destination);
    osc.start(t + at);
    osc.stop(t + at + 0.75);
  }
}
