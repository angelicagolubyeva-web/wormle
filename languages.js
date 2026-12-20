// Everything that is different between languages lives here.
// To add a language: build its word list with build-words.js, then add an
// entry below. The /wormle command picks up the new choice automatically
// (re-run `npm run deploy` so Discord sees it).

const LANGUAGES = {
  en: {
    name: 'English',
    words: require('./words/en.json'),
    alphabet: /^[A-Z]{5}$/,
    keyboard: ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'],
  },
  ru: {
    name: 'Русский',
    words: require('./words/ru.json'),
    alphabet: /^[А-Я]{5}$/,
    keyboard: ['ЙЦУКЕНГШЩЗХЪ', 'ФЫВАПРОЛДЖЭ', 'ЯЧСМИТЬБЮ'],
    // The word lists use Е in place of Ё, so guesses do too.
    normalize: word => word.replace(/Ё/g, 'Е'),
  },
  uk: {
    name: 'Українська',
    words: require('./words/uk.json'),
    alphabet: /^[АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ]{5}$/,
    keyboard: ['ЙЦУКЕНГШЩЗХЇ', 'ФІВАПРОЛДЖЄ', 'ҐЯЧСМИТЬБЮ'],
  },
  de: {
    name: 'Deutsch',
    words: require('./words/de.json'),
    alphabet: /^[A-ZÄÖÜ]{5}$/,
    keyboard: ['QWERTZUIOPÜ', 'ASDFGHJKLÖÄ', 'YXCVBNM'],
  },
};

// Word levels. Each one is a list inside words/<language>.json.
const LEVELS = {
  easy: 'Easy',
  hard: 'Hard',
};

// Themed word lists. A theme can leave out languages it has no words for.
const THEMES = {
  animals: {
    name: 'Animals',
    words: {
      en: ['TIGER', 'MOUSE', 'HORSE', 'SHEEP', 'EAGLE'],
      ru: ['ОЛЕНЬ', 'ЗЕБРА', 'КОБРА', 'ЖИРАФ', 'БАРАН'],
      uk: ['ОЛЕНЬ', 'ЗЕБРА', 'КОБРА', 'ЖИРАФ', 'БАРАН'],
      de: ['KATZE', 'PFERD', 'ZIEGE', 'FUCHS', 'SCHAF'],
    },
  },
};

// Every word a player may guess in each language: the full dictionary plus
// any themed answers, so an answer is never rejected as "not a word".
// Built once at startup; a Set makes each lookup instant.
const GUESSABLE = {};
for (const [code, language] of Object.entries(LANGUAGES)) {
  GUESSABLE[code] = new Set([
    ...language.words.valid,
    ...Object.values(THEMES).flatMap(theme => theme.words[code] ?? []),
  ]);
}

module.exports = { LANGUAGES, LEVELS, THEMES, GUESSABLE };
