// Everything that is different between languages lives here.
// To add a language: build its word list with build-words.js, then add an
// entry below. The /wormle command picks up the new choice automatically
// (re-run `npm run deploy` so Discord sees it).

const fs = require('node:fs');
const path = require('node:path');
const { buildThemes } = require('./themes');

const LANGUAGES = {
  en: {
    name: 'English',
    command: 'wormle',
    english: 'English',
    words: require('./words/en.json'),
    alphabet: /^[A-Z]{5}$/,
    vowels: 'AEIOU',
    keyboard: ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'],
  },
  ru: {
    name: 'Русский',
    command: 'wormle-russian',
    english: 'Russian',
    words: require('./words/ru.json'),
    alphabet: /^[А-Я]{5}$/,
    vowels: 'АЕИОУЫЭЮЯ',
    keyboard: ['ЙЦУКЕНГШЩЗХЪ', 'ФЫВАПРОЛДЖЭ', 'ЯЧСМИТЬБЮ'],
    // The word lists use Е in place of Ё, so guesses do too.
    normalize: word => word.replace(/Ё/g, 'Е'),
  },
  uk: {
    name: 'Українська',
    command: 'wormle-ukrainian',
    english: 'Ukrainian',
    words: require('./words/uk.json'),
    alphabet: /^[АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ]{5}$/,
    vowels: 'АЕЄИІЇОУЮЯ',
    keyboard: ['ЙЦУКЕНГШЩЗХЇ', 'ФІВАПРОЛДЖЄ', 'ҐЯЧСМИТЬБЮ'],
  },
  de: {
    name: 'Deutsch',
    command: 'wormle-german',
    english: 'German',
    words: require('./words/de.json'),
    alphabet: /^[A-ZÄÖÜ]{5}$/,
    vowels: 'AEIOUÄÖÜ',
    keyboard: ['QWERTZUIOPÜ', 'ASDFGHJKLÖÄ', 'YXCVBNM'],
  },
};

// Difficulty levels. Players pick one with a button before every game.
// Each level is about how hard the words are: words/<language>.json has a
// list for each, sorted by build-words.js (English uses learner levels, see
// tools/rate-difficulty.py).
const LEVELS = {
  easy: { name: 'Easy', emoji: '🟢', about: 'everyday words anyone knows, like APPLE' },
  medium: { name: 'Medium', emoji: '🟡', about: 'trickier words, like SWORD' },
  hard: { name: 'Hard', emoji: '🔴', about: 'rare, complex words, like ADAGE' },
};
const LEVEL_ORDER = Object.keys(LEVELS);

// Themed word lists live in themes.js and the themes/ folder.
const THEMES = buildThemes(LANGUAGES);

// Every word a player may guess in each language: the full dictionary plus
// any themed answers, so an answer is never rejected as "not a word".
// Built once at startup; a Set makes each lookup instant.
const GUESSABLE = {};
// How hard each word is, for sorting themes: { WORD: { level, order } }.
// The answer lists say it first; difficulty/<language>.txt covers theme
// words that aren't answers; anything else counts as hard.
const DIFFICULTY = {};

for (const [code, language] of Object.entries(LANGUAGES)) {
  GUESSABLE[code] = new Set([
    ...language.words.valid,
    ...Object.values(THEMES).flatMap(theme => theme.words[code] ?? []),
  ]);

  const rated = new Map();
  const file = path.join(__dirname, 'difficulty', `${code}.txt`);
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const [word, level] = line.trim().split(' ');
      if (LEVELS[level]) rated.set(word, level);
    }
  }
  for (const level of LEVEL_ORDER) {
    for (const word of language.words[level]) rated.set(word, level);
  }

  // Within a level, more common words (earlier in valid) come first.
  const rank = new Map(language.words.valid.map((word, i) => [word, i]));
  DIFFICULTY[code] = word => {
    const level = rated.get(word) ?? 'hard';
    return { level, order: LEVEL_ORDER.indexOf(level) * 1e6 + (rank.get(word) ?? 1e5) };
  };
}

const levelOf = (code, word) => DIFFICULTY[code](word).level;
const difficultyOrder = (code, word) => DIFFICULTY[code](word).order;

module.exports = { LANGUAGES, LEVELS, LEVEL_ORDER, THEMES, GUESSABLE, levelOf, difficultyOrder };
