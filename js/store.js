// Loads and saves the whole app state in localStorage.

const MAIN = 'blocklog.state';
const SPARE = 'blocklog.state.previous';
const BROKEN = 'blocklog.state.unreadable';
export const VERSION = 1;

export const emptyState = () => ({
  v: VERSION,
  activeBlock: null,
  blocks: {},
  maxes: {},
  maxHistory: [],
  settings: { smallPlate: 2.5, sound: true, steps: {} },
  logs: {},
  dismissed: {},
  lastBackupAt: null,
});

// Local calendar date, so an evening workout is never dated tomorrow.
export function localDate(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Add a step here for each future version of the state.
export function migrate(state) {
  if (state.v !== VERSION) throw new Error(`Unknown data version ${state.v}`);
  return state;
}

export const store = { state: emptyState(), saveFailed: false, onSaveChange: () => {} };
let lastGood = null;
let timer = 0;

function read(key) {
  const text = localStorage.getItem(key);
  if (text === null) return { missing: true };
  try {
    const state = migrate(JSON.parse(text));
    // Only the basics: a strict check here could lock someone out of their own log.
    if (!state.blocks || !state.logs || !state.maxes || !state.settings) throw new Error('Unreadable state');
    if (state.activeBlock !== null && !state.blocks[state.activeBlock]) throw new Error('Unreadable state');
    return { state, text };
  } catch {
    return { broken: text };
  }
}

// Returns null when all is well, 'recovered' when the spare copy was used, or 'lost'.
export function load() {
  let main;
  try {
    main = read(MAIN);
    if (main.state) {
      store.state = main.state;
      lastGood = main.text;
      return null;
    }
    const spare = read(SPARE);
    if (main.missing && spare.missing) return null;
    if (main.broken) try { localStorage.setItem(BROKEN, main.broken); } catch { /* keep going */ }
    if (spare.state) {
      store.state = spare.state;
      lastGood = spare.text;
      save();
      return 'recovered';
    }
    return 'lost';
  } catch {
    setFailed(true);
    return null;
  }
}

function setFailed(failed) {
  if (store.saveFailed === failed) return;
  store.saveFailed = failed;
  store.onSaveChange(failed);
}

export function save() {
  clearTimeout(timer);
  timer = 0;
  const text = JSON.stringify(store.state);
  try {
    if (lastGood !== null && lastGood !== text) localStorage.setItem(SPARE, lastGood);
    localStorage.setItem(MAIN, text);
    lastGood = text;
    setFailed(false);
  } catch {
    setFailed(true);
  }
  return !store.saveFailed;
}

export function saveSoon() {
  clearTimeout(timer);
  timer = setTimeout(save, 300);
}

const flush = () => { if (timer) save(); };
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  addEventListener('pagehide', flush);
}

export function replaceState(state) {
  store.state = migrate(state);
  return save();
}

// Sets a max and records the change.
export function setMax(blockId, lift, to, reason) {
  const s = store.state;
  const from = s.maxes[blockId]?.[lift] ?? null;
  if (from === to) return;
  (s.maxes[blockId] ||= {})[lift] = to;
  const now = new Date();
  s.maxHistory.push({ date: localDate(now), at: now.toISOString(), block: blockId, lift, from, to, reason });
}

// Adds a block and makes it current. Maxes the file leaves out carry forward.
export function addBlock(block) {
  const s = store.state;
  const old = s.maxes[s.activeBlock] || {};
  const carried = {};
  for (const lift of Object.keys(block.lifts)) if (old[lift]) carried[lift] = old[lift];
  s.blocks[block.id] = block;
  s.logs[block.id] = {};
  s.maxes[block.id] = carried;
  s.activeBlock = block.id;
  for (const [lift, to] of Object.entries(block.maxes || {})) setMax(block.id, lift, to, `Set by ${block.name}`);
}
