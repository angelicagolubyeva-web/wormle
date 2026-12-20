require('dotenv').config({ quiet: true });
const { Client, Events, GatewayIntentBits, MessageFlags } = require('discord.js');

const { startWormle, handleWormleComponent } = require('./wormle');

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

// Slash commands, by name.
const COMMANDS = {
  ping: interaction => interaction.reply('Pong!'),
  wormle: startWormle,
};

client.once(Events.ClientReady, readyClient => {
  console.log(`Logged in as ${readyClient.user.tag}!`);
});

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isChatInputCommand()) {
      await COMMANDS[interaction.commandName]?.(interaction);
    } else {
      await handleWormleComponent(interaction);
    }
  } catch (error) {
    console.error('Error handling interaction:', error);
    await sendErrorMessage(interaction);
  }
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

client.login(process.env.DISCORD_TOKEN);
