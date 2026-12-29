# Oboe (覚え)

Japanese flashcards for iPhone that come back when you need them. Works offline. Your progress stays on the phone.

## Install it with AltStore

You do this once. Steps 1 to 3 follow [AltStore's Windows guide](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows).

1. On the PC, install **iTunes** from the Microsoft Store and **AltServer** from [altstore.io](https://altstore.io). Run AltServer as administrator.
2. Plug in the iPhone and unlock it. In iTunes, sign in and turn on **Wi-Fi sync** for the phone. Then click the AltServer icon in the taskbar, choose **Install AltStore**, pick the phone and enter your Apple ID.
3. On the iPhone, go to **Settings → General → VPN & Device Management** and trust your Apple ID. Then turn on **Settings → Privacy & Security → Developer Mode**.
4. In AltStore, open **Sources**, tap **+** and paste this:

   `https://github.com/maoscoding/wankikanki/releases/latest/download/source.json`

5. Open Oboe in that source and install it. The phone must be on the same Wi-Fi as the PC, or plugged into it, with AltServer running.

If the source doesn't load, download `Oboe.ipa` from the [latest release](https://github.com/maoscoding/wankikanki/releases/latest) on the phone, then open it with **+** on AltStore's **My Apps** tab.

### Keeping it working

- With a free Apple ID, an app stops opening after 7 days unless AltStore refreshes it. AltStore tries to do this by itself whenever the phone is on the same Wi-Fi as the PC and AltServer is running, so let AltServer start with Windows. Refreshing keeps your progress.
- Only 3 sideloaded apps can be active at a time. AltStore can deactivate one to make room, and it keeps that app’s data.
- **Deleting Oboe deletes your progress.** Use **Settings → Save a backup** first.

## Using it

- Pick a starting point, then tap **Study**. New kanji and words are shown to you first. After that they come up on their own, and you type how they're read, then what they mean. Type romaji and it turns into kana.
- You need both right for a card to move on. Miss one and it comes back soon.
- Oboe forgives small typos in English, and any one listed meaning is enough. If it marks a fair answer wrong, tap **Count it as right**, or **Undo** to answer again.
- For a kanji, any reading Oboe lists is right: 食 can be ショク, た or たべる.
- To judge yourself instead, turn off **Settings → Type answers**.
- For a better voice, go to the iPhone's **Settings → Accessibility → Spoken Content → Voices → Japanese** and download an Enhanced one. Oboe uses it from then on.
- To bring words from Anki, export them on a computer as **Notes in Plain Text (.txt)**, then use **Settings → Import a file**.
- Oboe also keeps a copy for each of the last 7 days you studied, in the Files app under **On My iPhone → Oboe**.

## Changing it

The app is the web page in `www/`. `ios/Oboe.swift` wraps it for the phone and adds saving, speech, sharing and reminders.

| Task | Command |
|---|---|
| Try it on a computer | `node .claude/serve.js`, then open http://localhost:5178 |
| Run the tests | `node --test tests/*.test.js` |
| Build the app on a Mac | `sh ios/build.sh` |
| Try it on a simulated iPhone, on a Mac | `sh ios/try.sh` |

Each push runs the tests, opens the app on a simulated iPhone and builds `Oboe.ipa`. A push to `main` also publishes it as a release, and AltStore then offers the update.

To add built-in words, edit `www/decks.js`. To accept more English wordings, such as "movie" for "film", edit the list in `www/english.js`.

## Credits

Scheduling uses the FSRS formulas and default weights from [fsrs-rs](https://github.com/open-spaced-repetition/fsrs-rs) ([BSD-3-Clause](LICENSE-fsrs-rs.txt)). Oboe is not affiliated with Anki. [HOW-ANKI-WORKS.md](HOW-ANKI-WORKS.md) describes what it borrows from Anki's design.
