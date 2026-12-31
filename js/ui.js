// Rendering and events. All text from files or typing goes through esc().
import * as E from './engine.js';
import { parseText, validateBackup, validateBlock } from './schema.js';
import { addBlock, load, localDate, replaceState, save, saveSoon, setMax, store } from './store.js';
import * as F from './files.js';
import * as Timer from './timer.js';
import { BADGES, countBadges, newlyWon } from './badges.js';
import { badgeArt, badgeShadow } from './badge-art.js';

const $ = sel => document.querySelector(sel);
const app = $('#app');
const sheet = $('#sheet');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const ui = { tab: 'train', week: 1, day: 1, open: null, pick: null, chart: null, setup: {}, update: false, version: '' };
let pendingFile = null; // the file behind the open share sheet
let pendingImport = null;
let defaultBlock = null;

const S = () => store.state;
const block = () => S().blocks[S().activeBlock];
const logs = () => S().logs[block().id];
const session = () => logs()[E.sessionKey(ui.week, ui.day)];
const history = () => E.buildHistory(S());
const workoutActive = () => !!block() && Object.values(logs()).some(s => s.status === 'active');

const RIR = [0, 1, 2, 3, 4];
const LOAD_LABEL = {
  bar: ['Weight (lb)', 'Weight (lb), total including bar'],
  plates: ['Plates (lb)', 'Plates (lb)'],
  db: ['Each hand (lb)', 'Each hand (lb)'],
  stack: ['Stack (lb)', 'Stack (lb)'],
  assist: ['Assistance (lb)', 'Assistance (lb), a lower number is harder'],
  bodyweight: ['Added (lb)', 'Added (lb), blank means bodyweight'],
};
const FREE_TEXT = { load: 'bar', rest: 90, step: 5, perSide: false, cue: '', swaps: [] };
const TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5 10-11"/></svg>';

const blankSet = () => ({ w: null, r: null, rir: null, ok: false });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const niceDate = iso => new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// ---------- view model for one exercise card ----------

function daySlots() {
  const slots = E.findDay(block(), ui.day).slots;
  return [...slots.filter(s => !s.optional), ...slots.filter(s => s.optional)];
}

// Only sessions finished before the one on screen may shape its suggestions.
function pastHistory() {
  const now = session();
  const key = E.sessionKey(ui.week, ui.day);
  return history().filter(h => !(h.block === block().id && h.key === key)
    && !(now?.status === 'done' && h.at >= now.finishedAt));
}

function cardModel(id) {
  const now = session();
  const added = now?.added.find(a => a.id === id);
  return added ? addedModel(added) : slotModel(daySlots().find(s => s.id === id), now);
}

function slotModel(slot, now) {
  if (!slot) return null;
  const b = block();
  const log = now?.slots[slot.id] || { swap: null, sets: {}, extra: [] };
  const groups = E.groupsFor(slot, ui.week);
  const exKey = E.performedEx(slot, log);
  const ex = b.exercises[exKey];
  const main = !!slot.lift && !E.isSwapped(slot, log);
  const recheck = E.isRecheck(b, ui.week);
  const step = E.stepFor(exKey, ex, S().settings);
  const past = pastHistory();
  const doneAt = now?.status === 'done' ? now.finishedAt : null;
  const max = main ? E.maxAt(S(), b.id, slot.lift, doneAt) : null;
  const hardSets = main ? E.hardSetCount(groups, log) : 0;
  const topGroup = groups[groups.length - 1];
  const acc = main ? null : E.suggestAccessory({
    history: past, exKey, ex, slotId: slot.id, step, recheck,
    startHint: exKey === slot.ex ? slot.startHint : undefined, rir: topGroup.rir,
  });

  const sets = E.prescribedSets(groups).map(({ key, group }) => ({ key, group, val: log.sets[key] || blankSet() }));
  log.extra.forEach((val, i) => sets.push({ key: `x${i}`, group: topGroup, val, extra: true }));
  let carried = null;
  sets.forEach((s, i) => {
    s.n = i + 1;
    if (main) {
      const sug = E.suggestMain({ max, group: s.group, step, hardSets, recheck });
      s.sug = sug.load;
      s.cut = sug.cut;
      if (s.extra && recheck) s.sug = (sets[i - 1].val.w ?? sug.load) + step; // the one extra top set
    } else {
      // With no history, later sets follow the weight just used.
      s.sug = acc.load ?? carried;
    }
    if (s.val.w != null) carried = s.val.w;
  });
  const required = sets.filter(s => !s.extra);
  return {
    id: slot.id, kind: 'slot', slot, log, exKey, ex, groups, main, recheck, step, max, acc, sets, past,
    name: ex.name, optional: !!slot.optional,
    done: required.filter(s => s.val.ok).length, total: required.length,
  };
}

function addedModel(a) {
  const ex = a.ex ? block().exercises[a.ex] : { ...FREE_TEXT, name: a.name };
  const exKey = E.addedKey(a);
  const past = pastHistory();
  const acc = E.suggestAccessory({ history: past, exKey, ex, slotId: null, step: E.stepFor(exKey, ex, S().settings), recheck: E.isRecheck(block(), ui.week), rir: 2 });
  let carried = null;
  const sets = a.sets.map((val, i) => {
    const s = { key: `a${i}`, group: null, val, n: i + 1, extra: true, sug: acc.load ?? carried };
    if (val.w != null) carried = val.w;
    return s;
  });
  return {
    id: a.id, kind: 'added', added: a, exKey, ex, main: false, step: E.stepFor(exKey, ex, S().settings), acc, sets, past,
    name: a.name, optional: true, done: sets.filter(s => s.val.ok).length, total: sets.length,
  };
}

const cardIds = () => {
  const slots = daySlots();
  return [
    ...slots.filter(s => !s.optional).map(s => s.id),
    ...(session()?.added || []).map(a => a.id),
    ...slots.filter(s => s.optional).map(s => s.id),
  ];
};
const firstUnfinished = () => daySlots().find(s => { const m = slotModel(s, session()); return !m.optional && m.done < m.total; })?.id ?? null;

// ---------- writing to the log ----------

function ensureSession() {
  const L = logs();
  const key = E.sessionKey(ui.week, ui.day);
  const now = new Date();
  if (!L[key]) L[key] = { status: 'active', date: localDate(now), startedAt: now.toISOString(), hour: now.getHours(), finishedAt: null, note: '', slots: {}, added: [] };
  else if (L[key].status === 'skipped') Object.assign(L[key], { status: 'active', date: localDate(now), startedAt: now.toISOString(), hour: now.getHours(), finishedAt: null });
  else return L[key];
  skipOptionalBefore(ui.week);
  return L[key];
}

function skipDay(week, day) {
  const L = logs();
  const key = E.sessionKey(week, day);
  const now = new Date();
  L[key] = { ...(L[key] || { note: '', slots: {}, added: [] }), status: 'skipped', date: localDate(now), startedAt: null, finishedAt: null };
}

// Starting a week closes the optional days of the week before it.
function skipOptionalBefore(week) {
  if (week < 2) return;
  for (const d of block().days) {
    if (d.optional && !logs()[E.sessionKey(week - 1, d.day)]) skipDay(week - 1, d.day);
  }
}

// Returns the stored set object for a card and set key, creating it when needed.
function setRef(id, key) {
  const now = ensureSession();
  if (key[0] === 'a') return now.added.find(a => a.id === id).sets[+key.slice(1)];
  const log = slotLog(now, id);
  if (key[0] === 'x') return log.extra[+key.slice(1)];
  return (log.sets[key] ||= blankSet());
}
const slotLog = (now, id) => (now.slots[id] ||= { swap: null, sets: {}, extra: [] });

function saveRecheck() {
  const now = session();
  if (!now || !E.isRecheck(block(), ui.week)) return;
  const out = {};
  for (const slot of daySlots()) {
    const log = now.slots[slot.id];
    if (!slot.lift || !log || E.isSwapped(slot, log)) continue;
    const r = E.recheckResult(E.groupsFor(slot, ui.week), log, E.maxAt(S(), block().id, slot.lift, now.finishedAt));
    if (r) out[slot.lift] = { old: r.old, new: r.new, set: r.set };
  }
  now.recheck = out;
}
const commit = () => { saveRecheck(); save(); };

// ---------- Train ----------

function goNext() {
  const next = E.nextUp(block(), logs());
  if (next.type === 'complete' || next.type === 'choice') {
    ui.week = next.week || block().weeks;
    ui.day = block().days.filter(d => !d.optional).at(-1).day;
  } else {
    ui.week = next.week;
    ui.day = next.day;
  }
  openDay();
}
function openDay() {
  ui.pick = null;
  ui.open = session()?.status === 'done' ? null : firstUnfinished();
}

function trainView() {
  const b = block();
  const day = E.findDay(b, ui.day);
  const now = session();
  const status = now?.status;
  const weeks = Array.from({ length: b.weeks }, (_, i) => i + 1);
  return `<div class="stack">
    <div class="weeks" role="group" aria-label="Week">${weeks.map(w => `<button data-act="week" data-v="${w}" aria-pressed="${w === ui.week}" aria-label="Week ${w}">W${w}</button>`).join('')}</div>
    <div class="days" role="group" aria-label="Day">${b.days.map(dayTab).join('')}</div>
    ${nextPanel()}
    <header>
      <p class="quiet">Week ${ui.week}, Day ${ui.day}${day.optional ? ', optional' : ''}${status === 'done' ? `, finished ${esc(niceDate(now.date))}` : ''}</p>
      <h1>${esc(day.name)}</h1>
      <p style="margin-top:6px">${esc(b.weekNotes[ui.week - 1])}</p>
      ${status === 'skipped' ? '<p class="warn">Skipped. Log a set to bring it back.</p>' : ''}
    </header>
    ${cardIds().map(cardHtml).join('')}
    <button class="wide" data-act="add-ex">Add exercise</button>
    <label><span>Workout note</span><textarea data-f="note" maxlength="2000" placeholder="How did it go?">${esc(now?.note)}</textarea></label>
    ${status === 'done' ? '<p class="quiet">This workout is finished. You can still correct it.</p>'
      : `<button class="primary wide" data-act="finish">Finish workout</button>${status === 'skipped' || hasTicks(now) ? '' : '<button class="link wide" data-act="skip-day">Skip this day</button>'}`}
  </div>`;
}

const hasTicks = now => !!now && (Object.values(now.slots).some(l => [...Object.values(l.sets), ...l.extra].some(s => s.ok)) || now.added.some(a => a.sets.some(s => s.ok)));

function dayTab(d) {
  const status = logs()[E.sessionKey(ui.week, d.day)]?.status;
  const done = status === 'done';
  const sub = status === 'skipped' ? 'skipped' : d.optional ? 'optional' : status === 'active' ? 'started' : '';
  const label = `Day ${d.day}, ${d.name}${sub ? `, ${sub}` : ''}${done ? ', finished' : ''}`;
  return `<button data-act="day" data-v="${d.day}" aria-pressed="${d.day === ui.day}" aria-label="${esc(label)}"${done ? ' class="leopard"' : ''}><span>D${d.day}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
}

function nextPanel() {
  const next = E.nextUp(block(), logs());
  if (next.type === 'complete') {
    return `<section class="panel stack"><h2>${esc(block().name)} is finished</h2><p>Share the log to get your next block.</p>
      <button class="primary" data-act="share-log">Share block log</button><button data-act="tab" data-v="files">Load a new block</button></section>`;
  }
  if (next.type !== 'choice' || ui.week !== next.week || E.findDay(block(), ui.day).optional) return '';
  return `<section class="panel stack"><h2>Week ${next.week} core days are done</h2><div class="row">
    ${next.optional.map(d => `<button class="grow" data-act="day" data-v="${d}">Optional Day ${d}</button>`).join('')}
    ${next.last ? '<button class="primary grow" data-act="share-log">Share block log</button>' : `<button class="primary grow" data-act="start-week" data-v="${next.week + 1}">Start Week ${next.week + 1}</button>`}
    </div>${backedUpSince(next.week) ? '' : '<button class="link" data-act="backup">Back up everything first</button>'}</section>`;
}

const coreDone = week => block().days.filter(d => !d.optional).every(d => ['done', 'skipped'].includes(logs()[E.sessionKey(week, d.day)]?.status));
function backedUpSince(week) {
  const ends = block().days.map(d => logs()[E.sessionKey(week, d.day)]?.finishedAt).filter(Boolean).sort();
  return !ends.length || (S().lastBackupAt || '') > ends.at(-1);
}

function prescription(m) {
  const side = m.ex.perSide ? ' each side' : '';
  if (!m.groups) return 'Added today';
  const one = g => `${g.sets} x ${F.repText(g)}`;
  const main = m.groups.filter(g => g.role !== 'step');
  const steps = m.groups.filter(g => g.role === 'step');
  return `${steps.length ? `Build-up ${steps.map(one).join(', ')}, then ` : ''}${main.map(g => `${one(g)}${side}, leave ${g.rir} in reserve`).join('; ')}`;
}

function loadHtml(load, m, sub = '') {
  const type = m.ex.load;
  if (load == null) return `<span class="sub">${m.kind === 'slot' && m.slot.startHint != null && m.exKey === m.slot.ex ? `Start near ${m.slot.startHint} lb` : 'Find your load'}</span>`;
  if (type === 'bodyweight') return load ? `<span class="big">+${load} <small>lb</small></span><span class="sub">added</span>` : '<span class="big" style="font-size:21px">Bodyweight</span>';
  const note = sub || { assist: 'assistance', db: 'each hand', plates: 'plates' }[type] || '';
  return `<span class="big">${load} <small>lb</small></span>${note ? `<span class="sub">${note}</span>` : ''}`;
}

function cardLoad(m) {
  const last = m.sets[m.sets.length - 1];
  if (!last) return loadHtml(m.acc.load, m);
  if (!m.main) return loadHtml(last.sug, m);
  const top = m.sets.find(s => s.group.role === 'top');
  if (top) return loadHtml(top.sug, m, 'top set');
  const next = m.sets.find(s => !s.val.ok);
  // When every set is ticked, show what was planned.
  return next ? loadHtml(next.sug, m, next.cut ? 'eased 5%' : '') : loadHtml(E.target(m.max, last.group.pct, m.step), m);
}

function cardHtml(id) {
  const m = cardModel(id);
  const open = ui.open === id;
  const finished = m.total > 0 && m.done >= m.total;
  const results = m.sets.filter(s => s.val.ok).map(s => F.setText(s.val, m.ex.load)).join(', ');
  return `<article class="card${open ? ' open' : ''}${finished ? ' finished' : ''}" id="card-${esc(id)}">
    <button class="head" data-act="card" data-card="${esc(id)}" aria-expanded="${open}">
      <h3>${esc(m.name)}${m.optional && m.kind === 'slot' && !/optional/i.test(m.name) ? ' <span class="tag">optional</span>' : ''}</h3>
      <span class="rx">${esc(prescription(m))}</span>
      <span class="count">${m.done} of ${plural(m.total, 'set')} done${!open && results ? `: ${esc(results)}` : ''}</span>
      <span class="load">${cardLoad(m)}</span>
    </button>${open ? cardBody(m) : ''}</article>`;
}

function reasonText(m) {
  if (!m.main) return m.acc.reason;
  const pct = m.groups[m.groups.length - 1].pct;
  return `${Math.round(pct * 1000) / 10}% of your ${m.max} lb max.`;
}

function lastTime(m) {
  // Show the session the suggestion came from, so a light week is passed over.
  const all = m.past.filter(h => h.exKey === m.exKey);
  const mine = all.some(h => !h.recheck) ? all.filter(h => !h.recheck) : all;
  const same = m.kind === 'slot' ? mine.filter(h => h.slotId === m.slot.id) : [];
  const last = (same.length ? same : mine).at(-1);
  if (!last) return 'Last time: nothing logged yet.';
  const where = `${last.block === block().id ? '' : `${S().blocks[last.block].name} `}W${last.week} D${last.day}`;
  return `Last time (${where}): ${last.sets.map(s => F.setText(s, m.ex.load) + (s.rir == null ? '' : ` @${F.rirText(s.rir)}`)).join(', ')}`;
}

function cardBody(m) {
  const ticked = m.sets.some(s => s.val.ok);
  const swaps = m.kind === 'slot' ? [m.slot.ex, ...block().exercises[m.slot.ex].swaps] : [];
  const jumps = [...new Set([1.25, 2.5, 5, 10, 15, 20, m.step])].sort((a, b) => a - b);
  const [short, long] = LOAD_LABEL[m.ex.load];
  const last = m.sets.at(-1);
  const fixedLeft = m.main && m.done < m.total;
  const topOnly = m.main && m.recheck;
  const at = `data-card="${esc(m.id)}"`;
  return `<div class="body stack">
    ${m.ex.cue ? `<p class="cue">${esc(m.ex.cue)}</p>` : ''}
    <div class="facts"><p>${esc(reasonText(m))}</p><p class="quiet">${esc(lastTime(m))}</p><p class="quiet">${esc(long)}. RIR = Reps in Reserve.</p></div>
    ${maxPanel(m)}
    ${m.acc?.kind === 'graduate' ? graduatePanel(m, ticked) : ''}
    <div class="sets">
      <div class="cols" aria-hidden="true"><span>Set</span><span>${esc(short)}</span><span>Reps${m.ex.perSide ? ' each side' : ''}</span><span>RIR</span><span>Done</span></div>
      ${m.sets.map((s, i) => setHtml(m, s, m.sets[i - 1])).join('')}
    </div>
    ${recheckPanel(m)}
    ${fixedLeft ? `<button ${at} data-act="tick-all">Tick remaining as prescribed</button>` : ''}
    <div class="row">
      ${topOnly ? '' : `<button class="grow" ${at} data-act="add-set">Add set</button>`}
      ${last?.extra ? `<button class="grow" ${at} data-act="remove-set">Remove ${m.kind === 'added' ? 'last' : 'added'} set</button>` : ''}
      ${m.kind === 'added' ? `<button class="grow" ${at} data-act="remove-ex">Remove exercise</button>` : ''}
    </div>
    <div class="two">
      ${swaps.length > 1 ? `<label><span>Swap${ticked ? ' (untick sets first)' : ''}</span><select data-f="swap" ${at}${ticked ? ' disabled' : ''}>${swaps.map(k => `<option value="${esc(k)}"${k === m.exKey ? ' selected' : ''}>${esc(block().exercises[k].name)}</option>`).join('')}</select></label>` : '<span></span>'}
      <label><span>Jump (lb)</span><select data-f="jump" ${at}>${jumps.map(j => `<option${j === m.step ? ' selected' : ''}>${j}</option>`).join('')}</select></label>
    </div>
    ${m.done >= m.total && nextCard(m.id) ? `<button class="primary" data-act="card" data-card="${esc(nextCard(m.id))}">Next: ${esc(cardModel(nextCard(m.id)).name)}</button>` : ''}
  </div>`;
}

// The next unfinished exercise after this one, or the first one left.
function nextCard(id) {
  const ids = cardIds();
  const i = ids.indexOf(id);
  return [...ids.slice(i + 1), ...ids.slice(0, i)].find(x => { const m = cardModel(x); return m.done < m.total; });
}

const placeholderW = (m, s) => (m.ex.load === 'bodyweight' ? (s.sug ? s.sug : 'BW') : s.sug ?? '');
const placeholderR = s => (s.group ? F.repText(s.group) : '');

function setHtml(m, s, prev) {
  const role = s.group?.role;
  const id = `${m.id}|${s.key}`;
  const at = `data-card="${esc(m.id)}" data-set="${s.key}"`;
  const v = s.val;
  const notes = [];
  if (v.ok && v.w == null && m.ex.load !== 'bodyweight') notes.push('<span class="warn">Add the weight.</span>');
  if (v.ok && v.r == null) notes.push('<span class="warn">Add your reps.</span>');
  if (s.group && E.belowTarget(v.rir, s.group.rir)) notes.push('<span class="warn">Harder than planned.</span>');
  if (!v.ok && s.cut) notes.push('-5%, because a set was harder than planned.');
  const group = role && role !== prev?.group?.role ? `<p class="grouplabel">${role === 'step' ? 'Build-up' : `Top set: leave ${s.group.rir} in reserve`}</p>` : '';
  const picking = ui.pick === id;
  return `${group}<div class="set${v.ok ? ' ok' : ''}${role === 'step' ? ' build' : ''}">
      <span class="n">${s.n}</span>
      <input data-f="w" ${at} inputmode="decimal" enterkeyhint="done" autocomplete="off" maxlength="7" aria-label="Set ${s.n} ${esc(LOAD_LABEL[m.ex.load][0])}" placeholder="${esc(placeholderW(m, s))}" value="${v.w ?? ''}">
      <input data-f="r" ${at} inputmode="numeric" enterkeyhint="done" autocomplete="off" maxlength="4" aria-label="Set ${s.n} reps${m.ex.perSide ? ' each side' : ''}" placeholder="${placeholderR(s)}" value="${v.r ?? ''}">
      <button class="rir${v.rir == null ? '' : ' on'}" data-act="pick" ${at} aria-expanded="${picking}" aria-label="Set ${s.n} Reps in Reserve${v.rir == null ? ', not set' : ` ${F.rirText(v.rir)}`}">${v.rir == null ? '–' : F.rirText(v.rir)}</button>
      <button class="tick" data-act="tick" ${at} aria-pressed="${v.ok}" aria-label="Set ${s.n} done">${TICK}</button>
    </div>
    ${picking ? `<div class="pick"><p>Set ${s.n}: Reps in Reserve, how many more could you have done?</p><div class="seg">${RIR.map(n => `<button data-act="rir" ${at} data-v="${n}" aria-pressed="${v.rir === n}">${F.rirText(n)}</button>`).join('')}</div></div>` : ''}
    ${notes.length ? `<p class="setnote">${notes.join(' ')}</p>` : ''}`;
}

function adviceFor(lift) {
  const b = block();
  const since = S().maxHistory.filter(h => h.block === b.id && h.lift === lift).map(h => h.at || h.date).sort().at(-1) || '';
  return E.maxAdvice(history(), lift, S().maxes[b.id][lift], { block: b.id, since });
}

function maxPanel(m) {
  if (!m.main || m.recheck || session()?.status === 'done') return '';
  return adviceHtml(m.slot.lift);
}
function adviceHtml(lift) {
  const a = adviceFor(lift);
  const max = S().maxes[block().id][lift];
  const name = esc(block().lifts[lift].name);
  if (!a || S().dismissed?.[`${block().id}/${lift}`] === a.id) return '';
  if (a.kind === 'below') return `<div class="advice"><p class="small">Your last two ${name.toLowerCase()} sessions estimate ${a.avg} lb, below your ${max} lb max. Nothing has been changed.</p></div>`;
  return `<div class="advice"><p>Your last two ${name.toLowerCase()} sessions estimate ${a.avg} lb. Your max is set to ${max} lb.</p>
    <div class="row"><button class="primary grow" data-act="raise" data-v="${esc(lift)}">Raise max to ${a.to}</button><button data-act="not-now" data-v="${esc(lift)}">Not now</button></div></div>`;
}

function graduatePanel(m, ticked) {
  const key = block().exercises[m.slot?.ex]?.swaps.find(k => block().exercises[k].name === 'Pull-up');
  if (!key || ticked) return '';
  return `<div class="advice"><p>You topped the range with no assistance.</p><button class="primary" data-act="swap-to" data-card="${esc(m.id)}" data-v="${esc(key)}">Swap to Pull-up</button></div>`;
}

function recheckPanel(m) {
  if (!m.main || !m.recheck) return '';
  const r = E.recheckResult(m.groups, m.log, m.max);
  if (!r) return '';
  return `<div class="stack">
    ${r.offerExtra ? `<div class="advice"><p>Plenty left. Rest 4 minutes, add 5 to 10 lb and do one more set.</p><button class="primary" data-act="extra-top" data-card="${esc(m.id)}">Add one more top set</button></div>` : ''}
    ${versusHtml(r)}</div>`;
}
const versusHtml = r => `<div class="versus"><div><span class="small quiet">Old max</span><span class="big">${r.old} <small>lb</small></span></div>
  <div><span class="small quiet">New estimate</span>${r.new == null ? '<p class="small">Needs a set of 1 to 6 reps with 0 to 3 in reserve.</p>' : `<span class="big">${r.new} <small>lb</small></span>`}</div></div>`;

// ---------- Trends ----------

function trendsView() {
  const h = history();
  const b = block();
  const seen = new Map();
  for (const e of h) {
    if (e.lift && !e.swapped) continue;
    const ex = S().blocks[e.block].exercises[e.exKey];
    if (ex) seen.set(e.exKey, ex);
  }
  const options = [...seen].sort((x, y) => x[1].name.localeCompare(y[1].name));
  if (!seen.has(ui.trendEx)) ui.trendEx = options[0]?.[0];
  const ex = seen.get(ui.trendEx);
  const at = p => `${p.block === b.id ? '' : `${S().blocks[p.block].name} `}W${p.week} D${p.day}`;
  return `<div class="stack"><header><h1>Trends</h1><p class="quiet">Estimated max uses sets of 1 to 6 reps with 0 to 3 Reps in Reserve logged.</p></header>
    ${Object.entries(b.lifts).map(([key, lift]) => chartHtml({
      id: key, title: lift.name, sub: 'Best estimated max per session (lb)', max: S().maxes[b.id][key],
      points: E.liftTrend(h, key).map(p => ({ y: p.est, at: at(p), date: p.date, from: `${p.set.w}x${p.set.r} @${F.rirText(p.set.rir)}` })),
    })).join('')}
    ${ex ? chartHtml({
      id: 'acc', title: ex.load === 'assist' ? 'Assistance (lower is stronger)' : 'Accessories',
      sub: `${ex.load === 'assist' ? 'Least assistance' : ex.load === 'bodyweight' ? 'Most added load' : 'Top load'} per session (lb)`,
      picker: `<label><span>Exercise</span><select data-f="trend">${options.map(([k, x]) => `<option value="${esc(k)}"${k === ui.trendEx ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`,
      points: E.loadTrend(h, ui.trendEx, ex.load).map(p => ({ y: p.load, at: at(p), date: p.date, from: `${p.load}x${p.reps ?? '?'}` })),
    }) : '<section class="panel"><h2>Accessories</h2><p class="quiet">Finish a workout to see a chart here.</p></section>'}
  </div>`;
}

function chartHtml({ id, title, sub, picker = '', points, max }) {
  const head = `<h2>${esc(title)}</h2><p class="small quiet">${esc(sub)}${max ? `. Dashed line: current max, ${max}` : ''}</p>${picker}`;
  if (!points.length) return `<section class="panel stack">${head}<p>No sessions to show yet.</p></section>`;
  const W = 330, H = 176, L = 38, R = 14, T = 16, B = 26;
  const ys = [...points.map(p => p.y), ...(max ? [max] : [])];
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const span = Math.max(hi - lo, 10);
  const tick = [5, 10, 20, 25, 50, 100, 200, 500].find(t => span / t <= 3) || 1000;
  lo = Math.max(0, Math.floor((lo - tick * 0.2) / tick) * tick);
  hi = Math.ceil((hi + tick * 0.2) / tick) * tick;
  const x = i => (points.length === 1 ? (L + W - R) / 2 : L + 8 + (i * (W - L - R - 16)) / (points.length - 1));
  const y = v => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const grid = [];
  for (let v = lo; v <= hi; v += tick) grid.push(`<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${v}</text>`);
  const chosen = ui.chart?.id === id && points[ui.chart.i] ? ui.chart.i : points.length - 1;
  const gap = points.length > 1 ? x(1) - x(0) : W - L - R;
  const p = points[chosen];
  const short = q => q.at.split(' ').slice(-2).join(' ');
  return `<section class="panel stack chart">${head}
    <svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(title)}, ${plural(points.length, 'session')}, latest ${points.at(-1).y} lb">
      ${grid.join('')}
      ${max ? `<line class="max" x1="${L}" x2="${W - R}" y1="${y(max)}" y2="${y(max)}"/>` : ''}
      <polyline class="line" points="${points.map((q, i) => `${x(i).toFixed(1)},${y(q.y).toFixed(1)}`).join(' ')}"/>
      <text x="${x(0)}" y="${H - 6}" text-anchor="${points.length > 1 ? 'start' : 'middle'}">${esc(short(points[0]))}</text>
      ${points.length > 1 ? `<text x="${x(points.length - 1)}" y="${H - 6}" text-anchor="end">${esc(short(points.at(-1)))}</text>` : ''}
      ${points.map((q, i) => `<g${i === chosen ? ' class="on"' : ''}><circle cx="${x(i)}" cy="${y(q.y)}" r="${i === chosen ? 6.5 : 4.5}"/><rect class="hit" data-act="point" data-chart="${esc(id)}" data-v="${i}" x="${x(i) - gap / 2}" y="0" width="${gap}" height="${H}"/></g>`).join('')}
    </svg>
    <p class="read" aria-live="polite"><strong>${p.y} lb</strong> on ${esc(niceDate(p.date))}, ${esc(p.at)}, from ${esc(p.from)}</p>
    <details><summary>Show as a table</summary><table><tr><th>Session</th><th>Date</th><th>lb</th><th>Set</th></tr>${points.map(q => `<tr><td>${esc(q.at)}</td><td>${esc(niceDate(q.date))}</td><td>${q.y}</td><td>${esc(q.from)}</td></tr>`).join('')}</table></details>
  </section>`;
}

// ---------- Badges ----------

const progress = (b, c) => (c.goal && !b.once ? `${c.have.toLocaleString('en-US')} of ${c.goal.toLocaleString('en-US')} ${b.unit}` : '');

function badgesView() {
  const counts = countBadges(S());
  const won = BADGES.filter(b => counts[b.id].count);
  const rest = BADGES.filter(b => !counts[b.id].count);
  const tile = (b, inner) => `<button data-act="badge" data-v="${b.id}">${inner}</button>`;
  return `<div class="stack"><header><h1>Badges</h1><p class="quiet">${won.length} of ${BADGES.length} won. Tap one to see how to win it.</p></header>
    ${won.length ? `<div class="badges">${won.map(b => { const n = counts[b.id].count; return tile(b, `${badgeArt(b.id, n)}<strong>${b.name}</strong>${n > 1 ? `<span class="sr">won ${n} times</span>` : ''}`); }).join('')}</div>` : ''}
    ${rest.length ? `<h2>Still to win</h2><div class="badges">${rest.map(b => tile(b, `${badgeShadow(b.id)}<strong>${b.name}</strong><small>${progress(b, counts[b.id]) || b.tip}</small>`)).join('')}</div>` : ''}
  </div>`;
}

function badgeSheet(id) {
  const b = BADGES.find(x => x.id === id);
  const c = countBadges(S())[id];
  const next = progress(b, c);
  openSheet(`<div class="stack win"><h2 id="sheet-title">${b.name}</h2><div class="medal">${c.count ? badgeArt(id, c.count) : badgeShadow(id)}</div>
    <p>${b.how}.</p>
    <p class="quiet">${c.count ? (b.once ? 'You won it!' : `Won ${plural(c.count, 'time')}. You can win it again.`) : 'Not won yet.'}${next ? `<br>${c.count ? 'Next one' : 'So far'}: ${next}` : ''}</p>
    <button class="primary" data-act="close">Close</button></div>`);
}

// What a finished workout or a raised max has just won.
function winHtml(won) {
  if (!won.length) return '';
  const title = won.length > 1 ? `You won ${won.length} badges!` : won[0].count > 1 ? 'You won it again!' : 'You won a badge!';
  const one = won.length === 1;
  const order = [...won].sort((a, b) => (a.count > 1) - (b.count > 1)); // first wins lead
  return `<section class="win"><p class="warn">${title}</p><div class="${one ? 'medal' : `medals${won.length > 4 ? ' many' : ''}`}">${order.map(b => `<div>${badgeArt(b.id, b.count)}<h3>${b.name}</h3><p class="small quiet">${one ? `${b.how}.` : b.tip || b.how}</p></div>`).join('')}</div></section>`;
}
function celebrate(before) {
  const won = newlyWon(before, countBadges(S()));
  if (won.length) openSheet(`<div class="stack"><h2 id="sheet-title" class="sr">Badge won</h2>${winHtml(won)}<button class="primary" data-act="close">Yay!</button></div>`);
}

// ---------- Files ----------

function filesView() {
  const s = S();
  const b = block();
  const ids = Object.keys(s.blocks);
  const names = Object.fromEntries(ids.flatMap(id => Object.entries(s.blocks[id].lifts).map(([k, l]) => [k, l.name])));
  const pickId = s.blocks[ui.shareBlock] ? ui.shareBlock : b.id;
  return `<div class="stack"><h1>Files</h1>
    <section class="panel stack"><h2>${esc(b.name)}</h2>
      ${ids.length > 1 ? `<label><span>Block to share</span><select data-f="share-block">${ids.map(id => `<option value="${esc(id)}"${id === pickId ? ' selected' : ''}>${esc(s.blocks[id].name)} (${esc(id)})</option>`).join('')}</select></label>` : ''}
      <button class="primary" data-act="share-log">Share block log</button>
      <button data-act="import">Load a new block</button></section>
    <section class="panel stack"><h2>Backup</h2>
      <p>Everything is stored only on this phone. <strong>Deleting the Block Log icon deletes the data.</strong></p>
      <p class="quiet">Last backup: ${s.lastBackupAt ? esc(niceDate(s.lastBackupAt)) : 'never'}</p>
      <button class="primary" data-act="backup">Back up everything</button>
      <button data-act="restore">Restore a backup</button></section>
    <section class="panel stack"><h2>Current maxes</h2><p class="small quiet">Weight for one rep with 0 Reps in Reserve. Targets are worked out from these.</p>
      ${Object.entries(b.lifts).map(([k, l]) => `<label><span>${esc(l.name)} (lb)</span><input data-max="${esc(k)}" inputmode="decimal" autocomplete="off" maxlength="7" value="${s.maxes[b.id][k]}"></label>`).join('')}
      <p class="warn" id="max-error" hidden>Each max must be a number from 20 to 2000.</p>
      <button data-act="save-maxes">Save maxes</button>
      <details><summary>History</summary>${s.maxHistory.length ? `<table><tr><th>Date</th><th>Lift</th><th>Change</th></tr>${s.maxHistory.slice().reverse().map(h => `<tr><td>${esc(niceDate(h.date))}</td><td>${esc(names[h.lift] || h.lift)}</td><td>${h.from ? `${h.from} to ` : ''}${h.to}<br><span class="quiet">${esc(h.reason)}</span></td></tr>`).join('')}</table>` : '<p>No changes yet.</p>'}</details></section>
    <section class="panel stack"><h2>Settings</h2>
      <div><p class="label">Smallest plate</p><div class="seg">${[2.5, 1.25].map(v => `<button data-act="plate" data-v="${v}" aria-pressed="${s.settings.smallPlate === v}">${v} lb</button>`).join('')}</div></div>
      <label class="check"><input type="checkbox" data-f="sound"${s.settings.sound ? ' checked' : ''}><span>Chime when rest is over</span></label>
      <p class="quiet small">App version ${esc(ui.version || 'not installed')}</p></section>
  </div>`;
}

// ---------- first launch and install steps ----------

const missingLifts = b => Object.keys(b.lifts).filter(k => !S().maxes[b.id]?.[k]);

function setupView() {
  const b = block() || defaultBlock;
  return `<div class="stack"><header><h1>Your best recent sets</h1>
      <p style="margin-top:8px">For each lift, enter one hard set from the last few weeks. Your target loads come from these.</p></header>
    ${missingSetup(b).map(k => {
      const v = ui.setup[k] ||= { w: '', r: '', rir: 0 };
      return `<section class="panel stack"><h2>${esc(b.lifts[k].name)}</h2>
        <div class="two" style="grid-template-columns:1fr 1fr"><label><span>Weight (lb), with bar</span><input data-setup="${esc(k)}" data-k="w" inputmode="decimal" autocomplete="off" maxlength="6" value="${esc(v.w)}"></label>
        <label><span>Reps</span><input data-setup="${esc(k)}" data-k="r" inputmode="numeric" autocomplete="off" maxlength="2" value="${esc(v.r)}"></label></div>
        <div><p class="label">Reps in Reserve: how many more could you have done?</p><div class="seg">${RIR.map(n => `<button data-act="setup-rir" data-lift="${esc(k)}" data-v="${n}" aria-pressed="${v.rir === n}">${n}</button>`).join('')}</div></div>
        <p id="est-${esc(k)}" aria-live="polite">${setupResult(k)}</p></section>`;
    }).join('')}
    <p class="warn" id="setup-error" hidden>Fill in weight and reps for every lift.</p>
    <button class="primary wide" data-act="setup-done">Start training</button>
    <button class="link" data-act="restore">I have a backup to restore</button></div>`;
}
const missingSetup = b => (block() ? missingLifts(b) : Object.keys(b.lifts));
const setupMax = k => { const v = ui.setup[k]; return E.estMax(num(v.w), int(v.r) || 0, v.rir); };
function setupResult(k) {
  const v = ui.setup[k];
  if (!num(v.w) || !int(v.r)) return '<span class="quiet">Estimated max will show here.</span>';
  const est = setupMax(k);
  return est ? `Estimated max <strong>${est} lb</strong>` : '<span class="warn">Use a set where reps plus reps in reserve is 14 or less.</span>';
}

function installView() {
  return `<div class="stack"><header><h1>Put Block Log on your home screen</h1>
      <p style="margin-top:8px">Logging is turned off in the browser, because the home screen app keeps its own separate storage.</p></header>
    <section class="panel"><ol class="steps">
      <li>Open this page in <strong>Safari</strong> on the iPhone.</li>
      <li>Tap <strong>Share</strong>. If you do not see it, tap the <strong>…</strong> button first.</li>
      <li>Scroll down and tap <strong>Add to Home Screen</strong>. If you see <strong>Open as Web App</strong>, leave it on.</li>
      <li>Tap <strong>Add</strong>, then open Block Log from its new icon.</li></ol></section></div>`;
}

// ---------- render ----------

let gated = false;
function render() {
  const setup = !gated && (!block() || missingLifts(block()).length > 0);
  app.innerHTML = gated ? installView() : setup ? setupView() : { train: trainView, trends: trendsView, badges: badgesView, files: filesView }[ui.tab]();
  const tabs = $('#tabs');
  tabs.hidden = gated || setup;
  tabs.innerHTML = [['train', 'Train'], ['trends', 'Trends'], ['badges', 'Badges'], ['files', 'Files']]
    .map(([k, name]) => `<button data-act="tab" data-v="${k}"${ui.tab === k ? ' aria-current="page"' : ''}>${name}</button>`).join('');
  renderBars();
  renderTimer();
}

function renderCard(id) {
  const el = document.getElementById(`card-${id}`);
  if (el) el.outerHTML = cardHtml(id);
  else render();
}

let notice = '';
function renderBars() {
  const active = workoutActive();
  $('#bars').innerHTML = (store.saveFailed ? '<div class="bar"><strong>Not saved</strong><button data-act="backup">Share backup</button></div>' : '')
    + (notice ? `<div class="bar"><span>${esc(notice)}</span><button data-act="clear-notice">OK</button></div>` : '')
    + (ui.update ? `<div class="bar"><span>Update ready${active ? '. Finish your workout first.' : ''}</span>${active ? '' : '<button data-act="update">Update</button>'}</div>` : '');
}

let timerShape = '';
function renderTimer() {
  const el = $('#timer');
  const rest = Timer.currentRest();
  const left = Timer.secondsLeft();
  const shape = !rest || gated ? '' : left > 0 ? `on ${rest.label}` : `over ${rest.label}`;
  if (shape !== timerShape) {
    timerShape = shape;
    el.className = shape.startsWith('over') ? 'over' : '';
    el.innerHTML = shape ? `<div class="time" role="timer"><span></span><small>${esc(rest.label)}</small></div>
      <button data-act="rest" data-v="-15" aria-label="15 seconds less">-15 s</button><button data-act="rest" data-v="15" aria-label="15 seconds more">+15 s</button><button data-act="rest-skip">Skip</button>` : '';
  }
  if (!shape) return;
  const text = left > 0 ? `Rest ${clock(left)}` : left > -2 ? 'Rest over' : `Rest over ${clock(-left)} ago`;
  const span = el.querySelector('.time span');
  if (span.textContent !== text) span.textContent = text;
}

function openSheet(html, { leopard = false } = {}) {
  sheet.className = leopard ? 'leopard' : '';
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
// The browser reports a close late, so clean up right away. Otherwise a sheet
// opened straight after this one would be emptied by the late report.
function closeSheet() {
  if (sheet.open) sheet.close();
  sheetClosed();
}
function sheetClosed() {
  const finished = sheet.classList.contains('leopard');
  sheet.className = '';
  sheet.innerHTML = '';
  if (finished) { goNext(); render(); toTop(); } // the finish card leads to the next day
}

function toTop() { scrollTo(0, 0); }
function showCard(id) {
  const el = document.getElementById(`card-${id}`);
  if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
}

// ---------- input parsing ----------

const num = v => {
  const n = parseFloat(String(v).trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n <= 5000 ? Math.round(n * 100) / 100 : null;
};
const int = v => { const n = parseInt(v, 10); return n >= 0 && n <= 9999 ? n : null; };

// ---------- sharing ----------

async function share(file, kind) {
  pendingFile = { file, kind };
  const result = await F.shareFile(file);
  afterShare(result);
}
function afterShare(result) {
  const { file, kind } = pendingFile;
  if (kind === 'backup' && (result === 'shared' || result === 'downloaded')) {
    S().lastBackupAt = file.at;
    save();
  }
  if (result === 'failed' || result === 'downloaded') {
    openSheet(`<div class="stack"><h2 id="sheet-title">${result === 'downloaded' ? 'File downloaded' : 'The share sheet did not open'}</h2>
      <p>${result === 'downloaded' ? `Look for ${esc(file.name)} in your downloads. If it is not there, use another way:` : 'Try one of these instead:'}</p>
      ${F.canShare(file, true) ? '<button data-act="share-txt">Share as a text file</button>' : ''}
      ${result === 'downloaded' ? '' : '<button data-act="share-download">Download the file</button>'}
      <button data-act="share-copy">Copy as text</button><button class="link" data-act="close">Close</button></div>`);
  } else if (result === 'shared') closeSheet();
  render();
}

const totalSets = state => Object.values(state.logs).flatMap(l => Object.values(l)).reduce((n, s) =>
  n + Object.values(s.slots).reduce((a, l) => a + [...Object.values(l.sets), ...l.extra].filter(x => x.ok).length, 0)
    + s.added.reduce((a, x) => a + x.sets.filter(y => y.ok).length, 0), 0);

function importSheet(kind, problems = [], text = '') {
  const isBlock = kind === 'block';
  openSheet(`<div class="stack"><h2 id="sheet-title">${isBlock ? 'Load a new block' : 'Restore a backup'}</h2>
    ${problems.length ? `<div class="advice" role="alert"><p><strong>This file was not loaded. Nothing has changed.</strong></p><ul style="margin:0;padding-left:20px">${problems.slice(0, 8).map(p => `<li>${esc(p)}</li>`).join('')}</ul>${problems.length > 8 ? `<p>And ${problems.length - 8} more.</p>` : ''}</div>` : ''}
    <label class="file primary">Choose a file<input type="file" data-f="file" data-kind="${kind}" accept=".json,.txt,application/json,text/plain"></label>
    <label><span>Or paste the text here</span><textarea id="paste" autocapitalize="off" autocorrect="off" spellcheck="false">${esc(text)}</textarea></label>
    <button data-act="paste" data-v="${kind}">Use pasted text</button><button class="link" data-act="close">Cancel</button></div>`);
}

function readImport(kind, text) {
  const { value, error } = parseText(text);
  if (error) return importSheet(kind, [kind === 'block' ? error : error.replace('a block file', 'a backup file')], text.length < 20000 ? text : '');
  return kind === 'block' ? previewBlock(value) : previewBackup(value);
}

function previewBlock(b) {
  const problems = validateBlock(b);
  if (!problems.length && S().blocks[b.id]) {
    problems.push(`A block with the id "${b.id}" is already on this phone${Object.keys(S().logs[b.id] || {}).length ? ' and has a log' : ''}. Ask for the file again with a new id.`);
  }
  if (problems.length) return importSheet('block', problems);
  pendingImport = b;
  const current = block() ? S().maxes[block().id] : {};
  const unfinished = workoutActive();
  openSheet(`<div class="stack"><h2 id="sheet-title">${esc(b.name)}</h2>
    <p>${plural(b.weeks, 'week')}, ${plural(b.days.length, 'day')} a week</p>
    <ul style="margin:0;padding-left:20px">${b.days.map(d => `<li>Day ${d.day}: ${esc(d.name)}${d.optional ? ' (optional)' : ''}</li>`).join('')}</ul>
    <table><tr><th>Max</th><th>Now</th><th>New block</th></tr>${Object.entries(b.lifts).map(([k, l]) => `<tr><td>${esc(l.name)}</td><td>${current[k] ?? '–'}</td><td>${b.maxes?.[k] ?? (current[k] ? `${current[k]} (kept)` : 'will ask')}</td></tr>`).join('')}</table>
    ${unfinished ? '<p class="warn">You have an unfinished workout in the current block.</p>' : ''}
    <p class="quiet">Your current block and its log stay on this phone.</p>
    <button class="primary" data-act="confirm-block">Start this block</button><button class="link" data-act="close">Cancel</button></div>`);
}

function previewBackup(f) {
  const problems = validateBackup(f);
  if (problems.length) return importSheet('backup', problems);
  pendingImport = f.state;
  openSheet(`<div class="stack"><h2 id="sheet-title">Restore this backup?</h2>
    <p>Made ${esc(new Date(f.exportedAt).toLocaleString())}<br>${plural(totalSets(f.state), 'logged set')} in ${plural(Object.keys(f.state.blocks).length, 'block')}</p>
    <p class="warn">This replaces everything on this phone${S().activeBlock ? `, including ${plural(totalSets(S()), 'logged set')}` : ''}.</p>
    <button class="primary" data-act="confirm-restore">Replace with this backup</button><button class="link" data-act="close">Cancel</button></div>`);
}

// ---------- finishing ----------

function finishSheet() {
  const models = cardIds().map(cardModel);
  const left = models.filter(m => !m.optional).reduce((n, m) => n + m.total - m.done, 0);
  const noReps = models.reduce((n, m) => n + m.sets.filter(s => s.val.ok && s.val.r == null).length, 0);
  if (!left && !noReps) return finish();
  openSheet(`<div class="stack"><h2 id="sheet-title">Finish now?</h2>
    ${left ? `<p>${plural(left, 'set')} ${left === 1 ? 'is' : 'are'} not ticked.</p>` : ''}
    ${noReps ? `<p>${plural(noReps, 'ticked set')} ${noReps === 1 ? 'has' : 'have'} no reps.</p>` : ''}
    <button class="primary" data-act="finish-now">Finish anyway</button><button data-act="close">Keep going</button></div>`);
}

function finish() {
  const now = ensureSession();
  const before = countBadges(S());
  now.status = 'done';
  now.finishedAt = new Date().toISOString();
  Timer.stopRest();
  commit();
  const b = block();
  const key = E.sessionKey(ui.week, ui.day);
  const models = daySlots().map(s => slotModel(s, now));
  const need = models.filter(m => !m.optional);
  const ticked = totalSets({ logs: { x: { y: now } } });
  const bests = E.newBests(history(), b.id, key, b.exercises, Object.fromEntries(Object.entries(b.lifts).map(([k, l]) => [k, l.name])));
  const lifts = [...new Set(models.filter(m => m.main).map(m => m.slot.lift))];
  const recheck = E.isRecheck(b, ui.week);
  const weekDone = coreDone(ui.week);
  const doneCount = need.reduce((n, m) => n + m.done, 0);
  const extra = ticked - doneCount;
  openSheet(`<div class="inner stack"><p class="quiet">Week ${ui.week}, Day ${ui.day}</p><h2 id="sheet-title" style="font-size:28px">Workout finished</h2>
    <p>${doneCount} of ${need.reduce((n, m) => n + m.total, 0)} sets done${extra ? `, plus ${extra} extra` : ''}.</p>
    ${winHtml(newlyWon(before, countBadges(S())))}
    ${bests.map(x => `<p><strong>New best:</strong> ${esc(x.name)}, ${esc(x.text)}</p>`).join('')}
    ${recheck ? models.filter(m => m.main).map(m => { const r = E.recheckResult(m.groups, m.log, m.max); return r ? `<h3>${esc(b.lifts[m.slot.lift].name)}</h3>${versusHtml(r)}` : ''; }).join('') : lifts.map(adviceHtml).join('')}
    ${weekDone ? `<p>That is all of Week ${ui.week}. Save a backup in case the phone or the icon is lost.</p><button data-act="backup">Back up everything</button>` : ''}
    <button class="primary" data-act="finish-close">Done</button></div>`, { leopard: true });
}

// ---------- events ----------

const actions = {
  tab(d) { ui.tab = d.v; ui.chart = null; closeSheet(); render(); toTop(); },
  badge(d) { badgeSheet(d.v); },
  week(d) { ui.week = +d.v; openDay(); render(); },
  day(d) { ui.day = +d.v; openDay(); render(); toTop(); },
  'start-week'(d) { skipOptionalBefore(+d.v); save(); ui.week = +d.v; ui.day = block().days.find(x => !x.optional).day; openDay(); render(); toTop(); },
  'skip-day'() {
    openSheet(`<div class="stack"><h2 id="sheet-title">Skip Day ${ui.day}?</h2><p>You can still open it and log it later.</p><button class="primary" data-act="skip-now">Skip this day</button><button data-act="close">Cancel</button></div>`);
  },
  'skip-now'() { skipDay(ui.week, ui.day); skipOptionalBefore(ui.week); save(); closeSheet(); goNext(); render(); toTop(); },
  card(d) {
    ui.open = ui.open === d.card ? null : d.card;
    ui.pick = null;
    render();
    if (ui.open) showCard(ui.open);
  },
  pick(d) { const id = `${d.card}|${d.set}`; ui.pick = ui.pick === id ? null : id; renderCard(d.card); refocus(d, 'pick'); showPick(); },
  rir(d) {
    const s = setRef(d.card, d.set);
    s.rir = s.rir === +d.v ? null : +d.v; // a second tap clears it
    ui.pick = null;
    commit();
    renderCard(d.card);
    refocus(d, 'pick');
  },
  tick(d) {
    const m = cardModel(d.card);
    const view = m.sets.find(s => s.key === d.set);
    const first = !hasTicks(session());
    const s = setRef(d.card, d.set);
    if (s.ok) {
      s.ok = false;
      ui.pick = null;
      commit();
      renderCard(d.card);
      return refocus(d, 'tick');
    }
    fill(s, view, m);
    s.ok = true;
    commit();
    if (session().status === 'active') Timer.startRest(m.ex.rest, m.name);
    if (s.rir == null) ui.pick = `${d.card}|${d.set}`;
    if (first) render(); // the day tab and the skip button change too
    else renderCard(d.card);
    find(d, '[data-act=tick]')?.classList.add('pop');
    // Focus must happen inside the tap for iOS to open the keyboard.
    const missing = s.w == null && m.ex.load !== 'bodyweight' ? 'w' : s.r == null ? 'r' : null;
    if (missing) find(d, `[data-f=${missing}]`)?.focus();
    else {
      refocus(d, 'tick');
      showPick(); // keep the RIR buttons clear of the timer bar
    }
  },
  'tick-all'(d) {
    const m = cardModel(d.card);
    for (const view of m.sets) if (!view.extra && !view.val.ok) { const s = setRef(d.card, view.key); fill(s, view, m); s.ok = true; }
    ui.pick = null;
    commit();
    render();
  },
  'add-set'(d) {
    const now = ensureSession();
    const added = now.added.find(a => a.id === d.card);
    (added ? added.sets : slotLog(now, d.card).extra).push(blankSet());
    save();
    renderCard(d.card);
  },
  'extra-top'(d) {
    const log = slotLog(ensureSession(), d.card);
    if (!log.extra.length) log.extra.push(blankSet());
    if (session().status === 'active') Timer.startRest(240, cardModel(d.card).name);
    save();
    renderCard(d.card);
  },
  'remove-set'(d) {
    const added = session().added.find(a => a.id === d.card);
    (added ? added.sets : session().slots[d.card].extra).pop();
    ui.pick = null;
    commit();
    renderCard(d.card);
  },
  'remove-ex'(d) {
    const a = session().added.find(x => x.id === d.card);
    if (a.sets.some(s => s.ok) && !d.sure) {
      return openSheet(`<div class="stack"><h2 id="sheet-title">Remove ${esc(a.name)}?</h2><p>Its ${plural(a.sets.filter(s => s.ok).length, 'logged set')} will be deleted.</p><button class="primary" data-act="remove-ex" data-card="${esc(a.id)}" data-sure="1">Remove</button><button data-act="close">Keep it</button></div>`);
    }
    session().added = session().added.filter(x => x !== a);
    ui.open = null;
    save();
    closeSheet();
    render();
  },
  'swap-to'(d) { swapTo(d.card, d.v); },
  raise(d) {
    const a = adviceFor(d.v);
    const before = countBadges(S());
    if (a?.kind === 'raise') setMax(block().id, d.v, a.to, `Raised after two sessions averaging ${a.avg}`);
    save();
    adviceDone(d.v, a ? `Max raised to ${a.to} lb.` : '', winHtml(newlyWon(before, countBadges(S()))));
    if (!sheet.open) celebrate(before);
  },
  'not-now'(d) {
    const a = adviceFor(d.v);
    if (a) (S().dismissed ||= {})[`${block().id}/${d.v}`] = a.id;
    save();
    adviceDone(d.v, 'Kept your current max.');
  },
  finish() { finishSheet(); },
  'finish-now'() { closeSheet(); finish(); },
  'finish-close'() { closeSheet(); },
  close() { closeSheet(); },
  'add-ex'() {
    openSheet(`<div class="stack"><h2 id="sheet-title">Add exercise</h2><label><span>Search, or type any name</span><input id="ex-search" data-f="search" autocomplete="off" maxlength="80"></label><ul class="plain results" id="ex-results">${searchResults('')}</ul><button class="link" data-act="close">Cancel</button></div>`);
  },
  'add-this'(d) {
    const now = ensureSession();
    const id = `add-${Date.now().toString(36)}`;
    now.added.push({ id, ex: d.v || null, name: d.v ? block().exercises[d.v].name : d.name, sets: [blankSet()] });
    ui.open = id;
    ui.pick = null;
    save();
    closeSheet();
    render();
    document.getElementById(`card-${id}`)?.scrollIntoView({ block: 'center' });
  },
  rest(d) { Timer.adjustRest(+d.v); },
  'rest-skip'() { Timer.stopRest(); },
  point(d) { ui.chart = { id: d.chart, i: +d.v }; render(); },
  plate(d) { S().settings.smallPlate = +d.v; save(); render(); },
  'save-maxes'() {
    const fields = [...document.querySelectorAll('[data-max]')];
    const bad = fields.some(f => !(num(f.value) >= 20 && num(f.value) <= 2000));
    $('#max-error').hidden = !bad;
    if (bad) return;
    const before = countBadges(S());
    for (const f of fields) setMax(block().id, f.dataset.max, num(f.value), 'Edited by hand');
    save();
    notice = 'Maxes saved.';
    render();
    celebrate(before);
  },
  'share-log'() { share(F.logFile(S(), S().blocks[ui.shareBlock] ? ui.shareBlock : block().id), 'log'); },
  backup() { share(F.backupFile(S()), 'backup'); },
  async 'share-txt'() { afterShare(await F.shareFile(pendingFile.file, { txt: true })); },
  'share-download'() { afterShare(F.downloadFile(pendingFile.file)); },
  async 'share-copy'() {
    const ok = await F.copyText(pendingFile.file);
    openSheet(`<div class="stack"><h2 id="sheet-title">${ok ? 'Copied' : 'Select all and copy'}</h2><p>${ok ? 'Paste it into a message or a note.' : 'Tap the box, choose Select All, then Copy.'}</p><textarea readonly rows="8">${esc(pendingFile.file.text)}</textarea><button class="primary" data-act="close">Close</button></div>`);
  },
  import() { importSheet('block'); },
  restore() { importSheet('backup'); },
  paste(d) { readImport(d.v, $('#paste').value); },
  'confirm-block'() {
    if (!pendingImport || S().blocks[pendingImport.id]) return;
    addBlock(pendingImport);
    pendingImport = null;
    ui.shareBlock = null;
    ui.setup = {};
    save();
    enterBlock();
  },
  'confirm-restore'() {
    if (!pendingImport) return;
    Timer.stopRest();
    replaceState(pendingImport);
    pendingImport = null;
    ui.shareBlock = null;
    enterBlock();
  },
  'setup-rir'(d) { ui.setup[d.lift].rir = +d.v; render(); },
  'setup-done'() {
    const b = block() || defaultBlock;
    const lifts = missingSetup(b);
    const bad = lifts.some(k => !(setupMax(k) >= 1 && setupMax(k) <= 2000));
    $('#setup-error').hidden = !bad;
    if (bad) return;
    if (!block()) addBlock(b);
    for (const k of lifts) setMax(b.id, k, setupMax(k), `Best set ${num(ui.setup[k].w)}x${int(ui.setup[k].r)}, ${ui.setup[k].rir} in reserve`);
    save();
    enterBlock();
  },
  'clear-notice'() { notice = ''; renderBars(); },
  update() { applyUpdate(); },
};

function enterBlock() {
  closeSheet();
  ui.tab = 'train';
  if (block() && !missingLifts(block()).length) goNext();
  render();
  toTop();
}

function adviceDone(lift, message, extra = '') {
  if (sheet.open) {
    const box = [...sheet.querySelectorAll('.advice')].find(el => el.querySelector(`[data-v="${CSS.escape(lift)}"]`));
    if (box) box.innerHTML = `<p>${esc(message)}</p>${extra}`;
  } else render();
}

function fill(s, view, m) {
  if (s.w == null && view.sug != null && !(m.ex.load === 'bodyweight' && view.sug === 0)) s.w = view.sug;
  if (s.r == null && view.group && !Array.isArray(view.group.reps)) s.r = view.group.reps;
}

function swapTo(id, exKey) {
  const slot = daySlots().find(s => s.id === id);
  slotLog(ensureSession(), id).swap = exKey === slot.ex ? null : exKey;
  commit();
  renderCard(id);
}

function searchResults(q) {
  const t = q.trim();
  const hits = Object.entries(block().exercises).filter(([, x]) => x.name.toLowerCase().includes(t.toLowerCase()));
  const exact = hits.some(([, x]) => x.name.toLowerCase() === t.toLowerCase());
  return (t && !exact ? `<li><button data-act="add-this" data-name="${esc(t)}">Add "${esc(t)}"</button></li>` : '')
    + hits.map(([k, x]) => `<li><button data-act="add-this" data-v="${esc(k)}">${esc(x.name)}</button></li>`).join('');
}

const showPick = () => requestAnimationFrame(() => $('.pick')?.scrollIntoView({ block: 'nearest' }));
const find = (d, sel) => document.getElementById(`card-${d.card}`)?.querySelector(`${sel}[data-set="${d.set}"]`);
const refocus = (d, act) => find(d, `[data-act=${act}]`)?.focus({ preventScroll: true });

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) actions[el.dataset.act]?.(el.dataset);
});

document.addEventListener('input', e => {
  const { f, card, set, setup, k } = e.target.dataset;
  const value = e.target.value;
  if (setup) {
    ui.setup[setup][k] = value;
    document.getElementById(`est-${setup}`).innerHTML = setupResult(setup);
  } else if (f === 'w' || f === 'r') {
    setRef(card, set)[f] = f === 'w' ? num(value) : int(value);
    saveRecheck();
    saveSoon();
    patchCard(card, e.target);
  } else if (f === 'note') {
    ensureSession().note = value;
    saveSoon();
  } else if (f === 'search') {
    $('#ex-results').innerHTML = searchResults(value);
  }
});

// Updates suggestions around the field being typed in, without replacing it.
function patchCard(id, field) {
  const m = cardModel(id);
  for (const s of m.sets) {
    const el = find({ card: id, set: s.key }, '[data-f=w]');
    if (el && el !== field) el.placeholder = placeholderW(m, s);
  }
}

document.addEventListener('change', async e => {
  const { f, card, kind } = e.target.dataset;
  const value = e.target.value;
  if (f === 'swap') swapTo(card, value);
  else if (f === 'jump') { S().settings.steps[cardModel(card).exKey] = +value; save(); renderCard(card); }
  else if (f === 'trend') { ui.trendEx = value; ui.chart = null; render(); }
  else if (f === 'share-block') ui.shareBlock = value;
  else if (f === 'sound') { S().settings.sound = e.target.checked; save(); }
  else if (f === 'file' && e.target.files[0]) {
    try { readImport(kind, await e.target.files[0].text()); } catch { importSheet(kind, ['The file could not be opened.']); }
  }
});

// Selecting on focus makes a filled number easy to replace.
document.addEventListener('focusin', e => { if (['w', 'r'].includes(e.target.dataset?.f)) e.target.select(); });

// Covers closing with the Escape key or a system gesture.
sheet.addEventListener('close', () => { if (!sheet.open) sheetClosed(); });

// ---------- offline and updates ----------

let registration = null;
let updating = false;
function applyUpdate() {
  if (!registration?.waiting || workoutActive()) return;
  updating = true;
  save();
  registration.waiting.postMessage('apply-update');
}

async function startServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating) location.reload(); else askVersion(); });
  try {
    registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    const ready = () => { if (registration.waiting && navigator.serviceWorker.controller) { ui.update = true; renderBars(); } };
    ready();
    registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', ready));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') registration.update().catch(() => {}); });
    askVersion();
  } catch { /* the app still works online */ }
}
function askVersion() {
  const worker = navigator.serviceWorker.controller;
  if (!worker) return;
  const channel = new MessageChannel();
  channel.port1.onmessage = e => { ui.version = String(e.data); if (ui.tab === 'files' && !sheet.open) render(); };
  worker.postMessage('version', [channel.port2]);
}

// ---------- start ----------

async function start() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  gated = !standalone && !new URLSearchParams(location.search).has('preview');
  new ResizeObserver(() => document.documentElement.style.setProperty('--dock', `${$('#dock').offsetHeight}px`)).observe($('#dock'));
  startServiceWorker();
  if (gated) return render();

  store.onSaveChange = renderBars;
  const outcome = load();
  if (outcome === 'recovered') notice = 'The last save was damaged, so the save before it was used. Check your latest set.';
  if (outcome === 'lost') notice = 'Your saved data could not be read. Restore a backup if you have one.';
  if (!block()) {
    try {
      defaultBlock = await (await fetch('./blocks/block-01.json')).json();
      if (validateBlock(defaultBlock).length) throw new Error('Invalid block');
    } catch {
      app.innerHTML = '<div class="stack"><h1>Could not load the first block</h1><p>Check your connection, then try again.</p></div>';
      return;
    }
  } else if (!missingLifts(block()).length) goNext();
  Timer.initTimer({ change: renderTimer, sound: () => S().settings.sound });
  render();
  if (standalone) navigator.storage?.persist?.().catch(() => {});
}
start();
