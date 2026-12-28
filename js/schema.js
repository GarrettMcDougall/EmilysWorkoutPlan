// Validates imported files. Every check returns plain-language problems.

export const LOAD_TYPES = ['bar', 'plates', 'db', 'stack', 'assist', 'bodyweight'];
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = v => typeof v === 'string' && v.trim() !== '';
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isNum = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// Pulls JSON out of a file or a pasted chat reply, with or without code fences.
export function parseText(text) {
  const raw = String(text).replace(/^\uFEFF/, '').trim();
  if (!raw) return { error: 'There is nothing to read yet.' };
  const tries = [raw];
  for (const m of raw.matchAll(/```[^\n`]*\n([\s\S]*?)```/g)) tries.push(m[1]);
  const a = raw.indexOf('{');
  const b = raw.lastIndexOf('}');
  if (a >= 0 && b > a) tries.push(raw.slice(a, b + 1));
  for (const t of tries) {
    try {
      const value = JSON.parse(t);
      if (isObj(value)) return { value };
    } catch { /* try the next reading */ }
  }
  return { error: 'This is not a block file. It may be cut off, or it may be a different kind of file.' };
}

export function validateBlock(b) {
  if (!isObj(b)) return ['The file does not contain a block.'];
  if (b.schema === 'blocklog/log@1') return ['This is a shared training log, not a new block. Send it to Claude to get the next block.'];
  if (b.schema === 'blocklog/backup@1') return ['This is a backup. Use "Restore a backup" instead.'];
  if (b.schema !== 'blocklog/block@1') return ['The file is not marked as a training block (blocklog/block@1).'];

  const p = [];
  if (!isText(b.id) || !ID.test(b.id)) p.push('The block id is missing or has characters other than letters, numbers and dashes.');
  if (!isText(b.name)) p.push('The block has no name.');
  if (!isInt(b.weeks, 1, 26)) p.push('The number of weeks is missing or is not between 1 and 26.');
  if (!Array.isArray(b.weekTypes) || b.weekTypes.length !== b.weeks || b.weekTypes.some(t => t !== 'build' && t !== 'recheck')) {
    p.push('Each week must be marked "build" or "recheck".');
  }
  if (!Array.isArray(b.weekNotes) || b.weekNotes.length !== b.weeks || b.weekNotes.some(n => typeof n !== 'string')) {
    p.push('There must be one note for each week.');
  }
  if (!isObj(b.exercises) || !Object.keys(b.exercises).length) p.push('The exercise list is missing.');
  if (!isObj(b.lifts)) p.push('The main lifts are missing.');
  if (!Array.isArray(b.days) || !b.days.length) p.push('The training days are missing.');
  if (p.length) return p;

  const exists = key => typeof key === 'string' && has(b.exercises, key);

  for (const [key, ex] of Object.entries(b.exercises)) {
    const at = `Exercise "${isObj(ex) && isText(ex.name) ? ex.name : key}"`;
    if (!ID.test(key)) p.push(`${at} has an invalid key.`);
    if (!isObj(ex)) { p.push(`${at} is not filled in.`); continue; }
    if (!isText(ex.name)) p.push(`${at} has no name.`);
    if (!LOAD_TYPES.includes(ex.load)) p.push(`${at} has an unknown load type.`);
    if (!isNum(ex.rest, 0, 1800)) p.push(`${at} has no valid rest time.`);
    if (!isNum(ex.step, 0.25, 100)) p.push(`${at} has no valid weight step.`);
    if (typeof ex.perSide !== 'boolean') p.push(`${at} does not say whether it is done one side at a time.`);
    if (typeof ex.cue !== 'string') p.push(`${at} has no cue field.`);
    if (!Array.isArray(ex.swaps)) p.push(`${at} has no swap list.`);
    else for (const s of ex.swaps) if (!exists(s)) p.push(`${at} lists a swap that does not exist: "${s}".`);
  }

  for (const [key, lift] of Object.entries(b.lifts)) {
    if (!ID.test(key) || !isObj(lift) || !isText(lift.name)) { p.push(`Main lift "${key}" is not filled in.`); continue; }
    if (!exists(lift.ex)) p.push(`Main lift "${lift.name}" points to an exercise that does not exist: "${lift.ex}".`);
  }

  if (b.maxes !== undefined) {
    if (!isObj(b.maxes)) p.push('The maxes are not in the right format.');
    else for (const [k, v] of Object.entries(b.maxes)) {
      if (!has(b.lifts, k)) p.push(`There is a max for "${k}", which is not one of the main lifts.`);
      if (!isNum(v, 1, 2000)) p.push(`The max for "${k}" is not a sensible number.`);
    }
  }

  const slotIds = new Set();
  const dayNumbers = new Set();
  b.days.forEach((d, i) => {
    const dayName = isObj(d) && isInt(d.day, 1, 14) ? `Day ${d.day}` : `Day entry ${i + 1}`;
    if (!isObj(d)) { p.push(`${dayName} is not filled in.`); return; }
    if (!isInt(d.day, 1, 14)) p.push(`${dayName} has no valid day number.`);
    else if (dayNumbers.has(d.day)) p.push(`${dayName} appears twice.`);
    dayNumbers.add(d.day);
    if (!isText(d.name)) p.push(`${dayName} has no name.`);
    if (d.optional !== undefined && typeof d.optional !== 'boolean') p.push(`${dayName} has an invalid "optional" value.`);
    if (!Array.isArray(d.slots) || !d.slots.length) { p.push(`${dayName} has no exercises.`); return; }
    d.slots.forEach((s, j) => {
      if (!isObj(s)) { p.push(`${dayName}, exercise ${j + 1} is not filled in.`); return; }
      const at = `${dayName}, exercise ${j + 1}${isText(s.id) ? ` (${s.id})` : ''}`;
      if (!isText(s.id) || !ID.test(s.id)) p.push(`${at} has no valid slot id.`);
      else if (slotIds.has(s.id)) p.push(`${at} repeats a slot id. Each one must be unique.`);
      slotIds.add(s.id);
      if (!exists(s.ex)) p.push(`${at} uses an exercise that does not exist: "${s.ex}".`);
      if (s.optional !== undefined && typeof s.optional !== 'boolean') p.push(`${at} has an invalid "optional" value.`);
      if (s.startHint !== undefined && !isNum(s.startHint, 0, 2000)) p.push(`${at} has an invalid starting weight.`);
      const hasLift = s.lift !== undefined;
      if (hasLift && (typeof s.lift !== 'string' || !has(b.lifts, s.lift))) p.push(`${at} uses a main lift that does not exist: "${s.lift}".`);
      else if (hasLift && isObj(b.lifts[s.lift]) && b.lifts[s.lift].ex !== s.ex) p.push(`${at} is tied to the ${b.lifts[s.lift].name} max but uses a different exercise.`);
      if (!Array.isArray(s.rx) || s.rx.length !== b.weeks) { p.push(`${at} needs one prescription for each of the ${b.weeks} weeks.`); return; }
      s.rx.forEach((groups, w) => {
        const wk = `${at}, week ${w + 1}`;
        if (!Array.isArray(groups) || !groups.length) { p.push(`${wk} has no sets.`); return; }
        for (const g of groups) {
          if (!isObj(g)) { p.push(`${wk} has a set group that is not filled in.`); continue; }
          if (!isInt(g.sets, 1, 8)) p.push(`${wk}: sets must be 1 to 8.`);
          const okReps = Array.isArray(g.reps)
            ? g.reps.length === 2 && g.reps.every(r => isInt(r, 1, 600)) && g.reps[0] <= g.reps[1]
            : isInt(g.reps, 1, 600);
          if (!okReps) p.push(`${wk}: reps must be a number or a low and high number.`);
          if (!isNum(g.rir, 0, 5)) p.push(`${wk}: reps in reserve must be 0 to 5.`);
          if (g.pct !== undefined && !isNum(g.pct, 0.4, 1)) p.push(`${wk}: the percentage must be between 0.4 and 1.`);
          if (hasLift && g.pct === undefined) p.push(`${wk}: a main lift needs a percentage.`);
          if (!hasLift && g.pct !== undefined) p.push(`${wk}: there is a percentage but no main lift.`);
          if (g.role !== undefined && g.role !== 'step' && g.role !== 'top') p.push(`${wk}: unknown set role "${g.role}".`);
        }
      });
    });
  });
  if (!b.days.some(d => isObj(d) && !d.optional)) p.push('At least one day must not be optional.');
  return p;
}

// ---------- logs ----------

const okSet = s => isObj(s)
  && (s.w === null || isNum(s.w, 0, 5000)) && (s.r === null || isInt(s.r, 0, 9999))
  && (s.rir === null || isInt(s.rir, 0, 4)) && typeof s.ok === 'boolean';

function sessionProblem(key, s, block) {
  const m = /^w(\d+)d(\d+)$/.exec(key);
  const day = m && block.days.find(d => d.day === +m[2]);
  if (!day || +m[1] < 1 || +m[1] > block.weeks) return 'belongs to a day that is not in the block';
  if (!isObj(s) || !['active', 'done', 'skipped'].includes(s.status)) return 'has no valid status';
  if (typeof s.date !== 'string' || !DATE.test(s.date)) return 'has no valid date';
  for (const t of [s.startedAt, s.finishedAt]) if (t != null && (typeof t !== 'string' || Number.isNaN(Date.parse(t)))) return 'has an invalid time';
  if (typeof s.note !== 'string' || !isObj(s.slots) || !Array.isArray(s.added)) return 'is incomplete';
  for (const [id, slot] of Object.entries(s.slots)) {
    if (!day.slots.some(x => x.id === id)) return 'has an exercise that is not in that day';
    if (!isObj(slot) || !isObj(slot.sets) || !Array.isArray(slot.extra)) return 'has an incomplete exercise';
    if (slot.swap !== null && !(typeof slot.swap === 'string' && has(block.exercises, slot.swap))) return 'has a swap that does not exist';
    if (Object.keys(slot.sets).some(k => !/^\d+\.\d+$/.test(k))) return 'has a set in the wrong place';
    if (![...Object.values(slot.sets), ...slot.extra].every(okSet)) return 'has a set that cannot be read';
  }
  for (const a of s.added) {
    if (!isObj(a) || !isText(a.id) || !ID.test(a.id) || !isText(a.name) || !Array.isArray(a.sets) || !a.sets.every(okSet)) return 'has an added exercise that cannot be read';
    if (a.ex !== null && !(typeof a.ex === 'string' && has(block.exercises, a.ex))) return 'has an added exercise that does not exist';
  }
  return null;
}

function logProblems(logs, block) {
  if (!isObj(logs)) return [`The log for ${block.name} is missing.`];
  return Object.entries(logs).flatMap(([key, s]) => {
    const why = sessionProblem(key, s, block);
    return why ? [`${block.name}, session ${key} ${why}.`] : [];
  });
}

export function validateLog(f) {
  if (!isObj(f) || f.schema !== 'blocklog/log@1') return ['This is not a shared training log.'];
  const p = validateBlock(f.block);
  return p.length ? p : logProblems(f.log, f.block);
}

export function validateBackup(f) {
  if (isObj(f) && f.schema === 'blocklog/block@1') return ['This is a training block. Use "Load a new block" instead.'];
  if (isObj(f) && f.schema === 'blocklog/log@1') return ['This is a shared training log, not a backup. A backup file name starts with "block-backup".'];
  if (!isObj(f) || f.schema !== 'blocklog/backup@1' || !isObj(f.state)) return ['This is not a Block Log backup.'];
  return validateState(f.state);
}

export function validateState(s) {
  if (!isObj(s)) return ['The saved data cannot be read.'];
  if (s.v !== 1) return ['This backup was made by a different version of the app. Update the app and try again.'];
  if (!isObj(s.blocks) || !isObj(s.logs) || !isObj(s.maxes) || !isObj(s.settings) || !Array.isArray(s.maxHistory)) return ['The backup is incomplete.'];
  const p = [];
  if (!has(s.blocks, s.activeBlock)) p.push('The current block is missing.');
  for (const [id, block] of Object.entries(s.blocks)) {
    const bad = validateBlock(block);
    if (bad.length) { p.push(...bad); continue; }
    if (block.id !== id) p.push(`${block.name} is stored under the wrong id.`);
    if (has(s.logs, id)) p.push(...logProblems(s.logs[id], block));
  }
  for (const id of Object.keys(s.logs)) if (!has(s.blocks, id)) p.push('There is a log for a block that is not in the file.');
  for (const m of Object.values(s.maxes)) {
    if (!isObj(m) || !Object.values(m).every(v => isNum(v, 1, 2000))) p.push('The maxes cannot be read.');
  }
  if (!s.maxHistory.every(h => isObj(h) && isText(h.date) && isText(h.lift) && isNum(h.to, 1, 2000) && (h.from === null || isNum(h.from, 1, 2000)))) p.push('The max history cannot be read.');
  const st = s.settings;
  if (![1.25, 2.5].includes(st.smallPlate) || typeof st.sound !== 'boolean' || !isObj(st.steps) || !Object.values(st.steps).every(v => isNum(v, 0.25, 100))) p.push('The settings cannot be read.');
  if (s.lastBackupAt !== null && (typeof s.lastBackupAt !== 'string' || Number.isNaN(Date.parse(s.lastBackupAt)))) p.push('The backup date cannot be read.');
  return p;
}
