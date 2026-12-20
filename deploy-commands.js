// Registers the bot's slash commands with Discord. Run with `npm run deploy`
// after changing a command, a language or a theme.
//
// With GUILD_ID set in .env, commands go to that one server and show up
// instantly (handy while testing). Without it they go to every server,
// which can take a while to appear.

require('dotenv').config({ quiet: true });
const { REST, Routes, SlashCommandBuilder } = require('discord.js');
const { LANGUAGES, THEMES } = require('./languages');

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
