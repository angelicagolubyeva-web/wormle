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
  const game = newGame({ language: 'en', level: 'all' }, 'player');
  assert.ok(makeGuess(game, game.word).ok);
  assert.ok(game.finished && isWon(game));
  assert.strictEqual(makeGuess(game, game.word).ok, false);
});

test('a game ends after six wrong guesses', () => {
  const game = newGame({ language: 'en', level: 'all' }, 'player');
  game.word = 'CLOUD';
  for (let i = 0; i < 6; i++) assert.ok(makeGuess(game, 'CRANE').ok);
  assert.ok(game.finished && !isWon(game));
});

test('rejects made-up words and wrong letters', () => {
  const game = newGame({ language: 'en', level: 'all' }, 'player');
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
    for (const level of ['all', 'common', 'rare']) {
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
  const answers = new Set([...english.common, ...english.rare]);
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
  const answers = new Set([...russian.common, ...russian.rare]);
  assert.ok(GUESSABLE.ru.has('ЭТОГО'));
  assert.ok(!answers.has('ЭТОГО'));
  assert.ok(answers.has('ЖИЗНЬ'));
});

test('common and rare words are kept apart, and All has both', () => {
  const { answerList } = require('../game');
  const all = answerList({ language: 'en', level: 'all' });
  const common = answerList({ language: 'en', level: 'common' });
  const rare = answerList({ language: 'en', level: 'rare' });
  assert.ok(common.includes('APPLE') && !rare.includes('APPLE'));
  assert.ok(rare.includes('ADAGE') && !common.includes('ADAGE'));
  assert.ok(!common.some(word => rare.includes(word)));
  assert.strictEqual(all.length, common.length + rare.length);
  // Every theme and puzzle has words at every level.
  for (const [id, theme] of Object.entries(THEMES)) {
    for (const level of ['all', 'common', 'rare']) {
      assert.ok(answerList({ language: 'en', level, theme: id })?.length >= 5, `${id}/${level}`);
    }
  }
});

test('the example words on the buttons are in the right lists', () => {
  for (const [code, language] of Object.entries(LANGUAGES)) {
    for (const tier of ['common', 'rare']) {
      for (const word of language.examples[tier]) {
        assert.ok(language.words[tier].includes(word), `${code}: ${word} is not ${tier}`);
      }
    }
  }
});

test('games saved with the old levels still work', () => {
  const game = newGame({ language: 'en', level: 'hard' }, 'player');
  assert.strictEqual(game.level, 'rare');
  game.word = 'CLOUD';
  assert.ok(makeGuess(game, 'CRANE').ok);
  assert.ok(makeGuess(game, 'BLOOD').ok); // no extra guessing rule
});
