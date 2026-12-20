// Registers the bot's slash commands with Discord. Run with `npm run deploy`
// after changing a command, a language or a theme.
//
// With GUILD_ID set in .env, commands go to that one server and show up
// instantly (handy while testing). Without it they go to every server,
// which can take a while to appear.

require('dotenv').config({ quiet: true });
const { REST, Routes, SlashCommandBuilder } = require('discord.js');
const { LANGUAGES, LEVELS, THEMES } = require('./languages');

// Turns { en: { name: 'English' } } or { easy: 'Easy' } into Discord choices.
function choices(table) {
  return Object.entries(table).map(([value, entry]) => ({
    name: typeof entry === 'string' ? entry : entry.name,
    value,
  }));
}

const commands = [
  new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Replies with Pong!'),

  new SlashCommandBuilder()
    .setName('wormle')
    .setDescription('Start a new Wormle game')
    .addStringOption(option => option
      .setName('language')
      .setDescription('Which language to play in')
      .addChoices(...choices(LANGUAGES)))
    .addStringOption(option => option
      .setName('level')
      .setDescription('How hard the words are')
      .addChoices(...choices(LEVELS)))
    .addStringOption(option => option
      .setName('theme')
      .setDescription('Play a themed game (ignores level)')
      .addChoices(...choices(THEMES))),
].map(command => command.toJSON());

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
const rest = new REST().setToken(DISCORD_TOKEN);

(async () => {
  try {
    const route = GUILD_ID
      ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
      : Routes.applicationCommands(CLIENT_ID);

    await rest.put(route, { body: commands });
    console.log(`Registered ${commands.length} commands${GUILD_ID ? ' in your test server' : ''}.`);
  } catch (error) {
    console.error(error);
  }
})();
