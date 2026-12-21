// Registers the bot's slash commands with Discord. Run with `npm run deploy`
// after changing a command, a language or a theme.
//
// With GUILD_ID set in .env, commands go to that one server and show up
// instantly (handy while testing). Without it they go to every server,
// which can take a while to appear.

require('dotenv').config({ quiet: true });
const { REST, Routes, SlashCommandBuilder } = require('discord.js');
const { LANGUAGES, THEMES } = require('./languages');
const { BOARDS } = require('./stats');

// Turns { en: { name: 'English' } } into Discord choices.
function choices(table) {
  return Object.entries(table).map(([value, entry]) => ({ name: entry.name, value }));
}

// Only the themes of one kind: 'topic' or 'puzzle'.
function themesOfKind(kind) {
  return Object.fromEntries(Object.entries(THEMES).filter(([, theme]) => theme.kind === kind));
}

// /wormle-theme and /wormle-puzzle: one pick, plus an optional language.
function themedCommand(name, description, kind) {
  return new SlashCommandBuilder()
    .setName(`wormle-${name}`)
    .setDescription(description)
    .addStringOption(option => option
      .setName(name)
      .setDescription(`Which ${name}`)
      .setRequired(true)
      .addChoices(...choices(themesOfKind(kind))))
    .addStringOption(option => option
      .setName('language')
      .setDescription('Which language (English if you leave it out)')
      .addChoices(...choices(LANGUAGES)));
}

// Every command answers with Easy / Medium / Hard buttons (see wormle.js).
const commands = [
  new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Replies with Pong!'),

  // /wormle (English), /wormle-german, /wormle-russian, /wormle-ukrainian
  ...Object.values(LANGUAGES).map(language => new SlashCommandBuilder()
    .setName(language.command)
    .setDescription(`Start a Wormle game in ${language.english}`)),

  themedCommand('theme', 'Start a Wormle game with a theme, like music or animals', 'topic'),
  themedCommand('puzzle', 'Start a Wormle game with a letter puzzle, like double letters', 'puzzle'),

  new SlashCommandBuilder()
    .setName('profile')
    .setDescription('Wormle stats and profiles')
    .addSubcommand(sub => sub
      .setName('view')
      .setDescription('See your Wormle stats, or another player’s')
      .addUserOption(option => option
        .setName('user')
        .setDescription('Whose profile (yours if you leave it out)')))
    .addSubcommand(sub => sub
      .setName('privacy')
      .setDescription('Choose who can see your profile')
      .addStringOption(option => option
        .setName('setting')
        .setDescription('Public: anyone, and you’re on leaderboards. Private: only you')
        .setRequired(true)
        .addChoices({ name: 'Public', value: 'public' }, { name: 'Private', value: 'private' }))),

  new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('See the best Wormle players in this server')
    .addStringOption(option => option
      .setName('ranking')
      .setDescription('What to rank by (most wins if you leave it out)')
      .addChoices(...choices(BOARDS))),
].map(command => command.toJSON());

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
const ENTRY_POINT = 4; // Discord's command type for an Activity's Launch command
const rest = new REST().setToken(DISCORD_TOKEN);

(async () => {
  try {
    const route = GUILD_ID
      ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
      : Routes.applicationCommands(CLIENT_ID);

    // Turning on the game window (Activities) adds a "Launch" command to the
    // app. Keep it, since replacing the command list would otherwise drop it.
    const body = [...commands];
    if (!GUILD_ID) {
      const existing = await rest.get(route);
      const launch = existing.find(command => command.type === ENTRY_POINT);
      if (launch) {
        const { id, name, description, type, handler, integration_types, contexts } = launch;
        body.push({ id, name, description, type, handler, integration_types, contexts });
      }
    }

    await rest.put(route, { body });
    console.log(`Registered ${body.length} commands${GUILD_ID ? ' in your test server' : ''}.`);
  } catch (error) {
    console.error(error);
  }
})();
