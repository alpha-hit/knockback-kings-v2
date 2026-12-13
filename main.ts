// KNOCKBACK KINGS! — Shove 'Em Off the Sky! (hand-in entrypoint)
//
// The game itself is a static page under game/ (plain HTML/CSS/JS,
// canvas-drawn art, synthesized sound, no build step, no network).
// Running this file validates the hand-in, copies game/ and
// screenshots/ into the output directory, and writes dossier.json
// describing the entry, so the hand-in is reproducible byte-for-byte
// apart from the file list it reports.
//
//   Play it:      node serve.ts        (then open the printed URL)
//   Local check:  MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const TITLE = "KNOCKBACK KINGS! — Shove 'Em Off the Sky!";
const TAGLINE = 'Turn-based tactics where every hit SHOVES. Ring-outs beat hit points.';
const REQUIRED = ['game/index.html', 'game/style.css', 'game/game.js'];

function listFiles(dir: string, prefix = ''): { path: string; bytes: number }[] {
  const found: { path: string; bytes: number }[] = [];
  for (const name of readdirSync(dir).sort()) {
    if (name.startsWith('.')) continue;
    const full = join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(full).isDirectory()) found.push(...listFiles(full, rel));
    else found.push({ path: rel, bytes: statSync(full).size });
  }
  return found;
}

console.log(TITLE);
console.log(TAGLINE);

for (const rel of REQUIRED) {
  if (!existsSync(join(here, rel))) {
    console.error(`missing required file: ${rel}`);
    process.exit(1);
  }
}
const gameJs = readFileSync(join(here, 'game/game.js'), 'utf8');
const battleCount = (gameJs.match(/name:'(BATTLE|FINAL)/g) ?? []).length;
if (battleCount < 3) {
  console.error(`expected 3 battles in game.js, found ${battleCount}`);
  process.exit(1);
}
if (/https?:\/\//.test(gameJs.replace(/\/\/[^\n]*/g, ''))) {
  console.error('game.js must not reference external URLs (offline game)');
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const dossier = {
  title: TITLE,
  tagline: TAGLINE,
  kind: 'turn-based tactics game',
  howToPlay: [
    'Click a hero (or press 1-3), click a blue tile to move, click a red-ringed foe to attack.',
    'Every attack SHOVES the target. The arrow forecasts exactly where it will fly.',
    'Shove a foe past the warning edge for an instant RING OUT (+300). Crashes and rocks deal bonus damage.',
    'Heavy foes (anchor icon) resist knockback. Foes telegraph their target and shove back — keep heroes off the edges!',
    'Clear 3 sky-island battles, finishing with KING GORGO. Specials (Q) recharge every 3 turns.',
  ],
  controls: 'Mouse/touch, 1-3 hero, Q special, E end turn, M mute, R restart',
  battles: battleCount,
  files: listFiles(out),
};
writeFileSync(join(out, 'dossier.json'), JSON.stringify(dossier, null, 2) + '\n');
console.log(`hand-in ready in ${out}: ${dossier.files.length} files, ${battleCount} battles`);
