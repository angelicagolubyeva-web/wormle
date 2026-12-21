// Bundles the game window's script (activity/main.js and Discord's SDK)
// into activity/dist/app.js. `npm start` runs this for you.

let esbuild;
try {
  esbuild = require('esbuild');
} catch {
  console.error('Wormle needs its packages first: run `npm install`, then `npm start` again.');
  process.exit(1);
}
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
