// The rules of Wormle, with no Discord code in them.

const { LANGUAGES, THEMES, GUESSABLE } = require('./languages');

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

// The list of possible answers for these settings, or undefined if none.
function answerList({ language, level, theme }) {
  const list = theme
    ? THEMES[theme]?.words[language]
    : LANGUAGES[language]?.words[level];
  return list?.length ? list : undefined;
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
  newGame,
  scoreGuess,
  getBoardRows,
  getLetterStates,
  normalizeGuess,
  makeGuess,
  isWon,
};
