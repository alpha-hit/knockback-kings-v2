'use strict';
/* ============================================================
   KNOCKBACK KINGS! — Shove 'Em Off the Sky!
   A turn-based tactics game where every hit SHOVES.
   Knock enemies off the floating island for instant ring-outs.
   Original code, art and names. No assets, no network: canvas
   shapes + emoji faces + synthesized WebAudio only.
   ============================================================ */

/* ---------- seeded rng (?seed= / autotest determinism) ---------- */
const params = new URLSearchParams(location.search);
let seed = (parseInt(params.get('seed') || '20261214', 10) >>> 0) || 1;
function rng() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function ri(a, b) { return a + Math.floor(rng() * (b - a + 1)); }

/* ---------- board constants ---------- */
const COLS = 8, ROWS = 6, TILE = 76;
const OX = 36, OY = 118;                 // island origin on canvas
const W = 980, H = 640;
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
cv.width = W; cv.height = H;

/* ---------- unit templates ---------- */
const HEROES = [
  { key:'bruno', name:'BRUNO', title:'The Bruiser', face:'🦁', color:'#ff8a1e', hp:24, move:3, dmg:4, kb:3, range:1,
    special:'GROUND SLAM', sdesc:'Shove ALL adjacent foes +2' },
  { key:'pippa', name:'PIPPA', title:'The Archer', face:'🦊', color:'#22c55e', hp:15, move:3, dmg:3, kb:2, range:3,
    special:'TRIPLE SHOVE', sdesc:'Hit 3 foes in range at once' },
  { key:'zara', name:'ZARA', title:'The Mage', face:'🦉', color:'#a855f7', hp:15, move:2, dmg:2, kb:2, range:2,
    special:'NOVA PUSH', sdesc:'Blast foes outward, big AoE' },
];
const FOES = {
  grunt:  { name:'Grunt',  face:'🐗', color:'#ef4444', hp:11, move:2, dmg:3, kb:2, range:1, heavy:0, score:100 },
  runner: { name:'Runner', face:'🐺', color:'#f97316', hp:8,  move:4, dmg:2, kb:1, range:1, heavy:0, score:120 },
  brute:  { name:'Brute',  face:'🦏', color:'#b91c1c', hp:22, move:2, dmg:5, kb:2, range:1, heavy:1, score:250 },
  boss:   { name:'KING GORGO', face:'🦍', color:'#7c2d12', hp:36, move:2, dmg:6, kb:3, range:1, heavy:2, score:1000 },
};

/* ---------- battles: island masks (1=land, R=rock, 0=sky) ---------- */
const BATTLES = [
  { name:'BATTLE 1 · CLOVER SKY-ISLE', sky:['#7dd3fc','#e0f2fe'],
    map:['01111110','11111111','111R1111','11111111','11111111','01111110'],
    heroes:[[5,2],[2,4],[3,3]],
    foes:[['grunt',6,2],['grunt',6,4],['runner',7,1],['grunt',7,3]] },
  { name:'BATTLE 2 · THE BROKEN BRIDGE', sky:['#fda4af','#fef3c7'],
    map:['11100111','11111111','11R11R11','11111111','11100111','01111110'],
    heroes:[[0,2],[0,3],[1,2]],
    foes:[['grunt',6,2],['runner',7,1],['brute',6,3],['runner',5,4],['grunt',7,4]] },
  { name:'FINAL · GORGO\u2019S THRONE ROCK', sky:['#c4b5fd','#fde68a'],
    map:['01111110','11111111','11R11R11','11111111','11111111','01111110'],
    heroes:[[1,1],[1,4],[2,2]],
    foes:[['boss',6,2],['grunt',6,4],['runner',5,1],['brute',7,3]] },
];

/* ---------- state ---------- */
let S = null;
function newGame() {
  S = { battle:0, turn:1, score:0, phase:'player', sel:0, hover:null, log:[], banner:null,
        particles:[], floats:[], shake:0, muted:false, over:false, stars:0, ringouts:0, kills:0,
        units:[], map:[], animT:0 };
  startBattle(0, true);
}
function startBattle(i, fresh) {
  const b = BATTLES[i];
  S.battle = i; S.turn = 1; S.phase = 'player'; S.over = false;
  S.map = b.map.map(r => r.split(''));
  const oldHp = {};
  if (!fresh) for (const u of S.units) if (u.side === 'hero') oldHp[u.key] = u.hp;
  S.units = [];
  HEROES.forEach((t, j) => {
    const max = t.hp;
    const hp = fresh ? max : Math.min(max, (oldHp[t.key] ?? max) + 8);
    S.units.push({ ...t, side:'hero', x:b.heroes[j][0], y:b.heroes[j][1], hp, max,
                   moved:false, acted:false, cd:0, heavy:0, px:0, py:0, flash:0, dead:false });
  });
  for (const [kind, x, y] of b.foes) {
    const t = FOES[kind];
    S.units.push({ ...t, key:kind, side:'foe', x, y, hp:t.hp, max:t.hp,
                   moved:false, acted:false, cd:0, px:0, py:0, flash:0, dead:false, target:null });
  }
  S.sel = 0;
  log(b.name + ' — shove them ALL off!');
  if (!fresh) banner(i === 2 ? '👑 KING GORGO AWAITS!' : '⚔️ ' + b.name, '#f59e0b');
  planFoes();
}
const heroes = () => S.units.filter(u => u.side === 'hero' && !u.dead);
const foes   = () => S.units.filter(u => u.side === 'foe' && !u.dead);
const at = (x, y) => S.units.find(u => !u.dead && u.x === x && u.y === y);
const inB = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const land = (x, y) => inB(x, y) && S.map[y][x] !== '0';
const rock = (x, y) => inB(x, y) && S.map[y][x] === 'R';
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const isEdge = (x, y) => land(x, y) && [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => !land(x+dx, y+dy));

function log(m) { S.log.unshift(m); S.log = S.log.slice(0, 5); }
function banner(text, color) { S.banner = { text, color, t: 0 }; }
function float(x, y, text, color, big) {
  S.floats.push({ x: OX + x * TILE + TILE/2, y: OY + y * TILE + 10, text, color, t: 0, big: !!big });
}
function burst(x, y, color, n) {
  for (let i = 0; i < (n || 16); i++) {
    const a = rng() * Math.PI * 2, v = 1 + rng() * 3.4;
    S.particles.push({ x: OX + x*TILE + TILE/2, y: OY + y*TILE + TILE/2,
      vx: Math.cos(a)*v, vy: Math.sin(a)*v - 1.6, t: 0, life: 34 + rng()*22, color, r: 2.5 + rng()*3.5 });
  }
}

/* ---------- movement (BFS) ---------- */
function moveTiles(u) {
  const seen = new Map([[u.x + ',' + u.y, 0]]), q = [[u.x, u.y, 0]], out = [];
  while (q.length) {
    const [x, y, d] = q.shift();
    if (d > 0) out.push([x, y]);
    if (d === u.move) continue;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = x+dx, ny = y+dy, k = nx + ',' + ny;
      if (!land(nx, ny) || rock(nx, ny) || seen.has(k)) continue;
      const occ = at(nx, ny);
      if (occ && occ.side !== u.side) continue;          // can't pass foes
      seen.set(k, d + 1); q.push([nx, ny, d + 1]);
    }
  }
  return out.filter(([x, y]) => !at(x, y));
}

/* ---------- knockback: the heart of the game ---------- */
function shove(u, dx, dy, power, source) {
  power = Math.max(0, power - (u.heavy || 0));
  let steps = 0;
  for (let i = 0; i < power; i++) {
    const nx = u.x + dx, ny = u.y + dy;
    if (!land(nx, ny)) { ringOut(u, source); return 'ringout'; }
    if (rock(nx, ny)) { hurt(u, 2, '💥 SLAMMED INTO ROCK!'); burst(u.x, u.y, '#a8a29e', 10); return 'rock'; }
    const occ = at(nx, ny);
    if (occ) { hurt(u, 2, '💥 CRASH!'); hurt(occ, 2, '💥 CRASH!'); S.shake = 7; return 'crash'; }
    u.x = nx; u.y = ny; steps++;
    burst(u.x, u.y, '#fde68a', 4);
  }
  if (steps) float(u.x, u.y, '➡️ SHOVED ' + steps + '!', '#f59e0b');
  return 'moved';
}
function ringOut(u, source) {
  u.dead = true; u.fell = true;
  burst(u.x, u.y, u.side === 'foe' ? '#fbbf24' : '#93c5fd', 30);
  S.shake = 10; sfx('ringout');
  if (u.side === 'foe') {
    S.ringouts++; S.score += 300 + (u.score || 0);
    banner('🌀 RING OUT! ' + u.name + ' flies! +300', '#f59e0b');
    log('🌀 ' + u.name + ' ringed out by ' + (source ? source.name : '?') + '! +300');
  } else {
    banner('😱 ' + u.name + ' FELL OFF THE SKY!', '#ef4444');
    log('😱 ' + u.name + ' was shoved off the island!');
  }
}
function hurt(u, dmg, label) {
  if (u.dead) return;
  u.hp -= dmg; u.flash = 8;
  float(u.x, u.y, '-' + dmg + (label ? ' ' + label : ''), u.side === 'foe' ? '#dc2626' : '#2563eb', dmg >= 5);
  burst(u.x, u.y, u.color, 8);
  if (u.hp <= 0 && !u.dead) {
    u.dead = true; burst(u.x, u.y, '#fbbf24', 26); sfx('ko');
    if (u.side === 'foe') { S.kills++; S.score += u.score || 100;
      banner('💥 K.O.! ' + u.name + ' down! +' + (u.score || 100), '#22c55e'); log('💥 ' + u.name + ' K.O.\u2019d!'); }
    else { banner('💀 ' + u.name + ' IS DOWN!', '#ef4444'); log('💀 ' + u.name + ' is down!'); }
  }
}
function attack(att, def, dmgBonus, kbBonus) {
  const dx = Math.sign(def.x - att.x), dy = Math.sign(def.y - att.y);
  const horiz = Math.abs(def.x - att.x) >= Math.abs(def.y - att.y);
  hurt(def, att.dmg + (dmgBonus || 0));
  sfx('hit'); S.shake = Math.max(S.shake, 5);
  if (!def.dead) shove(def, horiz ? dx : 0, horiz ? 0 : dy, att.kb + (kbBonus || 0), att);
  checkEnd();
}
function special(u) {
  if (u.cd > 0 || u.acted) return;
  u.cd = 3; u.acted = true; sfx('special'); S.shake = 9;
  if (u.key === 'bruno') {
    banner('🦁 GROUND SLAM!', '#ff8a1e');
    for (const f of foes().filter(f => dist(u, f) === 1))
      { hurt(f, 3); if (!f.dead) shove(f, Math.sign(f.x-u.x), Math.sign(f.y-u.y), 5, u); }
  } else if (u.key === 'pippa') {
    banner('🦊 TRIPLE SHOVE!', '#22c55e');
    for (const f of foes().filter(f => dist(u, f) <= u.range).slice(0, 3)) attack(u, f, 0, 1);
  } else {
    banner('🦉 NOVA PUSH!', '#a855f7');
    for (const f of foes().filter(f => dist(u, f) <= 2))
      { hurt(f, 3); if (!f.dead) shove(f, Math.sign(f.x-u.x) || 1, Math.sign(f.y-u.y), 4, u); }
  }
  checkEnd(); advanceSel();
}

/* ---------- foe AI: hunts weakest hero, loves edge shoves ---------- */
function planFoes() {
  for (const f of foes()) {
    const hs = heroes();
    f.target = hs.length ? hs.reduce((a, b) => (a.hp <= b.hp ? a : b)) : null;
  }
}
function foeTurn() {
  S.phase = 'foe'; planFoes();
  let delay = 350;
  for (const f of foes()) {
    setTimeout(() => {
      if (S.over || f.dead) return;
      const hs = heroes(); if (!hs.length) return;
      // pick destination: can attack + shove hero toward edge = best
      let best = null, bestScore = -1e9;
      for (const [x, y] of [[f.x, f.y], ...moveTiles(f)]) {
        for (const h of hs) {
          const d = Math.abs(x-h.x) + Math.abs(y-h.y);
          let sc = -d * 4 - h.hp * 0.4 + (isEdge(x, y) ? -6 : 0);
          if (d <= f.range) {
            sc += 60;
            const dx = Math.sign(h.x-x), dy = Math.sign(h.y-y);
            const horiz = Math.abs(h.x-x) >= Math.abs(h.y-y);
            let hx = h.x, hy = h.y, fell = false;
            for (let i = 0; i < Math.max(0, f.kb - (h.heavy||0)); i++) {
              hx += horiz ? dx : 0; hy += horiz ? 0 : dy;
              if (!land(hx, hy)) { fell = true; break; }
            }
            if (fell) sc += 500; else if (isEdge(hx, hy)) sc += 40;
          }
          if (sc > bestScore) { bestScore = sc; best = { x, y, h }; }
        }
      }
      if (best) { f.x = best.x; f.y = best.y;
        if (dist(f, best.h) <= f.range && !best.h.dead) attack(f, best.h); }
      checkEnd();
    }, delay);
    delay += 480;
  }
  setTimeout(() => {
    if (S.over) return;
    S.turn++; S.phase = 'player';
    for (const h of heroes()) { h.moved = false; h.acted = false; h.cd = Math.max(0, h.cd - 1); }
    S.sel = Math.max(0, S.units.findIndex(u => u.side === 'hero' && !u.dead));
    planFoes(); log('— Turn ' + S.turn + ': your move, Kings! —');
  }, delay + 250);
}
function checkEnd() {
  if (S.over) return;
  if (!foes().length) {
    S.over = true;
    const alive = heroes().length;
    const stars = alive === 3 && S.turn <= 6 ? 3 : alive >= 2 ? 2 : 1;
    S.stars += stars; S.score += 200 * stars + Math.max(0, 8 - S.turn) * 50;
    sfx('win');
    if (S.battle === 2) banner('👑 SKY CHAMPIONS! Score ' + S.score, '#f59e0b');
    else banner('🏆 ISLAND CLEARED! ' + '★'.repeat(stars) + ' — click for next battle', '#22c55e');
    log('🏆 Battle won with ' + alive + ' heroes standing!');
  } else if (!heroes().length) {
    S.over = true; sfx('lose');
    banner('💀 THE KINGS HAVE FALLEN — click to retry', '#ef4444');
  }
}
function advanceSel() {
  const next = S.units.findIndex(u => u.side === 'hero' && !u.dead && !(u.moved && u.acted));
  if (next >= 0) S.sel = next;
}

/* ---------- input ---------- */
function tileAt(mx, my) {
  const x = Math.floor((mx - OX) / TILE), y = Math.floor((my - OY) / TILE);
  return inB(x, y) ? { x, y } : null;
}
const PANEL_X = OX + COLS * TILE + 22;
function click(mx, my) {
  initAudio();
  if (S.over) {
    if (!foes().length && S.battle < 2) startBattle(S.battle + 1, false);
    else if (!heroes().length) startBattle(S.battle, true);
    else newGame();
    return;
  }
  if (S.phase !== 'player') return;
  // END TURN button
  if (mx > PANEL_X && mx < W - 18 && my > H - 92 && my < H - 30) { foeTurn(); return; }
  // hero cards
  heroes().forEach((h, i) => {
    const cy = 128 + i * 108;
    if (mx > PANEL_X && mx < W - 18 && my > cy && my < cy + 98) {
      S.sel = S.units.indexOf(h);
      if (mx > W - 128 && my > cy + 58) special(h);
    }
  });
  const t = tileAt(mx, my); if (!t) return;
  const sel = S.units[S.sel];
  const occ = at(t.x, t.y);
  if (occ && occ.side === 'hero') { S.sel = S.units.indexOf(occ); return; }
  if (!sel || sel.dead) return;
  if (occ && occ.side === 'foe' && !sel.acted && dist(sel, occ) <= sel.range) {
    sel.acted = true; attack(sel, occ); advanceSel(); return;
  }
  if (!sel.moved && moveTiles(sel).some(([x, y]) => x === t.x && y === t.y)) {
    sel.x = t.x; sel.y = t.y; sel.moved = true; sfx('move'); burst(t.x, t.y, '#bbf7d0', 6);
    if (sel.acted) advanceSel();
  }
}
cv.addEventListener('click', e => {
  const r = cv.getBoundingClientRect();
  click((e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height);
});
cv.addEventListener('mousemove', e => {
  const r = cv.getBoundingClientRect();
  S.hover = tileAt((e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height);
});
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k >= '1' && k <= '3') { const h = heroes()[+k - 1]; if (h) S.sel = S.units.indexOf(h); }
  else if (k === 'e' || k === ' ') { e.preventDefault(); if (S.phase === 'player' && !S.over) foeTurn(); }
  else if (k === 'q') { const u = S.units[S.sel]; if (u && S.phase === 'player') special(u); }
  else if (k === 'm') S.muted = !S.muted;
  else if (k === 'r') newGame();
});

/* ---------- sound (synthesized) ---------- */
let AC = null;
function initAudio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } }
function tone(f, d, type, vol, slide) {
  if (!AC || S.muted) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'square'; o.frequency.value = f;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), AC.currentTime + d);
  g.gain.setValueAtTime(vol || 0.08, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + d);
  o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + d);
}
function sfx(kind) {
  if (kind === 'hit') tone(180, 0.12, 'square', 0.1, -90);
  else if (kind === 'ringout') { tone(900, 0.5, 'sine', 0.12, -820); setTimeout(() => tone(1320, 0.18, 'triangle', 0.1), 320); }
  else if (kind === 'ko') tone(320, 0.25, 'sawtooth', 0.09, -220);
  else if (kind === 'move') tone(520, 0.07, 'triangle', 0.05, 120);
  else if (kind === 'special') { tone(440, 0.3, 'sawtooth', 0.08, 660); }
  else if (kind === 'win') [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.1), i * 130));
  else if (kind === 'lose') [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.1), i * 180));
}

/* ---------- drawing ---------- */
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(s, x, y, size, color, align, weight) {
  ctx.font = (weight || 800) + ' ' + size + 'px system-ui, sans-serif';
  ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
function draw() {
  S.animT++;
  const b = BATTLES[S.battle];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, b.sky[0]); g.addColorStop(1, b.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 173 + S.animT * (0.25 + i * 0.05)) % (W + 220)) - 110;
    const cy = 40 + (i * 83) % 520;
    ctx.beginPath(); ctx.ellipse(cx, cy, 52, 17, 0, 0, 7); ctx.ellipse(cx + 34, cy + 5, 38, 13, 0, 0, 7); ctx.fill();
  }
  ctx.save();
  if (S.shake > 0) { ctx.translate((rng() - .5) * S.shake, (rng() - .5) * S.shake); S.shake *= 0.82; if (S.shake < 0.4) S.shake = 0; }

  /* HUD */
  rr(14, 10, W - 28, 62, 16); ctx.fillStyle = 'rgba(15,23,42,.88)'; ctx.fill();
  text('👑 KNOCKBACK KINGS!', 30, 32, 30, '#fbbf24', 'left', 900);
  text('SHOVE \u2019EM OFF THE SKY!', 30, 58, 14, '#7dd3fc', 'left', 800);
  text(b.name, W/2 + 60, 30, 17, '#fff');
  text('TURN ' + S.turn + '   ·   ' + (S.phase === 'player' ? '🟢 YOUR MOVE' : '🔴 FOES SHOVE BACK!'), W/2 + 60, 55, 15, '#fde68a');
  text('⭐ ' + S.score, W - 34, 32, 26, '#fbbf24', 'right', 900);
  text('🌀 ring-outs ' + S.ringouts + ' · 💥 KOs ' + S.kills, W - 34, 58, 13, '#e2e8f0', 'right');

  /* island shadow + tiles */
  ctx.fillStyle = 'rgba(30,41,59,.25)';
  rr(OX - 8, OY + ROWS * TILE - 6, COLS * TILE + 16, 34, 18); ctx.fill();
  const sel = S.units[S.sel];
  const moves = (S.phase === 'player' && sel && !sel.dead && !sel.moved) ? moveTiles(sel) : [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (!land(x, y)) continue;
    const px = OX + x * TILE, py = OY + y * TILE;
    ctx.fillStyle = (x + y) % 2 ? '#4ade80' : '#22c55e';
    rr(px + 2, py + 2, TILE - 4, TILE - 4, 12); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.13)'; rr(px + 2, py + TILE - 14, TILE - 4, 12, 6); ctx.fill();
    if (isEdge(x, y)) {  // danger edge: sandy rim + red chevrons
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 4;
      rr(px + 4, py + 4, TILE - 8, TILE - 8, 10); ctx.stroke();
      text('⚠️', px + 15, py + 15, 13, '#fff');
    }
    if (rock(x, y)) { text('🪨', px + TILE/2, py + TILE/2 + 2, 46, '#fff'); }
    if (moves.some(([mx, my]) => mx === x && my === y)) {
      ctx.fillStyle = 'rgba(59,130,246,.55)'; rr(px + 6, py + 6, TILE - 12, TILE - 12, 10); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px + TILE/2, py + TILE/2, 7, 0, 7); ctx.fill();
    }
    if (S.hover && S.hover.x === x && S.hover.y === y) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; rr(px + 3, py + 3, TILE - 6, TILE - 6, 11); ctx.stroke();
    }
  }

  /* foe intent: dashed line + hunt label */
  for (const f of foes()) {
    if (!f.target || f.target.dead) continue;
    ctx.strokeStyle = 'rgba(239,68,68,.65)'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(OX + f.x*TILE + TILE/2, OY + f.y*TILE + TILE/2);
    ctx.lineTo(OX + f.target.x*TILE + TILE/2, OY + f.target.y*TILE + TILE/2);
    ctx.stroke(); ctx.setLineDash([]);
  }

  S._pills = [];
  /* knockback forecast arrows for selected hero */
  if (S.phase === 'player' && sel && !sel.dead && !sel.acted) {
    for (const f of foes()) {
      if (dist(sel, f) > sel.range) continue;
      const dx = Math.sign(f.x - sel.x), dy = Math.sign(f.y - sel.y);
      const horiz = Math.abs(f.x - sel.x) >= Math.abs(f.y - sel.y);
      const sx = horiz ? dx : 0, sy = horiz ? 0 : dy;
      let ex = f.x, ey = f.y, fell = false;
      for (let i = 0; i < Math.max(0, sel.kb - (f.heavy || 0)); i++) {
        ex += sx; ey += sy;
        if (!land(ex, ey)) { fell = true; break; }
        if (rock(ex, ey) || at(ex, ey)) { ex -= sx; ey -= sy; break; }
      }
      const x1 = OX + f.x*TILE + TILE/2, y1 = OY + f.y*TILE + TILE/2;
      const x2 = Math.min(OX + COLS*TILE + 6, OX + ex*TILE + TILE/2 + sx * (fell ? 20 : 0)), y2 = OY + ey*TILE + TILE/2 + sy * (fell ? 20 : 0);
      ctx.strokeStyle = fell ? '#dc2626' : '#f59e0b'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      const ang = Math.atan2(y2 - y1, x2 - x1);
      ctx.fillStyle = fell ? '#dc2626' : '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(x2 + Math.cos(ang) * 16, y2 + Math.sin(ang) * 16);
      ctx.lineTo(x2 + Math.cos(ang + 2.5) * 15, y2 + Math.sin(ang + 2.5) * 15);
      ctx.lineTo(x2 + Math.cos(ang - 2.5) * 15, y2 + Math.sin(ang - 2.5) * 15);
      ctx.fill();
      if (fell) S._pills.push([x1, y1 - 54]);
    }
  }

  /* units: BIG chibi bodies */
  const sorted = [...S.units].filter(u => !u.dead).sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const px = OX + u.x * TILE + TILE/2, py = OY + u.y * TILE + TILE/2;
    const bob = Math.sin(S.animT / 9 + u.x * 1.7 + u.y) * 2.5;
    const isSel = S.units[S.sel] === u && S.phase === 'player';
    const done = u.side === 'hero' && u.moved && u.acted;
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath(); ctx.ellipse(px, py + 30, 26, 8, 0, 0, 7); ctx.fill();
    if (isSel) {
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(px, py + 30, 32 + Math.sin(S.animT/5)*3, 11, 0, 0, 7); ctx.stroke();
    }
    if (u.side === 'foe' && sel && !sel.acted && dist(sel, u) <= sel.range && S.phase === 'player') {
      ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 4; ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.arc(px, py + bob, 36, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    }
    // body
    ctx.fillStyle = u.flash > 0 ? '#fff' : u.color;
    if (u.flash > 0) u.flash--;
    rr(px - 27, py - 16 + bob, 54, 46, 20); ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,.55)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    rr(px - 16, py + 4 + bob, 32, 22, 10); ctx.fill();
    text(u.face, px, py - 26 + bob, 44, '#fff');
    if (done) text('✔️', px + 26, py - 34 + bob, 18, '#fff');
    if (u.heavy) text('⚓×' + u.heavy, px - 27, py - 36 + bob, 13, '#1e293b');
    // name + hp bar
    rr(px - 34, py + 34, 68, 15, 7); ctx.fillStyle = 'rgba(15,23,42,.85)'; ctx.fill();
    text(u.name, px, py + 42, 11, '#fff', 'center', 900);
    rr(px - 30, py - 56 + bob, 60, 9, 4); ctx.fillStyle = 'rgba(15,23,42,.7)'; ctx.fill();
    const frac = Math.max(0, u.hp / u.max);
    rr(px - 29, py - 55 + bob, 58 * frac, 7, 3);
    ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#fbbf24' : '#ef4444'; ctx.fill();
    text(u.hp + '', px, py - 51 + bob, 10, '#fff', 'center', 900);
    if (u.side === 'foe' && u.target && !u.target.dead)
      text('🎯' + u.target.name, px, py - 68 + bob, 12, '#b91c1c', 'center', 900);
  }

  for (const [px2, py2] of S._pills) {
    const pulse = 1 + Math.sin(S.animT / 6) * 0.08;
    ctx.save(); ctx.translate(px2, py2); ctx.scale(pulse, pulse);
    rr(-62, -17, 124, 34, 17); ctx.fillStyle = '#dc2626'; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    text('🌀 RING OUT!', 0, 1, 17, '#fff', 'center', 900); ctx.restore();
  }

  /* particles + floats */
  for (const p of S.particles) {
    p.t++; p.x += p.vx; p.y += p.vy; p.vy += 0.12;
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  S.particles = S.particles.filter(p => p.t < p.life);
  for (const f of S.floats) {
    f.t++; f.y -= 0.9;
    ctx.globalAlpha = Math.max(0, 1 - f.t / 70);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(15,23,42,.8)';
    ctx.font = '900 ' + (f.big ? 24 : 17) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  S.floats = S.floats.filter(f => f.t < 70);
  ctx.restore();

  /* side panel: hero cards */
  heroes().forEach((h, i) => {
    const cy = 118 + i * 108, isSel = S.units[S.sel] === h;
    rr(PANEL_X, cy, W - PANEL_X - 18, 98, 14);
    ctx.fillStyle = isSel ? '#fff7ed' : 'rgba(255,255,255,.88)'; ctx.fill();
    ctx.strokeStyle = isSel ? '#f59e0b' : 'rgba(15,23,42,.25)'; ctx.lineWidth = isSel ? 4 : 2; ctx.stroke();
    text(h.face, PANEL_X + 30, cy + 34, 40, '#fff');
    text((i + 1) + ' ' + h.name, PANEL_X + 58, cy + 22, 19, '#0f172a', 'left', 900);
    text(h.title + ' · ❤️' + h.hp + '/' + h.max, PANEL_X + 58, cy + 44, 13, '#475569', 'left');
    text('👟' + h.move + ' ⚔️' + h.dmg + ' 🌀shove' + h.kb + ' 🎯' + h.range, PANEL_X + 14, cy + 68, 14, '#0f172a', 'left');
    text(h.moved ? 'moved ✔' : 'move ○', PANEL_X + 14, cy + 87, 12, h.moved ? '#16a34a' : '#64748b', 'left');
    text(h.acted ? 'acted ✔' : 'act ○', PANEL_X + 84, cy + 87, 12, h.acted ? '#16a34a' : '#64748b', 'left');
    // special button
    const ready = h.cd === 0 && !h.acted;
    rr(W - 140, cy + 58, 112, 32, 10);
    ctx.fillStyle = ready ? h.color : '#cbd5e1'; ctx.fill();
    text(ready ? '⭐ ' + h.special : h.special + ' (' + h.cd + ')', W - 84, cy + 74, 12, '#fff', 'center', 900);
  });
  // log
  rr(PANEL_X, 448, W - PANEL_X - 18, 92, 14); ctx.fillStyle = 'rgba(15,23,42,.82)'; ctx.fill();
  S.log.slice(0, 4).forEach((m, i) =>
    text(m.length > 38 ? m.slice(0, 37) + '…' : m, PANEL_X + 12, 468 + i * 19, 12.5, i ? '#cbd5e1' : '#fde68a', 'left', 700));
  // END TURN
  const pulse = S.phase === 'player' && heroes().every(h => h.moved && h.acted) ? Math.sin(S.animT / 5) * 3 : 0;
  rr(PANEL_X - pulse, H - 92 - pulse, W - PANEL_X - 18 + pulse * 2, 62 + pulse * 2, 16);
  ctx.fillStyle = S.phase === 'player' ? '#dc2626' : '#94a3b8'; ctx.fill();
  text(S.phase === 'player' ? '▶ END TURN (E)' : '⏳ FOES MOVING…', (PANEL_X + W - 18) / 2, H - 61, 24, '#fff', 'center', 900);

  /* bottom hint */
  rr(14, H - 44, COLS * TILE + 44, 34, 17); ctx.fillStyle = 'rgba(15,23,42,.88)'; ctx.fill();
  const hint = S.over ? 'Click to continue · R = new game'
    : sel && S.phase === 'player'
      ? '👉 ' + sel.name + ': BLUE tile = move · RED foe = SHOVE it! Arrow = flight path · ⚠️ = ring-out edge!'
      : 'Watch out — foes shove back! Keep heroes off the ⚠️ edges.';
  text(hint, 28, H - 27, 13.5, '#fde68a', 'left', 800);

  /* banner */
  if (S.banner) {
    S.banner.t++;
    const t = S.banner.t;
    if (t > 105 && !S.over) S.banner = null;
    else {
      const scale = t < 12 ? 0.6 + t / 12 * 0.4 : 1;
      ctx.save(); ctx.translate(W / 2, 262); ctx.scale(scale, scale);
      ctx.globalAlpha = t > 80 && !S.over ? Math.max(0, 1 - (t - 80) / 25) : 1;
      ctx.font = '900 32px system-ui, sans-serif';
      const tw = ctx.measureText(S.banner.text).width + 56;
      rr(-tw/2, -30, tw, 60, 18); ctx.fillStyle = 'rgba(15,23,42,.92)'; ctx.fill();
      ctx.strokeStyle = S.banner.color; ctx.lineWidth = 4; ctx.stroke();
      text(S.banner.text, 0, 2, 32, S.banner.color, 'center', 900);
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
  requestAnimationFrame(draw);
}

newGame();
draw();

/* ---------- autotest (?autotest=1): headless logic checks ---------- */
if (params.get('autotest')) {
  const results = [];
  const ok = (name, cond) => results.push((cond ? 'PASS' : 'FAIL') + ' ' + name);
  try {
    ok('battle1 has 3 heroes + 4 foes', heroes().length === 3 && foes().length === 4);
    ok('bruno preselected with move tiles', S.units[S.sel].key === 'bruno' && moveTiles(S.units[S.sel]).length > 0);
    const bruno = heroes()[0];
    const tiles = moveTiles(bruno);
    bruno.x = tiles[0][0]; bruno.y = tiles[0][1]; bruno.moved = true;
    ok('hero moves to a legal tile', land(bruno.x, bruno.y) && !rock(bruno.x, bruno.y));
    // ring-out: put a foe on the east edge, shove east
    const f0 = foes()[0]; f0.x = 7; f0.y = 3; const before = S.ringouts;
    shove(f0, 1, 0, 3, bruno);
    ok('shove off edge = ring out + score', f0.dead && S.ringouts === before + 1 && S.score >= 300);
    // crash: two foes in a line
    const f1 = foes()[0], f2 = foes()[1];
    f1.x = 4; f1.y = 2; f2.x = 6; f2.y = 2; f1.hp = f2.hp = 20;
    shove(f1, 1, 0, 3, bruno);
    ok('crash stops shove, both hurt', f1.x === 5 && f1.hp === 18 && f2.hp === 18);
    // heavy resists knockback
    const brute = { ...FOES.brute, side:'foe', x:3, y:4, hp:22, max:22, dead:false, flash:0 };
    S.units.push(brute); shove(brute, 1, 0, 3, bruno);
    ok('heavy brute shoved less (3-1=2)', brute.x === 5);
    brute.dead = true;
    // attack damages + shoves
    const pippa = heroes()[1], f3 = foes()[0];
    pippa.x = 2; pippa.y = 0; f3.x = 4; f3.y = 0; f3.hp = 20;
    attack(pippa, f3);
    ok('archer attack dmg+shove', f3.hp === 17 && f3.x > 4);
    // special does not throw
    heroes()[2].cd = 0; heroes()[2].acted = false; special(heroes()[2]);
    ok('mage special fires + cooldown', heroes()[2].cd === 3);
    // foe planning targets weakest hero
    heroes()[0].hp = 3; planFoes();
    ok('foes hunt weakest hero', foes().every(f => !f.target || f.target.hp === 3));
    // win detection
    for (const f of foes()) f.dead = true;
    checkEnd();
    ok('clearing foes wins battle', S.over === true);
    startBattle(1, false);
    ok('battle2 loads with brute', foes().some(f => f.key === 'brute') && heroes().length === 3);
    startBattle(2, false);
    ok('boss battle loads', foes().some(f => f.key === 'boss' && f.max === 36));
    newGame();
    ok('new game resets', S.battle === 0 && S.score === 0 && heroes().length === 3);
  } catch (err) { results.push('FAIL exception: ' + err.message); }
  const passed = results.filter(r => r.startsWith('PASS')).length;
  const div = document.createElement('div');
  div.id = 'autotest-result';
  div.textContent = 'AUTOTEST ' + passed + '/' + results.length + '\n' + results.join('\n');
  document.body.appendChild(div);
  document.title = 'AUTOTEST ' + passed + '/' + results.length;
}
