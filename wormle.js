// Everything Discord-facing about Wormle: the board message, its buttons,
// the guess window and guesses typed into the chat.

const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');

const { LANGUAGES, LEVELS, THEMES, levelId, levelAbout } = require('./languages');
const {
  MAX_GUESSES,
  answerList,
  newGame,
  getBoardRows,
  getLetterStates,
  normalizeGuess,
  makeGuess,
  isWon,
} = require('./game');
const { getGame, saveGame, findActiveGame } = require('./storage');
const { recordGame } = require('./players');
const { setPendingSettings, setActivitiesOn, windowButtonEnabled } = require('./activity-server');
const { renderGameImage } = require('./game-image');

// Discord's error when the app can't open Activities (they're off in the portal).
const ACTIVITIES_OFF = 50234;
const ACTIVITIES_OFF_HELP = 'Game window: Activities are off for this app. Turn them on in the Developer Portal '
  + '(your app > Activities > Settings), then restart the bot. See "The game window" in the README.';

// Button and modal IDs. Every one starts with "wormle_".
const IDS = {
  guess: 'wormle_guess',
  abandon: 'wormle_abandon',
  playAgain: 'wormle_new',
  submit: 'wormle_submit',
  level: 'wormle_level',   // followed by :<level>:<language>:<theme or ->
  window: 'wormle_window', // followed by :<language>:<theme or ->
};

// ---------- Building the board message ----------

function describeSettings(game) {
  const parts = [LANGUAGES[game.language].name];
  if (game.theme) parts.push(THEMES[game.theme].name);
  // Games saved before All / Common / Rare get the closest new level.
  const level = LEVELS[levelId(game.level)];
  parts.push(`${level.emoji} ${level.name}`);
  return parts.join(' · ');
}

function statusText(game) {
  let text = `Guess the five-letter word!\nAttempts: ${game.guesses.length}/${MAX_GUESSES}`;

  if (!game.finished) text += '\n\nType your guess in the chat, or press **Enter a guess**.';

  if (game.finished) {
    text += isWon(game)
      ? '\n\n🎉 You got it! Well played!'
      : `\n\nGame over! The word was **${game.word}**.`;
  }

  return text;
}

function button(id, label, style) {
  return new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
}

function buildButtons(game) {
  return game.finished
    ? [button(IDS.playAgain, 'Play again', ButtonStyle.Success)]
    : [
        button(IDS.guess, 'Enter a guess', ButtonStyle.Primary),
        button(IDS.abandon, 'Abandon Game', ButtonStyle.Danger),
      ];
}

// The whole board: text, picture and buttons.
function buildMessage(game) {
  const boardRows = getBoardRows(game);

  const image = new AttachmentBuilder(
    renderGameImage(
      boardRows,
      LANGUAGES[game.language].keyboard,
      getLetterStates(boardRows),
    ),
    { name: 'game.png' },
  );

  const embed = new EmbedBuilder()
    .setTitle('🐛 Wormle')
    .setDescription(statusText(game))
    .setFooter({ text: describeSettings(game) })
    .setColor(0x538D4E)
    .setImage('attachment://game.png');

  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(buildButtons(game))],
    files: [image],
    attachments: [], // when editing, drop the old picture so only the new one shows
  };
}

function buildGuessModal() {
  const input = new TextInputBuilder()
    .setCustomId('guess')
    .setStyle(TextInputStyle.Short)
    .setMinLength(5)
    .setMaxLength(5)
    .setRequired(true);

  const label = new LabelBuilder()
    .setLabel('Enter a five-letter word')
    .setTextInputComponent(input);

  return new ModalBuilder()
    .setCustomId(IDS.submit)
    .setTitle('Make your guess')
    .addLabelComponents(label);
}

// Starts a game on a board message. The board's channel and server are
// kept with the game, for typed guesses and leaderboards.
function placeGame(messageId, game, interaction) {
  game.channelId = interaction.channelId;
  game.guildId = interaction.guildId;
  saveGame(messageId, game);
}

// Saves a game after a move, and adds it to the player's stats once it ends.
function updateGame(messageId, game) {
  recordGame(game);
  saveGame(messageId, game);
}

// A message only the clicking player can see.
function whisper(interaction, content) {
  return interaction.reply({ content, flags: MessageFlags.Ephemeral });
}

// ---------- Handling Discord interactions ----------

// True for every Wormle slash command name.
function isWormleCommand(name) {
  return name.startsWith('wormle');
}

// The word picker (All words / Common / Rare) that every command answers with.
function buildLevelPicker({ language, theme }) {
  const lines = Object.entries(LEVELS).map(([id, level]) => `${level.emoji} **${level.name}**: ${levelAbout(id, language)}`);
  const title = theme ? `🐛 Wormle · ${THEMES[theme].name}` : '🐛 Wormle';

  const embed = new EmbedBuilder()
    .setTitle(title)
    .setDescription(`Pick which words to play with!\n\n${lines.join('\n')}`)
    .setFooter({ text: LANGUAGES[language].name })
    .setColor(0x538D4E);

  const buttons = Object.entries(LEVELS).map(([id, level]) => button(
    `${IDS.level}:${id}:${language}:${theme ?? '-'}`,
    `${level.emoji} ${level.name}`,
    id === 'all' ? ButtonStyle.Success : ButtonStyle.Secondary,
  ));
  const rows = [new ActionRowBuilder().addComponents(buttons)];

  // The game window, when it is set up (see activity-server.js).
  if (windowButtonEnabled()) {
    embed.setDescription(`${embed.data.description}

Or play in a game window with a keyboard you can click.`);
    rows.push(new ActionRowBuilder().addComponents(button(
      `${IDS.window}:${language}:${theme ?? '-'}`,
      '🪟 Play in a window',
      ButtonStyle.Primary,
    )));
  }

  return { embeds: [embed], components: rows };
}

// The language a command plays in: /wormle-german is German, and so on.
// /wormle-theme and /wormle-puzzle take a language option instead.
function commandLanguage(interaction) {
  const chosen = interaction.options.getString('language');
  if (chosen) return chosen;
  const match = Object.entries(LANGUAGES).find(([, language]) => language.command === interaction.commandName);
  return match ? match[0] : 'en';
}

// Runs for every Wormle slash command: shows the difficulty buttons.
async function startWormle(interaction) {
  const settings = {
    language: commandLanguage(interaction),
    theme: interaction.options.getString('theme') ?? interaction.options.getString('puzzle'),
  };

  if (!answerList({ ...settings, level: 'all' })) {
    await whisper(interaction, 'Sorry, there are no words for that combination yet. Try English!');
    return;
  }

  await interaction.reply(buildLevelPicker(settings));
}

// A difficulty button was pressed: the picker turns into the game board.
async function startFromPicker(interaction) {
  // Only the player who ran the command can pick.
  const commandUser = interaction.message.interactionMetadata?.user?.id;
  if (commandUser && commandUser !== interaction.user.id) {
    await whisper(interaction, 'This is someone else’s Wormle! Run `/wormle` to start your own.');
    return;
  }

  const [, level, language, theme] = interaction.customId.split(':');
  const game = newGame({ language, level, theme: theme === '-' ? null : theme }, interaction.user.id);

  if (!game) {
    await whisper(interaction, 'Sorry, there are no words for that combination yet.');
    return;
  }

  placeGame(interaction.message.id, game, interaction);
  await interaction.update(buildMessage(game));
}

// Runs for every button click and modal submit. Returns false if the
// interaction isn't a Wormle one, so index.js knows to look elsewhere.
async function handleWormleComponent(interaction) {
  if (!interaction.isButton() && !interaction.isModalSubmit()) return false;
  if (!interaction.customId.startsWith('wormle_')) return false;

  if (interaction.customId.startsWith(`${IDS.level}:`)) {
    await startFromPicker(interaction);
    return true;
  }

  // Opens the game window for whoever pressed it, on the same settings.
  if (interaction.customId.startsWith(`${IDS.window}:`)) {
    const [, language, theme] = interaction.customId.split(':');
    setPendingSettings(interaction.user.id, { language, theme: theme === '-' ? null : theme });
    try {
      await interaction.launchActivity();
    } catch (error) {
      if (error.code !== ACTIVITIES_OFF) throw error;
      // Activities aren't switched on in the Developer Portal yet: hide the
      // button until the bot restarts, and tell the player instead of crashing.
      setActivitiesOn(false);
      console.log(ACTIVITIES_OFF_HELP);
      await whisper(interaction, 'The game window isn’t set up yet. Pick a difficulty above to play here in the chat!')
        .catch(() => {}); // Discord may not accept a second answer to this click
    }
    return true;
  }

  // Which board was this click on? Its message ID finds the game.
  const messageId = interaction.message?.id;
  const game = messageId && getGame(messageId);

  if (!game) {
    await whisper(interaction, 'This game is no longer active. Run `/wormle` to start a new one.');
    return true;
  }

  // Only the player who started this game can use its buttons.
  if (game.ownerId !== interaction.user.id) {
    await whisper(interaction, 'This is someone else’s Wormle board! Run `/wormle` to start your own.');
    return true;
  }

  switch (interaction.customId) {
    case IDS.playAgain: {
      const fresh = newGame(game, game.ownerId);
      if (!fresh) {
        await whisper(interaction, 'Could not start a new game with those settings.');
        break;
      }
      placeGame(messageId, fresh, interaction);
      await interaction.update(buildMessage(fresh));
      break;
    }

    case IDS.abandon:
      game.finished = true;
      updateGame(messageId, game);
      await interaction.update(buildMessage(game));
      break;

    case IDS.guess:
      if (game.finished) {
        await whisper(interaction, 'This game has ended. Start a new one!');
        break;
      }
      await interaction.showModal(buildGuessModal());
      break;

    case IDS.submit: {
      const guess = normalizeGuess(interaction.fields.getTextInputValue('guess'), game.language);
      const result = makeGuess(game, guess);

      if (!result.ok) {
        await whisper(interaction, result.reason);
        break;
      }
      updateGame(messageId, game);
      await interaction.update(buildMessage(game)); // redraw the board
      break;
    }
  }

  return true;
}

// ---------- Guesses typed into the chat ----------

// Any letters at all, so guesses in every language are caught.
const LOOKS_LIKE_GUESS = /^\p{L}{5}$/u;

// How long a "not in the word list" note stays before it tidies itself away.
const NOTE_SECONDS = 6;

// Runs for every message the bot can see. A five-letter word from a player
// with an unfinished board in this channel is played as a guess, and the
// typed message is deleted so the chat stays tidy (if the bot is allowed
// to: it needs the Manage Messages permission).
async function handleTypedGuess(message) {
  if (message.author.bot || !message.inGuild()) return;

  const text = message.content.trim();
  if (!LOOKS_LIKE_GUESS.test(text)) return;

  const active = findActiveGame(message.channelId, message.author.id);
  if (!active) return;
  const { messageId, game } = active;

  const result = makeGuess(game, normalizeGuess(text, game.language));
  if (!result.ok) {
    const note = await message.reply({ content: result.reason, allowedMentions: { repliedUser: false } });
    setTimeout(() => {
      note.delete().catch(() => {});
      message.delete().catch(() => {});
    }, NOTE_SECONDS * 1000);
    return;
  }

  updateGame(messageId, game);
  await message.channel.messages.edit(messageId, buildMessage(game)); // redraw the board
  await message.delete().catch(() => {}); // fine if the bot can't delete
}

module.exports = { startWormle, handleWormleComponent, handleTypedGuess, isWormleCommand };
