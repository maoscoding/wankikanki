// Japanese text helpers: kana conversion, furigana, answer checking, Anki text import.
(function (root) {
  'use strict';

  // One row per consonant, vowels in the order a i u e o. "." marks a gap.
  const ROWS = {
    '': 'あ い う え お', k: 'か き く け こ', s: 'さ し す せ そ', t: 'た ち つ て と', n: 'な に ぬ ね の',
    h: 'は ひ ふ へ ほ', m: 'ま み む め も', y: 'や . ゆ いぇ よ', r: 'ら り る れ ろ', w: 'わ うぃ . うぇ を',
    g: 'が ぎ ぐ げ ご', z: 'ざ じ ず ぜ ぞ', d: 'だ ぢ づ で ど', b: 'ば び ぶ べ ぼ', p: 'ぱ ぴ ぷ ぺ ぽ',
    ky: 'きゃ . きゅ . きょ', sh: 'しゃ し しゅ しぇ しょ', sy: 'しゃ . しゅ . しょ', ch: 'ちゃ ち ちゅ ちぇ ちょ',
    ty: 'ちゃ . ちゅ . ちょ', ts: 'つぁ つぃ つ つぇ つぉ', ny: 'にゃ . にゅ . にょ', hy: 'ひゃ . ひゅ . ひょ',
    my: 'みゃ . みゅ . みょ', ry: 'りゃ . りゅ . りょ', gy: 'ぎゃ . ぎゅ . ぎょ', j: 'じゃ じ じゅ じぇ じょ',
    jy: 'じゃ . じゅ . じょ', zy: 'じゃ . じゅ . じょ', by: 'びゃ . びゅ . びょ', py: 'ぴゃ . ぴゅ . ぴょ',
    f: 'ふぁ ふぃ ふ ふぇ ふぉ', v: 'ゔぁ ゔぃ ゔ ゔぇ ゔぉ', th: '. てぃ . . .', dh: '. でぃ でゅ . .',
    x: 'ぁ ぃ ぅ ぇ ぉ', l: 'ぁ ぃ ぅ ぇ ぉ', xy: 'ゃ . ゅ . ょ', ly: 'ゃ . ゅ . ょ',
  };
  const SYLLABLES = new Map();
  for (const [c, row] of Object.entries(ROWS)) {
    row.split(' ').forEach((k, i) => k !== '.' && SYLLABLES.set(c + 'aiueo'[i], k));
  }

  const toHiragana = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const toKatakana = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

  // Romaji to hiragana. With done=false an unfinished tail such as "k" or "n"
  // stays in Latin letters, so it can be used while someone is still typing.
  function toKana(input, done = true) {
    const s = input.toLowerCase();
    let out = '';
    for (let i = 0; i < s.length;) {
      const c = s[i], next = s[i + 1];
      if (c === '-') { out += 'ー'; i++; continue; }
      if (!/[a-z]/.test(c)) { out += input[i++]; continue; }
      if (c === 'n') {
        if (next === "'") { out += 'ん'; i += 2; continue; }
        if (next === 'n') {
          if (!done && i + 2 >= s.length) { out += 'nn'; i += 2; continue; }
          // "nn" is ん, but in "konna" the second n starts な
          out += 'ん';
          i += /[aiueoy]/.test(s[i + 2] || '') ? 1 : 2;
          continue;
        }
        if (next === undefined && done) { out += 'ん'; i++; continue; }
        if (next !== undefined && !/[aiueoy]/.test(next)) { out += 'ん'; i++; continue; }
      }
      if ((c === next && !/[aiueon]/.test(c)) || (c === 't' && next === 'c')) { out += 'っ'; i++; continue; }
      let hit = 0;
      for (let len = 3; len > 0 && !hit; len--) {
        const kana = i + len <= s.length && SYLLABLES.get(s.slice(i, i + len));
        if (kana) { out += kana; hit = len; }
      }
      if (hit) i += hit; else out += input[i++];
    }
    return out;
  }

  const SPELL = { し: 'shi', ち: 'chi', つ: 'tsu', ふ: 'fu', じ: 'ji', ぢ: 'ji', づ: 'zu', を: 'o', ん: 'n', てぃ: 'ti', でぃ: 'di', でゅ: 'dyu' };
  const PLAIN = new Map();
  for (const c of ['', 'k', 's', 't', 'n', 'h', 'm', 'y', 'r', 'w', 'g', 'z', 'd', 'b', 'p', 'f', 'v', 'sh', 'ch', 'j',
    'ts', 'ky', 'ny', 'hy', 'my', 'ry', 'gy', 'by', 'py', 'th', 'dh']) {
    ROWS[c].split(' ').forEach((k, i) => k !== '.' && !PLAIN.has(k) && PLAIN.set(k, SPELL[k] || c + 'aiueo'[i]));
  }
  PLAIN.set('ん', 'n');
  const MACRON = { a: 'ā', i: 'ī', u: 'ū', e: 'ē', o: 'ō' };

  // Hepburn-style romaji, as printed on station signs.
  function toRomaji(kana) {
    const s = toHiragana(kana);
    let out = '', double = false;
    for (let i = 0; i < s.length;) {
      if (s[i] === 'っ') { double = true; i++; continue; }
      if (s[i] === 'ー') { out = out.replace(/[aiueo]$/, (v) => MACRON[v]); i++; continue; }
      const two = PLAIN.get(s.slice(i, i + 2));
      const r = (s[i + 1] && two) || PLAIN.get(s[i]) || s[i];
      if (/^[aiueoy]/.test(r) && s[i - 1] === 'ん') out += "'";
      out += double ? (r.startsWith('ch') ? 't' : r[0]) + r : r;
      double = false;
      i += s[i + 1] && two ? 2 : 1;
    }
    return out;
  }

  // ---- furigana, in Anki's own notation: 食[た]べる, or " 日本[にほん]" with a
  // space to mark where the kanji begins ----

  const RUBY = / ?([^ >]+?)\[(.+?)\]/g;

  function furigana(text) {
    const parts = [];
    let at = 0;
    for (const m of text.matchAll(RUBY)) {
      if (m.index > at) parts.push({ t: text.slice(at, m.index) });
      // Without a space, kana before the kanji is not part of the reading
      const lead = m[0].startsWith(' ') ? '' : (m[1].match(/^[ぁ-ゖァ-ヶー、。！？「」]+(?=[^ぁ-ゖァ-ヶー])/) || [''])[0];
      if (lead) parts.push({ t: lead });
      parts.push({ t: m[1].slice(lead.length), r: m[2] });
      at = m.index + m[0].length;
    }
    if (at < text.length) parts.push({ t: text.slice(at) });
    return parts;
  }
  const written = (text) => furigana(text).map((p) => p.t).join('');
  const reading = (text) => furigana(text).map((p) => p.r || p.t).join('');

  // ---- checking a typed answer ----

  const VOWEL = {};
  for (const [k, r] of PLAIN) VOWEL[k[k.length - 1]] ??= r[r.length - 1];

  function normal(s) {
    const h = toHiragana(s.normalize('NFKC')).replace(/[\s、。！？!?.,・~〜「」]/g, '');
    let out = '';
    for (const c of h) out += c === 'ー' ? ({ a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お' })[VOWEL[out.at(-1)]] || '' : c;
    return out;
  }

  // typed may be kana, romaji or kanji. answers: accepted spellings.
  function matches(typed, answers) {
    const raw = typed.trim();
    if (!raw) return false;
    const tries = new Set([normal(raw), normal(toKana(raw))]);
    return answers.some((a) => tries.has(normal(a)) || raw.toLowerCase() === toRomaji(a));
  }

  // Every reading that counts for a kanji. た(べる) allows た and たべる, みっ(つ) also allows み.
  function kanjiReadings({ on, kun }) {
    const kuns = (kun || '').split('、').flatMap((k) => {
      const stem = k.replace(/\(.*/, '');
      return [stem, stem.replace(/っ$/, ''), k.replace(/[()]/g, '')];
    });
    return [...new Set([...(on || '').split('、'), ...kuns])].filter(Boolean);
  }

  // Marks which characters of the answer were typed correctly (longest common run).
  function diff(typed, answer) {
    const a = [...normal(toKana(typed))], b = [...normal(answer)];
    const n = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) n[i][j] = a[i] === b[j] ? n[i + 1][j + 1] + 1 : Math.max(n[i + 1][j], n[i][j + 1]);
    }
    const out = [];
    for (let i = 0, j = 0; j < b.length;) {
      if (i < a.length && a[i] === b[j]) { out.push({ t: b[j++], ok: true }); i++; }
      else if (i < a.length && n[i + 1][j] >= n[i][j + 1]) i++;
      else out.push({ t: b[j++], ok: false });
    }
    return out;
  }

  // ---- "Notes in Plain Text (.txt)" files exported from Anki ----

  const HAS_JP = /[぀-ヿ㐀-鿿々]/;
  const KANJI = /[㐀-鿿々]/;
  const ALL_KANA = /^[぀-ヿ\s・]+$/;

  function parseTable(text, sep) {
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && cell === '') quoted = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
  const stripHtml = (s) => s
    .replace(/<ruby>\s*(?:<rb>)?(.*?)(?:<\/rb>)?\s*<rt>(.*?)<\/rt>\s*<\/ruby>/g, ' $1[$2]')
    .replace(/\[sound:[^\]]*\]/g, '').replace(/<br\s*\/?>|<\/div>/gi, ' ').replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, e) => ENTITY[e]).replace(/\s+/g, ' ').trim();

  // Works out which columns hold the word, its reading and its meaning.
  function parseAnkiText(text) {
    let sep = '\t', skip = [];
    const body = text.replace(/^\uFEFF/, '').split('\n').filter((line) => {
      const head = line.match(/^#([a-z ]+):(.*?)\r?$/);
      if (!head) return true;
      const names = { tab: '\t', comma: ',', semicolon: ';', pipe: '|', colon: ':', space: ' ' };
      if (head[1] === 'separator') sep = names[head[2].toLowerCase()] || head[2] || '\t';
      if (/ column$/.test(head[1])) skip.push(+head[2] - 1);
      return false;
    }).join('\n');
    if (!/^#separator/m.test(text) && !body.includes('\t') && body.includes(',')) sep = ',';
    const notes = [];
    let ignored = 0;
    for (const row of parseTable(body, sep)) {
      const cells = row.map((c, i) => (skip.includes(i) ? '' : stripHtml(c))).filter(Boolean);
      const jp = cells.find((c) => HAS_JP.test(c));
      const en = cells.find((c) => !HAS_JP.test(c) && /\p{L}/u.test(c));
      if (!jp || !en) { if (cells.length) ignored++; continue; }
      const kana = cells.find((c) => c !== jp && ALL_KANA.test(c));
      const needsReading = kana && KANJI.test(jp) && !jp.includes('[');
      notes.push({ jp: needsReading ? `${jp}[${kana.trim()}]` : jp, en });
    }
    return { notes, ignored };
  }

  root.Japanese = {
    toKana, toRomaji, toHiragana, toKatakana, furigana, written, reading, matches, kanjiReadings, diff, parseAnkiText, HAS_JP, KANJI,
  };
})(globalThis);
