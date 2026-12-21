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
    // Shown on the Common and Rare buttons.
    examples: { common: ['APPLE', 'HOUSE', 'RIVER'], rare: ['ADAGE', 'QUASH', 'SCION'] },
    alphabet: /^[A-Z]{5}$/,
    vowels: 'AEIOU',
    keyboard: ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'],
  },
  ru: {
    name: 'Русский',
    command: 'wormle-russian',
    english: 'Russian',
    words: require('./words/ru.json'),
    // Shown on the Common and Rare buttons.
    examples: { common: ['КОШКА', 'ГОРОД', 'ЖИЗНЬ'], rare: ['СКЛЕП', 'ХОЛСТ', 'ВЕНЕЦ'] },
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
    // Shown on the Common and Rare buttons.
    examples: { common: ['МІСТО', 'КНИГА', 'ЖИТТЯ'], rare: ['КОКОН', 'ВУАЛЬ', 'РУСЛО'] },
    alphabet: /^[АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ]{5}$/,
    vowels: 'АЕЄИІЇОУЮЯ',
    keyboard: ['ЙЦУКЕНГШЩЗХЇ', 'ФІВАПРОЛДЖЄ', 'ҐЯЧСМИТЬБЮ'],
  },
  de: {
    name: 'Deutsch',
    command: 'wormle-german',
    english: 'German',
    words: require('./words/de.json'),
    // Shown on the Common and Rare buttons.
    examples: { common: ['APFEL', 'WOLKE', 'LEBEN'], rare: ['IMKER', 'ABTEI', 'KLUFT'] },
    alphabet: /^[A-ZÄÖÜ]{5}$/,
    vowels: 'AEIOUÄÖÜ',
    keyboard: ['QWERTZUIOPÜ', 'ASDFGHJKLÖÄ', 'YXCVBNM'],
  },
};

// Every answer is common (like APPLE) or rare (like ADAGE, a word even
// native speakers seldom hear): words/<language>.json has a list of each,
// made by build-words.js (English uses tools/rate-difficulty.py).
const TIERS = ['common', 'rare'];

// What players pick with a button before every game: which answers to play.
const LEVELS = {
  all: { name: 'All words', emoji: '🌍', tiers: TIERS },
  common: { name: 'Common', emoji: '🟢', tiers: ['common'] },
  rare: { name: 'Rare', emoji: '🔴', tiers: ['rare'] },
};

// Games saved before these levels existed.
const OLD_LEVELS = { easy: 'common', medium: 'common', hard: 'rare' };
const levelId = level => (LEVELS[level] ? level : OLD_LEVELS[level] ?? 'all');

// The line under a level's button, with examples in the game's language.
function levelAbout(level, code) {
  const { examples } = LANGUAGES[code];
  if (level === 'common') return `everyday words, like ${examples.common.join(', ')}`;
  if (level === 'rare') return `words even native speakers rarely hear, like ${examples.rare.join(', ')}`;
  return 'every word, common and rare';
}

// Themed word lists live in themes.js and the themes/ folder.
const THEMES = buildThemes(LANGUAGES);

// Every word a player may guess in each language: the full dictionary plus
// any themed answers, so an answer is never rejected as "not a word".
// Built once at startup; a Set makes each lookup instant.
const GUESSABLE = {};
// Whether each word is common or rare, for sorting themes. The answer
// lists say it first; difficulty/<language>.txt covers theme words that
// aren't answers; anything else counts as rare.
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
      if (TIERS.includes(level)) rated.set(word, level);
    }
  }
  for (const tier of TIERS) {
    for (const word of language.words[tier]) rated.set(word, tier);
  }

  // Within a tier, more common words (earlier in valid) come first.
  const rank = new Map(language.words.valid.map((word, i) => [word, i]));
  DIFFICULTY[code] = word => {
    const tier = rated.get(word) ?? 'rare';
    return { tier, order: TIERS.indexOf(tier) * 1e6 + (rank.get(word) ?? 1e5) };
  };
}

const tierOf = (code, word) => DIFFICULTY[code](word).tier;
const difficultyOrder = (code, word) => DIFFICULTY[code](word).order;

module.exports = {
  LANGUAGES, LEVELS, TIERS, THEMES, GUESSABLE,
  levelId, levelAbout, tierOf, difficultyOrder,
};
