// Bundles the game and embeds the assets. Usage: node build.mjs <packed assets folder>  (needs: npm i three esbuild)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import esbuild from 'esbuild';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, '..'), src = process.argv[2];
await esbuild.build({ entryPoints: [path.join(here, 'main.js')], bundle: true, minify: true, format: 'iife', target: 'es2021', outfile: path.join(out, 'game.js'), nodePaths: [path.join(process.cwd(), 'node_modules')], legalComments: 'inline' });
if (src) {
  fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
  const treasures = new Set('rubber_duck_toy garden_gnome croissant carrot_cake plunger rubber_boots alarm_clock_01 boombox wooden_spoon lemon fishermans_hat WetFloorSign_01 Ukulele_01 baseball_01 yellow_onion'.split(' ')), unused = new Set(['painted_wooden_bench.glb', 'kite_shield.glb']);
  const packs = { museum: [], exhibits: [], treasures: [], paintings: [] };
  for (const f of fs.readdirSync(src)) { if (!/\.(glb|webp)$/.test(f) || unused.has(f)) continue; packs[/^t_|^g_|^guard|flashlight/.test(f) ? 'museum' : f.startsWith('p_') ? 'paintings' : treasures.has(f.slice(0, -4)) ? 'treasures' : 'exhibits'].push(f); }
  for (const [n, files] of Object.entries(packs)) {
    let s = 'window.OWE_ASSETS=window.OWE_ASSETS||{};\n'; if (n === 'paintings') s += 'window.OWE_PAINTINGS=' + fs.readFileSync(path.join(src, 'paintings.json')) + ';\n';
    for (const f of files) s += `OWE_ASSETS[${JSON.stringify(f)}]="${fs.readFileSync(path.join(src, f)).toString('base64')}";\n`;
    fs.writeFileSync(path.join(out, 'assets', n + '.js'), s); console.log(n, files.length, (s.length / 1e6).toFixed(1) + ' MB');
  }
}
