// Bundles the game window's script (activity/main.js and Discord's SDK)
// into activity/dist/app.js. `npm start` runs this for you.

const esbuild = require('esbuild');
const path = require('node:path');

esbuild.buildSync({
  entryPoints: [path.join(__dirname, 'activity', 'main.js')],
  outfile: path.join(__dirname, 'activity', 'dist', 'app.js'),
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  logLevel: 'warning',
});
