// Saves games to wormle-data.json so they survive a bot restart.

const fs = require('node:fs');
const path = require('node:path');

const DATA_FILE = path.join(__dirname, 'wormle-data.json');

// Games older than this are dropped when the bot starts, so the file
// doesn't grow forever.
const KEEP_DAYS = 30;
const DISCORD_EPOCH = 1420070400000n;

// All games, keyed by the board's message ID.
let games = {};

// When a Discord message was posted, read from its ID (in milliseconds).
function messageTime(messageId) {
  return Number((BigInt(messageId) >> 22n) + DISCORD_EPOCH);
}

function loadFromDisk() {
  if (!fs.existsSync(DATA_FILE)) return;

  try {
    games = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (error) {
    console.error('Could not read saved games, starting fresh:', error);
    return;
  }

  const cutoff = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000;
  for (const messageId of Object.keys(games)) {
    if (messageTime(messageId) < cutoff) delete games[messageId];
  }
}

// Write everything to disk. We write to a temporary file first and then
// rename it, so a crash mid-write can't corrupt the real file.
function writeToDisk() {
  const tempFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(games, null, 2), 'utf8');
  fs.renameSync(tempFile, DATA_FILE);
}

function getGame(messageId) {
  return games[messageId];
}

function saveGame(messageId, game) {
  games[messageId] = game;
  writeToDisk();
}

loadFromDisk();

module.exports = { getGame, saveGame };
