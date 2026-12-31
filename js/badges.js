// Works out every badge from the saved log. Pure: no DOM, no storage.
// Nothing here is saved, so correcting a set also corrects the badges.
import * as E from './engine.js';

const HOUR_EARLY = [4, 8]; // from 4 am until 8 am
const HOUR_LATE = [20, 4]; // from 8 pm until 4 am
const DAYS_AWAY = 10;
const WHALE = 300000;

// Exercise families, matched by name so that new blocks need no code change.
const FAMILY = {
  hipThrust: /hip thrust/i,
  curl: /(hamstring|leg) curl/i,
  squat: /^(?!.*split).*squat/i,
  sumo: /sumo/i,
  stepUp: /step-?\s?up/i,
  abduction: /abduction|lateral walk/i,
  row: /\brows?\b/i,
  abs: /crunch|(knee|leg) raise|sit-?up|plank|ab wheel|dead bug|pallof/i,
};
const PULL_UP = /^(weighted )?(pull|chin)-?\s?ups?\b/i;
const TIMED = /plank|seconds/i; // seconds are logged as reps, so leave them out of rep totals

// Order here is the order on the Badges tab. Each has a `unit` for its progress line, or a short `tip`.
export const BADGES = [
  { id: 'leopard', name: 'Baby Leopard', how: 'Finish your first workout', once: true, tip: 'First workout' },
  { id: 'clover', name: 'Lucky Four', how: 'Finish every core day in one week', tip: 'Every core day' },
  { id: 'cupcake', name: 'Perfect Ten', how: 'Finish 10 workouts', unit: 'workouts' },
  { id: 'cherry', name: 'Cherry on Top', how: 'Finish an optional day', tip: 'An optional day' },
  { id: 'bee', name: 'Halfway Honey', how: 'Finish the halfway week of a block', tip: 'Halfway week' },
  { id: 'crown', name: 'Block Queen', how: 'Finish every core workout in a block', unit: 'workouts' },
  { id: 'moon', name: 'Beauty Sleep', how: 'Finish the light recheck week', tip: 'Recheck week' },
  { id: 'whale', name: 'Whale Done', how: 'Lift 300,000 lb in total, as heavy as a blue whale', unit: 'lb' },
  { id: 'star', name: 'Shooting Star', how: 'Set a new best in a workout', tip: 'A new best' },
  { id: 'heart', name: 'Strong Heart', how: 'Raise a max', tip: 'Raise a max' },
  { id: 'gem', name: 'Triple Gem', how: 'Set a new best on every main lift in one block', unit: 'lifts' },
  { id: 'peach', name: 'Just Peachy', how: 'Log 25 hip thrust sets', unit: 'sets' },
  { id: 'cloud', name: 'Light as a Cloud', how: 'Use 20 lb less help on assisted pull-ups', unit: 'lb' },
  { id: 'butterfly', name: 'Social Butterfly', how: 'Do a pull-up with no assistance', once: true, tip: 'No assistance' },
  { id: 'cookie', name: 'Smart Cookie', how: 'Tick every set and log its Reps in Reserve, with none harder than planned', tip: 'RIR on every set' },
  { id: 'donut', name: 'The Whole Donut', how: 'Tick every set in a workout', tip: 'Every set ticked' },
  { id: 'turtle', name: 'Rep-tile', how: 'Do 1,000 reps', unit: 'reps' },
  { id: 'hamster', name: 'Little Hammy', how: 'Log 15 hamstring curl sets', unit: 'sets' },
  { id: 'frog', name: 'Hop to It', how: 'Log 15 squat sets', unit: 'sets' },
  { id: 'panda', name: 'Sumo Panda', how: 'Log 15 sumo deadlift sets', unit: 'sets' },
  { id: 'bunny', name: 'Bunny Hop', how: 'Log 15 step-up sets', unit: 'sets' },
  { id: 'crab', name: 'Side Hustle', how: 'Log 25 hip abduction sets', unit: 'sets' },
  { id: 'boat', name: 'Row Your Boat', how: 'Log 15 row sets', unit: 'sets' },
  { id: 'apple', name: 'Apple Core', how: 'Log 25 ab sets', unit: 'sets' },
  { id: 'kitty', name: 'Comeback Kitty', how: 'Come back after 10 or more days away', tip: 'After 10 days away' },
  { id: 'chick', name: 'Early Chick', how: 'Start a workout before 8 am', tip: 'Before 8 am' },
  { id: 'owl', name: 'Night Owl', how: 'Start a workout after 8 pm', tip: 'After 8 pm' },
  { id: 'strawberry', name: 'Berry Good Week', how: 'Finish every day in one week, optional days too', tip: 'A full week' },
];

const between = (h, [from, to]) => (from < to ? h >= from && h < to : h >= from || h < to);
// The hour is saved with newer workouts, so travel cannot change it later.
const startHour = s => (Number.isInteger(s.hour) ? s.hour : s.startedAt ? new Date(s.startedAt).getHours() : null);
const dayNumber = date => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86400000;

// Finished workouts with at least one ticked set, oldest first.
function finished(state, history) {
  const withSets = new Set(history.map(h => `${h.block}/${h.key}`));
  return Object.entries(state.logs).flatMap(([id, logs]) => (state.blocks[id] ? Object.entries(logs) : [])
    .filter(([key]) => withSets.has(`${id}/${key}`))
    .map(([key, s]) => ({ id: `${id}/${key}`, block: state.blocks[id], key, ...E.parseKey(key), s })))
    .sort((a, b) => ((a.s.finishedAt || a.s.date) < (b.s.finishedAt || b.s.date) ? -1 : 1));
}

// Were all planned sets ticked, and did every ticked set have a fair RIR?
function setCheck({ block, week, day, s }) {
  let all = true;
  let rir = true;
  for (const slot of E.findDay(block, day).slots) {
    const groups = E.groupsFor(slot, week);
    const log = s.slots[slot.id];
    const ticked = log ? E.tickedSets(groups, log) : [];
    if (!slot.optional && ticked.filter(x => x.key).length < E.prescribedSets(groups).length) all = false;
    if (ticked.some(x => x.rir == null || E.belowTarget(x.rir, x.group.rir))) rir = false;
  }
  for (const a of s.added) if (a.sets.some(x => x.ok && x.rir == null)) rir = false;
  return { all, rir: all && rir };
}

// Returns { id: { count, have, goal } }. `have` of `goal` is progress to the next win.
export function countBadges(state) {
  const history = E.buildHistory(state);
  const workouts = finished(state, history);
  const doneKeys = new Set(workouts.map(w => w.id));
  const out = {};
  const put = (id, count, have, goal) => { out[id] = { count, have, goal }; };
  const every = (id, total, goal) => put(id, Math.floor(total / goal), Math.floor(total % goal), goal);

  put('leopard', workouts.length ? 1 : 0);
  every('cupcake', workouts.length, 10);

  // ---------- weeks and blocks ----------
  const n = { clover: 0, cherry: 0, bee: 0, crown: 0, moon: 0, strawberry: 0, gem: 0 };
  let crownHave = 0, crownGoal = 0;
  for (const [id, block] of Object.entries(state.blocks)) {
    const did = (week, d) => doneKeys.has(`${id}/${E.sessionKey(week, d.day)}`);
    const core = block.days.filter(d => !d.optional);
    const optional = block.days.filter(d => d.optional);
    let coreDone = 0;
    for (let week = 1; week <= block.weeks; week++) {
      const done = core.filter(d => did(week, d)).length;
      const extra = optional.filter(d => did(week, d)).length;
      coreDone += done;
      n.cherry += extra;
      if (done < core.length) continue;
      n.clover++;
      if (week === Math.ceil(block.weeks / 2)) n.bee++;
      if (E.isRecheck(block, week)) n.moon++;
      if (optional.length && extra === optional.length) n.strawberry++;
    }
    const all = core.length * block.weeks;
    if (coreDone === all) n.crown++;
    if (id === state.activeBlock) [crownHave, crownGoal] = [coreDone % all, all];
  }

  // ---------- new bests ----------
  let stars = 0;
  const bestLifts = {};
  for (const w of workouts) {
    // Passing objects as names tells a main lift apart from other exercises.
    const lifts = Object.fromEntries(Object.keys(w.block.lifts).map(k => [k, { lift: k }]));
    const bests = E.newBests(history, w.block.id, w.key, w.block.exercises, lifts);
    if (bests.length) stars++;
    for (const b of bests) if (b.name.lift) (bestLifts[w.block.id] ||= new Set()).add(b.name.lift);
  }
  const liftCount = id => Object.keys(state.blocks[id].lifts).length;
  for (const [id, set] of Object.entries(bestLifts)) if (set.size === liftCount(id)) n.gem++;
  put('star', stars);
  const active = state.activeBlock;
  const gems = bestLifts[active]?.size || 0;
  put('gem', n.gem, active ? gems % liftCount(active) : 0, active ? liftCount(active) : 0);
  for (const id of ['clover', 'cherry', 'bee', 'moon', 'strawberry']) put(id, n[id]);
  put('crown', n.crown, crownHave, crownGoal);
  put('heart', state.maxHistory.filter(h => h.from != null && h.to > h.from).length);

  // ---------- sets, reps and weight ----------
  const sets = Object.fromEntries(Object.keys(FAMILY).map(k => [k, 0]));
  let reps = 0, weight = 0, butterfly = 0, firstHelp = null, leastHelp = null;
  for (const h of history) {
    const { exercises } = state.blocks[h.block];
    const slot = h.slotId && E.findDay(state.blocks[h.block], h.day).slots.find(s => s.id === h.slotId);
    const ex = exercises[h.exKey];
    const name = ex ? ex.name : h.exKey.replace(/^name:/, '');
    const type = ex ? ex.load : 'bar';
    // A swap keeps counting for the exercise it stood in for.
    const names = h.swapped ? [name, exercises[slot.ex].name] : [name];
    for (const k in FAMILY) if (names.some(x => FAMILY[k].test(x))) sets[k] += h.sets.length;
    if (!TIMED.test(name)) {
      const sides = ex?.perSide ? 2 : 1;
      const hands = type === 'db' ? 2 : 1;
      for (const s of h.sets) {
        reps += (s.r || 0) * sides;
        if (type !== 'assist') weight += (s.w || 0) * (s.r || 0) * sides * hands;
      }
    }
    const free = PULL_UP.test(name) && type !== 'assist';
    if (h.sets.some(s => s.r > 0 && (free || (type === 'assist' && s.w === 0)))) butterfly = 1;
    if (type === 'assist' || free) {
      const help = free ? 0 : E.loadTrend([h], h.exKey, type)[0]?.load;
      if (help != null) {
        firstHelp ??= help;
        leastHelp = Math.min(leastHelp ?? help, help);
      }
    }
  }
  every('peach', sets.hipThrust, 25);
  every('hamster', sets.curl, 15);
  every('frog', sets.squat, 15);
  every('panda', sets.sumo, 15);
  every('bunny', sets.stepUp, 15);
  every('crab', sets.abduction, 25);
  every('boat', sets.row, 15);
  every('apple', sets.abs, 25);
  every('turtle', reps, 1000);
  every('whale', weight, WHALE);
  every('cloud', (firstHelp ?? 0) - (leastHelp ?? 0), 20);
  put('butterfly', butterfly);

  // ---------- single workouts ----------
  const checks = workouts.map(setCheck);
  put('donut', checks.filter(c => c.all).length);
  put('cookie', checks.filter(c => c.rir).length);
  const hours = workouts.map(w => startHour(w.s)).filter(h => h != null);
  put('chick', hours.filter(h => between(h, HOUR_EARLY)).length);
  put('owl', hours.filter(h => between(h, HOUR_LATE)).length);
  put('kitty', workouts.filter((w, i) => i && dayNumber(w.s.date) - dayNumber(workouts[i - 1].s.date) >= DAYS_AWAY).length);
  return out;
}

// Badges whose count went up, with the new count.
export const newlyWon = (before, after) =>
  BADGES.filter(b => after[b.id].count > before[b.id].count).map(b => ({ ...b, ...after[b.id] }));
