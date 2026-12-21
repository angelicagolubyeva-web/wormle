// The game window (a Discord Activity): a small web server that serves the
// page in activity/ and runs the game for it. Games are played by the same
// rules and count towards the same stats as boards in the chat.
//
// Discord shows the page through its own proxy, so this server must be
// reachable on the internet over HTTPS (see the README for a free way to do
// that from your own computer).

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const { LANGUAGES, LEVELS, THEMES, levelAbout } = require('./languages');
const { MAX_GUESSES, answerList, newGame, getBoardRows, getLetterStates, normalizeGuess, makeGuess, isWon } = require('./game');
const { getWindowGame, saveWindowGame, getPlayer } = require('./storage');
const { recordGame } = require('./players');
const { winRate, averageGuesses } = require('./stats');

const DISCORD_API = 'https://discord.com/api/v10';

// ---------- Who is playing ----------

// Signed-in players: session key -> Discord user ID. Kept in memory only;
// after a restart the window simply signs in again.
const sessions = new Map();

// Settings picked in the chat before opening the window, so it starts on
// the same language and theme: user ID -> { language, theme }.
const pending = new Map();

function setPendingSettings(userId, settings) {
  pending.set(userId, settings);
}

// The game window needs the app's client secret to sign players in.
function activityEnabled() {
  return Boolean(process.env.CLIENT_SECRET);
}

// Whether Activities are switched on for the app in the Developer Portal.
// index.js checks when the bot starts; null means not checked yet.
let activitiesOn = null;

function setActivitiesOn(on) {
  activitiesOn = on;
}

// Show the "Play in a window" button only when the window can really open.
function windowButtonEnabled() {
  return activityEnabled() && activitiesOn !== false;
}

// Swaps the code from the window's sign-in for the player's Discord ID.
async function signIn(code) {
  const tokenResponse = await fetch(`${DISCORD_API}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.CLIENT_ID,
      client_secret: process.env.CLIENT_SECRET,
      grant_type: 'authorization_code',
      code,
    }),
  });
  const token = await tokenResponse.json();
  const accessToken = token.access_token;
  if (!accessToken) {
    // Usually a wrong CLIENT_SECRET or CLIENT_ID in .env.
    console.error('Game window: Discord refused the sign-in:', token.error_description ?? token.error ?? token);
    return null;
  }

  const userResponse = await fetch(`${DISCORD_API}/users/@me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const user = await userResponse.json();
  if (!user.id) return null;

  const session = crypto.randomBytes(24).toString('hex');
  sessions.set(session, user.id);
  return { session };
}

// ---------- What the page is told ----------

// Everything the start screen can offer.
function options() {
  return {
    languages: Object.entries(LANGUAGES).map(([id, language]) => ({ id, name: language.name })),
    // about: the line under each button, by language (its examples are in
    // that language).
    levels: Object.entries(LEVELS).map(([id, level]) => ({
      id,
      name: level.name,
      emoji: level.emoji,
      about: Object.fromEntries(Object.keys(LANGUAGES).map(code => [code, levelAbout(id, code)])),
    })),
    themes: Object.entries(THEMES).map(([id, theme]) => ({
      id,
      name: theme.name,
      kind: theme.kind,
      languages: Object.keys(LANGUAGES).filter(code => answerList({ language: code, level: 'all', theme: id })),
    })),
  };
}

// A game as the page sees it. The answer is only sent once the game is over.
function view(game) {
  if (!game) return null;
  const rows = getBoardRows(game);
  return {
    language: game.language,
    level: game.level,
    theme: game.theme,
    keyboard: LANGUAGES[game.language].keyboard,
    maxGuesses: MAX_GUESSES,
    rows,
    letters: getLetterStates(rows),
    finished: game.finished,
    won: game.finished && isWon(game),
    word: game.finished ? game.word : null,
  };
}

function profile(userId) {
  const player = getPlayer(userId);
  if (!player?.played) return null;
  return {
    played: player.played,
    winRate: winRate(player),
    streak: player.streak,
    bestStreak: player.bestStreak,
    average: averageGuesses(player),
    distribution: player.distribution,
  };
}

// ---------- The game itself ----------

const API = {
  // The start screen's choices, and any game already in progress.
  state(userId) {
    const settings = pending.get(userId);
    pending.delete(userId);
    return { options: options(), settings, game: view(getWindowGame(userId)), profile: profile(userId) };
  },

  start(userId, { language, level, theme, guildId }) {
    if (!LANGUAGES[language] || !LEVELS[level] || (theme && !THEMES[theme])) {
      return { error: 'Those settings don’t exist.' };
    }

    // Leaving a game that was already guessed in counts as a loss, as in the chat.
    const old = getWindowGame(userId);
    if (old && !old.finished) {
      old.finished = true;
      recordGame(old);
    }

    const game = newGame({ language, level, theme: theme || null }, userId);
    if (!game) return { error: 'There are no words for that combination yet.' };
    game.guildId = typeof guildId === 'string' && /^\d+$/.test(guildId) ? guildId : null;

    saveWindowGame(userId, game);
    return { game: view(game) };
  },

  guess(userId, { guess }) {
    const game = getWindowGame(userId);
    if (!game || typeof guess !== 'string') return { error: 'Start a game first!' };

    const result = makeGuess(game, normalizeGuess(guess, game.language));
    if (!result.ok) return { error: result.reason.replace(/\*\*/g, '') };

    recordGame(game);
    saveWindowGame(userId, game);
    return { game: view(game), profile: game.finished ? profile(userId) : undefined };
  },

  abandon(userId) {
    const game = getWindowGame(userId);
    if (game && !game.finished) {
      game.finished = true;
      recordGame(game);
      saveWindowGame(userId, game);
    }
    return { game: view(game), profile: profile(userId) };
  },
};

// ---------- The web server ----------

const STATIC = {
  '/': ['activity/index.html', 'text/html; charset=utf-8'],
  '/style.css': ['activity/style.css', 'text/css; charset=utf-8'],
  '/app.js': ['activity/dist/app.js', 'text/javascript; charset=utf-8'],
  '/font.ttf': ['fonts/RobotoSlab-Bold.ttf', 'font/ttf'],
};

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}

function readJson(req) {
  return new Promise(resolve => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 10_000) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  // Discord's own examples call the server through /.proxy/; both work.
  const route = url.pathname.replace(/^\/\.proxy/, '');

  if (req.method === 'GET' && route === '/') console.log('Game window: page opened');

  if (req.method === 'GET' && STATIC[route]) {
    const [file, type] = STATIC[route];
    let body = fs.readFileSync(path.join(__dirname, file));
    if (route === '/') body = body.toString().replace('%CLIENT_ID%', process.env.CLIENT_ID);
    return send(res, 200, body, type);
  }

  if (req.method !== 'POST' || !route.startsWith('/api/')) return send(res, 404, { error: 'Not found' });
  const body = await readJson(req);

  if (route === '/api/token') {
    const result = typeof body.code === 'string' ? await signIn(body.code) : null;
    return result ? send(res, 200, result) : send(res, 401, { error: 'Could not sign in.' });
  }

  const userId = sessions.get((req.headers.authorization ?? '').replace(/^Bearer /, ''));
  if (!userId) return send(res, 401, { error: 'Please close and reopen Wormle.' });

  const action = API[route.slice('/api/'.length)];
  if (!action) return send(res, 404, { error: 'Not found' });
  const result = action(userId, body);
  return send(res, result.error ? 400 : 200, result);
}

function startActivityServer(port) {
  const server = http.createServer((req, res) => {
    handle(req, res).catch(error => {
      console.error('Game window error:', error);
      if (!res.headersSent) send(res, 500, { error: 'Something went wrong. Please try again.' });
    });
  });
  // If the port is taken (often by another copy of the bot still running),
  // say so plainly and keep the bot going without the window.
  server.on('error', error => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Game window: port ${port} is already in use, so the window is off. `
        + 'Another copy of the bot is probably still running: close its Terminal window or press Ctrl+C in it. '
        + `To see what is using the port, run: lsof -i :${port}`);
    } else {
      console.error('Game window could not start:', error);
    }
  });
  server.listen(port, () => console.log(`Game window running at http://localhost:${port}`));
  return server;
}

module.exports = {
  startActivityServer, setPendingSettings, activityEnabled, setActivitiesOn, windowButtonEnabled, API,
};
