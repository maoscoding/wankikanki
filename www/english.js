// Checks a typed English meaning: other wordings count, and small typos are forgiven.
(function (root) {
  'use strict';

  // Other wordings that count, wherever the first one is an accepted meaning
  const ALSO = `
one=1
two=2
three=3
four=4
five=5
six=6
seven=7
eight=8
nine=9
ten=10
hundred=one hundred, 100
thousand=one thousand, 1000
ten thousand=10000
me=myself
father=dad, daddy
mother=mom, mum, mommy, mummy
child=kid, children
friend=pal, buddy, mate
person=people, human
man=men
woman=women, lady
older brother=big brother, elder brother
older sister=big sister, elder sister
younger brother=little brother
younger sister=little sister
noon=midday
daytime=day time
night=evening
go home=return home, go back, return
see=look, look at
listen=listen to, hear
hear=listen
speak=talk
make=create
get up=wake up
sleep=go to sleep
leave=go out, exit
go out=leave
exit=leave, come out
enter=go in, come in, go into
ride=board
rest=take a break, day off, holiday
take time off=take a day off, take a holiday
finish=end
begin=start
memorise=memorize, remember, learn
study=learn, learning
live=reside
play=have fun
wear=put on clothes
stand=stand up
sit=sit down
big=large
small=little
high=tall
cheap=inexpensive
delicious=tasty, yummy
fun=enjoyable, pleasant
difficult=hard
easy=simple
near=close, nearby
many=much, lots of
a lot=lots, lots of, many
few=little
a little=little, a bit, bit
liked=like, to like
favourite=favorite
disliked=dislike, hate
good at=skilled, skillful, skilful, good
bad at=unskilled, unskillful, poor at, bad
well=healthy, fine, energetic
lively=energetic
pretty=beautiful
cooked rice=rice
vegetables=veggies, vegetable
train=electric train
car=automobile
bicycle=bike, cycle
aeroplane=airplane, plane
road=street, path
above=over, on
up=above
on top=on, top
below=beneath, down
down=under
inside=in, middle
outside=out
middle=center, centre
front=in front, in front of
behind=back, in back
next to=beside, neighbour, neighbor
house=home
university=college
shop=store
toilet=bathroom, restroom
telephone=phone, to call, call
clothes=clothing
television=tv
photograph=photo, picture
sea=ocean
autumn=fall
Japanese language=Japanese
English language=English
film=movie
travel=to travel, journey
cooking=to cook, cook, cuisine
excuse me=pardon me
thank you=thanks
every=each
earth=ground, dirt
ahead=before
previous=former, past
origin=root, source
country=nation
spirit=energy, mood
electricity=electric
bag=handbag
desk=table
`;

  const plain = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(?:(?:to|a|an|the) )+/, '');
  // "to eat", "Eat" and "eats" are all the same answer
  const key = (s) => plain(s).replace(/ /g, '').replace(/(?<=..)s$/, '');
  const also = new Map(ALSO.trim().split('\n').map((line) => line.split('=')).map(([a, b]) => [key(a), b.split(',').map(key).filter(Boolean)]));

  const parts = (s) => s.split(/[,;/、；](?![^(]*\))/); // but not at a comma inside brackets

  // Everything that counts for a meaning such as "cold (weather), chilly". What is in
  // brackets may be left out.
  function keys(meaning) {
    const out = new Set();
    for (const part of parts(meaning)) {
      for (const k of [key(part.replace(/\([^)]*\)/g, ' ')), key(part)]) {
        if (k) for (const each of [k, ...(also.get(k) || [])]) out.add(each);
      }
    }
    return out;
  }

  // Letters to add, drop, change or swap to get from one word to the other
  function distance(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }
  const slack = (word) => (word.length < 5 ? 0 : word.length < 8 ? 1 : 2);

  // Returns 'yes', 'close' (a typo) or 'no'. everything: the meanings of all other
  // cards, so that "mouth" is never taken as a typo for "month".
  function check(typed, meaning, everything = []) {
    const right = keys(meaning), said = parts(typed).map(key).filter(Boolean);
    if (!said.length) return 'no';
    if (said.every((p) => right.has(p))) return 'yes';
    const others = new Set(everything.flatMap((m) => [...keys(m)]));
    const near = (p) => right.has(p) || (!others.has(p) && [...right].some((r) => p[0] === r[0] && distance(p, r) <= slack(r)));
    return said.every(near) ? 'close' : 'no';
  }

  root.English = { keys, check };
})(globalThis);
