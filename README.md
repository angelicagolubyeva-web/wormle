# 🐛 Wormle

A Wordle-style word game for Discord, in English, Russian, Ukrainian and German, with difficulty levels and themed word lists.

## Setup

1. Install Node.js 18 or newer, then run `npm install`.
2. Copy `.env.example` to `.env` and fill in your bot token and application ID.
3. Register the slash commands: `npm run deploy`.
4. Start the bot: `npm start`.

## Playing

| Command | Game |
| --- | --- |
| `/wormle` | English |
| `/wormle-german`, `/wormle-russian`, `/wormle-ukrainian` | Same, in that language |
| `/wormle-theme` | Pick a theme (music, animals, food...). Optional `language`, English by default |
| `/wormle-puzzle` | Pick a letter puzzle (double letters, a letter used 3 times...). Optional `language` |

Every command answers with **Easy**, **Medium** and **Hard** buttons:

- 🟢 Easy: everyday words anyone knows, like APPLE
- 🟡 Medium: trickier words, like SWORD
- 🔴 Hard: rare, complex words, like ADAGE

Press **Enter a guess** to type a word; you get six tries. Only the player who started a board can play on it. After changing commands, themes or languages, run `npm run deploy`.

## Files

| File | What it does |
| --- | --- |
| `index.js` | Starts the bot and sends each command or button click to the right place |
| `wormle.js` | The Discord side of the game: the board message, buttons and guess window |
| `game.js` | The game rules: picking a word, scoring guesses, winning and losing |
| `languages.js` | Languages and levels. Add new ones here |
| `themes.js` | Themed games: topic themes from `themes/<language>/<theme>.txt` (one word per line) and letter-pattern puzzles picked from the normal answers |
| `game-image.js` | Draws the board and keyboard picture |
| `storage.js` | Saves games to `wormle-data.json` so they survive restarts |
| `deploy-commands.js` | Registers the slash commands with Discord |
| `build-words.js` | Builds `words/*.json` and `review/*.txt` from the frequency lists in `raw/` |
| `tools/find-exclusions.py` | Finds names, plurals, verb forms and so on for `blocklist/` and `not-answers/` |
| `tools/rate-difficulty.py` | Rates how hard each English word is, for `difficulty/en.txt` |

## Word lists

`npm run build-words` turns `raw/<lang>_50k.txt` into `words/<lang>.json` (easy, medium, hard and the full list of allowed guesses) and a readable `review/<lang>.txt`.

Two folders decide which words are left out:

- `blocklist/`: words that are never allowed, not even as a guess. `<lang>-names.txt` holds names (HENRY, PARIS) and `<lang>-unknown.txt` holds words no dictionary knows (DOESN, and Russian words in the Ukrainian list).
- `not-answers/`: words you can still guess but that are never the answer, so every answer is a plain dictionary form: `<lang>-plurals.txt`, `<lang>-verb-forms.txt` (GOING, TAKEN, KOMMT, ЗНАЮТ), `<lang>-word-forms.txt` (other forms: OLDER, GUTEN, ЭТОГО, НОВАЯ), `<lang>-abbreviations.txt` (also slang), `<lang>-swears.txt`, and `de-maybe-names.txt` (German words that are probably names).

Levels are about how hard a word is. For English, `difficulty/en.txt` rates every word: words learners meet early (CEFR A1-A2, like APPLE) are easy, B1-B2 medium, C1-C2 hard, and words the CEFR lists don't have are rated by how common they are across books, news and the web. Very rare words are left out of the answers but can still be guessed. The other languages are cut into thirds by how common their words are. To rate again, see the top of `tools/rate-difficulty.py`. To move a word yourself, change its level in `difficulty/en.txt` and rebuild.

The `<lang>-*.txt` files are made by `tools/find-exclusions.py`, which checks every word against real dictionaries (see the top of that file for what it needs). To remove a word by hand, add it to `blocklist/<lang>.txt` or `not-answers/<lang>.txt`, then rebuild.

## Tests

`npm test` checks the game rules and that every word list is playable.
