// Writes build/source.json, the page AltStore reads to offer Oboe and its updates.
// Run after build.sh, with VERSION and REPO (owner/name) set.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const { VERSION, REPO } = process.env;
if (!VERSION || !REPO) throw new Error('Set VERSION and REPO first');

const latest = `https://github.com/${REPO}/releases/latest/download`;
const app = {
  name: 'Oboe',
  bundleIdentifier: 'app.oboe.study',
  developerName: REPO.split('/')[0],
  subtitle: 'Japanese flashcards that come back when you need them',
  localizedDescription: 'Learn kana, words and kanji with spaced repetition. Works offline.',
  iconURL: `${latest}/icon.png`,
  tintColor: '#d9372b',
  category: 'utilities',
  screenshots: [`${latest}/screenshot.png`],
  versions: [{
    version: VERSION,
    buildVersion: VERSION,
    date: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    localizedDescription: 'The latest build.',
    downloadURL: `https://github.com/${REPO}/releases/download/v${VERSION}/Oboe.ipa`,
    size: fs.statSync(path.join(root, 'build/Oboe.ipa')).size,
    minOSVersion: '16.0',
  }],
  appPermissions: { entitlements: [], privacy: {} },
};
const source = { name: 'Oboe', subtitle: app.subtitle, iconURL: app.iconURL, tintColor: app.tintColor, apps: [app], news: [] };
fs.writeFileSync(path.join(root, 'build/source.json'), JSON.stringify(source, null, 2) + '\n');
