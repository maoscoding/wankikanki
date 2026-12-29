const test = require('node:test');
const assert = require('node:assert/strict');
require('../www/japanese.js');
require('../www/decks.js');
const { NOTES, DECKS } = globalThis.Decks;
const J = globalThis.Japanese;
const of = (d) => NOTES.filter((n) => n.deck === d);

test('decks have the expected cards and no duplicate ids', () => {
  assert.equal(of('h').length, 104);
  assert.equal(of('k').length, 104);
  assert.equal(new Set(NOTES.map((n) => n.id)).size, NOTES.length);
  for (const n of NOTES) assert.ok(DECKS.some((d) => d.id === n.deck));
});

test('every kana can be typed the way its answer is spelled', () => {
  for (const n of [...of('h'), ...of('k')]) assert.ok(J.matches(n.en, [n.jp]), `${n.jp} ${n.en}`);
});

test('every word and example has a complete reading', () => {
  for (const n of [...of('v'), ...of('j')]) {
    const texts = n.deck === 'v' ? [n.jp, n.ex] : [n.ex];
    for (const t of texts) {
      assert.ok(t, n.id + ' is missing text');
      assert.ok(!J.KANJI.test(J.reading(t)), `no reading for part of: ${t}`);
      for (const p of J.furigana(t)) {
        if (!p.r) continue;
        assert.match(p.r, /^[ぁ-ゖー]+$/, t);
        assert.match(p.t, /^[㐀-鿿々]+$/, `furigana covers more than kanji: ${t}`);
      }
      assert.ok(!/\s/.test(J.written(t)), `stray space: ${t}`);
    }
    assert.ok(n.en && n.exEn, n.id + ' is missing a meaning');
  }
});

test('a word can be typed in romaji', () => {
  for (const n of of('v')) assert.ok(J.matches(J.toRomaji(J.reading(n.jp)), [J.reading(n.jp)]), n.jp);
});

test('kanji examples use the kanji', () => {
  for (const n of of('j')) {
    assert.ok(J.written(n.ex).includes(n.jp), n.jp + ' ' + n.ex);
    assert.ok(n.on || n.kun);
    if (n.on) assert.match(n.on, /^[ァ-ヶー、]+$/, n.jp);
    if (n.kun) assert.match(n.kun, /^[ぁ-ゖ、()]+$/, n.jp);
  }
});

test('any listed reading of a kanji counts, and nothing else does', () => {
  const food = of('j').find((n) => n.jp === '食');
  for (const typed of ['shoku', 'ショク', 'しょく', 'ta', 'taberu', 'たべる']) assert.ok(J.matches(typed, J.kanjiReadings(food)), typed);
  for (const typed of ['', 'nomu', 'eat', '食', 'べる']) assert.ok(!J.matches(typed, J.kanjiReadings(food)), typed);
  const three = of('j').find((n) => n.jp === '三');
  for (const typed of ['san', 'mi', 'mittsu']) assert.ok(J.matches(typed, J.kanjiReadings(three)), typed);
  for (const n of of('j')) {
    const all = J.kanjiReadings(n);
    assert.ok(all.length, n.jp);
    for (const r of all) assert.ok(/^[ぁ-ゖァ-ヶー]+$/.test(r) && J.matches(J.toRomaji(r), all), n.jp + ' ' + r);
  }
});
