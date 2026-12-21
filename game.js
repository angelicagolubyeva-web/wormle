// The rules of Wormle, with no Discord code in them.

const { LANGUAGES, LEVELS, TIERS, THEMES, GUESSABLE, levelId, tierOf, difficultyOrder } = require('./languages');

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

// Themes are short lists, so a tier that has fewer words than this
// borrows the nearest words from the other tier.
const MIN_THEME_WORDS = 10;

// A theme's common or rare words. Words are sorted from most common to
// rarest; the tier takes its own block, widened to MIN_THEME_WORDS if needed.
function themeTier(list, language, tier) {
  const sorted = [...list].sort((a, b) => difficultyOrder(language, a) - difficultyOrder(language, b));
  const wanted = TIERS.indexOf(tier);
  const tierAt = i => TIERS.indexOf(tierOf(language, sorted[i]));

  let from = 0;
  while (from < sorted.length && tierAt(from) < wanted) from++;
  let to = from;
  while (to < sorted.length && tierAt(to) === wanted) to++;

  while (to - from < MIN_THEME_WORDS && (from > 0 || to < sorted.length)) {
    if (to < sorted.length) to++;
    if (to - from < MIN_THEME_WORDS && from > 0) from--;
  }
  return sorted.slice(from, to);
}

// The list of possible answers for these settings, or undefined if none.
function answerList({ language, level, theme }) {
  const { tiers } = LEVELS[levelId(level)];
  const words = LANGUAGES[language]?.words;
  const list = theme
    ? THEMES[theme]?.words[language]
    : words && tiers.flatMap(tier => words[tier]);
  if (!list?.length) return undefined;
  if (!theme || tiers.length > 1) return list;
  return themeTier(list, language, tiers[0]);
}

// Create a new game object. Returns null if there are no words available.
function newGame(settings, ownerId) {
  const list = answerList(settings);
  if (!list) return null;

  return {
    ownerId,                   // Discord ID of the player who owns this game
    word: randomItem(list),
    language: settings.language,
    level: levelId(settings.level),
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
  answerList,
  newGame,
  scoreGuess,
  getBoardRows,
  getLetterStates,
  normalizeGuess,
  makeGuess,
  isWon,
};
