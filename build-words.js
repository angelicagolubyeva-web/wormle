const fs = require('node:fs');
const path = require('node:path');

// Which letters are allowed in each language (lowercase).
const LANGUAGES = {
  en: /^[a-z]{5}$/,
  ru: /^[а-я]{5}$/,
  uk: /^[абвгґдеєжзиіїйклмнопрстуфхцчшщьюя]{5}$/,
  de: /^[a-zäöü]{5}$/,   // no ß, so words with ß are dropped automatically
};

// How many words go into each level.
const EASY_COUNT = 1000;   // the 1,000 most common words
const HARD_COUNT = 2500;   // up to word number 2,500

// Lowercase a word, and treat Russian ё as е.
function normalize(word, lang) {
  let result = word.toLowerCase();
  if (lang === 'ru') result = result.replace(/ё/g, 'е');
  return result;
}

// Read a text file as a list of non-empty lines.
function readLines(file) {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0);
}

// Turn a list into rows of 10 words, easier to read by eye.
function toRows(list, perRow = 10) {
  const rows = [];
  for (let i = 0; i < list.length; i += perRow) {
    rows.push(list.slice(i, i + perRow).join(' '));
  }
  return rows.join('\n');
}

function buildLanguage(lang, alphabet) {
  const rawFile = path.join(__dirname, 'raw', `${lang}_50k.txt`);
  const blockFile = path.join(__dirname, 'blocklist', `${lang}.txt`);

  if (!fs.existsSync(rawFile)) {
    console.log(`Skipping ${lang}: ${rawFile} not found.`);
    return;
  }

  // Words you've decided to remove (names, slang, etc.).
  const blocked = new Set(readLines(blockFile).map(word => normalize(word, lang)));

  // A Set keeps each word only once, in the order it was added.
  const kept = new Set();

  for (const line of readLines(rawFile)) {
    // Each line looks like "слово 12345": take just the word.
    const word = normalize(line.split(' ')[0], lang);

    if (!alphabet.test(word)) continue;      // wrong length or letters
    if (/(.)\1\1/.test(word)) continue;      // same letter three times in a row
    if (blocked.has(word)) continue;         // on your blocklist

    kept.add(word);
  }

  // Back to uppercase, which is what the game uses.
  const words = [...kept].map(word => word.toUpperCase());

  const easy = words.slice(0, EASY_COUNT);
  const hard = words.slice(EASY_COUNT, HARD_COUNT);

  // Save the data for the bot.
  fs.mkdirSync(path.join(__dirname, 'words'), { recursive: true });
  fs.writeFileSync(
    path.join(__dirname, 'words', `${lang}.json`),
    JSON.stringify({ easy, hard, valid: words }, null, 2),
    'utf8',
  );

  // Save a readable version for you to review.
  fs.mkdirSync(path.join(__dirname, 'review'), { recursive: true });
  fs.writeFileSync(
    path.join(__dirname, 'review', `${lang}.txt`),
    `EASY\n${toRows(easy)}\n\nHARD\n${toRows(hard)}\n`,
    'utf8',
  );

  console.log(`${lang}: ${easy.length} easy, ${hard.length} hard, ${words.length} valid`);
}

for (const [lang, alphabet] of Object.entries(LANGUAGES)) {
  buildLanguage(lang, alphabet);
}