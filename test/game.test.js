const test = require('node:test');
const assert = require('node:assert');

const { scoreGuess, newGame, makeGuess, normalizeGuess, getBoardRows, getLetterStates, isWon } = require('../game');
const { LANGUAGES, THEMES, GUESSABLE } = require('../languages');

test('scores a guess like Wordle', () => {
  assert.deepStrictEqual(scoreGuess('CRANE', 'CLOUD'), ['🟩', '⬛', '⬛', '⬛', '⬛']);
  assert.deepStrictEqual(scoreGuess('CLOUD', 'CLOUD'), ['🟩', '🟩', '🟩', '🟩', '🟩']);
});

test('handles repeated letters', () => {
  // Only one E in the answer, so only one E is marked.
  assert.deepStrictEqual(scoreGuess('GEESE', 'THEME'), ['⬛', '⬛', '🟩', '⬛', '🟩']);
  assert.deepStrictEqual(scoreGuess('EERIE', 'THERE'), ['🟨', '⬛', '🟨', '⬛', '🟩']);
});

test('keyboard keeps the best state of each letter', () => {
  const game = { word: 'CLOUD', guesses: ['LEMON', 'CLOUD'] };
  const states = getLetterStates(getBoardRows(game));
  assert.strictEqual(states.L, '🟩');
  assert.strictEqual(states.E, '⬛');
});

test('a full game can be won', () => {
  const game = newGame({ language: 'en', level: 'easy' }, 'player');
  assert.ok(makeGuess(game, game.word).ok);
  assert.ok(game.finished && isWon(game));
  assert.strictEqual(makeGuess(game, game.word).ok, false);
});

test('a game ends after six wrong guesses', () => {
  const game = newGame({ language: 'en', level: 'easy' }, 'player');
  game.word = 'CLOUD';
  for (let i = 0; i < 6; i++) assert.ok(makeGuess(game, 'CRANE').ok);
  assert.ok(game.finished && !isWon(game));
});

test('rejects made-up words and wrong letters', () => {
  const game = newGame({ language: 'en', level: 'easy' }, 'player');
  assert.strictEqual(makeGuess(game, 'CLOOP').ok, false);
  assert.strictEqual(makeGuess(game, 'ЗЕБРА').ok, false);
  assert.strictEqual(game.guesses.length, 0);
});

test('Russian Ё counts as Е', () => {
  assert.strictEqual(normalizeGuess(' ёлка ', 'ru').length, 4);
  assert.strictEqual(normalizeGuess('ЁЖИКИ', 'ru'), 'ЕЖИКИ');
});

test('every language and level has playable answers', () => {
  for (const [code, language] of Object.entries(LANGUAGES)) {
    for (const level of ['easy', 'medium', 'hard']) {
      const game = newGame({ language: code, level }, 'player');
      assert.ok(game, `${code}/${level} has no words`);
      assert.ok(language.alphabet.test(game.word), `${code}: ${game.word}`);
      assert.ok(GUESSABLE[code].has(game.word));
    }
  }
});

test('every theme answer is valid and guessable', () => {
  for (const theme of Object.values(THEMES)) {
    for (const [code, words] of Object.entries(theme.words)) {
      for (const word of words) {
        assert.ok(LANGUAGES[code].alphabet.test(word), `${code}: ${word}`);
        assert.ok(GUESSABLE[code].has(word));
      }
    }
  }
});

test('names are not words, and plurals are guesses but never answers', () => {
  const english = LANGUAGES.en.words;
  const answers = new Set([...english.easy, ...english.hard]);
  assert.ok(!GUESSABLE.en.has('HENRY'));
  assert.ok(GUESSABLE.en.has('YEARS'));
  assert.ok(!answers.has('YEARS'));
  assert.ok(!answers.has('GOING'));
  assert.ok(answers.has('HOUSE'));
  for (const word of ['NEEDS', 'KOOKS', 'FUCKS', 'INNIT', 'HARRY']) {
    assert.ok(!answers.has(word), word);
  }
});

test('letter-pattern puzzles pick the right words', () => {
  const { letterCounts } = require('../themes');
  assert.deepStrictEqual(letterCounts('LEVEL'), [2, 2, 1]);
  assert.ok(THEMES.thrice.words.en.every(word => letterCounts(word)[0] === 3));
  assert.ok(THEMES.twice.words.en.every(word => letterCounts(word)[0] === 2));
  assert.ok(THEMES.double.words.en.every(word => /(.)\1/.test(word)));
  assert.ok(THEMES.unique.words.en.every(word => new Set(word).size === 5));
});

test('every English theme has enough words and no repeats', () => {
  for (const [id, theme] of Object.entries(THEMES)) {
    const words = theme.words.en;
    assert.ok(words.length >= 10, `${id} has only ${words.length} words`);
    assert.strictEqual(new Set(words).size, words.length, `${id} lists a word twice`);
  }
});

test('answers are plain dictionary forms', () => {
  const russian = LANGUAGES.ru.words;
  const answers = new Set([...russian.easy, ...russian.hard]);
  assert.ok(GUESSABLE.ru.has('ЭТОГО'));
  assert.ok(!answers.has('ЭТОГО'));
  assert.ok(answers.has('ЖИЗНЬ'));
});

test('levels get different words, easy the most common', () => {
  const { answerList } = require('../game');
  const easy = answerList({ language: 'en', level: 'easy' });
  const hard = answerList({ language: 'en', level: 'hard' });
  assert.ok(easy.includes('THERE') && !hard.includes('THERE'));
  assert.ok(!easy.some(word => hard.includes(word)));
  // Every theme and puzzle has words at every level.
  for (const [id, theme] of Object.entries(THEMES)) {
    for (const level of ['easy', 'medium', 'hard']) {
      assert.ok(answerList({ language: 'en', level, theme: id })?.length >= 5, `${id}/${level}`);
    }
  }
});

test('hard level makes you use every hint', () => {
  const game = newGame({ language: 'en', level: 'hard' }, 'player');
  game.word = 'CLOUD';
  assert.ok(makeGuess(game, 'CRANE').ok);              // C is green
  assert.strictEqual(makeGuess(game, 'BLOOD').ok, false); // C left its spot
  assert.ok(makeGuess(game, 'CHILD').ok);              // L and D now yellow/green
  assert.strictEqual(makeGuess(game, 'CHIMP').ok, false); // must keep D in place
  assert.ok(makeGuess(game, 'CLOUD').ok && isWon(game));
});

test('easy and medium have no hint rule', () => {
  const game = newGame({ language: 'en', level: 'medium' }, 'player');
  game.word = 'CLOUD';
  assert.ok(makeGuess(game, 'CRANE').ok);
  assert.ok(makeGuess(game, 'BLOOD').ok);
});
