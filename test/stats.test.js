const test = require('node:test');
const assert = require('node:assert');

const { newPlayer, addResult, winRate, averageGuesses, leaderboard } = require('../stats');

test('counts wins by guess, streaks and levels', () => {
  const player = newPlayer();
  addResult(player, { won: true, guesses: 3, level: 'easy', guildId: 'g1' });
  addResult(player, { won: true, guesses: 1, level: 'easy', guildId: 'g1' });
  addResult(player, { won: false, guesses: 6, level: 'hard', guildId: 'g2' });
  addResult(player, { won: true, guesses: 5, level: 'hard', guildId: 'g1' });

  assert.deepStrictEqual(player.distribution, [1, 0, 1, 0, 1, 0]);
  assert.strictEqual(player.played, 4);
  assert.strictEqual(player.won, 3);
  assert.strictEqual(player.streak, 1);
  assert.strictEqual(player.bestStreak, 2);
  assert.deepStrictEqual(player.byLevel, { easy: { played: 2, won: 2 }, hard: { played: 2, won: 1 } });
  assert.deepStrictEqual(player.guilds, ['g1', 'g2']);
  assert.strictEqual(winRate(player), 75);
  assert.strictEqual(averageGuesses(player), 3);
});

function playerWith(results, extra = {}) {
  const player = Object.assign(newPlayer(), extra);
  for (const [won, guesses] of results) addResult(player, { won, guesses, guildId: 'g1' });
  return player;
}

test('leaderboards rank this server’s public players', () => {
  const players = {
    many: playerWith([[true, 4], [true, 4], [true, 4], [false, 6], [false, 6], [false, 6]]),
    sharp: playerWith([[true, 2], [true, 2], [true, 2], [true, 2], [true, 2]]),
    lucky: playerWith([[true, 1]]),
    hidden: playerWith([[true, 1], [true, 1], [true, 1], [true, 1], [true, 1], [true, 1]], { public: false }),
    elsewhere: newPlayer(),
  };
  addResult(players.elsewhere, { won: true, guesses: 1, guildId: 'g2' });

  const ids = board => leaderboard(players, 'g1', board).map(entry => entry.userId);
  assert.deepStrictEqual(ids('wins'), ['sharp', 'many', 'lucky']);
  assert.deepStrictEqual(ids('played'), ['many', 'sharp', 'lucky']);
  // Too few games to count for win rate and average.
  assert.deepStrictEqual(ids('winrate'), ['sharp', 'many']);
  assert.deepStrictEqual(ids('average'), ['sharp']);
  assert.deepStrictEqual(ids('streak'), ['sharp', 'many', 'lucky']);
});
