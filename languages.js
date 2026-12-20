// Everything that is different between languages lives here.
// To add a language: build its word list with build-words.js, then add an
// entry below. The /wormle command picks up the new choice automatically
// (re-run `npm run deploy` so Discord sees it).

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
// game.js decides which answers each level gets; hard also has to use
// every hint (see makeGuess).
const LEVELS = {
  easy: { name: 'Easy', emoji: '🟢', about: 'everyday words' },
  medium: { name: 'Medium', emoji: '🟡', about: 'less common words' },
  hard: { name: 'Hard', emoji: '🔴', about: 'rare words, and every hint you find must be used in your next guess' },
};

// Themed word lists live in themes.js and the themes/ folder.
const THEMES = buildThemes(LANGUAGES);

// Every word a player may guess in each language: the full dictionary plus
// any themed answers, so an answer is never rejected as "not a word".
// Built once at startup; a Set makes each lookup instant.
// RANK gives each word's place in the frequency list (0 = most common),
// so any list of answers can be sorted from easy to hard.
const GUESSABLE = {};
const RANK = {};
for (const [code, language] of Object.entries(LANGUAGES)) {
  GUESSABLE[code] = new Set([
    ...language.words.valid,
    ...Object.values(THEMES).flatMap(theme => theme.words[code] ?? []),
  ]);
  RANK[code] = new Map(language.words.valid.map((word, i) => [word, i]));
}

module.exports = { LANGUAGES, LEVELS, THEMES, GUESSABLE, RANK };
