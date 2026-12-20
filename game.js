// The rules of Wormle, with no Discord code in them.

const { LANGUAGES, THEMES, GUESSABLE, RANK } = require('./languages');

const WORD_LENGTH = 5;
const MAX_GUESSES = 6;

// Tile states. game-image.js colors the tiles by these values.
const CORRECT = '🟩';   // right letter, right spot
const PRESENT = '🟨';   // right letter, wrong spot
const ABSENT = '⬛';    // not in the word

// Higher number = more useful information about a letter.
const PRIORITY = { [ABSENT]: 1, [PRESENT]: 2, [CORRECT]: 3 };

function randomItem(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// Every answer for a language or theme, most common word first.
function allAnswers(language, theme) {
  if (theme) {
    const list = THEMES[theme]?.words[language];
    if (!list) return undefined;
    // Words missing from the frequency list count as the rarest.
    const rank = word => RANK[language].get(word) ?? Infinity;
    return [...list].sort((a, b) => rank(a) - rank(b));
  }
  const words = LANGUAGES[language]?.words;
  return words && [...words.easy, ...words.hard];
}

// The part of a list (most common first) that a level plays with.
// Big lists are cut in thirds. Short theme lists would leave too few words
// per level, so there easy is the common half, hard the rare half, and
// medium the middle half.
const LEVEL_PARTS = {
  big: { easy: [0, 1 / 3], medium: [1 / 3, 2 / 3], hard: [2 / 3, 1] },
  small: { easy: [0, 1 / 2], medium: [1 / 4, 3 / 4], hard: [1 / 2, 1] },
};

function levelSlice(list, level) {
  const parts = list.length >= 300 ? LEVEL_PARTS.big : LEVEL_PARTS.small;
  const [from, to] = parts[level] ?? parts.medium;
  return list.slice(Math.floor(list.length * from), Math.ceil(list.length * to));
}

// The list of possible answers for these settings, or undefined if none.
function answerList({ language, level, theme }) {
  const list = allAnswers(language, theme);
  if (!list?.length) return undefined;
  return levelSlice(list, level);
}

// Create a new game object. Returns null if there are no words available.
function newGame(settings, ownerId) {
  const list = answerList(settings);
  if (!list) return null;

  return {
    ownerId,                   // Discord ID of the player who owns this game
    word: randomItem(list),
    language: settings.language,
    level: settings.level,
    theme: settings.theme ?? null,
    guesses: [],
    finished: false,
  };
}

// Wordle-style feedback for one guess, handling repeated letters.
function scoreGuess(guess, answer) {
  const result = Array(WORD_LENGTH).fill(ABSENT);
  const remaining = [...answer];

  // First, mark correct letters in the correct positions.
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === answer[i]) {
      result[i] = CORRECT;
      remaining[i] = null;
    }
  }

  // Then, mark letters that appear somewhere else in the word.
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (result[i] === CORRECT) continue;

    const index = remaining.indexOf(guess[i]);
    if (index !== -1) {
      result[i] = PRESENT;
      remaining[index] = null;
    }
  }

  return result;
}

// Turns each guess into { guess, states }, which the image drawing needs.
function getBoardRows(game) {
  return game.guesses.map(guess => ({
    guess,
    states: scoreGuess(guess, game.word),
  }));
}

// The best-known state of every letter guessed so far, for the keyboard.
function getLetterStates(boardRows) {
  const letterStates = {};

  for (const { guess, states } of boardRows) {
    [...guess].forEach((letter, i) => {
      const known = letterStates[letter];
      if (!known || PRIORITY[states[i]] > PRIORITY[known]) {
        letterStates[letter] = states[i];
      }
    });
  }

  return letterStates;
}

// Clean up what the player typed: trim, uppercase, language quirks.
function normalizeGuess(text, language) {
  const guess = text.trim().toUpperCase();
  return LANGUAGES[language].normalize?.(guess) ?? guess;
}

// Hard level: a guess must keep every green letter in its spot and use
// every yellow letter. Returns what the guess misses, or null if it's fine.
// Checking the last guess is enough, because it had to follow the same rule.
function missedHint(game, guess) {
  const last = game.guesses.at(-1);
  if (!last) return null;

  const states = scoreGuess(last, game.word);
  const needed = {};

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (states[i] === CORRECT && guess[i] !== last[i]) {
      return `letter ${i + 1} must be **${last[i]}**.`;
    }
    if (states[i] !== ABSENT) needed[last[i]] = (needed[last[i]] ?? 0) + 1;
  }

  for (const [letter, count] of Object.entries(needed)) {
    if ([...guess].filter(l => l === letter).length < count) {
      return `your guess must use **${letter}**.`;
    }
  }
  return null;
}

// Checks a guess and, if it is allowed, adds it to the game.
// Returns { ok: true } or { ok: false, reason } for the player.
function makeGuess(game, guess) {
  if (game.finished) {
    return { ok: false, reason: 'This game has already ended. Start a new one!' };
  }
  if (!LANGUAGES[game.language].alphabet.test(guess)) {
    return { ok: false, reason: 'Please enter exactly five letters from this game’s alphabet.' };
  }
  if (!GUESSABLE[game.language].has(guess)) {
    return { ok: false, reason: `**${guess}** isn’t in the word list. Try another word!` };
  }

  const hint = game.level === 'hard' && missedHint(game, guess);
  if (hint) return { ok: false, reason: `Hard level: ${hint}` };

  game.guesses.push(guess);

  if (guess === game.word || game.guesses.length >= MAX_GUESSES) {
    game.finished = true;
  }

  return { ok: true };
}

function isWon(game) {
  return game.guesses.at(-1) === game.word;
}

module.exports = {
  MAX_GUESSES,
  answerList,
  newGame,
  scoreGuess,
  getBoardRows,
  getLetterStates,
  normalizeGuess,
  makeGuess,
  isWon,
};
