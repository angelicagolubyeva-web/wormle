// Saves games and player stats to JSON files so they survive a bot restart.
//   wormle-data.json     every board, keyed by its message ID
//   wormle-players.json  every player's stats and profile setting, keyed by user ID
//   wormle-window.json   each player's game in the game window, keyed by user ID
// All of them hold Discord IDs, so they are in .gitignore and never committed.

const fs = require('node:fs');
const path = require('node:path');

// Games older than this are dropped when the bot starts, so the file
// doesn't grow forever. Player stats are kept forever.
const KEEP_DAYS = 30;
const DISCORD_EPOCH = 1420070400000n;

// When a Discord message was posted, read from its ID (in milliseconds).
function messageTime(messageId) {
  return Number((BigInt(messageId) >> 22n) + DISCORD_EPOCH);
}

// One JSON file on disk, loaded once and rewritten on every save.
function jsonFile(name) {
  const file = path.join(__dirname, name);
  let data = {};

  if (fs.existsSync(file)) {
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      console.error(`Could not read ${name}, starting fresh:`, error);
    }
  }

  return {
    data,
    // Write to a temporary file first and then rename it, so a crash
    // mid-write can't corrupt the real file.
    save() {
      const tempFile = `${file}.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tempFile, file);
    },
  };
}

// ---------- Games ----------

const games = jsonFile('wormle-data.json');

const cutoff = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000;
for (const messageId of Object.keys(games.data)) {
  if (messageTime(messageId) < cutoff) delete games.data[messageId];
}

function getGame(messageId) {
  return games.data[messageId];
}

function saveGame(messageId, game) {
  games.data[messageId] = game;
  games.save();
}

// The newest unfinished board this player has in this channel, for guesses
// typed into the chat. Returns { messageId, game } or undefined.
function findActiveGame(channelId, userId) {
  let found;
  for (const [messageId, game] of Object.entries(games.data)) {
    if (game.finished || game.channelId !== channelId || game.ownerId !== userId) continue;
    if (!found || BigInt(messageId) > BigInt(found.messageId)) found = { messageId, game };
  }
  return found;
}

// ---------- Games in the game window (one per player) ----------

const windowGames = jsonFile('wormle-window.json');

function getWindowGame(userId) {
  return windowGames.data[userId];
}

function saveWindowGame(userId, game) {
  windowGames.data[userId] = game;
  windowGames.save();
}

// ---------- Players ----------

const players = jsonFile('wormle-players.json');

function getPlayer(userId) {
  return players.data[userId];
}

function allPlayers() {
  return players.data;
}

function savePlayer(userId, player) {
  players.data[userId] = player;
  players.save();
}

module.exports = {
  getGame, saveGame, findActiveGame,
  getWindowGame, saveWindowGame,
  getPlayer, allPlayers, savePlayer,
};
