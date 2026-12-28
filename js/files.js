// Builds the files that leave the phone, and hands them to the share sheet.
import {
  buildHistory, findDay, groupsFor, isSwapped, liftTrend, maxAt, performedEx, prescribedSets,
  recheckResult, repRange, sessionKey, stepFor, target,
} from './engine.js';
import { localDate } from './store.js';

export const FOR_CLAUDE = `This is a finished training block from a workout log app. Review it, then write the next block.

Lifter: 7 years of lifting, no injuries, trains 4 to 5 days a week in a full commercial gym, sessions about 60 minutes. Loads are in lb.

Goals, in order: grow glute max and glute med; limit quad growth; tone hamstrings, back and abs; avoid adding arm size.

Enjoys: step-ups, cable kickbacks, sumo deadlift, squat, T-bar row, barbell overhead press, hamstring curl, RDL, hip thrust, assisted pull-ups.

Rules for the next block:
- Four core days plus an optional fifth for glutes and abs, done in order rather than on fixed weekdays.
- Weekly sets on the four core days: about 16 to 20 for glute max, 10 to 13 for glute med, 10 to 12 for hamstrings, 12 for back, 6 or more for abs. Keep quads at 6 or fewer.
- Squat once a week with at least 3 reps in reserve. Step-ups stay glute-focused.
- No direct arm work. Bench stays light and optional.
- Last week is a light recheck of hip thrust, squat and sumo.
- \`rir\` is the minimum reps in reserve. For \`assist\` exercises, a lower load is harder.

Look at: estimated max changes, sets logged below the target RIR, skipped days and sets, stalled accessories, swaps, and notes. Start with a short summary of what worked and what you would change. Then return a complete file in the same format as \`block\` in this file (\`blocklog/block@1\`), with a new \`id\`, updated \`maxes\`, and the same slot ids where the exercise and rep range are unchanged. Name it after its id, for example \`block-02.json\`. Check that every exercise and swap key exists and that each \`rx\` has one entry per week.`;

export const repText = group => repRange(group).filter((r, i, a) => !i || r !== a[0]).join('-');
export const rirText = rir => (rir === 4 ? '4+' : String(rir));

// One set as text, such as "200x6" or "BW+5x12".
export function setText(s, type) {
  const load = type === 'bodyweight' ? (s.w ? `BW+${s.w}` : 'BW') : s.w ?? '?';
  return `${load}x${s.r ?? '?'}`;
}
const withRir = (s, type) => setText(s, type) + (s.rir == null ? '' : ` @${rirText(s.rir)}`);

function slotLine(state, block, week, slot, log, at) {
  const swapped = isSwapped(slot, log);
  const exKey = performedEx(slot, log);
  const ex = block.exercises[exKey];
  const name = slot.lift && !swapped ? block.lifts[slot.lift].name : ex.name;
  const label = name
    + (swapped ? ` (swapped from ${block.exercises[slot.ex].name})` : '')
    + (ex.load === 'assist' ? ' (load is assistance)' : '')
    + (ex.perSide ? ' (each side)' : '')
    + (slot.optional ? ' (optional)' : '');
  const groups = groupsFor(slot, week);
  const max = slot.lift && maxAt(state, block.id, slot.lift, at);
  const plan = groups.map(g => {
    const load = max && !swapped ? ` @${target(max, g.pct, stepFor(exKey, ex, state.settings))}` : '';
    return `${g.sets}x${repText(g)}${load}, RIR ${g.rir}${g.role === 'step' ? ' build-up' : g.role === 'top' ? ' top set' : ''}`;
  }).join('; ');
  const results = prescribedSets(groups).map(({ key }) => {
    const s = log?.sets[key];
    return s?.ok ? withRir(s, ex.load) : 'not done';
  });
  for (const s of log?.extra || []) if (s.ok) results.push(`${withRir(s, ex.load)} (extra)`);
  return `${label} | ${plan} | ${results.every(r => r === 'not done') ? 'not done' : results.join(', ')}`;
}

export function recheckResults(state, block) {
  const out = {};
  for (const [key, session] of Object.entries(state.logs[block.id] || {})) {
    if (session.status !== 'done') continue;
    const [week, day] = key.match(/\d+/g).map(Number);
    if (block.weekTypes[week - 1] !== 'recheck') continue;
    for (const slot of findDay(block, day).slots) {
      const log = session.slots[slot.id];
      if (!slot.lift || !log || isSwapped(slot, log)) continue;
      const r = recheckResult(groupsFor(slot, week), log, maxAt(state, block.id, slot.lift, session.finishedAt));
      if (r) out[slot.lift] = { old: r.old, new: r.new, set: r.set };
    }
  }
  return out;
}

export function buildSummary(state, blockId) {
  const block = state.blocks[blockId];
  const logs = state.logs[blockId] || {};
  const maxes = state.maxes[blockId] || {};
  const lines = [`${block.name} (${block.id}), ${block.weeks} weeks`];
  lines.push(`Maxes (lb): ${Object.entries(maxes).map(([k, v]) => `${block.lifts[k]?.name || k} ${v}`).join(', ')}`);
  for (const h of state.maxHistory.filter(x => x.block === blockId)) {
    lines.push(`Max change ${h.date}: ${block.lifts[h.lift]?.name || h.lift} ${h.from ?? 'none'} to ${h.to}${h.reason ? ` (${h.reason})` : ''}`);
  }
  const history = buildHistory({ blocks: state.blocks, logs: { [blockId]: logs } });
  for (const [key, lift] of Object.entries(block.lifts)) {
    const points = liftTrend(history, key);
    if (points.length) lines.push(`Estimated max, ${lift.name}: ${points.map(p => `W${p.week}D${p.day} ${p.est}`).join(', ')}`);
  }
  for (const [key, r] of Object.entries(recheckResults(state, block))) {
    lines.push(`Recheck, ${block.lifts[key].name}: old max ${r.old}, new estimate ${r.new ?? 'not available'} from ${withRir(r.set, 'bar')}`);
  }
  lines.push('', 'Set format is load x reps @ reps in reserve. "?" means it was left blank.');
  for (let week = 1; week <= block.weeks; week++) {
    for (const day of block.days) {
      const s = logs[sessionKey(week, day.day)];
      const title = `W${week} D${day.day} ${day.name}${day.optional ? ' (optional)' : ''}`;
      if (!s) { lines.push('', `${title} | not started`); continue; }
      if (s.status === 'skipped') { lines.push('', `${title} | ${s.date} | skipped`); continue; }
      lines.push('', `${title} | ${s.date} | ${s.status === 'done' ? 'finished' : 'not finished'}`);
      for (const slot of day.slots) lines.push(slotLine(state, block, week, slot, s.slots[slot.id], s.finishedAt));
      for (const a of s.added) {
        const type = a.ex ? block.exercises[a.ex].load : 'bar';
        lines.push(`${a.name} (added) | | ${a.sets.filter(x => x.ok).map(x => withRir(x, type)).join(', ') || 'not done'}`);
      }
      if (s.note.trim()) lines.push(`Note: ${s.note.trim()}`);
    }
  }
  return lines.join('\n');
}

export function logFile(state, blockId, now = new Date()) {
  const block = state.blocks[blockId];
  return {
    name: `block-log_${blockId}_${localDate(now)}.json`,
    text: JSON.stringify({
      schema: 'blocklog/log@1',
      exportedAt: now.toISOString(),
      forClaude: FOR_CLAUDE,
      summary: buildSummary(state, blockId),
      block,
      maxes: state.maxes[blockId],
      maxHistory: state.maxHistory.filter(h => h.block === blockId),
      recheck: recheckResults(state, block),
      log: state.logs[blockId] || {},
    }, null, 1),
  };
}

// The backup carries its own date, so the state after a restore matches the phone it came from.
export function backupFile(state, now = new Date()) {
  const at = now.toISOString();
  return {
    at,
    name: `block-backup_${localDate(now)}.json`,
    text: JSON.stringify({ schema: 'blocklog/backup@1', exportedAt: at, state: { ...state, lastBackupAt: at } }),
  };
}

const asFile = (file, txt) => (txt
  ? new File([file.text], file.name.replace(/\.json$/, '.txt'), { type: 'text/plain' })
  : new File([file.text], file.name, { type: 'application/json' }));
export function canShare(file, txt) {
  try { return !!navigator.canShare?.({ files: [asFile(file, txt)] }); } catch { return false; }
}

// Call directly from a tap. Resolves to 'shared', 'cancelled', 'downloaded' or 'failed'.
export async function shareFile(file, { txt } = {}) {
  const asText = txt ?? !canShare(file, false);
  if (!canShare(file, asText)) return txt ? 'failed' : downloadFile(file);
  try {
    await navigator.share({ files: [asFile(file, asText)] });
    return 'shared';
  } catch (e) {
    return e.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

export function downloadFile(file) {
  const url = URL.createObjectURL(asFile(file, false));
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}

export async function copyText(file) {
  try {
    await navigator.clipboard.writeText(file.text);
    return true;
  } catch {
    return false;
  }
}
