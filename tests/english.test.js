const test = require('node:test');
const assert = require('node:assert/strict');
require('../www/japanese.js');
require('../www/english.js');
require('../www/decks.js');
const { keys, check } = globalThis.English;
const NOTES = globalThis.Decks.NOTES.filter((n) => n.deck === 'v' || n.deck === 'j');
const ALL = NOTES.map((n) => n.en);
const is = (typed, meaning, want) => assert.equal(check(typed, meaning, ALL), want, `${typed} for ${meaning}`);

test('one meaning out of several is enough, however it is put', () => {
  for (const t of ['eat', 'to eat', 'Eat ', 'to  EAT.', 'food', 'eat, food', 'food/eat']) is(t, 'eat, food', 'yes');
  for (const t of ['cold', 'cold weather', 'cold (weather)']) is(t, 'cold (weather)', 'yes');
  is('to have', 'to be, to have (people, animals)', 'yes');
  is('people', 'to be, to have (people, animals)', 'no');
  is('dogs', 'dog', 'yes');
  is('everyday', 'every day', 'yes');
});

test('other wordings count', () => {
  for (const [t, m] of [['movie', 'film'], ['plane', 'aeroplane'], ['airplane', 'aeroplane'], ['Mum', 'mother'], ['bike', 'bicycle'], ['fall', 'autumn'],
    ['thanks', 'thank you'], ['Japanese', 'Japanese language'], ['favorite', 'liked, favourite'], ['3', 'three'], ['remember', 'to memorise'], ['start', 'to begin']]) is(t, m, 'yes');
});

test('small typos are forgiven', () => {
  for (const [t, m] of [['freind', 'friend'], ['resturant', 'restaurant'], ['libary', 'library'], ['tommorow', 'tomorrow'], ['watre', 'water']]) is(t, m, 'close');
});

test('a different word is not a typo', () => {
  for (const [t, m] of [['mouth', 'month, moon'], ['mother', 'father'], ['light', 'right'], ['hour', 'four'], ['east', 'west'], ['buy', 'busy'], ['', 'eat'], ['?', 'eat'], ['to', 'to eat'], ['taberu', 'to eat']]) is(t, m, 'no');
});

test('every meaning in the decks is right for its own card and wrong for unrelated ones', () => {
  const parts = (n) => n.en.split(/,(?![^(]*\))/);
  const each = NOTES.map((n) => ({ ...n, keys: keys(n.en) }));
  for (const a of each) {
    for (const part of parts(a)) {
      is(part, a.en, 'yes');
      for (const b of each) {
        if ([...a.keys].some((k) => b.keys.has(k))) continue;
        assert.equal(check(part, b.en, [a.en]), 'no', `${part} (${a.jp}) for ${b.en} (${b.jp})`);
      }
    }
  }
});
