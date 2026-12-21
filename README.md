# 🐛 Wormle

A Wordle-style word game for Discord, in English, Russian, Ukrainian and German, with common and rare words and themed word lists.

## Setup

1. Install Node.js 18 or newer, then run `npm install`.
2. Copy `.env.example` to `.env` and fill in your bot token and application ID.
3. In the [Discord Developer Portal](https://discord.com/developers/applications), open your app, go to **Bot** and switch on **Message Content Intent**, so players can type guesses into the chat. Without it the bot won't log in. Also give the bot the **Manage Messages** permission in your server, so it can tidy away typed guesses (it still works without it, the guesses just stay in the chat).
4. Register the slash commands: `npm run deploy`.
5. Start the bot: `npm start`.

## The game window

Wormle can also open in its own window inside Discord (a Discord *Activity*), like Wordle does, with a keyboard you can click or type on. Games there count towards the same stats and leaderboards. Every `/wormle` command then gets a **🪟 Play in a window** button, and the window also opens from Discord's app launcher (the rocket button by the message box).

The window is a small web page that the bot serves on your computer. Discord needs a public `https://` address for it. A free [Cloudflare quick tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/) gives you one with no account. The address changes each time the tunnel restarts (not when the bot restarts), so then you paste the new one into the Developer Portal. Like the bot itself, it only works while your Mac is on.

1. **Client secret.** In the [Developer Portal](https://discord.com/developers/applications), open your app > **OAuth2**. Copy the **Client Secret** into `.env` as `CLIENT_SECRET`. Under **Redirects**, make `https://127.0.0.1` the **only** entry and save. Discord wants one even though Wormle doesn't use it, and with two or more the window fails with *Missing "redirect_uri" in request*.
2. **Get `cloudflared`** (once). On macOS 15 or newer, just run `brew install cloudflared` or download it from [Cloudflare's releases](https://github.com/cloudflare/cloudflared/releases). Those downloads need macOS 15, so on older Macs (including 12 Monterey) build it yourself with Go 1.26, the last Go that runs on Monterey:
   - Install Go 1.26.12: [Intel Mac](https://go.dev/dl/go1.26.12.darwin-amd64.pkg) or [Apple chip Mac](https://go.dev/dl/go1.26.12.darwin-arm64.pkg) (Apple menu > About This Mac shows which you have). Then close and reopen Terminal.
   - In Terminal:
     ```
     cd ~
     git clone --branch 2026.10.0 --depth 1 https://github.com/cloudflare/cloudflared.git
     cd cloudflared
     mkdir -p ~/tunnel
     GOTOOLCHAIN=local go build -o ~/tunnel/cloudflared ./cmd/cloudflared
     ```
     This takes a few minutes. Afterwards you can delete the `~/cloudflared` folder.
3. **Start the tunnel** in its own Terminal window and leave it open: `~/tunnel/cloudflared tunnel --url http://localhost:3000` (or just `cloudflared tunnel --url http://localhost:3000` if you downloaded it). After a few seconds it prints an address like `https://some-random-words.trycloudflare.com`.
4. **URL mapping.** In the Developer Portal, go to **Activities** > **URL Mappings** and set the `/` prefix to that address without `https://` (for example `some-random-words.trycloudflare.com`). Do this again whenever you restart the tunnel.
5. **Turn it on.** Go to **Activities** > **Settings** and enable Activities. Under **Installation**, tick both **User Install** and **Guild Install**.
6. Run `npm install`, `npm run deploy` and `npm start`. You should see `Game window running at http://localhost:3000`.

**If the window is blank or stuck:**

- Open your tunnel address (the `trycloudflare.com` one) in Safari. You should see *"The game window server is working!"*. If you don't, the tunnel or the bot isn't running, or the tunnel points at the wrong port.
- Check that **URL Mappings** has your current tunnel address. It changes every time the tunnel restarts.
- Watch the bot's Terminal window while you open the window. It prints `Game window: page opened` when Discord reaches it, and says why if signing in fails (usually a wrong `CLIENT_SECRET`).
- `port 3000 is already in use` means another copy of the bot is still running. Close it (Ctrl+C in its Terminal window), or run `lsof -i :3000` to see what holds the port.

**Who can open it.** Until Discord verifies your app, the window works only in servers with fewer than 25 members, and only for you, your developer team and up to 50 **App Testers**. Testers must be your Discord friends. To add one, open **App Testers** in the Developer Portal and enter their username. They accept the email invite, then turn on **Application Test Mode** (User Settings > Advanced) and paste in your Application ID. Everyone else can still play on boards in the chat. Opening the window to everyone needs Discord's app verification and then **Discovery**. See [How can users discover and play my Activity?](https://support-dev.discord.com/hc/en-us/articles/21204493235991)

To change the window, edit the files in `activity/`. `npm start` rebuilds it each time.

## Playing

| Command | Game |
| --- | --- |
| `/wormle` | English |
| `/wormle-german`, `/wormle-russian`, `/wormle-ukrainian` | Same, in that language |
| `/wormle-theme` | Pick a theme (music, animals, food...). Optional `language`, English by default |
| `/wormle-puzzle` | Pick a letter puzzle (double letters, a letter used 3 times...). Optional `language` |
| `/profile view` | Your stats: games played and won, streaks, and how many wins took 1, 2... 6 guesses. Add `user` to see someone else's |
| `/profile privacy` | Make your profile public (the default) or private. Private profiles can't be viewed by others and are left off leaderboards |
| **🪟 Play in a window** | Opens the game window (see above), starting on the same language and theme |
| `/leaderboard` | The server's best players. `ranking`: most wins (default), most games, best win rate, fewest guesses per win, longest streak |

Every command answers with three buttons for which words to play with:

- 🌍 All words: every answer, common and rare
- 🟢 Common: everyday words, like APPLE, HOUSE, RIVER
- 🔴 Rare: words even native speakers rarely hear, like ADAGE, QUASH, SCION

Each language shows example words in that language (set in `languages.js`). Any word in the dictionary can be guessed whichever you pick; the choice only changes the answer.

To guess, just type the word in the chat: the bot plays it on your newest board in that channel and deletes your message. **Enter a guess** still opens the typing box if you prefer it. You get six tries. Only the player who started a board can play on it.

Every finished game counts towards your stats. Abandoning a game after your first guess counts as a loss, so it can't be used to protect a streak. Win rate and average guesses only rank players with at least 5 games (or wins). After changing commands, themes or languages, run `npm run deploy`.

## Files

| File | What it does |
| --- | --- |
| `index.js` | Starts the bot and sends each command or button click to the right place |
| `wormle.js` | The Discord side of the game: the board message, buttons, guess window and guesses typed in the chat |
| `stats.js` | Player stats and leaderboard rankings |
| `players.js` | The Discord side of stats: `/profile` and `/leaderboard` |
| `activity-server.js` | The game window's web server: signs players in through Discord and runs their games |
| `activity/` | The game window's page: `index.html`, `style.css` and `main.js` |
| `build-activity.js` | Bundles `activity/main.js` for the browser (run by `npm start`) |
| `game.js` | The game rules: picking a word, scoring guesses, winning and losing |
| `languages.js` | Languages and levels. Add new ones here |
| `themes.js` | Themed games: topic themes from `themes/<language>/<theme>.txt` (one word per line) and letter-pattern puzzles picked from the normal answers |
| `game-image.js` | Draws the board and keyboard picture |
| `storage.js` | Saves games to `wormle-data.json` and player stats to `wormle-players.json`, so they survive restarts |
| `deploy-commands.js` | Registers the slash commands with Discord |
| `build-words.js` | Builds `words/*.json` and `review/*.txt` from the frequency lists in `raw/` |
| `tools/find-exclusions.py` | Finds names, plurals, verb forms and so on for `blocklist/` and `not-answers/` |
| `tools/rate-difficulty.py` | Rates each English word common or rare, for `difficulty/en.txt` |

## Word lists

`npm run build-words` turns `raw/<lang>_50k.txt` into `words/<lang>.json` (common and rare answers, and the full list of allowed guesses) and a readable `review/<lang>.txt`.

Two folders decide which words are left out:

- `blocklist/`: words that are never allowed, not even as a guess. `<lang>-names.txt` holds names (HENRY, PARIS) and `<lang>-unknown.txt` holds words no dictionary knows (DOESN, and Russian words in the Ukrainian list).
- `not-answers/`: words you can still guess but that are never the answer, so every answer is a plain dictionary form: `<lang>-plurals.txt`, `<lang>-verb-forms.txt` (GOING, TAKEN, KOMMT, ЗНАЮТ), `<lang>-word-forms.txt` (other forms: OLDER, GUTEN, ЭТОГО, НОВАЯ), `<lang>-abbreviations.txt` (also slang), `<lang>-swears.txt`, and `de-maybe-names.txt` (German words that are probably names).

Every answer is common or rare. For English, `difficulty/en.txt` rates every word: a word is rare when it is uncommon across books, news and the web (wordfreq Zipf below 3.1, like ADAGE), unless language learners meet it early (CEFR A1-B1). Very rare words are left out of the answers but can still be guessed. In the other languages, the rarest third of the answers is rare. To rate again, see the top of `tools/rate-difficulty.py`. To move a word yourself, change `common` or `rare` on its line in `difficulty/en.txt` and rebuild.

The `<lang>-*.txt` files are made by `tools/find-exclusions.py`, which checks every word against real dictionaries (see the top of that file for what it needs). To remove a word by hand, add it to `blocklist/<lang>.txt` or `not-answers/<lang>.txt`, then rebuild.

## Install warnings

- `package.json` lists `esbuild` under `allowScripts`, so newer npm versions run its small install script (it checks its own program for your computer). The game window builds fine even if that script is skipped.
- `npm audit` reports 2 high warnings, both about `zod`, a package that Discord's game window SDK uses. That code only runs in each player's own window, checking messages from Discord itself, so it can't be used to attack the bot. There's no fixed version for the SDK yet; it should go away when Discord updates it.

## Tests

`npm test` checks the game rules, the stats and leaderboards, and that every word list is playable.
