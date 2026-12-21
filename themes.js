// Themed games. There are two kinds of theme:
//
//  - Topic themes (music, animals...): hand-picked words, one per line, in
//    themes/<language>/<theme>.txt. Every word should be a fun answer: no
//    names, plurals or verb forms. Add a language to a theme by adding its
//    file. A theme with no file for a language isn't offered in it.
//
//  - Letter-pattern themes (double letters...): picked automatically from
//    the language's normal answers (all levels), so they work in every
//    language and follow the word lists whenever they are rebuilt.
//
// To add a theme, add a line to TOPICS or PATTERNS, then re-run
// `npm run deploy` so the /wormle command shows it. Discord allows 25.

const fs = require('node:fs');
const path = require('node:path');

const TOPICS = {
  animals: 'Animals',
  music: 'Music',
  food: 'Food & drink',
  sports: 'Sports & games',
  nature: 'Nature & weather',
  body: 'Human body',
  space: 'Space',
  fantasy: 'Fantasy & myth',
  colors: 'Colors',
};

// How many times each letter appears, biggest first: LEVEL → [2, 2, 1].
function letterCounts(word) {
  const counts = {};
  for (const letter of word) counts[letter] = (counts[letter] ?? 0) + 1;
  return Object.values(counts).sort((a, b) => b - a);
}

// Each test gets a word and its language (for the vowels).
const PATTERNS = {
  double: {
    name: 'Double letters (like APPLE)',
    test: word => /(.)\1/u.test(word),
  },
  twice: {
    name: 'A letter used twice (like ROBOT)',
    test: word => letterCounts(word)[0] === 2,
  },
  thrice: {
    name: 'A letter used 3 times (like ERROR)',
    test: word => letterCounts(word)[0] === 3,
  },
  unique: {
    name: 'No repeated letters',
    test: word => letterCounts(word)[0] === 1,
  },
  vowels: {
    name: 'One vowel or none (like CRYPT)',
    test: (word, language) => [...word].filter(letter => language.vowels.includes(letter)).length <= 1,
  },
};

// The words in themes/<code>/<theme>.txt, or undefined if there is no file.
function readTopic(code, theme) {
  const file = path.join(__dirname, 'themes', code, `${theme}.txt`);
  if (!fs.existsSync(file)) return undefined;
  return fs.readFileSync(file, 'utf8')
    .split('\n')
    .map(line => line.trim().toUpperCase())
    .filter(line => line.length > 0);
}

// Builds every theme as { name, kind, words: { <language>: [...] } }, where
// kind is 'topic' or 'puzzle' (a letter pattern).
function buildThemes(languages) {
  const themes = {};

  for (const [id, name] of Object.entries(TOPICS)) {
    const words = {};
    for (const code of Object.keys(languages)) {
      const list = readTopic(code, id);
      if (list) words[code] = list;
    }
    themes[id] = { name, kind: 'topic', words };
  }

  for (const [id, { name, test }] of Object.entries(PATTERNS)) {
    const words = {};
    for (const [code, language] of Object.entries(languages)) {
      const answers = [...language.words.easy, ...language.words.medium, ...language.words.hard];
      words[code] = answers.filter(word => test(word, language));
    }
    themes[id] = { name, kind: 'puzzle', words };
  }

  return themes;
}

module.exports = { buildThemes, letterCounts };
