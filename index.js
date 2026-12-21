require('dotenv').config({ quiet: true });
const { ApplicationFlagsBitField, Client, Events, GatewayIntentBits, MessageFlags } = require('discord.js');

const { startWormle, handleWormleComponent, handleTypedGuess, isWormleCommand } = require('./wormle');
const { handleProfile, handleLeaderboard } = require('./players');
const { startActivityServer, activityEnabled, setActivitiesOn } = require('./activity-server');

// GuildMessages and MessageContent let players type guesses into the chat.
// MessageContent must also be switched on in the Discord Developer Portal
// (your app > Bot > Message Content Intent), or the bot can't log in.
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
});

// Slash commands, by name. Every /wormle... command goes to startWormle.
const COMMANDS = {
  ping: interaction => interaction.reply('Pong!'),
  profile: handleProfile,
  leaderboard: handleLeaderboard,
};

client.once(Events.ClientReady, async readyClient => {
  console.log(`Logged in as ${readyClient.user.tag}!`);

  // The "Play in a window" button only shows once Activities are switched on
  // for the app in the Developer Portal.
  if (activityEnabled()) {
    const application = await readyClient.application.fetch().catch(() => null);
    if (application) {
      const on = application.flags.has(ApplicationFlagsBitField.Flags.Embedded);
      setActivitiesOn(on);
      if (!on) {
        console.log('Game window: Activities are off for this app, so the window button is hidden. '
          + 'Turn them on in the Developer Portal (your app > Activities > Settings), then restart the bot.');
      }
    }
  }
});

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isChatInputCommand()) {
      const run = isWormleCommand(interaction.commandName) ? startWormle : COMMANDS[interaction.commandName];
      await run?.(interaction);
    } else {
      await handleWormleComponent(interaction);
    }
  } catch (error) {
    console.error('Error handling interaction:', error);
    await sendErrorMessage(interaction);
  }
});

client.on(Events.MessageCreate, message => {
  handleTypedGuess(message).catch(error => console.error('Error handling a typed guess:', error));
});

// Tell the player something broke, instead of leaving Discord's
// "The application did not respond".
async function sendErrorMessage(interaction) {
  if (!interaction.isRepliable()) return;

  const message = {
    content: 'Something went wrong with Wormle. Please try again.',
    flags: MessageFlags.Ephemeral,
  };

  const send = interaction.replied || interaction.deferred
    ? interaction.followUp(message)
    : interaction.reply(message);

  await send.catch(console.error);
}

// The game window (a Discord Activity) runs only once CLIENT_SECRET is set.
if (activityEnabled()) {
  startActivityServer(Number(process.env.ACTIVITY_PORT) || 3000);
} else {
  console.log('Game window is off: add CLIENT_SECRET to .env to turn it on (see README).');
}

client.login(process.env.DISCORD_TOKEN);
