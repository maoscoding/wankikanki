// Spaced-repetition scheduler. Written from scratch to follow the behaviour of
// Anki's v3 scheduler with FSRS switched on (see HOW-ANKI-WORKS.md).
// The FSRS-6 formulas and default weights come from open-spaced-repetition/fsrs-rs
// (BSD-3-Clause). No Anki code is included.
(function (root) {
  'use strict';

  const DAY = 86400;
  const WEIGHTS = [
    0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796,
    1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
  ];
  const DEFAULTS = {
    retention: 0.9,          // chance of remembering a card when it comes due
    learn: [1, 10],          // minutes
    relearn: [10],           // minutes
    maxInterval: 36500,      // days
    leech: 8,                // lapses before a card is flagged
    rollover: 4,             // a new study day starts at 4am
    learnAhead: 20 * 60,     // seconds
    reviewsPerDay: 200,
    newPerDay: {},           // by deck id
  };

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  // ---- memory model ----

  const curve = (w) => Math.exp(Math.log(0.9) / -w[20]) - 1;

  function retrievability(days, stability, w = WEIGHTS) {
    return Math.pow((days / stability) * curve(w) + 1, -w[20]);
  }

  function intervalFor(stability, retention, w = WEIGHTS) {
    return (stability / curve(w)) * (Math.pow(retention, -1 / w[20]) - 1);
  }

  const startDifficulty = (rating, w) => w[4] - Math.exp(w[5] * (rating - 1)) + 1;

  // memory: {s, d} or null for a card never seen. rating: 1 again .. 4 easy.
  function nextMemory(memory, rating, days, w = WEIGHTS) {
    if (!memory) {
      return { s: w[rating - 1], d: clamp(startDifficulty(rating, w), 1, 10) };
    }
    const s = clamp(memory.s, 0.001, 36500);
    const d = clamp(memory.d, 1, 10);
    let next;
    if (days === 0) {
      let gain = Math.exp(w[17] * (rating - 3 + w[18])) * Math.pow(s, -w[19]);
      if (rating >= 3) gain = Math.max(1, gain);
      next = s * gain;
    } else {
      const r = retrievability(days, s, w);
      if (rating === 1) {
        const forgot = w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp((1 - r) * w[14]);
        next = Math.min(forgot, s / Math.exp(w[17] * w[18]));
      } else {
        const hard = rating === 2 ? w[15] : 1;
        const easy = rating === 4 ? w[16] : 1;
        next = s * (Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp((1 - r) * w[10]) - 1) * hard * easy + 1);
      }
    }
    const moved = d + ((10 - d) * (-w[6] * (rating - 3))) / 9;
    const settled = w[7] * (startDifficulty(4, w) - moved) + moved;
    return { s: clamp(next, 0.001, 36500), d: clamp(settled, 1, 10) };
  }

  // ---- calendar ----

  // Days since 1970 in local time, where a day begins at the rollover hour.
  function dayNumber(ts, rollover) {
    const t = new Date(ts);
    const day = Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 864e5);
    return t.getHours() < rollover ? day - 1 : day;
  }

  function dayEnd(ts, rollover) {
    const t = new Date(ts);
    const plus = t.getHours() < rollover ? 0 : 1;
    return new Date(t.getFullYear(), t.getMonth(), t.getDate() + plus, rollover).getTime();
  }

  // ---- interval fuzz ----

  function hash01(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  }

  function fuzzBounds(interval, min, max) {
    min = Math.min(min, max);
    interval = clamp(interval, min, max);
    let delta = 0;
    if (interval >= 2.5) {
      delta = 1;
      for (const [from, to, factor] of [[2.5, 7, 0.15], [7, 20, 0.1], [20, Infinity, 0.05]]) {
        delta += factor * Math.max(0, Math.min(interval, to) - from);
      }
    }
    const lo = clamp(Math.round(interval - delta), min, max);
    let hi = clamp(Math.round(interval + delta), min, max);
    if (hi === lo && hi > 2 && hi < max) hi = lo + 1;
    return [lo, hi];
  }

  function fuzz(interval, min, max, seed) {
    const [lo, hi] = fuzzBounds(interval, min, max);
    return Math.floor(lo + seed * (1 + hi - lo));
  }

  // ---- answering ----

  const newCard = () => ({ st: 'new', reps: 0, lapses: 0 });

  // Hard on the first step sits between Again and Good, so the buttons differ.
  function hardDelay(steps, index) {
    if (index > 0) return steps[index] * 60;
    const again = steps[0] * 60;
    const secs = steps.length > 1 ? (again + steps[1] * 60) / 2 : Math.min(again * 1.5, again + DAY);
    return secs > DAY ? Math.round(secs / DAY) * DAY : Math.floor(secs);
  }

  // The card as it would be after each of the four buttons: [again, hard, good, easy].
  function outcomes(id, card, now, config) {
    const cfg = { ...DEFAULTS, ...config };
    const today = dayNumber(now, cfg.rollover);
    const seed = hash01(id + ':' + card.reps);
    const max = Math.max(1, cfg.maxInterval);
    const memory = card.s ? { s: card.s, d: card.d } : null;
    const days = card.last ? Math.max(0, today - dayNumber(card.last, cfg.rollover)) : 0;
    const mem = [1, 2, 3, 4].map((r) => nextMemory(memory, r, days));
    const ivl = mem.map((m) => intervalFor(m.s, cfg.retention));

    const base = (i) => {
      const { dueAt, dueDay, left, buried, ...rest } = card;
      return { ...rest, s: mem[i].s, d: mem[i].d, reps: card.reps + 1, last: now };
    };
    const inSeconds = (i, st, secs, left, extra) => {
      const untilRollover = (dayEnd(now, cfg.rollover) - now) / 1000;
      const due = secs < untilRollover
        ? { dueAt: now + secs * 1000 }
        : { dueDay: today + Math.floor((secs - untilRollover) / DAY) + 1 };
      return { ...base(i), st, left, ...due, ...extra };
    };
    const inDays = (i, n, extra) => ({ ...base(i), st: 'review', ivl: n, dueDay: today + n, ...extra });

    if (card.st === 'review') {
      const floor = (x) => (Math.round(x) > card.ivl ? card.ivl + 1 : 0);
      const hard = fuzz(ivl[1], Math.max(1, floor(ivl[1])), max, seed);
      const good = fuzz(ivl[2], Math.max(hard + 1, floor(ivl[2])), max, seed);
      const easy = fuzz(ivl[3], Math.max(good + 1, floor(ivl[3])), max, seed);
      const lapses = card.lapses + 1;
      const half = Math.max(1, Math.ceil(cfg.leech / 2));
      const isLeech = cfg.leech > 0 && lapses >= cfg.leech && (lapses - cfg.leech) % half === 0;
      const lapse = { lapses, leech: card.leech || isLeech || undefined };
      const after = clamp(Math.round(ivl[0]), 1, max);
      const again = cfg.relearn.length
        ? inSeconds(0, 'relearn', cfg.relearn[0] * 60, cfg.relearn.length, { ivl: after, ...lapse })
        : inDays(0, after, lapse);
      return [again, inDays(1, hard), inDays(2, good), inDays(3, easy)];
    }

    // new, learning and relearning cards walk through the short steps first
    const relearning = card.st === 'relearn';
    const steps = relearning ? cfg.relearn : cfg.learn;
    const st = relearning ? 'relearn' : 'learn';
    const left = card.st === 'new' ? steps.length : card.left;
    const index = clamp(steps.length - left, 0, Math.max(0, steps.length - 1));
    const graduate = (i, min = 1) => inDays(i, fuzz(Math.max(1, Math.round(ivl[i])), min, max, seed));
    const goodDays = fuzz(ivl[2], 1, max, seed);
    return [
      steps.length ? inSeconds(0, st, steps[0] * 60, steps.length) : graduate(0),
      steps.length ? inSeconds(1, st, hardDelay(steps, index), left) : graduate(1),
      index + 1 < steps.length ? inSeconds(2, st, steps[index + 1] * 60, steps.length - index - 1) : graduate(2),
      graduate(3, goodDays + 1),
    ];
  }

  // Short label for an answer button, e.g. "10m", "4d", "2.3mo".
  function dueLabel(card, now, rollover = DEFAULTS.rollover) {
    if (card.dueAt) {
      const min = (card.dueAt - now) / 60000;
      if (min < 60) return Math.max(1, Math.round(min)) + 'm';
      return Math.round(min / 60) + 'h';
    }
    const days = card.dueDay - dayNumber(now, rollover);
    if (days < 31) return days + 'd';
    if (days < 365) return +(days / 30.4).toFixed(1) + 'mo';
    return +(days / 365).toFixed(1) + 'y';
  }

  // ---- the day's queue ----

  // cards: [{id, note, ord, deck, pos, locked, c}] in the decks being studied.
  // done: {review, new: {deck: count}} already answered today.
  function buildQueue(cards, now, config, done) {
    const cfg = { ...DEFAULTS, ...config };
    const today = dayNumber(now, cfg.rollover);
    const seen = new Map(); // note -> card id that claims it today
    const active = cards.filter((x) => !x.c.susp && x.c.buried !== today);

    // Two cards from one word give each other away, so only one is shown per day.
    for (const x of active) {
      if (x.c.dueAt || (x.c.last && dayNumber(x.c.last, cfg.rollover) === today)) seen.set(x.note, x.id);
    }
    const claim = (x) => {
      if (seen.has(x.note) && seen.get(x.note) !== x.id) return false;
      seen.set(x.note, x.id);
      return true;
    };

    let room = Math.max(0, cfg.reviewsPerDay - done.review);
    const due = active
      .filter((x) => x.c.st !== 'new' && x.c.dueDay !== undefined && x.c.dueDay <= today)
      .sort((a, b) => a.c.dueDay - b.c.dueDay || hash01(a.id + today) - hash01(b.id + today))
      .filter((x) => room > 0 && claim(x) && room--);

    const left = {};
    const fresh = active
      .filter((x) => x.c.st === 'new' && !x.locked)
      .sort((a, b) => a.pos - b.pos || a.ord - b.ord)
      .filter((x) => {
        left[x.deck] ??= Math.max(0, (cfg.newPerDay[x.deck] ?? 10) - (done.new[x.deck] || 0));
        if (room <= 0 || left[x.deck] <= 0 || !claim(x)) return false;
        left[x.deck]--;
        room--;
        return true;
      });

    // spread new cards evenly among the reviews
    const slots = [
      ...due.map((x, i) => [(i + 1) / (due.length + 1), 0, x.id]),
      ...fresh.map((x, i) => [(i + 1) / (fresh.length + 1), 1, x.id]),
    ];
    return slots.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
  }

  // Which card to show now. Learning cards that are ready jump the queue; ones
  // due within the learn-ahead window are used once nothing else is left.
  function pickNext(queue, learning, now, config, lastId) {
    const ahead = (config?.learnAhead ?? DEFAULTS.learnAhead) * 1000;
    const waiting = learning.filter((x) => x.c.dueAt && !x.c.susp).sort((a, b) => a.c.dueAt - b.c.dueAt);
    const ready = waiting.find((x) => x.c.dueAt <= now);
    if (ready) return { id: ready.id };
    if (queue.length) return { id: queue[0] };
    const soon = waiting.filter((x) => x.c.dueAt <= now + ahead);
    if (soon.length) return { id: (soon.find((x) => x.id !== lastId) || soon[0]).id };
    return { id: null, nextAt: waiting[0]?.c.dueAt };
  }

  root.Scheduler = {
    WEIGHTS, DEFAULTS, retrievability, intervalFor, nextMemory, dayNumber, dayEnd,
    fuzzBounds, newCard, outcomes, dueLabel, buildQueue, pickNext,
  };
})(globalThis);
