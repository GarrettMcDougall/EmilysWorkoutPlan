// Pure training rules: loads, reps in reserve, progression, trends.
// No DOM and no storage in this file.

// Percentage of max for x reps to failure, where x = reps + RIR.
export const T = [0, 100, 95.5, 92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9, 70.7, 68, 65.3, 62.6];

const clean = n => Math.round(n * 1000) / 1000; // removes floating point dust
const round1 = n => Math.round(n * 10) / 10;

export const roundTo = (n, step) => clean(Math.round(n / step) * step);

export function tableAt(x) {
  if (!(x >= 1 && x <= 14)) return null;
  const i = Math.floor(x);
  return i === 14 ? T[14] : T[i] + (T[i + 1] - T[i]) * (x - i);
}

export function estMax(w, reps, rir = 0) {
  const pct = tableAt(reps + rir);
  return pct && w > 0 ? round1(w / (pct / 100)) : null;
}

export const target = (max, pct, step = 5) => clean(Math.round((max * pct) / step) * step);

// ---------- block helpers ----------

export const sessionKey = (week, day) => `w${week}d${day}`;
export function parseKey(key) {
  const m = /^w(\d+)d(\d+)$/.exec(key);
  return m ? { week: +m[1], day: +m[2] } : null;
}

export const repRange = group => (Array.isArray(group.reps) ? group.reps : [group.reps, group.reps]);
export const isRecheck = (block, week) => block.weekTypes[week - 1] === 'recheck';
export const groupsFor = (slot, week) => slot.rx[week - 1];
export const findDay = (block, day) => block.days.find(d => d.day === day);
export const isSwapped = (slot, log) => !!(log && log.swap && log.swap !== slot.ex);
export const performedEx = (slot, log) => (isSwapped(slot, log) ? log.swap : slot.ex);

// Flat view of a slot's prescribed sets. The key is "groupIndex.setIndex".
export const prescribedSets = groups =>
  groups.flatMap((group, g) => Array.from({ length: group.sets }, (_, s) => ({ key: `${g}.${s}`, group })));

const SMALL_PLATE_LIFTS = ['ohp', 'bench'];
export function stepFor(exKey, ex, settings = {}) {
  const own = settings.steps && settings.steps[exKey];
  if (own > 0) return own;
  if (settings.smallPlate === 1.25 && SMALL_PLATE_LIFTS.includes(exKey)) return 2.5;
  return (ex && ex.step) || 5;
}

// "4+" is stored as 4, so a logged 4 can never be below a target of 5.
export const belowTarget = (rir, floor) => rir != null && rir < Math.min(floor, 4);

// ---------- history ----------

// Every exercise performed in a finished session, oldest first.
// Each entry: { exKey, slotId, recheck, at, date, block, week, day, lift, swapped, groups, sets }
export function buildHistory(state) {
  const out = [];
  for (const [blockId, logs] of Object.entries(state.logs || {})) {
    const block = state.blocks[blockId];
    if (!block) continue;
    for (const [key, session] of Object.entries(logs)) {
      if (session.status !== 'done') continue;
      const { week, day } = parseKey(key);
      const base = {
        block: blockId, key, week, day, date: session.date,
        at: session.finishedAt || session.date, recheck: isRecheck(block, week),
      };
      for (const slot of findDay(block, day)?.slots || []) {
        const log = session.slots[slot.id];
        if (!log) continue;
        const groups = groupsFor(slot, week);
        const sets = tickedSets(groups, log);
        if (!sets.length) continue;
        const swapped = isSwapped(slot, log);
        out.push({ ...base, exKey: performedEx(slot, log), slotId: slot.id, lift: slot.lift || null, swapped, groups, sets });
      }
      for (const added of session.added || []) {
        const sets = added.sets.filter(s => s.ok).map(s => ({ ...s, group: null, key: null }));
        if (sets.length) {
          out.push({ ...base, exKey: addedKey(added), slotId: null, lift: null, swapped: false, groups: null, sets });
        }
      }
    }
  }
  return out.sort((a, b) => cmp(a.at, b.at) || a.week - b.week || a.day - b.day);
}
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export const addedKey = added => added.ex || `name:${added.name.trim().toLowerCase()}`;

// Ticked sets with their group. Extra sets belong to the last group.
export function tickedSets(groups, log) {
  const out = [];
  for (const { key, group } of prescribedSets(groups)) {
    const s = log.sets[key];
    if (s && s.ok) out.push({ ...s, key, group });
  }
  for (const s of log.extra || []) {
    if (s.ok) out.push({ ...s, key: null, group: groups[groups.length - 1] });
  }
  return out;
}

const loadOf = (set, type) => (set.w == null ? (type === 'bodyweight' ? 0 : null) : set.w);
export const isHarder = (a, b, type) => (type === 'assist' ? a < b : a > b);

// The hardest load used in at least half of the ticked sets. If no single load
// reaches half, use the hardest load that half the sets matched or beat.
export function lastLoad(sets, type) {
  const loads = sets.map(s => loadOf(s, type)).filter(w => w != null);
  if (!loads.length) return null;
  const hardestFirst = [...new Set(loads)].sort((a, b) => (type === 'assist' ? a - b : b - a));
  const half = loads.length / 2;
  const exact = hardestFirst.find(w => loads.filter(x => x === w).length >= half);
  return exact ?? hardestFirst.find(w => loads.filter(x => x === w || isHarder(x, w, type)).length >= half);
}

// Sessions that may drive a suggestion: same slot first, otherwise any other slot.
export function relevantSessions(history, exKey, slotId, type) {
  const usable = history.filter(h => h.exKey === exKey && !h.recheck && lastLoad(h.sets, type) != null);
  const same = usable.filter(h => slotId && h.slotId === slotId);
  return same.length ? same : usable;
}

function toppedRange(entry) {
  if (!entry.groups) return false;
  const byKey = new Map(entry.sets.filter(s => s.key).map(s => [s.key, s]));
  const everySetTopped = prescribedSets(entry.groups).every(({ key, group }) => {
    const s = byKey.get(key);
    return s && s.r != null && s.r >= repRange(group)[1];
  });
  return everySetTopped && !entry.sets.some(s => belowTarget(s.rir, s.group.rir));
}
const fellShort = entry => entry.sets.some(s => s.group && s.r != null && s.r < repRange(s.group)[0]);

// ---------- accessory suggestion ----------

// Returns { load, kind, reason }. load is null when there is no number to show;
// for bodyweight exercises 0 means "no added load".
export function suggestAccessory({ history, exKey, ex, slotId, step, recheck, startHint, rir }) {
  const type = ex.load;
  const assist = type === 'assist';
  const sessions = relevantSessions(history, exKey, slotId, type);
  const last = sessions[sessions.length - 1];
  if (!last) {
    return {
      load: null, kind: 'none',
      reason: startHint != null
        ? `First time. Start near ${startHint} lb and adjust.`
        : `Pick a weight that leaves ${rir} reps in reserve.`,
    };
  }
  const load = lastLoad(last.sets, type);
  const unloaded = type === 'bodyweight' && load === 0;

  if (recheck) {
    if (unloaded) return { load: 0, kind: 'light', reason: 'Light week. Bodyweight only.' };
    const lighter = assist
      ? Math.max(load, roundTo(load * 1.1, step))
      : Math.min(load, roundTo(load * 0.9, step) || load);
    return { load: lighter, kind: 'light', reason: `Light week, eased from ${load} lb.` };
  }

  if (toppedRange(last)) {
    if (assist && load === 0) {
      return { load: 0, kind: 'graduate', reason: 'Topped the range with no assistance. Time to swap to Pull-up.' };
    }
    if (assist) {
      const next = clean(Math.max(0, load - step));
      return { load: next, kind: 'up', reason: `Topped the range, ${clean(load - next)} lb less assistance.` };
    }
    return {
      load: clean(load + step), kind: 'up',
      reason: unloaded ? `Topped the range, add ${step} lb.` : `Topped the range, up ${step} lb.`,
    };
  }

  const before = sessions[sessions.length - 2];
  if (before && fellShort(last) && fellShort(before) && lastLoad(before.sets, type) === load && !unloaded) {
    if (assist) {
      return {
        load: clean(Math.max(roundTo(load * 1.1, step), load + step)), kind: 'down',
        reason: 'Short of the range twice, so a little more assistance.',
      };
    }
    const next = clean(Math.min(roundTo(load * 0.9, step), load - step));
    if (next > 0 || type === 'bodyweight') {
      return { load: Math.max(0, next), kind: 'down', reason: 'Short of the range twice, so back off and rebuild.' };
    }
  }
  return {
    load, kind: 'same',
    reason: unloaded ? 'Bodyweight again, aim for more reps.' : 'Same load, aim for more reps.',
  };
}

// ---------- main lifts ----------

// How many ticked sets came in under their RIR floor. Build weeks only.
export const hardSetCount = (groups, log) =>
  tickedSets(groups, log).filter(s => belowTarget(s.rir, s.group.rir)).length;

// Suggestion for one unticked set of a percentage lift.
export function suggestMain({ max, group, step, hardSets = 0, recheck = false }) {
  const planned = target(max, group.pct, step);
  const load = recheck || !hardSets ? planned : roundTo(planned * 0.95 ** hardSets, step);
  return { load, planned, cut: load < planned };
}

const isEstimateSet = s =>
  s.ok && s.w > 0 && s.r >= 1 && s.r <= 6 && s.rir != null && s.rir >= 0 && s.rir <= 3 && s.group?.role !== 'step';

// Best estimated max among ticked sets, as { est, set } or null.
export function bestEstimate(sets) {
  let best = null;
  for (const s of sets) {
    if (!isEstimateSet(s)) continue;
    const est = estMax(s.w, s.r, s.rir);
    if (est != null && (!best || est > best.est)) best = { est, set: { w: s.w, r: s.r, rir: s.rir } };
  }
  return best;
}

// Estimated max per finished session for one lift. Swapped sets never count.
export function liftTrend(history, lift) {
  const bySession = new Map();
  for (const h of history) {
    if (h.lift !== lift || h.swapped) continue;
    const best = bestEstimate(h.sets);
    if (!best) continue;
    const id = `${h.block}/${h.key}`;
    const seen = bySession.get(id);
    if (!seen || best.est > seen.est) {
      bySession.set(id, { est: best.est, set: best.set, date: h.date, at: h.at, block: h.block, key: h.key, week: h.week, day: h.day, recheck: h.recheck });
    }
  }
  return [...bySession.values()];
}

const round5 = n => Math.round(n / 5) * 5;

// Compares the last two sessions with the current max. `since` is when the max
// was last set, so one pair of sessions cannot raise the same max twice.
// Returns { kind: 'raise', to, avg, id } | { kind: 'below', avg, id } | null.
export function maxAdvice(history, lift, currentMax, { block, since = '' } = {}) {
  if (!(currentMax > 0)) return null;
  const points = liftTrend(history, lift)
    .filter(p => !p.recheck && (!block || p.block === block) && p.at > since)
    .slice(-2);
  if (points.length < 2) return null;
  const avg = round1((points[0].est + points[1].est) / 2);
  const id = `${points[1].block}/${points[1].key}`;
  if (avg >= currentMax * 1.025) {
    const cap = currentMax * 1.05;
    let to = round5(avg);
    if (to > cap) to = Math.floor(cap / 5) * 5;
    if (to <= currentMax) to = Math.floor(Math.min(avg, cap) * 10) / 10; // small maxes, where 5 lb is too coarse
    return { kind: 'raise', to, avg, id };
  }
  if (avg <= currentMax * 0.95) return { kind: 'below', avg, id };
  return null;
}

// Recheck week: compares the top set (and one optional extra) with the old max.
export function recheckResult(groups, log, oldMax) {
  const top = tickedSets(groups, log).filter(s => s.group.role === 'top');
  if (!top.length) return null;
  const best = bestEstimate(top);
  const last = top[top.length - 1];
  return {
    old: oldMax,
    new: best ? best.est : null,
    set: best ? best.set : { w: last.w, r: last.r, rir: last.rir },
    offerExtra: !(log.extra || []).length && last.rir != null && last.rir >= 2,
  };
}

// ---------- bests and accessory trend ----------

// Top load per finished session for one exercise.
export function loadTrend(history, exKey, type) {
  const bySession = new Map();
  for (const h of history) {
    if (h.exKey !== exKey) continue;
    for (const s of h.sets) {
      const w = loadOf(s, type);
      if (w == null) continue;
      const id = `${h.block}/${h.key}`;
      const seen = bySession.get(id);
      if (!seen || isHarder(w, seen.load, type)) {
        bySession.set(id, { load: w, reps: s.r, date: h.date, at: h.at, block: h.block, key: h.key, week: h.week, day: h.day });
      }
    }
  }
  return [...bySession.values()];
}

// New bests in one finished session, compared with everything finished before it.
export function newBests(history, block, key, catalog, liftNames) {
  const here = history.filter(h => h.block === block && h.key === key);
  if (!here.length) return [];
  const earlier = history.filter(h => h.at < here[0].at);
  const out = [];
  const lifts = new Set(here.filter(h => h.lift && !h.swapped).map(h => h.lift));
  for (const lift of lifts) {
    const now = liftTrend(here, lift)[0];
    const past = liftTrend(earlier, lift);
    if (now && past.length && now.est > Math.max(...past.map(p => p.est))) {
      out.push({ name: liftNames[lift] || lift, text: `estimated max ${now.est} lb` });
    }
  }
  const others = new Set(here.filter(h => !h.lift || h.swapped).map(h => h.exKey));
  for (const exKey of others) {
    const ex = catalog[exKey];
    if (!ex) continue;
    const now = loadTrend(here, exKey, ex.load)[0];
    const past = loadTrend(earlier, exKey, ex.load);
    if (now && past.length && past.every(p => isHarder(now.load, p.load, ex.load))) {
      out.push({ name: ex.name, text: ex.load === 'assist' ? `down to ${now.load} lb assistance` : `${now.load} lb` });
    }
  }
  return out;
}

// ---------- what to do next ----------

const settled = s => s && (s.status === 'done' || s.status === 'skipped');

// { type: 'active' | 'day', week, day }
// { type: 'choice', week, optional: [days], last: bool }  core days of `week` are finished
// { type: 'complete' }
export function nextUp(block, logs = {}) {
  const active = Object.entries(logs)
    .filter(([, s]) => s.status === 'active')
    .sort((a, b) => cmp(b[1].startedAt || '', a[1].startedAt || ''));
  if (active.length) return { type: 'active', ...parseKey(active[0][0]) };

  const core = block.days.filter(d => !d.optional);
  const optional = block.days.filter(d => d.optional);
  const startedAfter = week => Object.keys(logs).some(k => parseKey(k).week > week);
  for (let week = 1; week <= block.weeks; week++) {
    const day = core.find(d => !settled(logs[sessionKey(week, d.day)]));
    if (day) return { type: 'day', week, day: day.day };
    const open = optional.filter(d => !settled(logs[sessionKey(week, d.day)]));
    if (open.length && !startedAfter(week)) {
      return { type: 'choice', week, optional: open.map(d => d.day), last: week === block.weeks };
    }
  }
  return { type: 'complete' };
}

// The max that applied at a given moment, so old sessions keep the targets they were done with.
export function maxAt(state, blockId, lift, at) {
  const later = at && state.maxHistory
    .filter(h => h.block === blockId && h.lift === lift && h.from != null && (h.at || h.date) > at)
    .sort((a, b) => cmp(a.at || a.date, b.at || b.date))[0];
  return later ? later.from : state.maxes[blockId]?.[lift] ?? null;
}
