const fs = require('node:fs');
const path = require('node:path');

// Which letters are allowed in each language (lowercase).
const LANGUAGES = {
  en: /^[a-z]{5}$/,
  ru: /^[а-я]{5}$/,
  uk: /^[абвгґдеєжзиіїйклмнопрстуфхцчшщьюя]{5}$/,
  de: /^[a-zäöü]{5}$/,   // no ß, so words with ß are dropped automatically
};

// How many answers go into each level. Only plain dictionary forms can be
// answers, so some languages have fewer than others: easy gets the most
// common 40% of them, hard the rest, up to 2,500 answers in all.
const EASY_SHARE = 0.4;
const MAX_ANSWERS = 2500;

// Lowercase a word, and treat Russian ё as е.
function normalize(word, lang) {
  let result = word.toLowerCase();
  if (lang === 'ru') result = result.replace(/ё/g, 'е');
  return result;
}

// Read every list for a language in a folder: <lang>.txt, which you edit by
// hand, plus the <lang>-*.txt lists that tools/find-exclusions.py writes.
function readLists(folder, lang) {
  const dir = path.join(__dirname, folder);
  if (!fs.existsSync(dir)) return new Set();
  const files = fs.readdirSync(dir).filter(name => name === `${lang}.txt` || name.startsWith(`${lang}-`));
  const words = files.flatMap(name => readLines(path.join(dir, name)));
  return new Set(words.map(word => normalize(word, lang)));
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

  if (!fs.existsSync(rawFile)) {
    console.log(`Skipping ${lang}: ${rawFile} not found.`);
    return;
  }

  // Words that are never allowed, not even as a guess: names, and words no
  // dictionary knows.
  const blocked = readLists('blocklist', lang);
  // Words that are fine to guess but make a dull answer: plurals, verb forms
  // like GOING, abbreviations, swear words.
  const notAnswers = readLists('not-answers', lang);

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
  const answers = [...kept].filter(word => !notAnswers.has(word)).map(word => word.toUpperCase());

  const total = Math.min(answers.length, MAX_ANSWERS);
  const easyCount = Math.round(total * EASY_SHARE);
  const easy = answers.slice(0, easyCount);
  const hard = answers.slice(easyCount, total);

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