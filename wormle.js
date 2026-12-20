// Everything Discord-facing about Wormle: the board message, its buttons,
// and the guess window.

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

const { LANGUAGES, LEVELS, THEMES } = require('./languages');
const {
  MAX_GUESSES,
  newGame,
  getBoardRows,
  getLetterStates,
  normalizeGuess,
  makeGuess,
  isWon,
} = require('./game');
const { getGame, saveGame } = require('./storage');
const { renderGameImage } = require('./game-image');

// Button and modal IDs. Every one starts with "wormle_".
const IDS = {
  guess: 'wormle_guess',
  abandon: 'wormle_abandon',
  playAgain: 'wormle_new',
  submit: 'wormle_submit',
};

// ---------- Building the board message ----------

function describeSettings(game) {
  const mode = game.theme ? `Theme: ${THEMES[game.theme].name}` : LEVELS[game.level];
  return `${LANGUAGES[game.language].name} · ${mode}`;
}

function statusText(game) {
  let text = `Guess the five-letter word!\nAttempts: ${game.guesses.length}/${MAX_GUESSES}`;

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

// A message only the clicking player can see.
function whisper(interaction, content) {
  return interaction.reply({ content, flags: MessageFlags.Ephemeral });
}

// ---------- Handling Discord interactions ----------

// Runs when someone types /wormle.
async function startWormle(interaction) {
  const settings = {
    language: interaction.options.getString('language') ?? 'en',
    level: interaction.options.getString('level') ?? 'easy',
    theme: interaction.options.getString('theme'), // null if not chosen
  };

  const game = newGame(settings, interaction.user.id);

  if (!game) {
    await whisper(interaction, 'Sorry, there are no words for that combination yet.');
    return;
  }

  // Post the board, then save the game under the board's message ID.
  const response = await interaction.reply({ ...buildMessage(game), withResponse: true });
  saveGame(response.resource.message.id, game);
}

// Runs for every button click and modal submit. Returns false if the
// interaction isn't a Wormle one, so index.js knows to look elsewhere.
async function handleWormleComponent(interaction) {
  if (!interaction.isButton() && !interaction.isModalSubmit()) return false;
  if (!interaction.customId.startsWith('wormle_')) return false;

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
      saveGame(messageId, fresh);
      await interaction.update(buildMessage(fresh));
      break;
    }

    case IDS.abandon:
      game.finished = true;
      saveGame(messageId, game);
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
      saveGame(messageId, game);
      await interaction.update(buildMessage(game)); // redraw the board
      break;
    }
  }

  return true;
}

module.exports = { startWormle, handleWormleComponent };
