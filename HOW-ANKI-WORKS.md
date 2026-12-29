# How the Anki phone app works

## What I looked at

There are two Anki phone apps.

| App | Phone | Source | What I did |
|---|---|---|---|
| AnkiDroid 2.25.3 | Android | Open | Read the Android code, and the Anki 26.05 engine its build file names |
| AnkiMobile | iPhone | Closed | Did not open it. Nothing below was checked against it |

Because AnkiDroid and Anki's engine are open source, I read the source at the version that ships. That gives better answers than decompiling the app.

AnkiDroid's build file names the engine as `0.1.68-anki26.05`. I read the engine at Anki's own `26.05` tag. I could not find a matching tag in the repository that packages it for Android, so that match rests on the version name.

## The idea

Anki shows you a card, you say how well you remembered it, and it picks the next date. The aim is to show each card just before you would forget it.

## The parts

```
Screens (Kotlin)  →  bridge  →  engine (Rust)  →  one SQLite file
```

- **Screens** draw the deck list, the card browser and the review screen. Cards are web pages shown inside the app.
- **The engine** does everything that matters: it picks the next card, works out dates, renders templates, searches, imports and syncs. The desktop app is built on the same engine.
- All access to the file goes through a single queue, so two actions can never change it at the same time.

## Notes and cards

You write a **note**, for example 食べる / たべる / to eat. A **note type** has templates that turn one note into several **cards**, such as Japanese → English and English → Japanese. Each card has its own schedule.

| Table | Holds |
|---|---|
| `notes` | What you typed |
| `cards` | State, due date, interval, lapses and memory values for each card |
| `revlog` | One row for every answer you have ever given |
| `decks`, `deck_config` | Decks and their options |
| `notetypes`, `templates`, `fields`, `tags` | How notes become cards |
| `graves` | What you deleted, so other devices can delete it too |

## What happens when you answer

A card moves through four states:

```
new → learning → review ⇄ relearning
```

1. The engine works out the result of all four buttons before you press one. That is where the times on the buttons come from.
2. You press Again, Hard, Good or Easy.
3. The card gets its new state and date, the answer is added to `revlog`, and the step can be undone.

Default settings:

| Setting | Value |
|---|---|
| Steps for a new card | 1 minute, then 10 minutes |
| Step after forgetting | 10 minutes |
| New cards a day | 20 |
| Reviews a day | 200 |
| A new day starts | 4am |
| Marked as a leech | After 8 lapses |
| Learning cards can come early by | 20 minutes |

## How it picks the date

Anki has two methods.

**The older one** multiplies the last interval by an ease that starts at 2.5. Hard multiplies by 1.2 instead, and Easy adds a further 1.3.

**FSRS**, the newer one, keeps two numbers for each card:

- **Stability**: how many days until your chance of remembering drops to 90%.
- **Difficulty**: from 1 to 10, how hard this card is for you.

It estimates your chance of remembering right now, updates both numbers from your answer, then picks the day when that chance will reach your target (90% by default). In the engine, FSRS is off unless it is turned on.

Intervals of 2.5 days or more are shifted by a small random amount, so cards learned together do not always come back together.

## The order of cards

1. Learning cards that are due now.
2. Reviews, with new cards mixed in evenly.
3. Learning cards due in the next 20 minutes, if nothing else is left.

It can also hold back sibling cards from the same note until tomorrow. That is off by default.

## Japanese in Anki

- Furigana is typed as `食[た]べる`. The filters `furigana:`, `kana:` and `kanji:` show it in different ways.
- Speech uses the phone's own voices.
- Typed answers are compared letter by letter, and the differences are highlighted.
- It ships with no Japanese content, no romaji typing and no stroke practice. Those come from shared decks and add-ons.

## Sync

The phone and server compare timestamps, then swap only what changed: deletions, then settings, then cards and notes in batches. A final count has to match on both sides, or the whole sync is undone and a full upload or download is needed.

## What Oboe does with this

| | Anki | Oboe |
|---|---|---|
| Scheduling | Older method or FSRS | FSRS only |
| Steps, day limits, 4am rollover, leeches, mixing, undo | Yes | Same behaviour |
| Cards from the same word on one day | Allowed by default | Never |
| Reading a kanji or word | You judge yourself, or build a card that checks typing | You type the reading and then the meaning, and Oboe marks both, as in WaniKani |
| New cards | Asked straight away | Shown first, then asked a few cards later |
| Listening, saying and writing cards | You build them | Built in, and they unlock once you can read the word |
| Japanese content | None | 104 hiragana, 104 katakana, 213 words, 102 kanji |
| Romaji to kana typing, drawing pad | Not built in | Built in |
| History | Every answer | Totals for each day |
| Anki decks | `.apkg` | Text export (`.txt`) only |
| Sync between devices | Yes | No, but you can save and restore a backup file |

Anki's engine is under the AGPL and AnkiDroid under the GPL, so I copied no code from either. Oboe's scheduler is written from scratch. The FSRS formulas and default weights come from `fsrs-rs`, which has a BSD licence. My tests match its published reference values.

## Where to look

| Topic | File |
|---|---|
| Review screen | AnkiDroid `ui/windows/reviewer/ReviewerViewModel.kt` |
| Single queue for the database | AnkiDroid `CollectionManager.kt` |
| Tables | Anki `rslib/src/storage/schema11.sql` and the upgrades beside it |
| Answering and card states | Anki `rslib/src/scheduler/answering/`, `rslib/src/scheduler/states/` |
| Card order | Anki `rslib/src/scheduler/queue/` |
| Furigana | Anki `rslib/src/template_filters.rs` |
| Sync | Anki `rslib/src/sync/collection/normal.rs` |
