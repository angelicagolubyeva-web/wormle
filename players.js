// The Discord side of stats: saving results, /profile and /leaderboard.

const { EmbedBuilder, MessageFlags } = require('discord.js');

const { LEVELS, levelId } = require('./languages');
const { isWon } = require('./game');
const { BOARDS, MIN_GAMES, newPlayer, addResult, winRate, averageGuesses, leaderboard } = require('./stats');
const { getPlayer, allPlayers, savePlayer } = require('./storage');

const COLOR = 0x538D4E;

// Call once a game has finished (won, lost or abandoned). Each game is
// counted only once. Abandoning before the first guess doesn't count, but
// abandoning after it does, as a loss.
function recordGame(game) {
  if (!game.finished || game.recorded || !game.guesses.length) return;
  game.recorded = true;

  const player = getPlayer(game.ownerId) ?? newPlayer();
  addResult(player, {
    won: isWon(game),
    guesses: game.guesses.length,
    level: game.level,
    guildId: game.guildId,
  });
  savePlayer(game.ownerId, player);
}

// ---------- /profile ----------

// Wordle-style bars for wins on each guess.
function distributionChart(player) {
  const most = Math.max(...player.distribution, 1);
  return player.distribution
    .map((count, i) => `${i + 1} ${'🟩'.repeat(Math.round((count / most) * 8)) || '⬛'} ${count}`)
    .join('\n');
}

function profileEmbed(user, player) {
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setAuthor({ name: `${user.displayName}’s Wormle profile`, iconURL: user.displayAvatarURL() });

  if (!player?.played) {
    return embed.setDescription('No Wormle games finished yet. Run `/wormle` to play!');
  }

  const average = averageGuesses(player);
  embed.addFields(
    { name: 'Played', value: `${player.played}`, inline: true },
    { name: 'Won', value: `${player.won} (${winRate(player)}%)`, inline: true },
    { name: 'Avg guesses', value: average ? `${average}` : '–', inline: true },
    { name: 'Current streak', value: `${player.streak}`, inline: true },
    { name: 'Best streak', value: `${player.bestStreak}`, inline: true },
    { name: '\u200b', value: '\u200b', inline: true },
    { name: 'Wins by guess', value: distributionChart(player) },
  );

  // Results from before All / Common / Rare count toward the closest level.
  const totals = {};
  for (const [id, { played, won }] of Object.entries(player.byLevel)) {
    const total = (totals[levelId(id)] ??= { played: 0, won: 0 });
    total.played += played;
    total.won += won;
  }
  const levels = Object.entries(LEVELS)
    .filter(([id]) => totals[id])
    .map(([id, level]) => `${level.emoji} ${level.name}: ${totals[id].won}/${totals[id].played} won`);
  if (levels.length) embed.addFields({ name: 'By difficulty', value: levels.join('\n') });

  return embed.setFooter({ text: player.public ? '🌍 Public profile' : '🔒 Private profile' });
}

async function viewProfile(interaction) {
  const user = interaction.options.getUser('user') ?? interaction.user;
  const player = getPlayer(user.id);
  const isSelf = user.id === interaction.user.id;

  if (user.bot) {
    await interaction.reply({ content: 'Bots don’t play Wormle!', flags: MessageFlags.Ephemeral });
    return;
  }
  if (!isSelf && player && !player.public) {
    await interaction.reply({ content: `🔒 ${user.displayName}’s profile is private.`, flags: MessageFlags.Ephemeral });
    return;
  }

  // Your own private profile is shown only to you.
  const flags = isSelf && player && !player.public ? MessageFlags.Ephemeral : undefined;
  await interaction.reply({ embeds: [profileEmbed(user, player)], flags });
}

async function setPrivacy(interaction) {
  const isPublic = interaction.options.getString('setting') === 'public';
  const player = getPlayer(interaction.user.id) ?? newPlayer();
  player.public = isPublic;
  savePlayer(interaction.user.id, player);

  await interaction.reply({
    content: isPublic
      ? '🌍 Your profile is now **public**: anyone can see it, and you show up on leaderboards.'
      : '🔒 Your profile is now **private**: only you can see it, and you’re left off leaderboards.',
    flags: MessageFlags.Ephemeral,
  });
}

async function handleProfile(interaction) {
  const subcommand = interaction.options.getSubcommand();
  if (subcommand === 'view') await viewProfile(interaction);
  if (subcommand === 'privacy') await setPrivacy(interaction);
}

// ---------- /leaderboard ----------

const MEDALS = ['🥇', '🥈', '🥉'];

async function handleLeaderboard(interaction) {
  if (!interaction.guildId) {
    await interaction.reply({ content: 'Leaderboards work in servers, not DMs.', flags: MessageFlags.Ephemeral });
    return;
  }

  const boardId = interaction.options.getString('ranking') ?? 'wins';
  const board = BOARDS[boardId];
  const top = leaderboard(allPlayers(), interaction.guildId, boardId);

  // Mentions in an embed show the name without pinging anyone.
  const lines = top.map(({ userId, player }, i) => `${MEDALS[i] ?? `**${i + 1}.**`} <@${userId}>: ${board.show(player)}`);
  const needsMinimum = boardId === 'winrate' || boardId === 'average';

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(`🏆 ${board.name}`)
    .setDescription(lines.length ? lines.join('\n') : 'Nobody here is on this board yet. Play some `/wormle`!')
    .setFooter({
      text: `${interaction.guild?.name ?? 'This server'}${needsMinimum ? ` · players with ${MIN_GAMES}+ ${boardId === 'average' ? 'wins' : 'games'}` : ''}`,
    });

  await interaction.reply({ embeds: [embed] });
}

module.exports = { recordGame, handleProfile, handleLeaderboard };
