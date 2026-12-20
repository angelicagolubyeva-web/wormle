const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
const path = require('node:path');

// Same font setup as before. Keep the file name you're actually using.
GlobalFonts.registerFromPath(
  path.join(__dirname, 'fonts', 'RobotoSlab-Bold.ttf'),
  'WormleFont',
);

// Sizes, in pixels.
const TILE = 56;            // board tile size
const KEY_W = 44;           // keyboard key size
const KEY_H = 54;
const GAP = 6;              // space between tiles and between keys
const PAD = 8;              // space around the whole image
const RADIUS = 8;           // corner roundness
const SECTION_GAP = 20;     // space between the board and the keyboard
const SCALE = 2;            // draw at double size so it looks sharp

// Colors. The game's letter states are still the emoji from scoreGuess.
const COLORS = {
  '🟩': '#538D4E',   // correct spot
  '🟨': '#B59F3B',   // wrong spot
  '⬛': '#3A3A3C',   // not in the word
  unused: '#818384', // not tried yet
};

// Draws the outline of a rounded rectangle (fill or stroke it afterwards).
function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Draws the 6x5 grid of guess tiles.
// boardRows: [{ guess: 'APPLE', states: ['🟩', '⬛', ...] }, ...]
function drawBoard(ctx, canvasWidth, topY, boardRows) {
  const boardWidth = 5 * (TILE + GAP) - GAP;
  const startX = (canvasWidth - boardWidth) / 2;   // center the grid

  ctx.font = 'bold 28px WormleFont, sans-serif';

  for (let r = 0; r < 6; r++) {
    const y = topY + r * (TILE + GAP);
    const row = boardRows[r];   // undefined if this guess hasn't happened yet

    for (let c = 0; c < 5; c++) {
      const x = startX + c * (TILE + GAP);

      roundedRect(ctx, x, y, TILE, TILE, RADIUS);

      if (row) {
        // A guessed tile: colored, with the letter inside.
        ctx.fillStyle = COLORS[row.states[c]];
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(row.guess[c], x + TILE / 2, y + TILE / 2);
      } else {
        // An empty tile: just an outline.
        ctx.strokeStyle = COLORS.unused;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }
}

// Draws the keyboard (same as before, but at a given vertical position).
function drawKeyboard(ctx, canvasWidth, topY, keyboardRows, letterStates) {
  ctx.font = 'bold 22px WormleFont, sans-serif';

  keyboardRows.forEach((row, rowIndex) => {
    const rowWidth = row.length * (KEY_W + GAP) - GAP;
    const startX = (canvasWidth - rowWidth) / 2;     // center each row
    const y = topY + rowIndex * (KEY_H + GAP);

    row.split('').forEach((letter, i) => {
      const x = startX + i * (KEY_W + GAP);

      ctx.fillStyle = COLORS[letterStates[letter]] ?? COLORS.unused;
      roundedRect(ctx, x, y, KEY_W, KEY_H, RADIUS);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(letter, x + KEY_W / 2, y + KEY_H / 2);
    });
  });
}

// Draws everything and returns the PNG data.
function renderGameImage(boardRows, keyboardRows, letterStates) {
  const boardWidth = 5 * (TILE + GAP) - GAP;
  const boardHeight = 6 * (TILE + GAP) - GAP;

  const longestRow = Math.max(...keyboardRows.map(row => row.length));
  const keyboardWidth = longestRow * (KEY_W + GAP) - GAP;
  const keyboardHeight = keyboardRows.length * (KEY_H + GAP) - GAP;

  // The image is as wide as the wider of the two parts.
  const width = Math.max(boardWidth, keyboardWidth) + PAD * 2;
  const height = boardHeight + SECTION_GAP + keyboardHeight + PAD * 2;

  const canvas = createCanvas(width * SCALE, height * SCALE);
  const ctx = canvas.getContext('2d');
  ctx.scale(SCALE, SCALE);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  drawBoard(ctx, width, PAD, boardRows);
  drawKeyboard(ctx, width, PAD + boardHeight + SECTION_GAP, keyboardRows, letterStates);

  return canvas.toBuffer('image/png');
}

module.exports = { renderGameImage };