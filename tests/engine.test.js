const test = require('node:test');
const assert = require('node:assert/strict');
require('../www/scheduler.js');
require('../www/japanese.js');
const S = globalThis.Scheduler;
const J = globalThis.Japanese;

const near = (got, want, tol = 1e-4) => assert.ok(Math.abs(got - want) / want < tol, `${got} is not close to ${want}`);
const at = (d, h = 12, m = 0) => new Date(2026, 0, d, h, m).getTime();

// ---- FSRS reference values, from the tests in fsrs-rs v5.2.0 (the version Anki 26.05 uses) ----

function replay(w) {
  let m = null;
  [[1, 0], [3, 0], [3, 1], [3, 3], [3, 8], [3, 21]].forEach(([r, days]) => { m = S.nextMemory(m, r, days, w); });
  return m;
}

test('memory model matches the fsrs-rs reference', () => {
  const m = replay(S.WEIGHTS);
  near(m.s, 53.62691);
  near(m.d, 6.3574867);
});

test('memory model matches the reference without short-term learning', () => {
  const w = [...S.WEIGHTS];
  w[17] = w[18] = w[19] = 0;
  const m = replay(w);
  near(m.s, 53.335106);
  near(m.d, 6.3574867);
});

test('intervals match the fsrs-rs reference for ten retention targets', () => {
  const got = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => Math.max(1, Math.round(S.intervalFor(1, i / 10))));
  const want = [3116766, 34793, 2508, 387, 90, 27, 9, 3, 1, 1];
  // The reference uses 32-bit floats, so allow a tiny relative difference on the huge first value
  got.forEach((g, i) => assert.ok(Math.abs(g - want[i]) <= Math.max(0, want[i] * 1e-4), `${g} vs ${want[i]}`));
});

test('retention is 90% exactly when one stability has passed', () => near(S.retrievability(12, 12), 0.9));

// ---- learning steps ----

test('a new card offers 1m, 6m, 10m and days, like Anki', () => {
  const now = at(5);
  const labels = S.outcomes('x', S.newCard(), now, {}).map((c) => S.dueLabel(c, now));
  assert.deepEqual(labels.slice(0, 3), ['1m', '6m', '10m']);
  assert.match(labels[3], /^\d+d$/);
});

test('Good twice graduates a new card to review', () => {
  let c = S.outcomes('x', S.newCard(), at(5), {})[2];
  assert.equal(c.st, 'learn');
  assert.equal(c.left, 1);
  c = S.outcomes('x', c, at(5, 12, 10), {})[2];
  assert.equal(c.st, 'review');
  assert.equal(c.dueDay, S.dayNumber(at(5), 4) + c.ivl);
});

test('a lapse goes to relearning, counts, and keeps an interval to return to', () => {
  const card = { st: 'review', s: 20, d: 5, ivl: 20, dueDay: S.dayNumber(at(25), 4), last: at(5), reps: 6, lapses: 7 };
  const again = S.outcomes('x', card, at(25), {})[0];
  assert.equal(again.st, 'relearn');
  assert.equal(again.lapses, 8);
  assert.equal(again.leech, true);
  assert.ok(again.ivl >= 1 && again.ivl < 20);
  const back = S.outcomes('x', again, at(25, 12, 10), {})[2];
  assert.equal(back.st, 'review');
});

test('Hard < Good < Easy and Good never shrinks, over many cards', () => {
  for (let i = 0; i < 400; i++) {
    const ivl = 1 + (i % 90);
    const card = { st: 'review', s: ivl, d: 1 + (i % 10), ivl, dueDay: 0, last: at(1), reps: i, lapses: 0 };
    const [, h, g, e] = S.outcomes('card' + i, card, at(1) + ivl * 864e5, {});
    assert.ok(h.ivl < g.ivl && g.ivl < e.ivl, `${h.ivl} ${g.ivl} ${e.ivl}`);
    assert.ok(g.ivl > ivl);
  }
});

test('the label on a button is the schedule you get', () => {
  const card = { st: 'review', s: 30, d: 5, ivl: 30, dueDay: 0, last: at(1), reps: 3, lapses: 0 };
  assert.deepEqual(S.outcomes('a', card, at(31), {}), S.outcomes('a', card, at(31), {}));
});

test('a higher retention target gives shorter intervals', () => {
  const card = { st: 'review', s: 60, d: 5, ivl: 60, dueDay: 0, last: at(1), reps: 3, lapses: 0 };
  const now = at(1) + 60 * 864e5;
  assert.ok(S.outcomes('a', card, now, { retention: 0.95 })[2].ivl < S.outcomes('a', card, now, { retention: 0.8 })[2].ivl);
});

// ---- day boundary ----

test('the study day changes at 4am, not midnight', () => {
  assert.equal(S.dayNumber(at(6, 3, 59), 4), S.dayNumber(at(5, 23), 4));
  assert.equal(S.dayNumber(at(6, 4), 4), S.dayNumber(at(5, 23), 4) + 1);
  assert.equal(S.dayEnd(at(6, 1), 4), at(6, 4));
  assert.equal(S.dayEnd(at(6, 5), 4), at(7, 4));
});

test('a step that crosses 4am becomes due by day', () => {
  const c = S.outcomes('x', S.newCard(), at(6, 3, 55), {})[2];
  assert.equal(c.dueAt, undefined);
  assert.equal(c.dueDay, S.dayNumber(at(6, 5), 4));
});

test('day numbers advance by exactly one all year, across clock changes', () => {
  for (let d = 0; d < 365; d++) {
    const a = new Date(2026, 0, 1 + d, 12).getTime(), b = new Date(2026, 0, 2 + d, 12).getTime();
    assert.equal(S.dayNumber(b, 4) - S.dayNumber(a, 4), 1);
  }
});

// ---- queue ----

const item = (id, over = {}) => ({ id, note: id, ord: 0, deck: 'v', pos: 0, c: S.newCard(), ...over });
const none = { review: 0, new: {} };
const review = (dueDay, last = at(1)) => ({ st: 'review', s: 5, d: 5, ivl: 5, dueDay, last, reps: 2, lapses: 0 });

test('new cards follow deck order and stop at the daily limit', () => {
  const cards = Array.from({ length: 30 }, (_, i) => item('n' + i, { pos: 30 - i }));
  const q = S.buildQueue(cards, at(5), { newPerDay: { v: 4 } }, { review: 0, new: { v: 1 } });
  assert.deepEqual(q, ['n29', 'n28', 'n27']);
});

test('new cards are mixed evenly among reviews', () => {
  const today = S.dayNumber(at(5), 4);
  const cards = [...Array.from({ length: 9 }, (_, i) => item('r' + i, { c: review(today) })), item('n0'), item('n1')];
  const q = S.buildQueue(cards, at(5), {}, none);
  assert.equal(q.length, 11);
  assert.ok(q.indexOf('n0') >= 2 && q.indexOf('n1') <= 8);
});

test('only one card per word appears each day', () => {
  const pair = [item('w:read', { note: 'w' }), item('w:recall', { note: 'w', ord: 1 })];
  assert.deepEqual(S.buildQueue(pair, at(5), {}, none), ['w:read']);
  const studied = [item('w:read', { note: 'w', c: review(S.dayNumber(at(9), 4), at(5, 9)) }), pair[1]];
  assert.deepEqual(S.buildQueue(studied, at(5), {}, none), []);
  assert.deepEqual(S.buildQueue(studied, at(6), {}, none), ['w:recall']);
});

test('suspended, buried, locked and future cards stay out', () => {
  const today = S.dayNumber(at(5), 4);
  const cards = [
    item('a', { c: { ...S.newCard(), susp: true } }), item('b', { c: { ...review(today), buried: today } }),
    item('c', { locked: true }), item('d', { c: review(today + 1) }), item('e', { c: review(today - 3) }),
  ];
  assert.deepEqual(S.buildQueue(cards, at(5), {}, none), ['e']);
});

test('the review limit also holds back new cards', () => {
  const today = S.dayNumber(at(5), 4);
  const cards = [item('r1', { c: review(today) }), item('r2', { c: review(today) }), item('n')];
  assert.equal(S.buildQueue(cards, at(5), { reviewsPerDay: 2 }, none).includes('n'), false);
});

test('learning cards jump the queue when ready and fill in when it is empty', () => {
  const now = at(5);
  const learn = (id, min) => item(id, { c: { st: 'learn', dueAt: now + min * 60000 } });
  assert.equal(S.pickNext(['q'], [learn('l', -1)], now, {}).id, 'l');
  assert.equal(S.pickNext(['q'], [learn('l', 5)], now, {}).id, 'q');
  assert.equal(S.pickNext([], [learn('l', 5)], now, {}).id, 'l');
  assert.equal(S.pickNext([], [learn('l', 5), learn('m', 8)], now, {}, 'l').id, 'm');
  const later = S.pickNext([], [learn('l', 45)], now, {});
  assert.equal(later.id, null);
  assert.equal(later.nextAt, now + 45 * 60000);
});

// ---- Japanese ----

test('romaji becomes kana', () => {
  const pairs = {
    taberu: 'たべる', gakkou: 'がっこう', shinbun: 'しんぶん', konna: 'こんな', "kin'en": 'きんえん', onna: 'おんな',
    matcha: 'まっちゃ', kyou: 'きょう', 'ko-hi-': 'こーひー', hon: 'ほん', honn: 'ほん', jisho: 'じしょ', tsuzuku: 'つずく',
    zasshi: 'ざっし', ryokou: 'りょこう', 'pa-ti-': 'ぱーちー', fuyu: 'ふゆ', sannin: 'さんにん', densha: 'でんしゃ',
  };
  for (const [r, k] of Object.entries(pairs)) assert.equal(J.toKana(r), k, r);
});

test('live conversion leaves an unfinished letter alone', () => {
  assert.equal(J.toKana('tab', false), 'たb');
  assert.equal(J.toKana('hon', false), 'ほn');
  assert.equal(J.toKana(J.toKana('hon', false) + 'o', false), 'ほの');
  assert.equal(J.toKana('honn', false), 'ほnn');
  assert.equal(J.toKana('ほnn'), 'ほん');
});

test('typing one letter at a time gives the same kana as typing it whole', () => {
  for (const word of ['konnichiha', 'gakkou', 'shinbun', 'kyou', 'matcha', 'sannin', 'onna', 'zannen', 'kippu', 'kinnen']) {
    let box = '';
    for (const ch of word) box = J.toKana(box + ch, false);
    assert.equal(J.toKana(box), J.toKana(word), word);
  }
});

test('kana becomes romaji', () => {
  const pairs = {
    たべる: 'taberu', がっこう: 'gakkou', しんぶん: 'shinbun', きんえん: "kin'en", まっちゃ: 'matcha', コーヒー: 'kōhī',
    じゃあ: 'jaa', つづく: 'tsuzuku', ひゃく: 'hyaku', パーティー: 'pātī', フォーク: 'fōku', を: 'o', ん: 'n',
  };
  for (const [k, r] of Object.entries(pairs)) assert.equal(J.toRomaji(k), r, k);
});

test('furigana uses Anki notation', () => {
  assert.deepEqual(J.furigana('食[た]べる'), [{ t: '食', r: 'た' }, { t: 'べる' }]);
  assert.equal(J.written('お 金[かね]'), 'お金');
  assert.equal(J.reading('お 金[かね]'), 'おかね');
  assert.equal(J.reading('お金[かね]'), 'おかね');
  assert.equal(J.reading('毎日[まいにち] 本[ほん]を 読[よ]みます。'), 'まいにちほんをよみます。');
  assert.equal(J.written('毎日[まいにち] 本[ほん]を 読[よ]みます。'), '毎日本を読みます。');
});

test('answers are accepted as kana, romaji, katakana or kanji', () => {
  const ok = ['たべる', '食べる', 'taberu', 'TABERU', 'タベル', ' たべる '];
  for (const t of ok) assert.ok(J.matches(t, ['食べる', 'たべる']), t);
  for (const t of ['', 'たべ', 'nomu', 'たへる']) assert.equal(J.matches(t, ['食べる', 'たべる']), false, t);
  for (const t of ['コーヒー', 'ko-hi-', 'koohii', 'こーひー']) assert.ok(J.matches(t, ['コーヒー']), t);
  for (const [t, k] of [['si', 'し'], ['shi', 'し'], ['tu', 'つ'], ['ji', 'ぢ'], ['zu', 'づ'], ['wo', 'を'], ['o', 'を'], ['n', 'ん'], ['ja', 'ジャ']]) {
    assert.ok(J.matches(t, [k]), t + ' for ' + k);
  }
});

test('the diff points at the missed kana', () => {
  assert.deepEqual(J.diff('gako', 'がっこう').map((x) => (x.ok ? x.t : '_')).join(''), 'が_こ_');
});

test('Anki text exports are read whatever the column order', () => {
  const text = '#separator:tab\n#html:true\n#tags column:4\n食べる\tたべる\tto eat\tverb\n'
    + 'to drink\t<b>飲む</b>\tのむ [sound:nomu.mp3]\tverb\n"犬 "\t"dog, ""hound"""\t\t\nno japanese\there\t\t\n';
  const { notes, ignored } = J.parseAnkiText(text);
  assert.deepEqual(notes, [
    { jp: '食べる[たべる]', en: 'to eat' }, { jp: '飲む[のむ]', en: 'to drink' }, { jp: '犬', en: 'dog, "hound"' },
  ]);
  assert.equal(ignored, 1);
  assert.equal(J.reading(notes[0].jp), 'たべる');
});
