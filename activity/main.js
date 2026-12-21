// The game window's script. It signs the player in through Discord, then
// shows the start screen and the board. The server (activity-server.js)
// keeps the answer and checks every guess, so nothing here can be cheated.
// Changes here need a rebuild: `npm start` does it for you.

import { DiscordSDK } from '@discord/embedded-app-sdk';

const CLIENT_ID = document.body.dataset.clientId;
const STATE_CLASS = { '🟩': 'correct', '🟨': 'present', '⬛': 'absent' };

// How the letters of a guess are revealed, one after another (seconds).
// Keep FLIP in step with the flip animation in style.css.
const FLIP = 0.5;      // how long one tile takes to turn over
const STAGGER = 0.3;   // pause before the next tile starts
const REVEAL_MS = (STAGGER * 4 + FLIP) * 1000;

const $ = id => document.getElementById(id);

let discord;
let session;
let options;               // languages, levels and themes from the server
let game = null;           // the current game, as the server describes it
let typed = '';            // letters typed into the current row
let busy = false;          // waiting for the server
let lastSettings = null;   // for "Play again"

// What the start screen has chosen so far.
const chosen = { language: 'en', mode: 'classic', theme: '' };

// ---------- Talking to the server ----------

async function api(action, body = {}) {
  const response = await fetch(`/.proxy/api/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session}` },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({ error: 'Something went wrong.' }));
  if (response.status === 401) throw new Error(data.error);
  return data;
}

// Gives up on a step that never finishes, so the window can say what's wrong.
function withTimeout(promise, seconds, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), seconds * 1000);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function signIn() {
  // Discord adds frame_id to the address when it opens the window. Without
  // it, the page was opened in a normal browser: the server works, but the
  // game needs Discord.
  if (!new URLSearchParams(location.search).has('frame_id')) {
    throw new Error('The game window server is working! Open Wormle from Discord to play.');
  }

  setMessage('Connecting to Discord…');
  discord = new DiscordSDK(CLIENT_ID);
  await withTimeout(discord.ready(), 15, 'Discord didn’t answer. Close the window and open it again.');

  setMessage('Signing in…');

  const { code } = await discord.commands.authorize({
    client_id: CLIENT_ID,
    response_type: 'code',
    state: '',
    prompt: 'none',
    scope: ['identify'],
  });

  const response = await fetch('/.proxy/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  if (!response.ok) throw new Error('Could not sign in to Wormle. The bot’s Terminal window says why.');
  ({ session } = await response.json());
}

// ---------- Small helpers ----------

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

let toastTimer;
function toast(text) {
  const box = $('toast');
  box.textContent = text;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, 2200);
}

function setMessage(text) {
  $('message').textContent = text;
}

function languageName(id) {
  return options.languages.find(language => language.id === id)?.name ?? id;
}

function settingsLabel(settings) {
  const parts = [languageName(settings.language)];
  const theme = options.themes.find(t => t.id === settings.theme);
  if (theme) parts.push(theme.name);
  const level = options.levels.find(l => l.id === settings.level);
  if (level) parts.push(`${level.emoji} ${level.name}`);
  return parts.join(' · ');
}

// ---------- Start screen ----------

function choiceButton(label, pressed, onClick) {
  const button = el('button', '', label);
  button.type = 'button';
  button.setAttribute('aria-pressed', String(pressed));
  button.addEventListener('click', onClick);
  return button;
}

function themesFor(kind) {
  return options.themes.filter(theme => theme.kind === kind && theme.languages.includes(chosen.language));
}

function renderStart() {
  $('settings-label').textContent = '';
  $('abandon').hidden = true;
  $('start').hidden = false;
  $('game').hidden = true;
  setMessage('');

  const languages = $('languages');
  languages.replaceChildren(...options.languages.map(language => choiceButton(
    language.name,
    chosen.language === language.id,
    () => { chosen.language = language.id; renderStart(); },
  )));

  const modes = [['classic', 'Everyday words'], ['topic', 'Theme'], ['puzzle', 'Letter puzzle']]
    .filter(([mode]) => mode === 'classic' || themesFor(mode).length);
  if (!modes.some(([mode]) => mode === chosen.mode)) chosen.mode = 'classic';

  $('modes').replaceChildren(...modes.map(([mode, label]) => choiceButton(
    label,
    chosen.mode === mode,
    () => { chosen.mode = mode; chosen.theme = ''; renderStart(); },
  )));

  const select = $('theme-select');
  select.hidden = chosen.mode === 'classic';
  if (!select.hidden) {
    const themes = themesFor(chosen.mode);
    if (!themes.some(theme => theme.id === chosen.theme)) chosen.theme = themes[0].id;
    select.replaceChildren(...themes.map(theme => {
      const option = el('option', '', theme.name);
      option.value = theme.id;
      option.selected = theme.id === chosen.theme;
      return option;
    }));
  }

  $('levels').replaceChildren(...options.levels.map(level => {
    const button = el('button', '', `${level.emoji} ${level.name}`);
    button.type = 'button';
    button.append(el('small', '', level.about[chosen.language]));
    button.addEventListener('click', () => startGame({
      language: chosen.language,
      level: level.id,
      theme: chosen.mode === 'classic' ? null : chosen.theme,
    }));
    return button;
  }));
}

async function startGame(settings) {
  if (busy) return;
  busy = true;
  try {
    const data = await api('start', { ...settings, guildId: discord?.guildId ?? null });
    if (data.error) return toast(data.error);
    lastSettings = settings;
    game = data.game;
    typed = '';
    renderGame();
  } finally {
    busy = false;
  }
}

// ---------- The board ----------

// Draws the whole board. Only the row in revealRow (if any) flips over;
// rows guessed before stay still.
function renderBoard(revealRow = -1) {
  const rows = [];
  for (let r = 0; r < game.maxGuesses; r++) {
    const row = el('div', 'row');
    const played = game.rows[r];

    for (let c = 0; c < 5; c++) {
      const tile = el('div', 'tile');
      if (played) {
        tile.textContent = played.guess[c];
        tile.classList.add(STATE_CLASS[played.states[c]]);
        if (r === revealRow) {
          tile.classList.add('reveal');
          tile.style.animationDelay = `${c * STAGGER}s`;
        }
      }
      row.append(tile);
    }
    rows.push(row);
  }
  $('board').replaceChildren(...rows);
}

// Shows the letters typed so far in the current row. Only a newly typed
// letter pops; the others are left alone.
function renderTyped() {
  const row = $('board').children[game.rows.length];
  if (!row) return;
  [...row.children].forEach((tile, c) => {
    const letter = typed[c] ?? '';
    if (tile.textContent === letter) return;
    tile.textContent = letter;
    tile.classList.toggle('typed', Boolean(letter));
  });
}

function keyButton(label, key, wide) {
  const button = el('button', `key${wide ? ' wide' : ''}`, label);
  button.type = 'button';
  button.addEventListener('click', () => press(key));
  return button;
}

function renderKeyboard() {
  // ENTER and ⌫ go on the bottom row if they fit there (as in English),
  // or on a row of their own for the longer Cyrillic and German keyboards.
  const last = game.keyboard.length - 1;
  const longest = Math.max(...game.keyboard.map(letters => letters.length));
  const ownRow = game.keyboard[last].length + 3 > longest;

  const rows = game.keyboard.map((letters, i) => {
    const row = el('div', 'key-row');
    if (i === last && !ownRow) row.append(keyButton('ENTER', 'Enter', true));
    for (const letter of letters) {
      const key = keyButton(letter, letter);
      const state = game.letters[letter];
      if (state) key.classList.add(STATE_CLASS[state]);
      row.append(key);
    }
    if (i === last && !ownRow) row.append(keyButton('⌫', 'Backspace', true));
    return row;
  });

  if (ownRow) {
    const row = el('div', 'key-row');
    row.append(keyButton('ENTER', 'Enter', true), keyButton('⌫', 'Backspace', true));
    rows.push(row);
  }
  $('keyboard').replaceChildren(...rows);
  document.documentElement.style.setProperty('--key-rows', rows.length);
}

function renderResult(profile) {
  const box = $('result');
  box.hidden = !game.finished;
  $('keyboard').hidden = game.finished;
  $('abandon').hidden = game.finished;
  if (!game.finished) return;

  const title = game.won ? '🎉 You got it!' : 'Game over';
  const parts = [el('h3', '', title), el('p', 'word', `The word was ${game.word}`)];

  if (profile) {
    const stats = el('div', 'stats');
    for (const [value, label] of [
      [profile.played, 'Played'],
      [`${profile.winRate}%`, 'Won'],
      [profile.streak, 'Streak'],
      [profile.bestStreak, 'Best'],
    ]) {
      const cell = el('div', '', String(value));
      cell.append(el('small', '', label));
      stats.append(cell);
    }

    const most = Math.max(...profile.distribution, 1);
    const bars = el('div', 'bars');
    profile.distribution.forEach((count, i) => {
      const bar = el('div', `bar${game.won && game.rows.length === i + 1 ? ' latest' : ''}`);
      const fill = el('span', '', String(count));
      fill.style.width = `${Math.max(8, (count / most) * 100)}%`;
      bar.append(el('span', '', String(i + 1)), fill);
      bars.append(bar);
    });
    parts.push(stats, bars);
  }

  const again = el('button', '', 'Play again');
  again.type = 'button';
  again.addEventListener('click', () => startGame(lastSettings ?? game));
  const change = el('button', 'secondary', 'Change settings');
  change.type = 'button';
  change.addEventListener('click', renderStart);

  const buttons = el('div', 'buttons');
  buttons.append(again, change);
  parts.push(buttons);
  box.replaceChildren(...parts);
}

function renderGame(profile) {
  $('start').hidden = true;
  $('game').hidden = false;
  $('settings-label').textContent = settingsLabel(game);
  setMessage('');
  renderBoard();
  renderKeyboard();
  renderResult(profile);
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// After a guess: flip the new row letter by letter, then colour the
// keyboard and show the result, as Wordle does.
async function revealGuess(profile) {
  renderBoard(game.rows.length - 1);
  await wait(REVEAL_MS);
  renderKeyboard();
  renderResult(profile);
}

function shakeRow() {
  const row = $('board').children[game.rows.length];
  row?.classList.remove('shake');
  void row?.offsetWidth; // restart the animation
  row?.classList.add('shake');
}

// ---------- Typing ----------

async function submit() {
  if (typed.length < 5) {
    shakeRow();
    return toast('Not enough letters');
  }
  busy = true;
  try {
    const data = await api('guess', { guess: typed });
    if (data.error) {
      shakeRow();
      return toast(data.error);
    }
    game = data.game;
    typed = '';
    await revealGuess(data.profile);
  } finally {
    busy = false;
  }
}

function press(key) {
  if (!game || game.finished || busy || $('game').hidden) return;

  if (key === 'Enter') return submit();
  if (key === 'Backspace') typed = typed.slice(0, -1);
  else if (/^\p{L}$/u.test(key) && typed.length < 5) typed += key.toUpperCase();
  else return;

  renderTyped();
}

document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Enter' || event.key === 'Backspace' || /^\p{L}$/u.test(event.key)) {
    event.preventDefault();
    press(event.key);
  }
});

$('theme-select').addEventListener('change', event => { chosen.theme = event.target.value; });

$('abandon').addEventListener('click', async () => {
  if (busy) return;
  const data = await api('abandon');
  game = data.game;
  renderGame(data.profile);
});

// ---------- Starting up ----------

async function boot() {
  try {
    await signIn();
    const state = await api('state');
    options = state.options;

    if (state.settings) {
      chosen.language = state.settings.language ?? chosen.language;
      if (state.settings.theme) {
        const theme = options.themes.find(t => t.id === state.settings.theme);
        if (theme) Object.assign(chosen, { mode: theme.kind, theme: theme.id });
      }
    }

    // Carry on with an unfinished game; otherwise show the start screen.
    if (state.game && !state.game.finished && !state.settings) {
      game = state.game;
      lastSettings = { language: game.language, level: game.level, theme: game.theme };
      renderGame();
    } else {
      renderStart();
    }
  } catch (error) {
    console.error(error);
    setMessage(error.message || 'Could not load Wormle. Please close it and open it again.');
  }
}

boot();
