(() => {
  'use strict';
  const { DECKS, NOTES, TEMPLATES } = globalThis.Decks;
  const S = globalThis.Scheduler;
  const J = globalThis.Japanese;
  const E = globalThis.English;
  const $ = (q) => document.querySelector(q);
  const view = $('#view'), sheet = $('#sheet');
  const BADGE = { h: 'あ', k: 'ア', v: '言', j: '漢', m: '私' };
  const deckOf = Object.fromEntries(DECKS.map((d) => [d.id, d]));

  // Builds an element. Text is always set as text, never as markup.
  function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (k === 'checked' || k === 'value' || k === 'disabled') node[k] = v;
      else node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
    return node;
  }
  const ja = (text, props = {}, tag = 'span') => el(tag, { lang: 'ja', ...props }, text);
  const ruby = (text) => J.furigana(text).map((p) => (p.r ? el('ruby', {}, p.t, el('rt', {}, p.r)) : p.t));
  const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

  // ---- phone features, with browser stand-ins for testing on a computer ----

  const phone = globalThis.webkit?.messageHandlers?.oboe;
  const browser = {
    load: ({ backup }) => (backup ? null : localStorage.getItem('oboe')),
    save: ({ text }) => localStorage.setItem('oboe', text),
    speak({ text, rate }) {
      const voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith('ja'));
      if (!voice) return false;
      const u = new SpeechSynthesisUtterance(text);
      Object.assign(u, { voice, lang: 'ja-JP', rate });
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
      return true;
    },
    share({ name, text }) {
      const a = el('a', { href: URL.createObjectURL(new Blob([text])), download: name });
      a.click();
      URL.revokeObjectURL(a.href);
    },
    haptic() {},
    remind: () => false,
  };
  const call = async (op, data = {}) => (phone ? phone.postMessage({ op, ...data }) : browser[op](data));

  // ---- saved state ----

  const fresh = () => ({
    v: 1, started: false, cards: {}, notes: {}, days: {},
    cfg: {
      retention: 0.9, reviewsPerDay: 200, newPerDay: { h: 0, k: 0, v: 0, j: 0, m: 10 },
      recall: true, listen: true, write: false, typing: true, romaji: true, autoplay: true, rate: 0.9, remind: '',
    },
  });
  let state = fresh();
  let canSave = false;
  let backedUp = 0;

  function parseState(text) {
    const s = JSON.parse(text);
    if (s?.v !== 1 || !s.cards || !s.cfg) throw new Error('not an Oboe save');
    const base = fresh();
    return { ...base, ...s, cfg: { ...base.cfg, ...s.cfg, newPerDay: { ...base.cfg.newPerDay, ...s.cfg.newPerDay } } };
  }

  async function save() {
    if (!canSave) return;
    const day = today();
    try {
      await call('save', { text: JSON.stringify(state), backup: backedUp !== day });
      backedUp = day;
    } catch (e) {
      toast('Your progress could not be saved. ' + (e?.message || e), 8000);
    }
  }

  const today = () => S.dayNumber(Date.now(), S.DEFAULTS.rollover);
  const dayRecord = (n = today()) => (state.days[n] ??= { new: {}, extra: {}, review: 0, pass: 0, answers: 0, ms: 0 });
  const doneToday = () => state.days[today()] || { new: {}, extra: {}, review: 0, answers: 0 };

  function studyConfig() {
    const extra = doneToday().extra || {};
    const newPerDay = {};
    for (const d of DECKS) newPerDay[d.id] = state.cfg.newPerDay[d.id] + (extra[d.id] || 0);
    return { retention: state.cfg.retention, reviewsPerDay: state.cfg.reviewsPerDay, newPerDay };
  }

  // ---- notes and cards ----

  const allNotes = () => [...Object.values(state.notes), ...NOTES];
  const learned = (c) => c?.st === 'review' || c?.st === 'relearn';
  const cardId = (note, t) => note.id + '|' + t;

  function cardsOf(note) {
    const first = state.cards[cardId(note, 'read')];
    return TEMPLATES[deckOf[note.deck].kind]
      .filter((t) => t.ord === 0 || state.cfg[t.id])
      .map((t) => {
        const id = cardId(note, t.id);
        return { id, note: note.id, n: note, t: t.id, ord: t.ord, deck: note.deck, c: state.cards[id] || S.newCard(), locked: t.ord > 0 && !learned(first) };
      });
  }
  const cardsIn = (decks) => allNotes().filter((n) => decks.includes(n.deck)).flatMap(cardsOf).map((x, i) => ({ ...x, pos: i }));

  const isSoon = (x, now) => x.c.dueAt && !x.c.susp && x.c.dueAt <= now + S.DEFAULTS.learnAhead * 1000;

  function plan(decks) {
    const cards = cardsIn(decks), now = Date.now();
    const queue = S.buildQueue(cards, now, studyConfig(), { review: doneToday().review, new: doneToday().new });
    const byId = new Map(cards.map((x) => [x.id, x]));
    const fresh = queue.filter((id) => byId.get(id).c.st === 'new').length;
    return { queue, byId, new: fresh, due: queue.length - fresh + cards.filter((x) => isSoon(x, now)).length };
  }

  function statusText(c) {
    if (c.susp) return 'Paused';
    if (c.st === 'new') return 'New';
    if (c.dueAt) return 'Learning';
    const days = c.dueDay - today();
    return days <= 0 ? 'Due now' : days === 1 ? 'Due tomorrow' : 'Due in ' + S.dueLabel(c, Date.now());
  }

  // ---- small shared pieces ----

  let toastTimer;
  function toast(text, ms = 2500) {
    $('#toast').textContent = text;
    $('#toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').classList.remove('on'), ms);
  }

  function openSheet(...kids) {
    sheet.replaceChildren(el('div', { class: 'body' }, kids));
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
  }
  const closeSheet = () => sheet.close();
  sheet.addEventListener('click', (e) => e.target === sheet && state.started && closeSheet());
  sheet.addEventListener('cancel', (e) => !state.started && e.preventDefault());

  function ask(title, text, yes, run) {
    openSheet(el('h2', {}, title), el('p', {}, text), el('div', { class: 'row' },
      el('button', { class: 'plain', onclick: closeSheet }, 'Cancel'),
      el('button', { class: 'plain danger', onclick: () => { closeSheet(); run(); } }, yes)));
  }

  async function speak(text, asked) {
    const ok = await call('speak', { text, rate: state.cfg.rate }).catch(() => false);
    if (ok === false && asked) toast('No Japanese voice was found on this device.');
  }
  // Kanji can have several readings, so the voice is given the kana instead
  const sound = (n) => (n.deck === 'j' ? J.reading(n.ex) : J.reading(n.jp));
  const speakButton = (text, props = {}, label = 'Listen') => el('button', { class: 'speak', ...props, type: 'button', onclick: (e) => { e.stopPropagation(); speak(text, true); } }, label);

  const stepper = (value, min, max, by, change, show = (v) => v) => {
    const out = el('output', {}, show(value));
    const move = (d) => {
      value = Math.min(max, Math.max(min, +(value + d).toFixed(2)));
      out.textContent = show(value);
      change(value);
      save();
    };
    return el('span', { class: 'step' }, el('button', { 'aria-label': 'Less', onclick: () => move(-by) }, '−'), out, el('button', { 'aria-label': 'More', onclick: () => move(by) }, '+'));
  };

  // ---- Study tab ----

  function renderHome() {
    const all = plan(DECKS.map((d) => d.id));
    const total = all.new + all.due;
    const answered = doneToday().answers;
    const streak = streakDays();
    view.replaceChildren(el('div', { class: 'stack' },
      el('div', { class: 'top' }, el('h1', {}, 'Oboe'), el('p', { class: 'soft small' }, streak ? count(streak, 'day') + ' in a row' : '')),
      el('section', { class: 'sign', 'data-deck': 'h' },
        el('div', { class: 'face' }, ja('きょう', { class: 'kana' }), ja('今日', { class: 'name' }), el('span', { class: 'roma' }, 'Kyō, today')),
        el('div', { class: 'band' }),
        el('div', { class: 'ends' }, el('span', {}, `${all.new} new`), el('span', {}, `${all.due} to review`))),
      total
        ? el('button', { class: 'go', onclick: () => startSession(DECKS.map((d) => d.id)) }, `Study ${count(total, 'card')}`)
        : el('p', { class: 'soft' }, answered ? 'All done for today. Tap a line to study more.' : 'Nothing is due. Tap a line to add new cards.'),
      el('section', { class: 'lines' }, DECKS.map(lineRow))));
  }

  function progress(deck) {
    const firsts = allNotes().filter((n) => n.deck === deck).map((n) => state.cards[cardId(n, 'read')]);
    return { total: firsts.length, known: firsts.filter(learned).length, started: firsts.filter((c) => c && c.st !== 'new').length };
  }

  function lineRow(d) {
    const p = plan([d.id]), g = progress(d.id);
    const pct = (n) => (g.total ? (n / g.total) * 100 : 0) + '%';
    const sub = !g.total ? 'Add words you want to keep' : `${g.known} of ${g.total} learned`;
    return el('button', { class: 'line', 'data-deck': d.id, onclick: () => (g.total ? lineSheet(d) : noteForm()) },
      ja(BADGE[d.id], { class: 'badge' }),
      el('span', {}, el('span', { class: 'title' }, d.name), el('span', { class: 'soft small' }, sub)),
      el('span', { class: 'count' }, p.new + p.due || ''),
      el('span', { class: 'track' }, el('i', { style: 'width:' + pct(g.known) }), el('i', { class: 'part', style: 'width:' + pct(g.started - g.known) })));
  }

  function lineSheet(d) {
    const p = plan([d.id]);
    const more = () => {
      const day = dayRecord();
      day.extra[d.id] = (day.extra[d.id] || 0) + 10;
      save();
      closeSheet();
      startSession([d.id]);
    };
    openSheet(
      el('h2', {}, d.name + ' ', ja(d.jp)),
      p.new + p.due > 0 && el('button', { class: 'go', onclick: () => { closeSheet(); startSession([d.id]); } }, `Study ${count(p.new + p.due, 'card')}`),
      el('button', { class: 'plain', onclick: more }, 'Learn 10 extra today'),
      el('div', { class: 'item' }, el('span', {}, 'New cards a day', el('small', {}, (d.kind === 'word' ? 'Each word makes up to three cards. ' : '') + 'Set to 0 to stop adding new ones.')),
        stepper(state.cfg.newPerDay[d.id], 0, 50, 5, (v) => { state.cfg.newPerDay[d.id] = v; renderHome(); })),
      el('button', { class: 'plain', onclick: () => { closeSheet(); browseDeck = d.id; go('browse'); } }, 'See all cards'));
  }

  function welcome() {
    const pick = (newPerDay) => () => {
      Object.assign(state.cfg.newPerDay, newPerDay);
      state.started = true;
      save();
      closeSheet();
      renderHome();
    };
    const choice = (title, text, plan) => el('button', { class: 'choice', onclick: pick(plan) }, el('b', {}, title), el('span', { class: 'soft small' }, text));
    openSheet(
      el('h2', {}, 'Where are you starting?'),
      choice('I can’t read Japanese yet', '10 hiragana a day', { h: 10 }),
      choice('I know hiragana', '10 katakana and 5 word cards a day', { k: 10, v: 5 }),
      choice('I can read kana', '10 word cards and 5 kanji a day', { v: 10, j: 5 }),
      el('p', { class: 'soft small' }, 'You can change the pace of each line at any time.'));
  }

  // ---- studying ----

  let ses = null;
  let endTimer;

  function startSession(decks) {
    ses = { decks, undo: [], last: null, prev: null, answered: 0, started: Date.now(), pad: false, taught: new Set() };
    rebuild();
    document.body.classList.add('studying');
    nextCard();
  }
  function rebuild() {
    const p = plan(ses.decks);
    Object.assign(ses, { queue: p.queue, byId: p.byId, day: today() });
  }
  function endSession() {
    ses = null;
    clearTimeout(endTimer);
    document.body.classList.remove('studying');
    go('home');
  }

  function nextCard() {
    clearTimeout(endTimer);
    if (ses.day !== today()) rebuild();
    const learning = [...ses.byId.values()].filter((x) => x.c.dueAt);
    const pick = S.pickNext(ses.queue, learning, Date.now(), null, ses.last);
    if (!pick.id) return renderEnd(pick.nextAt);
    showCard(ses.byId.get(pick.id));
  }

  function showCard(x) {
    const steps = questions(x);
    const lesson = x.t === 'read' && x.c.st === 'new' && steps.length > 0 && !ses.taught.has(x.id);
    Object.assign(ses, { cur: x, shown: false, typed: null, steps, marks: [], lesson, shownAt: Date.now(), pad: ses.pad || x.t === 'write' });
    if (x.t !== 'write' && ses.autoPad) ses.pad = false;
    ses.autoPad = x.t === 'write';
    renderStudy();
    if (x.t === 'listen') speak(sound(x.n), true);
    else if (lesson && state.cfg.autoplay) speak(sound(x.n));
  }

  // Nobody can type a reading they have never seen, so a new card is shown first and
  // asked a few cards later
  function endLesson() {
    const { id } = ses.cur;
    ses.taught.add(id);
    ses.queue.shift();
    ses.queue.splice(4, 0, id);
    nextCard();
  }

  function reveal(typed) {
    if (ses.shown) return;
    const { cur } = ses;
    ses.shown = true;
    if (typed !== undefined) ses.typed = mark(cur, typed);
    $('#toast').classList.remove('on');
    renderStudy();
    if (state.cfg.autoplay && cur.t !== 'listen' && !ses.marks.length) speak(sound(cur.n));
  }

  // What a card asks you to type, in order. A card is right only if every part is.
  function questions(x) {
    if (!state.cfg.typing || !['read', 'recall'].includes(x.t)) return [];
    // a word of your own can lack a reading, and then there is nothing to check against
    const hasReading = x.deck === 'j' || !J.KANJI.test(J.reading(x.n.jp));
    if (x.t === 'recall') return hasReading ? ['recall'] : [];
    return [hasReading && 'reading', deckOf[x.deck].kind !== 'kana' && E.keys(x.n.en).size > 0 && 'meaning'].filter(Boolean);
  }
  const asking = () => ses.steps[ses.marks.length];

  function mark(x, text) {
    if (asking() !== 'meaning') return { text, ok: J.matches(text, answersFor(x)) };
    const result = E.check(text, x.n.en, allNotes().map((n) => n.en));
    return { text, ok: result !== 'no', close: result === 'close' };
  }

  // On to the card's next question, or to the next card
  function forward(ok) {
    ses.marks.push(ok);
    if (!asking()) return answer(ses.marks.every(Boolean) ? 3 : 1);
    Object.assign(ses, { typed: null, shown: false });
    renderStudy();
  }

  const answersFor = (x) => (x.t === 'recall' ? [J.reading(x.n.jp), J.written(x.n.jp)] : x.deck === 'j' ? J.kanjiReadings(x.n) : [J.reading(x.n.jp)]);

  // A slip of the keyboard gets another go instead of counting as wrong
  function slip(x, text) {
    if (!text.trim()) return 'Type an answer, or tap “I don’t know”.';
    if (asking() === 'meaning') {
      if (J.HAS_JP.test(text)) return 'Type what it means, not the Japanese.';
      return !mark(x, text).ok && J.matches(text, answersFor(x)) ? 'That’s how it’s read. Type what it means.' : undefined;
    }
    if (/[a-z]/i.test(J.toKana(text))) return 'That doesn’t make whole kana yet.';
    if (x.t === 'read' && J.KANJI.test(text)) return 'Type how it sounds, not the kanji.';
  }

  function answer(rating) {
    if (!ses?.shown) return;
    const x = ses.cur, now = Date.now(), day = dayRecord();
    ses.undo.push({ id: x.id, before: state.cards[x.id], day: structuredClone(day), dayNo: today(), queue: [...ses.queue], last: ses.last, prev: ses.prev });
    if (ses.undo.length > 50) ses.undo.shift();
    if (x.c.st === 'new') day.new[x.deck] = (day.new[x.deck] || 0) + 1;
    if (x.c.st === 'review') { day.review++; if (rating > 1) day.pass++; }
    day.answers++;
    day.ms += Math.min(60000, now - ses.shownAt);
    const before = x.c;
    x.c = S.outcomes(x.id, x.c, now, studyConfig())[rating - 1];
    state.cards[x.id] = x.c;
    if (ses.queue[0] === x.id) ses.queue.shift();
    Object.assign(ses, { last: x.id, prev: x.n, answered: ses.answered + 1 });
    if (x.c.leech && !before.leech) toast('This one keeps slipping. It’s marked as tricky in Words.', 4000);
    call('haptic', { kind: rating === 1 ? 'soft' : 'light' });
    save();
    nextCard();
  }

  const halfway = () => ses.cur && (ses.typed || ses.marks.length > 0);
  function undo() {
    if (ses && halfway()) return showCard(ses.cur);
    const u = ses?.undo.pop();
    if (!u) return;
    if (u.before) state.cards[u.id] = u.before; else delete state.cards[u.id];
    state.days[u.dayNo] = u.day;
    const x = ses.byId.get(u.id);
    x.c = u.before || S.newCard();
    Object.assign(ses, { queue: u.queue, last: u.last, prev: u.prev, answered: ses.answered - 1 });
    save();
    showCard(x);
  }

  function setAside(change, message) {
    const x = ses.cur;
    x.c = { ...x.c, ...change };
    state.cards[x.id] = x.c;
    if (ses.queue[0] === x.id) ses.queue.shift();
    // a buried learning card must leave the learning list as well
    if (change.buried) ses.byId.delete(x.id);
    ses.undo = [];
    save();
    closeSheet();
    toast(message);
    nextCard();
  }

  function cardMenu() {
    openSheet(el('h2', {}, 'This card'),
      el('button', { class: 'plain', onclick: () => setAside({ buried: today(), dueAt: undefined, ...(ses.cur.c.dueAt ? { dueDay: today() + 1 } : {}) }, 'Skipped until tomorrow') }, 'Skip until tomorrow'),
      el('button', { class: 'plain', onclick: () => setAside({ susp: true }, 'Paused. You can resume it in Words.') }, 'Pause this card'));
  }

  const TASK = {
    kana: { lesson: 'New sound', read: 'What sound is this?', reading: 'What sound is this?', write: 'Write this sound' },
    word: { lesson: 'New word', read: 'How is this word read, and what does it mean?', reading: 'How is this word *read*?', meaning: 'What does this word *mean*?', recall: 'How do you say this in Japanese?', listen: 'What did you hear?' },
    kanji: { lesson: 'New kanji', read: 'How is this kanji read, and what does it mean?', reading: 'How is this kanji *read*?', meaning: 'What does this kanji *mean*?', write: 'Write this kanji' },
  };

  const bigText = (n) => { const text = J.written(n.jp); return ja(text, { class: 'name', style: `--n:${Math.max(2, text.length)}` }); };
  const readings = (n) => el('dl', { class: 'readings' },
    n.on && [el('dt', {}, 'On'), ja(n.on, {}, 'dd')], n.kun && [el('dt', {}, 'Kun'), ja(n.kun, {}, 'dd')]);
  const marked = (parts) => parts.map((p) => el('span', { class: p.ok ? null : 'missed' }, p.t));

  // Everything there is to know about a card, apart from its big text
  function facts({ n, deck }, typed, step) {
    const { kind } = deckOf[deck], kana = J.reading(n.jp);
    const meaning = el('span', { class: 'meaning' }, n.en), play = speakButton(sound(n));
    const example = n.ex && el('div', { class: 'example' }, ja(ruby(n.ex), {}, 'p'), el('p', { class: 'soft' }, n.exEn));
    if (kind === 'kana') return [meaning, play];
    const missed = typed?.text && !typed.ok && step !== 'meaning';
    const said = kind === 'kanji' ? readings(n) : [ja(missed ? marked(J.diff(typed.text, kana)) : kana, { class: 'kana' }),
      state.cfg.romaji && el('span', { class: 'roma' }, J.toRomaji(kana))];
    // the meaning is about to be asked, so don't give it away
    if (step === 'reading' && ses.steps.includes('meaning')) return [said, kind === 'kanji' && n.ex && ja(ruby(n.ex), { class: 'example' }, 'p'), play];
    return kind === 'kanji' || step === 'meaning' ? [meaning, said, example, play] : [said, meaning, example, play];
  }

  function question({ n, t, deck }) {
    if (t === 'read') return bigText(n);
    if (t === 'listen') return speakButton(sound(n), { class: 'speak large' }, 'Play again');
    const { kind } = deckOf[deck];
    return [el('span', { class: 'meaning big' }, n.en), t === 'write' && (kind === 'kanji' ? readings(n) : speakButton(sound(n)))];
  }

  // The answer stays where it was typed and turns green or red
  function answerBox(x) {
    const { typed } = ses, english = asking() === 'meaning', romaji = english || deckOf[x.deck].kind === 'kana';
    if (typed) {
      return el('p', { class: 'typed ' + (typed.ok ? 'ok' : 'no'), role: 'status' },
        typed.text && (romaji ? el('span', {}, typed.text) : ja(J.toKana(typed.text))), el('b', {}, typed.close ? 'Close enough' : typed.ok ? 'Correct' : typed.text ? 'Not quite' : 'Here’s the answer'));
    }
    const input = el('input', {
      id: 'answer', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go',
      placeholder: english ? 'Type the meaning' : romaji ? 'Type it in romaji' : x.t === 'read' ? 'Type the reading' : 'Kana or romaji', 'aria-label': 'Your answer',
      oninput: (e) => { if (!romaji && !e.isComposing && /[a-z]/i.test(input.value)) input.value = J.toKana(input.value, false); },
    });
    const form = el('form', { class: 'type', onsubmit: (e) => {
      e.preventDefault();
      const problem = slip(x, input.value);
      if (!problem) { input.blur(); return reveal(input.value.trim()); }
      toast(problem);
      input.focus();
      form.classList.remove('shake');
      void form.offsetWidth; // restarts the animation
      form.classList.add('shake');
    } }, input, el('button', { class: 'go' }, 'Check'));
    return form;
  }

  function studyButtons(x, now) {
    const { shown, typed, lesson } = ses;
    if (lesson) return el('button', { class: 'go', onclick: endLesson }, 'Got it');
    if (!shown) return ses.steps.length ? el('button', { class: 'plain', onclick: () => reveal('') }, 'I don’t know') : el('button', { class: 'go', onclick: () => reveal() }, 'Show answer');
    const next = S.outcomes(x.id, x.c, now, studyConfig()).map((c) => S.dueLabel(c, now));
    if (typed) {
      const more = ses.marks.length < ses.steps.length - 1, sofar = ses.marks.every(Boolean);
      const note = more ? 'Now its meaning' : typed.ok && sofar ? `Back in ${next[2]}` : `Back in ${next[0]}${typed.ok ? ' for the reading' : ''}`;
      return el('div', { class: 'row' }, typed.text && !typed.ok && el('button', { class: 'plain', onclick: () => forward(true) }, 'Count it as right'),
        el('button', { class: 'go next', onclick: () => forward(typed.ok) }, 'Next', el('span', {}, note)));
    }
    return el('div', { class: 'grades' }, ['Again', 'Hard', 'Good', 'Easy'].map((label, i) =>
      el('button', { class: i === 2 && 'pick', onclick: () => answer(i + 1) }, label, el('span', {}, next[i]))));
  }

  function renderStudy() {
    const x = ses.cur, { shown, lesson } = ses, now = Date.now(), { kind } = deckOf[x.deck];
    const waiting = [...ses.byId.values()].filter((y) => isSoon(y, now)).length;
    const fresh = ses.queue.filter((id) => ses.byId.get(id)?.c.st === 'new').length;
    const pile = x.c.st === 'new' ? 'new' : x.c.dueAt ? 'learning' : 'due';
    const tally = (k, n) => el('span', { class: k === pile && 'now' }, el('b', {}, n), ' ' + k);
    const left = ses.queue.length + waiting;
    const typing = !lesson && ses.steps.length > 0;
    // the answer to a writing card appears on the pad, under what was drawn
    const traced = shown && x.t === 'write' && ses.pad;
    const open = lesson || (shown && !typing && !traced);

    view.replaceChildren(el('div', { class: 'study', 'data-deck': x.deck },
      el('div', { class: 'bar' },
        el('button', { onclick: endSession }, 'Close'),
        el('button', { onclick: undo, disabled: !ses.undo.length && !halfway() }, 'Undo'),
        el('button', { onclick: () => { ses.pad = !ses.pad; renderStudy(); }, 'aria-pressed': String(!!ses.pad) }, 'Draw'),
        el('button', { onclick: cardMenu, 'aria-label': 'Card options' }, 'More')),
      el('div', { class: 'counts' }, tally('new', fresh), tally('learning', waiting), tally('due', ses.queue.length - fresh)),
      el('section', { class: 'sign', onclick: () => !shown && !typing && !lesson && reveal() },
        el('div', { class: 'face' }, el('p', { class: 'task' }, traced ? 'Compare yours with the grey one'
          : TASK[kind][lesson ? 'lesson' : asking() || x.t].split('*').map((part, i) => (i % 2 ? el('b', {}, part) : part))),
          open ? [bigText(x.n), facts(x)] : question(x)),
        el('div', { class: 'band' }),
        el('div', { class: 'ends' }, el('span', { class: 'soft' }, ses.prev ? ['← ', ja(J.written(ses.prev.jp))] : ' '), el('span', {}, `${left} left`))),
      typing && answerBox(x),
      typing && shown && el('section', { class: 'sign facts' }, el('div', { class: 'face' }, x.t === 'recall' && bigText(x.n), facts(x, ses.typed, asking()))),
      ses.pad && drawPad(x, shown || lesson),
      el('div', { class: 'foot' }, studyButtons(x, now))));
    view.scrollTop = 0;
    if (typing && !shown && !ses.pad) $('#answer').focus({ preventScroll: true });
  }

  // Strokes stay on the session so they survive the switch from question to answer
  function drawPad(x, shown) {
    if (ses.inkFor !== x.id || !ses.ink) { ses.ink = []; ses.inkFor = x.id; }
    const { ink } = ses;
    const text = J.written(x.n.jp);
    const canvas = el('canvas');
    const pad = el('div', { class: 'pad' },
      shown && el('span', { class: 'ghost', lang: 'ja', style: `font-size:min(${52 / text.length}vw,${28 / text.length}vh,${230 / text.length}px)` }, text), canvas);
    const ctx = canvas.getContext('2d');
    const paint = () => {
      const w = canvas.clientWidth, dpr = devicePixelRatio || 1;
      canvas.width = canvas.height = w * dpr;
      ctx.scale(w * dpr, w * dpr);
      Object.assign(ctx, { lineWidth: 0.035, lineCap: 'round', lineJoin: 'round', strokeStyle: getComputedStyle(pad).color });
      for (const s of ink) {
        ctx.beginPath();
        s.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        if (s.length === 1) ctx.lineTo(s[0][0] + 0.001, s[0][1]);
        ctx.stroke();
      }
    };
    const point = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    let stroke = null;
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); stroke = [point(e)]; ink.push(stroke); paint(); });
    canvas.addEventListener('pointermove', (e) => { if (stroke) { stroke.push(point(e)); paint(); } });
    for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { stroke = null; });
    requestAnimationFrame(paint);
    return el('div', { class: 'draw' }, pad, el('div', { class: 'tools' },
      el('button', { class: 'plain', onclick: () => { ink.pop(); paint(); } }, 'Undo stroke'),
      el('button', { class: 'plain', onclick: () => { ink.length = 0; paint(); } }, 'Clear')));
  }

  function renderEnd(nextAt) {
    ses.cur = null;
    const mins = nextAt && Math.max(1, Math.ceil((nextAt - Date.now()) / 60000));
    view.replaceChildren(el('div', { class: 'study' },
      el('section', { class: 'sign', 'data-deck': ses.decks.length === 1 ? ses.decks[0] : 'h' },
        el('div', { class: 'face' }, ja('しゅうてん', { class: 'kana' }), ja('終点', { class: 'name' }), el('span', { class: 'roma' }, 'Shūten, last stop')),
        el('div', { class: 'band' }),
        el('div', { class: 'ends' }, el('span', {}, count(ses.answered, 'answer')), el('span', {}, count(Math.max(1, Math.round((Date.now() - ses.started) / 60000)), 'minute')))),
      el('p', {}, nextAt ? `One you’re still learning comes back in ${count(mins, 'minute')}.` : 'That’s everything for now. Come back tomorrow to keep it fresh.'),
      el('div', { class: 'foot' },
        ses.undo.length > 0 && el('button', { class: 'plain', onclick: undo }, 'Undo last answer'),
        el('button', { class: 'go', onclick: endSession }, 'Done'))));
    if (nextAt) endTimer = setTimeout(() => ses && !ses.cur && nextCard(), Math.max(1000, nextAt - Date.now()));
  }

  // ---- Words tab ----

  let browseDeck = '', browseText = '';
  const PAGE = 80;

  function renderBrowse() {
    const list = el('div', { class: 'words' });
    const note = el('p', { class: 'soft small' });
    const more = el('button', { class: 'plain', onclick: () => fill(list.children.length) }, 'Show more');
    let found = [];

    function fill(from) {
      if (!from) list.replaceChildren();
      list.append(...found.slice(from, from + PAGE).map(wordRow));
      more.hidden = list.children.length >= found.length;
    }
    function search() {
      const q = browseText.trim().toLowerCase(), kana = J.toHiragana(J.toKana(q));
      // tōkyō is found by typing tokyo, and 食べる by a half-typed taber
      const romaji = (n) => J.toRomaji(J.reading(n.jp)).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      found = allNotes().filter((n) => {
        if (browseDeck === 'tricky' ? !cardsOf(n).some((x) => x.c.leech) : browseDeck && n.deck !== browseDeck) return false;
        if (!q) return true;
        return n.en.toLowerCase().includes(q) || J.written(n.jp).includes(q) || J.toHiragana(J.reading(n.jp)).includes(kana) || romaji(n).includes(q);
      });
      note.textContent = found.length ? count(found.length, 'entry', 'entries') : browseDeck === 'tricky' ? 'Cards you forget eight times show up here.' : 'Nothing matches.';
      fill(0);
    }
    const chips = el('div', { class: 'chips' }, [['', 'All'], ...DECKS.map((d) => [d.id, d.name]), ['tricky', 'Tricky']].map(([id, name]) =>
      el('button', { 'aria-pressed': String(browseDeck === id), onclick: (e) => {
        browseDeck = id;
        for (const b of chips.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        search();
      } }, name)));
    view.replaceChildren(el('div', { class: 'stack' },
      el('div', { class: 'top' }, el('h1', {}, 'Words'), el('button', { class: 'plain', onclick: () => noteForm() }, 'Add a word')),
      el('input', { class: 'find', id: 'find', type: 'search', placeholder: 'Search Japanese, romaji or English', value: browseText, autocapitalize: 'off', autocorrect: 'off', oninput: (e) => { browseText = e.target.value; search(); } }),
      chips, note, list, more));
    search();
  }

  function wordRow(n) {
    return el('button', { class: 'word', 'data-deck': n.deck, onclick: () => noteSheet(n) },
      ja(ruby(n.jp)), el('span', { class: 'en' }, n.en), el('span', { class: 'state' }, statusText(state.cards[cardId(n, 'read')] || S.newCard())));
  }

  const CARD_NAME = { read: 'Reading', recall: 'Saying it', listen: 'Listening', write: 'Writing' };

  function noteSheet(n) {
    const redraw = () => { save(); noteSheet(n); renderBrowse(); };
    const own = !!state.notes[n.id];
    const rows = cardsOf(n).map((x) => el('div', { class: 'item' },
      el('span', {}, CARD_NAME[x.t], el('small', {}, x.locked ? 'Unlocks once you’ve learned the reading' : statusText(x.c) + (x.c.reps ? `, seen ${count(x.c.reps, 'time')}` : '') + (x.c.leech ? ', tricky' : ''))),
      !x.locked && el('input', { type: 'checkbox', class: 'switch', checked: !x.c.susp, 'aria-label': `Study ${CARD_NAME[x.t]}`, onchange: () => {
        state.cards[x.id] = { ...x.c, susp: x.c.susp ? undefined : true };
        redraw();
      } })));
    openSheet(
      el('div', { class: 'sign', 'data-deck': n.deck }, el('div', { class: 'face' }, bigText(n), facts({ n, deck: n.deck })), el('div', { class: 'band' })),
      el('div', {}, rows),
      el('button', { class: 'plain', onclick: () => ask('Start this one again?', 'Its cards go back to new, and their schedule is cleared.', 'Start again', () => {
        for (const x of cardsOf(n)) delete state.cards[x.id];
        save();
        renderBrowse();
      }) }, 'Start again'),
      own && el('div', { class: 'row' }, el('button', { class: 'plain', onclick: () => noteForm(n) }, 'Edit'),
        el('button', { class: 'plain danger', onclick: () => ask('Delete this word?', 'The word and its progress are removed for good.', 'Delete', () => {
          for (const x of TEMPLATES.word) delete state.cards[cardId(n, x.id)];
          delete state.notes[n.id];
          save();
          renderBrowse();
        }) }, 'Delete')));
  }

  function noteForm(n) {
    const preview = ja('', { style: 'font-size:28px;line-height:1.8;text-align:center' }, 'p');
    const warn = el('p', { class: 'small danger' });
    const input = (id, label, hint, value) => {
      const box = el('input', { id, value: value || '', autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off' });
      return [box, el('label', { class: 'field' }, label, hint && el('small', {}, hint), box)];
    };
    const [jp, jpField] = input('n-jp', 'Japanese', 'Put the reading in brackets after the kanji: 食[た]べる', n?.jp);
    const [en, enField] = input('n-en', 'Meaning', '', n?.en);
    const [ex, exField] = input('n-ex', 'Example sentence', 'Optional. Leave a space before each kanji word: パンを 食[た]べる', n?.ex);
    const [exEn, exEnField] = input('n-exen', 'What the example means', '', n?.exEn);
    const check = () => {
      preview.replaceChildren(...ruby(jp.value).map((x) => x));
      const same = jp.value && allNotes().find((o) => o.id !== n?.id && o.deck !== 'j' && J.written(o.jp) === J.written(jp.value.trim()));
      warn.textContent = same ? `You already have this in ${deckOf[same.deck].name}: ${same.en}`
        : J.KANJI.test(J.reading(jp.value)) ? 'Some kanji has no reading yet, so it can’t be read aloud or checked.' : '';
    };
    jp.addEventListener('input', check);
    const submit = (e) => {
      e.preventDefault();
      const note = { jp: jp.value.trim(), en: en.value.trim(), ex: ex.value.trim(), exEn: exEn.value.trim() };
      if (!J.HAS_JP.test(note.jp) || !note.en) { warn.textContent = 'Add some Japanese and its meaning.'; return; }
      const id = n?.id || newId();
      state.notes[id] = { id, deck: 'm', ...note };
      save();
      closeSheet();
      toast(n ? 'Changes saved' : 'Added to My words');
      go(tab);
    };
    openSheet(el('h2', {}, n ? 'Edit word' : 'Add a word'),
      el('form', { class: 'stack', onsubmit: submit }, jpField, preview, enField, exField, exEnField, warn, el('button', { class: 'go' }, n ? 'Save changes' : 'Add word')));
    check();
  }
  const newId = () => 'm:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---- Progress tab ----

  function streakDays() {
    let day = today(), n = 0;
    if (!state.days[day]?.answers) day--;
    while (state.days[day]?.answers) { n++; day--; }
    return n;
  }

  function renderStats() {
    const now = today(), d = doneToday();
    let pass = 0, seen = 0;
    for (let i = 0; i < 30; i++) { pass += state.days[now - i]?.pass || 0; seen += state.days[now - i]?.review || 0; }
    const live = cardsIn(DECKS.map((x) => x.id)).filter((x) => !x.c.susp && x.c.st !== 'new');
    const ahead = Array(7).fill(0);
    for (const x of live) {
      const i = x.c.dueAt ? 0 : Math.max(0, x.c.dueDay - now);
      if (i < 7) ahead[i]++;
    }
    const most = Math.max(1, ...ahead);
    const dayName = (i) => (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(Date.now() + i * 864e5).toLocaleDateString('en', { weekday: 'long' }));
    const figure = (value, label) => el('div', {}, el('b', {}, value), label);
    view.replaceChildren(el('div', { class: 'stack' },
      el('h1', {}, 'Progress'),
      el('section', { class: 'figures' },
        figure(d.answers || 0, 'answers today'), figure(streakDays(), 'days in a row'),
        figure(seen ? Math.round((pass / seen) * 100) + '%' : '–', seen ? 'remembered, last 30 days' : 'remembered, after your first reviews'),
        figure(live.filter((x) => learned(x.c) && x.c.ivl >= 21).length, 'cards known for 3 weeks or more')),
      el('section', { class: 'group' }, el('h2', { style: 'padding:12px 0' }, 'Reviews coming up'),
        el('div', { class: 'bars' }, ahead.map((n, i) => [el('span', {}, dayName(i)), el('i', { style: `width:${(n / most) * 100}%` }), el('b', {}, n)]))),
      el('section', { class: 'lines' }, DECKS.filter((x) => progress(x.id).total).map((x) => {
        const g = progress(x.id);
        return el('div', { class: 'line', 'data-deck': x.id }, ja(BADGE[x.id], { class: 'badge' }), el('span', { class: 'title' }, x.name), el('span', { class: 'count' }, `${Math.round((g.known / g.total) * 100)}%`),
          el('span', { class: 'soft small', style: 'grid-column:2/4' }, `${g.known} learned, ${g.started - g.known} in progress, ${g.total - g.started} to go`));
      }))));
  }

  // ---- Settings tab ----

  function renderSettings() {
    const { cfg } = state;
    const set = (key) => (v) => { cfg[key] = v; };
    const item = (label, hint, control) => el('label', { class: 'item' }, el('span', {}, label, hint && el('small', {}, hint)), control);
    const toggle = (key, label, hint) => item(label, hint, el('input', { type: 'checkbox', class: 'switch', id: 's-' + key, checked: cfg[key], onchange: (e) => { cfg[key] = e.target.checked; save(); } }));
    const file = el('input', { type: 'file', accept: '.json,.txt,.tsv,.csv,application/json,text/plain,text/csv,text/tab-separated-values', hidden: true, onchange: () => { if (file.files[0]) importFile(file.files[0]); file.value = ''; } });
    const remind = async (e) => {
      const time = e.target.value;
      const ok = await call('remind', { time }).catch(() => false);
      cfg.remind = time && ok === false ? '' : time;
      e.target.value = cfg.remind;
      if (time && ok === false) toast(phone ? 'Allow notifications for Oboe in the Settings app first.' : 'Reminders only work on the phone.', 4000);
      save();
    };
    view.replaceChildren(el('div', { class: 'stack' },
      el('h1', {}, 'Settings'),
      el('section', { class: 'group' },
        DECKS.map((d) => el('div', { class: 'item' }, el('span', {}, d.name, el('small', {}, 'New cards a day')), stepper(cfg.newPerDay[d.id], 0, 50, 5, (v) => { cfg.newPerDay[d.id] = v; }))),
        el('div', { class: 'item' }, el('span', {}, 'Most reviews in a day', el('small', {}, 'New cards count towards this too.')), stepper(cfg.reviewsPerDay, 20, 500, 20, set('reviewsPerDay'))),
        el('div', { class: 'item' }, el('span', {}, 'Memory target', el('small', {}, 'How often you should remember a card when it comes back. Higher means more reviews.')), stepper(cfg.retention, 0.8, 0.95, 0.01, set('retention'), (v) => Math.round(v * 100) + '%')),
        item('Daily reminder', 'Leave empty for none.', el('input', { type: 'time', id: 's-remind', value: cfg.remind, onchange: remind }))),
      el('section', { class: 'group' },
        toggle('recall', 'Saying cards', 'See the meaning, say the Japanese. For words.'),
        toggle('listen', 'Listening cards', 'Hear a word, work out what it means.'),
        toggle('write', 'Writing cards', 'Draw kana and kanji from memory.')),
      el('section', { class: 'group' },
        toggle('typing', 'Type answers', 'Oboe checks them for you. Turn off to judge yourself.'),
        toggle('romaji', 'Show romaji on answers'),
        toggle('autoplay', 'Play audio with the answer'),
        el('div', { class: 'item' }, 'Voice speed', stepper(cfg.rate, 0.5, 1.2, 0.1, set('rate'), (v) => Math.round(v * 100) + '%'))),
      el('section', { class: 'group' },
        el('button', { class: 'item', onclick: exportBackup }, el('span', {}, 'Save a backup', el('small', {}, 'A file with all your words and progress.'))),
        el('button', { class: 'item', onclick: () => file.click() }, el('span', {}, 'Import a file', el('small', {}, 'An Oboe backup, or notes exported from Anki as plain text (.txt).')))),
      file,
      el('p', { class: 'soft small' }, 'Oboe is not affiliated with Anki. Scheduling uses the open FSRS algorithm.')));
  }

  const exportBackup = () => call('share', { name: `oboe-${new Date().toLocaleDateString('sv')}.json`, text: JSON.stringify(state) })
    .catch(() => toast('The backup could not be saved.'));

  async function importFile(file) {
    if (/\.(apkg|colpkg)$/i.test(file.name)) return toast('Export from Anki as “Notes in Plain Text (.txt)” instead.', 5000);
    const text = await file.text();
    if (text.trim().startsWith('{')) {
      let next;
      try { next = parseState(text); } catch { return toast('That file isn’t an Oboe backup.', 4000); }
      return ask('Replace everything with this backup?', `It holds ${count(Object.keys(next.cards).length, 'card')} with progress and ${count(Object.keys(next.notes).length, 'word')} of your own. What’s in the app now will be lost.`, 'Replace', () => {
        state = next;
        state.started = true;
        save();
        go('home');
      });
    }
    const { notes, ignored } = J.parseAnkiText(text);
    const have = new Set(Object.values(state.notes).map((n) => J.written(n.jp)));
    const add = notes.filter((n) => !have.has(J.written(n.jp)) && have.add(J.written(n.jp)));
    if (!notes.length) return toast('No Japanese words with meanings were found in that file.', 4000);
    openSheet(el('h2', {}, `Add ${count(add.length, 'word')}?`),
      el('div', { class: 'words' }, add.slice(0, 4).map((n) => el('div', { class: 'word', 'data-deck': 'm' }, ja(ruby(n.jp)), el('span', { class: 'en' }, n.en)))),
      el('p', { class: 'soft small' }, [notes.length > add.length && `${notes.length - add.length} already here. `, ignored > 0 && `${count(ignored, 'row')} skipped, with no Japanese or no meaning. `, 'They start as new cards in My words.']),
      el('div', { class: 'row' }, el('button', { class: 'plain', onclick: closeSheet }, 'Cancel'),
        el('button', { class: 'go', disabled: !add.length, onclick: () => {
          for (const n of add) { const id = newId(); state.notes[id] = { id, deck: 'm', ...n }; }
          save();
          closeSheet();
          toast(`Added ${count(add.length, 'word')}`);
          go('home');
        } }, 'Add')));
  }

  // ---- navigation and start-up ----

  let tab = 'home';
  const TABS = { home: renderHome, browse: renderBrowse, stats: renderStats, settings: renderSettings };
  function go(name) {
    tab = name;
    for (const b of document.querySelectorAll('#tabs button')) b.toggleAttribute('aria-current', b.dataset.tab === name);
    TABS[name]();
    view.scrollTop = 0;
  }
  $('#tabs').addEventListener('click', (e) => e.target.dataset.tab && go(e.target.dataset.tab));

  // The keyboard covers the page instead of resizing it, so make room for it here
  function fitKeyboard() {
    const covered = Math.max(0, document.documentElement.clientHeight - visualViewport.height);
    const typing = covered > 100;
    document.body.classList.toggle('typing', typing);
    document.body.style.setProperty('--keyboard', (typing ? covered : 0) + 'px');
    scrollTo(0, 0);
    if (typing && document.activeElement.matches('input')) document.activeElement.scrollIntoView({ block: 'center' });
  }
  visualViewport.addEventListener('resize', fitKeyboard);

  // Counts go stale while the app is in the background, so refresh on return
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !canSave) return;
    if (!ses) { if (tab === 'home' && !sheet.open) renderHome(); } else if (!ses.cur) nextCard();
  });

  document.addEventListener('keydown', (e) => {
    if (!ses?.cur || sheet.open || e.target.matches('input') || e.metaKey || e.ctrlKey) return;
    if (e.key === ' ' || e.key === 'Enter') {
      if (e.repeat) return;
      if (ses.lesson) endLesson(); else if (!ses.shown) { if (ses.steps.length) $('#answer').focus(); else reveal(); } else if (ses.typed) forward(ses.typed.ok); else answer(3);
    } else if (ses.shown && !ses.typed && '1234'.includes(e.key)) answer(+e.key);
    else if (e.key === 'u') undo();
    else return;
    e.preventDefault();
  });

  async function start() {
    try {
      const text = await call('load');
      if (text) state = parseState(text);
    } catch (e) {
      // Never write over a save that could not be read
      const backup = await call('load', { backup: true }).catch(() => null);
      try {
        state = parseState(backup);
        toast('Your progress was restored from the last daily backup.', 6000);
      } catch {
        $('#tabs').hidden = true;
        view.replaceChildren(el('div', { class: 'stack' }, el('h1', {}, 'Your progress could not be opened'),
          el('p', {}, 'Nothing has been changed or deleted. Close Oboe and open it again. If this keeps happening, your backups are in the Files app, under On My iPhone, Oboe.'), el('p', { class: 'soft small' }, String(e?.message || e))));
        return;
      }
    }
    canSave = true;
    go('home');
    if (!state.started) welcome();
  }
  start();
})();
