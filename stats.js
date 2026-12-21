// Player stats and leaderboards, with no Discord code in them.

const { MAX_GUESSES } = require('./game');

// Fewer games than this and a player's win rate or average isn't counted
// on the leaderboard, so one lucky game can't top it.
const MIN_GAMES = 5;

function newPlayer() {
  return {
    public: true,         // others can see the profile and it is on leaderboards
    guilds: [],           // servers the player has played in, for leaderboards
    played: 0,
    won: 0,
    guessesInWins: 0,     // total guesses across all won games, for the average
    distribution: Array(MAX_GUESSES).fill(0), // wins on guess 1, 2, ... 6
    streak: 0,            // wins in a row right now
    bestStreak: 0,
    byLevel: {},          // { easy: { played, won }, ... }
    lastPlayed: null,
  };
}

// Adds one finished game to a player's stats (changes and returns player).
// won: did they guess it; guesses: how many tries it took.
function addResult(player, { won, guesses, level, guildId }, now = Date.now()) {
  player.played++;
  player.lastPlayed = now;

  if (guildId && !player.guilds.includes(guildId)) player.guilds.push(guildId);

  if (level) {
    const stats = player.byLevel[level] ??= { played: 0, won: 0 };
    stats.played++;
    if (won) stats.won++;
  }

  if (won) {
    player.won++;
    player.guessesInWins += guesses;
    player.distribution[guesses - 1]++;
    player.streak++;
    player.bestStreak = Math.max(player.bestStreak, player.streak);
  } else {
    player.streak = 0;
  }

  return player;
}

// Win rate as a whole percent.
function winRate(player) {
  return player.played ? Math.round((player.won / player.played) * 100) : 0;
}

// Average guesses per won game, to one decimal place, or null if no wins.
function averageGuesses(player) {
  return player.won ? Math.round((player.guessesInWins / player.won) * 10) / 10 : null;
}

// What each leaderboard ranks by. value() returns null to leave a player off.
const BOARDS = {
  wins: {
    name: 'Most wins',
    value: p => p.won || null,
    show: p => `${p.won} ${p.won === 1 ? 'win' : 'wins'}`,
  },
  played: {
    name: 'Most games played',
    value: p => p.played || null,
    show: p => `${p.played} ${p.played === 1 ? 'game' : 'games'}`,
  },
  winrate: {
    name: 'Best win rate',
    value: p => (p.played >= MIN_GAMES ? p.won / p.played : null),
    show: p => `${winRate(p)}% of ${p.played} games`,
  },
  average: {
    name: 'Fewest guesses per win',
    value: p => (p.won >= MIN_GAMES ? -p.guessesInWins / p.won : null), // lower is better
    show: p => `${averageGuesses(p)} guesses on average`,
  },
  streak: {
    name: 'Longest win streak',
    value: p => p.bestStreak || null,
    show: p => `${p.bestStreak} in a row`,
  },
};

// The top players of one server on one board: [{ userId, player }], best first.
// Private profiles are left out.
function leaderboard(players, guildId, board, limit = 10) {
  const { value } = BOARDS[board];
  return Object.entries(players)
    .filter(([, p]) => p.public && p.guilds.includes(guildId) && value(p) !== null)
    .sort(([, a], [, b]) => value(b) - value(a) || b.played - a.played)
    .slice(0, limit)
    .map(([userId, player]) => ({ userId, player }));
}

module.exports = { MIN_GAMES, BOARDS, newPlayer, addResult, winRate, averageGuesses, leaderboard };
