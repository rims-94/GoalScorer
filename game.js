'use strict';

const $ = id => document.getElementById(id);
const canvas = $('game');
let ctx = canvas.getContext('2d'); // "let" : l'aperçu réutilise les fonctions de dessin
const bg = document.createElement('canvas');
bg.width = 800; bg.height = 500;

const SPOT = { x: 400, y: 440 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);

let mode = 'menu', div, G, clock = 0, last = performance.now();

function resetRound() {
  Run.buffs = {};
  div = getDivision(Run.round);
  G = {
    time: getStats().duration, goals: 0, cooldown: 0, shots: [], texts: [], flames: [],
    fire: { left: 0, cd: 0 }, stun: { left: 0, cd: 0 }, panenka: { left: 0, cd: 0 }, streak: 0, momentum: 0, hot: 0, idle: 0,
    event: null, eventBall: null, eventTimer: rand(3, 6), bits: [],
    kick: 9, keeperX: 400, phase: 0, dive: null
  };
  document.documentElement.style.setProperty('--accent', div.accent);
  paintStadium();
}

/* ---------- Actions ---------- */
function shoot(zone) {
  if (mode !== 'play' || G.time <= 0 || G.cooldown > 0) return;
  const s = getStats(), fire = G.fire.left > 0;
  const panenka = zone === 'middle' && G.panenka.left > 0;
  const crit = zone !== 'middle' && Math.random() < s.crit;
  const keeperZone = zoneOf(G.keeperX);
  const randomSide = () => Math.random() < .5 ? 'left' : 'right';
  let decoy = null, goal;

  if (panenka) {
    G.panenka.left = 0;
    // Sur un côté, il plonge. Au centre, il hésite (une chance sur deux).
    const dir = keeperZone !== 'middle' ? keeperZone : Math.random() < .5 ? randomSide() : null;
    goal = dir !== null;
    if (dir) decoy = ZONES[dir];
  } else if (Math.random() < s.bluff) {
    goal = true;
    decoy = ZONES[zone === 'left' ? 'right' : zone === 'right' ? 'left' : randomSide()];
  } else {
    let factor = 2.5;
    if (keeperZone !== zone) {
      const far = clamp((Math.abs(G.keeperX - ZONES[zone]) - 57) / 193, 0, 1);
      factor = lerp(1.4, .35, far);
    }
    const keeper = keeperStrength(Run.round) * factor * (1 - s.heavy) * (G.stun.left > 0 ? .5 : 1);
    const attack = s.attack * (fire ? s.fireMult : 1);
    goal = crit || Math.random() < clamp(attack / (attack + keeper), .05, .93);
  }

  G.cooldown = s.cooldown * (G.hot > 0 ? s.hotRate : 1);
  G.idle = 0;
  G.kick = 0;
  G.shots.push({
    t: -.14, crit, fire, goal, decoy, panenka,
    hot: G.hot > 0,
    tx: crit ? (zone === 'left' ? 246 : 554) : panenka ? 400 : ZONES[zone] + rand(-30, 30),
    ty: crit ? 165 : panenka ? 200 : rand(168, 272)
  });
}

function launch(shot) {
  shot.launched = true;
  const wrong = shot.decoy !== null;
  const reach = wrong || !shot.goal ? 1 : .6;
  const aim = wrong ? shot.decoy : shot.tx;
  const tx = lerp(G.keeperX, aim, reach), ty = lerp(215, shot.ty, reach);
  const side = wrong ? Math.sign(aim - 400) : Math.abs(aim - G.keeperX) < 30 ? 0 : Math.sign(aim - G.keeperX);
  const rot = side * (shot.ty > 225 ? 1.45 : .9);
  G.dive = { t: 0, rot, x: tx - Math.sin(rot) * 78, y: Math.min(268, ty + Math.cos(rot) * 78) };
  AudioFX.shoot();
}

function gainMomentum(value) {
  if (G.hot > 0 || value <= 0) return;
  G.momentum = Math.min(100, G.momentum + value);
  if (G.momentum === 100 && G.time > 0) {
    G.hot = getStats().hotTime;
    G.cooldown = Math.min(G.cooldown, .15);
    AudioFX.powerup();
    floatText('TEMPS FORT !', 400, 330, '#ff9d2e');
  }
}

function updateMomentum(shot) {
  if (G.hot > 0 || shot.hot) return;
  const s = getStats();
  G.idle = 0;
  if (!shot.goal) G.momentum = Math.max(0, G.momentum - s.momentumLoss);
  else gainMomentum(s.momentumGain + (shot.crit || shot.panenka ? 10 : 0));
}

function resolve(shot) {
  updateMomentum(shot);
  if (!shot.goal) {
    G.streak = 0;
    AudioFX.save();
    floatText('Arrêt !', shot.tx, shot.ty, '#ffffff');
    return;
  }
  const s = getStats();
  const objective = G.goals >= roundTarget(Run.round) ? 1.5 : 1;
  const combo = 1 + s.combo * Math.min(G.streak, 10);
  const lucarne = shot.crit ? s.critMult * (1 + s.critBonus) : 1;
  const pts = Math.round(goalBonus(Run.round) * lucarne * combo * s.multiplier * objective * (shot.hot ? 1 + s.fervor : 1));
  G.goals++;
  G.streak++;
  Run.points += pts;
  AudioFX.goal(shot.crit);
  const label = shot.crit ? 'LUCARNE' : shot.panenka ? 'PANENKA' : shot.decoy !== null ? 'BLUFF' : 'BUT';
  floatText(`${label} ! +${money(pts)}`, clamp(shot.tx, 130, 670), shot.ty, shot.crit ? '#ffd23f' : '#ffffff');
}

const floatText = (text, x, y, color) => G.texts.push({ text, x, y, color, life: 1 });

function useSkill(name) {
  if (mode !== 'play' || G.time <= 0 || !Run.levels[name] || G[name].cd > 0) return;
  const s = getStats();
  [G[name].left, G[name].cd] = { fire: [s.fireTime, 15], stun: [s.stunTime, 18], panenka: [6, 20] }[name];
  G[name].cd *= s.recharge;
  AudioFX.powerup();
}

/* ---------- Événements de stade ---------- */
function eventPos(e) {
  const t = e.age;
  return {
    paper: { x: 525, y: 390 - Math.abs(Math.sin(t * 4)) * 14 },
    scarf: { x: 248 + Math.sin(t * 2.5) * 12, y: Math.min(172, 40 + t * t * 90) },
    streaker: { x: 400 + Math.sin(t * .9) * 320, y: 345 },
    drone: { x: 400 + Math.sin(t * 1.3) * 60, y: 105 + Math.sin(t * 3) * 6 },
    hat: { x: 105, y: 208 - Math.abs(Math.sin(t * 5)) * 10 },
    beer: { x: 598 + Math.sin(t * 2) * 6, y: 150 + Math.cos(t * 3) * 8 },
    pigeon: { x: 320, y: 136 }
  }[e.id];
}

function shootEvent() {
  if (mode !== 'play' || G.time <= 0 || G.cooldown > 0 || !G.event || G.eventBall && !G.eventBall.hit) return;
  const s = getStats();
  G.cooldown = s.cooldown * (G.hot > 0 ? s.hotRate : 1);
  G.kick = 0;
  G.idle = 0;
  G.eventBall = { t: -.14, hit: false };
}

function hitEvent(ball) {
  const id = G.event.id, info = EVENTS[id], s = getStats(), power = 1 + .1 * s.eventBoost;
  const { x, y } = eventPos(G.event);
  Object.assign(ball, { hit: true, x, y, dir: x < 400 ? -1 : 1 });
  G.event = null;
  G.eventTimer = rand(5, 9) * s.eventDelay;

  if (info.time) Run.buffs[id] = info.time * (1 + .2 * s.eventBoost);
  if (id === 'pigeon') G.time += 3 * power;
  if (id === 'beer') {
    if (G.hot > 0) G.hot += 1.5 * power;
    else gainMomentum(Math.round(30 * power));
  }
  gainMomentum(s.eventMomentum);
  const coins = Math.round(goalBonus(Run.round) * s.eventCoins * s.multiplier);
  Run.points += coins;

  const color = id === 'beer' ? '#fff6d5' : '#d9c9a3';
  for (let i = 0; i < 16; i++) G.bits.push({ x, y, vx: rand(-90, 90), vy: rand(-140, 20), life: 1, color });
  floatText(`${info.icon} ${info.bonus}${coins ? ' +' + money(coins) : ''}`, clamp(x, 140, 660), y, '#9dffb0');
  AudioFX.powerup();
}

function updateEvents(dt) {
  for (const id in Run.buffs) Run.buffs[id] = Math.max(0, Run.buffs[id] - dt);

  if (G.event) G.event.age += dt;
  else if ((G.eventTimer -= dt) <= 0 && G.time > 0) {
    const ids = Object.keys(EVENTS);
    G.event = { id: ids[Math.floor(Math.random() * ids.length)], age: 0 };
  }

  const ball = G.eventBall;
  if (ball) {
    const before = ball.t;
    ball.t += dt;
    if (before < 0 && ball.t >= 0) AudioFX.shoot();
    if (!ball.hit && ball.t >= .4) hitEvent(ball);
    if (ball.t > 1) G.eventBall = null;
  }

  for (const b of G.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 300 * dt; b.life -= dt * 1.6; }
  G.bits = G.bits.filter(b => b.life > 0);
}

function eventBallPos(b) {
  if (!b.hit) {
    const p = clamp(b.t / .4, 0, 1), to = eventPos(G.event);
    return { x: lerp(SPOT.x, to.x, p), y: lerp(SPOT.y, to.y, p) - Math.sin(p * Math.PI) * 30, r: lerp(12, 7, p) };
  }
  const q = b.t - .4;
  return { x: b.x + b.dir * 200 * q, y: b.y - 220 * q + 700 * q * q, r: 7 + q * 6 };
}

function drawEvent() {
  const e = G.event;
  if (!e) return;
  const { x, y } = eventPos(e), swing = Math.sin(clock * 12);
  ctx.strokeStyle = `rgba(157,255,176,${.6 + .4 * Math.sin(clock * 6)})`;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, 28, 0, 7); ctx.stroke();
  ctx.save(); ctx.translate(x, y);
  ({
    paper() {
      shape([[-11, -4], [-4, -11], [6, -9], [11, 0], [5, 10], [-7, 9]], '#eee');
      line([[-7, -2], [1, 1], [6, -5]], 1, '#999'); line([[-2, 8], [1, 1]], 1, '#999');
    },
    scarf() {
      for (let i = 0; i < 7; i++) {
        const dy = Math.sin(clock * 6 + i) * 4;
        line([[-24 + i * 7, dy], [-17 + i * 7, Math.sin(clock * 6 + i + 1) * 4]], 11, i % 2 ? '#fff' : div.accent);
      }
      for (const i of [-3, 0, 3]) line([[25, i], [31, i + 4]], 1.5, '#fff');
    },
    streaker() {
      oval(0, 30, 16, 4, 'rgba(0,0,0,.3)');
      line([[0, 6], [swing * 12, 28]], 6, '#c98d66'); line([[0, 6], [-swing * 12, 28]], 6, '#c98d66');
      line([[0, -10], [0, 5]], 13, '#ff7a1a'); line([[-7, 6], [7, 6]], 9, '#7b2ff7');
      line([[-14, -14 - swing * 6], [0, -6], [14, -14 + swing * 6]], 4, '#c98d66');
      oval(0, -20, 7, 8, '#c98d66'); oval(0, -25, 7, 4, '#5a3217');
    },
    drone() {
      line([[-22, -6], [22, -6]], 3, '#999');
      for (const s of [-22, 22]) oval(s, -10, 13 * Math.abs(Math.sin(clock * 40)) + 3, 2, '#ddd');
      oval(0, 0, 13, 8, '#222'); oval(0, 7, 5, 5, '#555'); oval(6, -2, 2, 2, '#ff3030');
    },
    hat() {
      oval(0, 8, 20, 6, '#c8202b');
      shape([[-11, 8], [-7, -11], [7, -11], [11, 8]], '#ffd23f');
      line([[-9, 2], [9, 2]], 4, '#14206b'); oval(0, -14, 5, 5, '#fff');
    },
    beer() {
      ctx.rotate(swing * .15);
      shape([[-10, -9], [10, -9], [7, 14], [-7, 14]], '#e79b18');
      for (const [a, b] of [[-7, -10], [0, -14], [7, -10]]) oval(a, b, 6, 5, '#fff8e6');
    },
    pigeon() {
      line([[-3, 5], [-3, 13]], 2, '#e0605a'); line([[4, 5], [4, 13]], 2, '#e0605a');
      shape([[-8, -2], [-22, 1], [-8, 6]], '#596270');
      oval(0, 1, 12, 8, '#8d98a8'); oval(-1, 0, 8, 4, '#6b7686');
      oval(10, -8, 6, 6, '#7f8ba0'); oval(12, -9, 1.5, 1.5, '#111');
      shape([[15, -9], [22, -7], [15, -5]], '#f0a030');
    }
  })[e.id]();
  ctx.restore();
}

/* ---------- Boucle ---------- */
function update(dt) {
  clock += dt;
  if (mode !== 'play') return;
  G.time = Math.max(0, G.time - dt);
  G.cooldown = Math.max(0, G.cooldown - dt);
  for (const s of [G.fire, G.stun, G.panenka]) { s.left = Math.max(0, s.left - dt); s.cd = Math.max(0, s.cd - dt); }
  G.kick += dt;
  updateEvents(dt);
  G.idle += dt;
  if (G.hot > 0) {
    G.hot = Math.max(0, G.hot - dt);
    if (G.hot === 0) G.momentum = 0;
  } else {
    const s = getStats();
    if (G.idle > s.idleDelay) G.momentum = Math.max(0, G.momentum - s.momentumDecay * dt);
  }
  // Patrouille continue, même pendant l'animation de plongeon
  const speed = 1.15 + Math.min(Run.round - 1, 24) * .06;
  G.phase += dt * speed * getStats().speed * (G.stun.left > 0 ? .35 : 1);
  G.keeperX = 400 + Math.sin(G.phase) * 135;

  if (G.dive) {
    G.dive.t += dt;
    if (G.dive.t > .6) G.dive = null;
  }

  for (const s of G.shots) {
    s.t += dt;
    if (!s.launched && s.t >= 0) launch(s);
    if (!s.done && s.t >= .4) { s.done = true; resolve(s); }
    if (s.fire && s.launched && !s.done) addFlame(ballPos(s));
  }
  G.shots = G.shots.filter(s => s.t < .7);
  if (G.fire.left > 0) addFlame(SPOT);
  for (const f of G.flames) { f.life -= dt * 3; f.y -= 50 * dt; }
  G.flames = G.flames.filter(f => f.life > 0);
  for (const t of G.texts) { t.life -= dt; t.y -= 35 * dt; }
  G.texts = G.texts.filter(t => t.life > 0);

  // Les tirs déjà partis au buzzer sont comptés.
  if (G.time === 0 && G.shots.every(s => s.done) && !(G.eventBall && !G.eventBall.hit)) endRound();
}

const addFlame = p => G.flames.push({ x: p.x + rand(-6, 6), y: p.y + rand(-4, 6), life: 1 });

function ballPos(s) {
  const p = clamp(s.t / .4, 0, 1);
  let x = lerp(SPOT.x, s.tx, p), y = lerp(SPOT.y, s.ty, p) - Math.sin(p * Math.PI) * 35, r = lerp(12, 7, p);
  if (s.done && !s.goal) { const q = s.t - .4; x += (s.tx < 400 ? -260 : 260) * q; y += 320 * q; }
  return { x, y, r };
}

/* ---------- Décor ---------- */
function paintStadium() {
  const c = bg.getContext('2d');
  const rect = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  const sky = c.createLinearGradient(0, 0, 0, 230);
  sky.addColorStop(0, div.sky[0]); sky.addColorStop(1, div.sky[1]);
  rect(0, 0, 800, 500, sky);
  if (div.stars) for (let i = 0; i < 90; i++) rect(rand(0, 800), rand(0, 90), 2, 2, '#fff');

  const top = 215 - div.rows * 18;
  rect(0, top, 800, 225 - top, div.rows < 3 ? '#8a7355' : '#343a46');
  const colors = [div.kit, div.shorts, '#d8d8d8', '#39404d', div.accent];
  for (let r = 0; r < div.rows; r++) {
    for (let x = 6; x < 800; x += 13) {
      if (Math.random() > div.density) continue;
      const y = top + 8 + r * 18 + rand(-2, 2);
      rect(x - 4, y, 9, 10, colors[Math.floor(rand(0, colors.length))]);
      c.fillStyle = '#d9a178'; c.beginPath(); c.arc(x, y - 3, 4, 0, 7); c.fill();
    }
  }
  if (div.tifo) for (const x of [70, 320, 570]) {
    rect(x, top + 20, 160, 60, '#14206b');
    for (let i = 0; i < 5; i++) {
      const sx = x + 20 + i * 30;
      c.fillStyle = '#fff'; c.font = '26px sans-serif'; c.textAlign = 'center'; c.fillText('★', sx, top + 60);
    }
  }
  if (div.lights) for (const x of [40, 760]) {
    const beam = c.createLinearGradient(x, 20, 400, 420);
    beam.addColorStop(0, 'rgba(255,255,220,.35)'); beam.addColorStop(1, 'rgba(255,255,220,0)');
    c.fillStyle = beam; c.beginPath(); c.moveTo(x, 20); c.lineTo(400 - (400 - x) * .4, 450); c.lineTo(400, 300); c.fill();
    rect(x - 3, 25, 6, 200, '#777');
    for (let i = 0; i < 12; i++) rect(x - 22 + (i % 4) * 12, 8 + Math.floor(i / 4) * 9, 9, 6, '#fffbe0');
  }
  // Main courante ou panneaux
  rect(0, 215, 800, 18, div.rows < 3 ? '#6d4c2f' : div.accent);
  for (let x = 0; x < 800; x += 40) rect(x, 215, 4, 18, 'rgba(0,0,0,.3)');

  for (let i = 0, y = 233; y < 500; i++) { const h = 16 + i * 5; rect(0, y, 800, h, div.grass[i % 2]); y += h; }
  if (div.rows < 3) for (let i = 0; i < 350; i++) rect(rand(0, 800), rand(240, 500), rand(3, 9), 2, i % 3 ? '#7c9440' : '#8b6b3d');

  c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(0, 285); c.lineTo(800, 285);
  c.moveTo(170, 285); c.lineTo(80, 480); c.lineTo(720, 480); c.lineTo(630, 285); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(SPOT.x, SPOT.y + 11, 9, 4, 0, 0, 7); c.fill();

  // Filet et cadre
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.beginPath();
  for (let x = 230; x <= 570; x += 17) { c.moveTo(x, 150); c.lineTo(x, 275); }
  for (let y = 150; y <= 275; y += 14) { c.moveTo(230, y); c.lineTo(570, y); }
  c.stroke();
  c.strokeStyle = '#fff'; c.lineWidth = 7; c.lineCap = 'round';
  c.beginPath(); c.moveTo(230, 285); c.lineTo(230, 150); c.lineTo(570, 150); c.lineTo(570, 285); c.stroke();
}

/* ---------- Personnages ---------- */
function line(points, width, color) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
}
function oval(x, y, rx, ry, color, rot = 0) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, 7); ctx.fill();
}
function shape(points, color) {
  ctx.fillStyle = color; ctx.beginPath(); points.forEach(p => ctx.lineTo(p[0], p[1])); ctx.fill();
}
// Cinématique inverse : position du genou ou du coude.
function joint(a, b, len, bend) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
  const h = Math.sqrt(Math.max(0, len * len - d * d / 4));
  return [(a[0] + b[0]) / 2 - dy / d * h * bend, (a[1] + b[1]) / 2 + dx / d * h * bend];
}
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

function leg(hip, foot, bend, shorts, sock, boot = '#151515', guard = null) {
  const knee = joint(hip, foot, 29, bend);
  line([hip, knee, foot], 9, '#c98d66');
  line([hip, mix(hip, knee, .75)], 15, shorts);
  line([mix(knee, foot, .12), foot], 11, sock);
  if (guard) line([mix(knee, foot, .35), mix(knee, foot, .65)], 7, guard);
  line([mix(knee, foot, .2), mix(knee, foot, .28)], 11, '#fff');
  oval(foot[0] + bend * -3, foot[1] + 3, 11, 6, boot);
  for (const i of [-6, 0, 6]) oval(foot[0] + i, foot[1] + 9, 1.6, 2, '#ddd');
}

const shooterLook = () => ({
  kit: equipped('jersey').color || div.kit,
  shorts: equipped('shorts').color || div.shorts,
  sock: equipped('socks').color || div.kit,
  boot: equipped('boots').color || '#151515',
  guard: equipped('shinguards').color
});
const ink = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return r * .3 + g * .6 + b * .1 > 150 ? '#111' : '#fff';
};

function arm(shoulder, hand, bend, sleeve, gloves) {
  const elbow = joint(shoulder, hand, 23, bend);
  line([shoulder, elbow, hand], 7, '#c98d66');
  line([shoulder, elbow], 10, sleeve);
  if (!gloves) return oval(hand[0], hand[1], 4, 5, '#c98d66');
  oval(hand[0], hand[1], 10, 12, '#f4f4f4');
  oval(hand[0], hand[1] + 3, 7, 6, '#ff7a1a');
  for (const i of [-6, -2, 2, 6]) line([[hand[0] + i, hand[1] - 6], [hand[0] + i, hand[1] - 13]], 3.5, '#f4f4f4');
}

function torso(kit, shorts) {
  shape([[-21, -40], [21, -40], [14, 0], [-14, 0]], kit);
  line([[-19, -38], [19, -38]], 7, kit);
  shape([[-15, -2], [15, -2], [17, 13], [2, 13], [0, 7], [-2, 13], [-17, 13]], shorts);
  line([[0, -42], [0, -47]], 9, '#c98d66');
}

function drawShooter() {
  const look = shooterLook();
  const k = G.kick, idle = k > .5;
  const bob = idle ? Math.abs(Math.sin(clock * 5)) * 4 : 0;
  // Trajectoire du pied droit : repos, armé, frappe, retour
  const keys = [[0, 15, 0], [.09, 36, -26], [.16, 36, -24], [.26, 26, -48], [.5, 15, 0]];
  let foot = [15, 0];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (k >= a[0] && k < b[0]) foot = mix([a[1], a[2]], [b[1], b[2]], (k - a[0]) / (b[0] - a[0]));
  }
  if (k >= .06 && k < .14) foot = mix([36, -26], [33, -18], (k - .06) / .08);
  const run = k < .14 ? 1 - k / .14 : 0;
  const x = 362 - run * 22, y = 472 + run * 8;
  const lean = idle ? 0 : -Math.sin(k / .5 * Math.PI) * .2;
  const hipY = -52 + bob;

  oval(x + 4, y + 9, 40, 9, 'rgba(0,0,0,.3)');
  ctx.save(); ctx.translate(x, y);
  leg([-9, hipY], [-15, 0], 1, look.shorts, look.sock, look.boot, look.guard);
  leg([9, hipY], foot, -1, look.shorts, look.sock, look.boot, look.guard);
  ctx.translate(0, hipY); ctx.rotate(lean);
  const swing = idle ? 0 : Math.sin(k / .5 * Math.PI) * 18;
  arm([-19, -36], [-31 - swing, 2 - swing], 1, look.kit);
  arm([19, -36], [31, 2 + swing / 2], -1, look.kit);
  torso(look.kit, look.shorts);
  ctx.fillStyle = ink(look.kit);
  ctx.font = "800 22px 'Barlow Condensed', sans-serif"; ctx.textAlign = 'center';
  ctx.fillText('10', 0, -14);
  oval(-11, -55, 3, 4, '#c98d66'); oval(11, -55, 3, 4, '#c98d66');
  oval(0, -56, 11, 13, '#c98d66');
  oval(0, -59, 11.5, 11, '#38241a');
  ctx.restore();
}

function drawKeeper() {
  const dive = G.dive;
  let d = 0, x = G.keeperX, y = 236, rot = 0;
  if (dive) {
    d = dive.t < .4 ? Math.min(1, dive.t / .3) : Math.max(0, 1 - (dive.t - .4) / .2);
    d = 1 - (1 - d) * (1 - d);
    x = lerp(G.keeperX, dive.x, d); y = lerp(236, dive.y, d); rot = dive.rot * d;
  }
  const sway = dive ? 0 : Math.sin(clock * 6) * 2;
  oval(x + Math.sin(rot) * 15, 285, 30 + 28 * Math.abs(Math.sin(rot)), 6, 'rgba(0,0,0,.3)');
  const kit = '#20c997', dark = '#10231c';
  ctx.save(); ctx.translate(x, y + sway); ctx.rotate(rot);
  const feet = mix([19, 46], [7, 55], d);
  leg([-8, 0], [-feet[0], feet[1] - sway], lerp(1, .15, d), dark, kit);
  leg([8, 0], [feet[0], feet[1] - sway], lerp(-1, -.15, d), dark, kit);
  torso(kit, dark);
  for (const s of [-1, 1]) arm([s * 18, -36], mix([s * 36, -10], [s * 9, -78], d), -s * lerp(1, .15, d), kit, true);
  oval(0, -55, 11, 13, '#c98d66');
  oval(0, -63, 12, 7, '#20140e');
  oval(-4, -55, 1.6, 2, '#111'); oval(4, -55, 1.6, 2, '#111');
  line([[-4, -48], [4, -48]], 2, '#6b3a2a');
  ctx.restore();

  if (G.stun.left > 0) {
    const hx = x + Math.sin(rot) * 58, hy = y - Math.cos(rot) * 58 - 18;
    ctx.fillStyle = '#ffd23f'; ctx.font = '18px sans-serif'; ctx.textAlign = 'center';
    for (let i = 0; i < 4; i++) {
      const a = clock * 5 + i * Math.PI / 2;
      ctx.fillText('★', hx + Math.cos(a) * 24, hy + Math.sin(a) * 7);
    }
  }
}

function drawBall(p, spin) {
  const color = equipped('ball').color || '#111';
  oval(p.x, p.y, p.r, p.r, '#fff');
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(spin);
  oval(0, 0, p.r * .35, p.r * .35, color);
  for (let i = 0; i < 5; i++) oval(Math.cos(i * 1.257) * p.r * .75, Math.sin(i * 1.257) * p.r * .75, p.r * .18, p.r * .18, color);
  ctx.restore();
}

function draw() {
  ctx.drawImage(bg, 0, 0);
  if (G.hot > 0) {
    const glow = ctx.createRadialGradient(400, 370, 40, 400, 370, 420);
    glow.addColorStop(0, `rgba(255,170,30,${.35 + .12 * Math.sin(clock * 10)})`);
    glow.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 233, 800, 267);
    ctx.strokeStyle = '#ff8a00';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 792, 492);
  }
  drawKeeper();
  drawEvent();
  for (const f of G.flames) oval(f.x, f.y, 10 * f.life, 13 * f.life, `rgba(255,${Math.round(60 + 170 * f.life)},20,${f.life})`);
  for (const s of G.shots) if (s.launched) drawBall(ballPos(s), s.t * 18);
  if (!G.shots.some(s => !s.launched || s.t < .15) && !(G.eventBall && G.eventBall.t >= 0 && G.eventBall.t < .15)) {
    oval(SPOT.x, SPOT.y + 11, 13, 4, 'rgba(0,0,0,.3)');
    drawBall({ ...SPOT, r: 12 }, 0);
  } else if (G.shots.some(s => !s.launched)) drawBall({ ...SPOT, r: 12 }, 0);
  if (G.eventBall && G.eventBall.t >= 0) drawBall(eventBallPos(G.eventBall), G.eventBall.t * 18);
  for (const b of G.bits) oval(b.x, b.y, 4 * b.life, 4 * b.life, b.color);
  drawShooter();
  ctx.font = "800 28px 'Barlow Condensed', sans-serif"; ctx.textAlign = 'center';
  ctx.lineWidth = 4; ctx.strokeStyle = '#000';
  for (const t of G.texts) {
    ctx.globalAlpha = Math.min(1, t.life * 2);
    ctx.strokeText(t.text, t.x, t.y); ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

/* ---------- Interface ---------- */
function hud() {
  const s = getStats(), target = roundTarget(Run.round), playing = mode === 'play' && G.time > 0;
  $('round').textContent = Run.round;
  $('goals').textContent = `${G.goals} / ${target}`;
  $('time').textContent = G.time.toFixed(1);
  $('points').textContent = money(Run.points);
  const contract = getContract(Run.round);
  $('club').textContent = `${contract.club}, ${contract.title}`;
  $('division').textContent = div.name;
  $('stats').textContent = `Attaque ${Math.round(s.attack * (G.fire.left > 0 ? s.fireMult : 1))}, série ${G.streak}, ${Save.sp} 🏆`;
  if (activeSet()) $('stats').textContent += `, panoplie ${TIERS[activeSet()]}`;
  $('badge').hidden = !(mode === 'play' && G.goals >= target);
  for (const b of $('zones').children) b.disabled = !playing || G.cooldown > 0 && G.hot <= 0;
  for (const [id, label] of [['fire', 'Frappe en feu'], ['stun', 'Gardien étourdi'], ['panenka', 'Tir Panenka']]) {
    const k = G[id];
    $(id).hidden = !Run.levels[id];
    $(id).disabled = !playing || k.cd > 0;
    $(id).textContent = k.left > 0 ? `${label} (actif ${Math.ceil(k.left)} s)` : k.cd > 0 ? `${label} (${Math.ceil(k.cd)} s)` : label;
  }
  const level = G.hot > 0 ? 100 * G.hot / s.hotTime : G.momentum;
  $('momentum').classList.toggle('hot', G.hot > 0);
  $('momentum').setAttribute('aria-valuenow', Math.round(level));
  $('momentum-fill').style.width = level + '%';
  $('momentum-label').textContent = G.hot > 0 ? `ZONE CHAUDE ! ${G.hot.toFixed(1)} s` : `Momentum ${Math.round(G.momentum)} %`;
  const event = G.event;
  $('aim').disabled = !playing || !event || !!(G.eventBall && !G.eventBall.hit) || G.cooldown > 0;
  $('aim').textContent = event ? `Viser ${EVENTS[event.id].icon} (E)` : 'Viser l’événement (E)';
  $('buffs').textContent = Object.entries(Run.buffs).filter(([, left]) => left > 0)
    .map(([id, left]) => `${EVENTS[id].icon} ${EVENTS[id].bonus} ${Math.ceil(left)} s`).join('   ');
}

const permShop = () => `<h3>Salle des trophées : ${Save.sp} 🏆</h3><div class="shop">` +
  Object.entries(PERM).map(([k, u]) => {
    const level = Save.perm[k], cost = u.cost(level), max = level >= (u.max ?? Infinity);
    return `<button data-perm="${k}" ${max || Save.sp < cost ? 'disabled' : ''}>${u.name} (niv. ${level})<small>${u.desc}. ${max ? 'Maximum atteint' : 'Coût : ' + cost + ' 🏆'}</small></button>`;
  }).join('') + '</div>';

const TW = 700, TH = 660;
const pos = n => [n.x * TW / 100, n.y * TH / 100];

function runShop() {
  const shown = Object.keys(NODES).filter(isUnlocked);
  const link = d => `<path d="${d}" marker-end="url(#arrow)"/>`;
  let lines = ROOTS.map(id => {
    const [x, y] = pos(NODES[id]);
    const dx = Math.sign(Math.round(x - TW / 2)), dy = Math.sign(Math.round(y - TH / 2));
    return link(`M${TW / 2} ${TH / 2} L${x - dx * 30} ${y - dy * 30}`);
  }).join('');

  for (const id of shown.filter(k => Run.levels[k] > 0)) {
    const parent = NODES[id], [x1, y1] = pos(parent);
    for (const child of parent.unlocks) {
      const [x2, y2] = pos(NODES[child]);
      if (parent.axis === 'v') {
        const s = Math.sign(y2 - y1);
        lines += link(`M${x1} ${y1 + s * 27} V${y1 + s * 35} H${x2} V${y2 - s * 30}`);
      } else {
        const s = Math.sign(x2 - x1);
        lines += link(`M${x1 + s * 27} ${y1} H${x1 + s * 35} V${y2} H${x2 - s * 30}`);
      }
    }
  }

  const nodes = shown.map(id => {
    const n = NODES[id], level = Run.levels[id];
    const locked = level >= n.max || Run.points < upgradeCost(id);
    return `<button class="node ${level ? 'owned' : ''} ${locked ? 'locked' : ''}" data-buy="${id}" aria-label="${n.name}, niveau ${level} sur ${n.max}" style="left:${n.x}%;top:${n.y}%"><i>${n.icon}</i><small>${level}/${n.max}</small></button>`;
  }).join('');

  return `<div class="tree-wrap"><div class="radial">
    <svg width="${TW}" height="${TH}"><defs><marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z"/></marker></defs>${lines}</svg>
    <span class="hub">⭐</span>${nodes}</div></div>`;
}

/* Infobulle */
let tipId = null, tipX = 0, tipY = 0, armed = null;

function showTip(id, x, y) {
  tipId = id; tipX = x; tipY = y;
  const n = NODES[id], level = Run.levels[id], tip = $('tip');
  const price = level >= n.max ? 'MAX' : `Coût : ${money(upgradeCost(id))}`;
  tip.innerHTML = `<b>${n.name}</b><span>Niveau ${level}/${n.max}</span><span>${n.desc}</span><span>${price}</span>`;
  tip.hidden = false;
  const left = x + 16 + tip.offsetWidth > innerWidth ? x - tip.offsetWidth - 16 : x + 16;
  tip.style.left = Math.max(4, left) + 'px';
  tip.style.top = Math.max(4, Math.min(y + 12, innerHeight - tip.offsetHeight - 4)) + 'px';
}
function hideTip() { tipId = null; $('tip').hidden = true; }

// Écran tactile : 1er toucher = infobulle, 2e toucher = achat
function firstTap(button, e) {
  const id = button.dataset.buy;
  if (!id || !matchMedia('(hover: none)').matches || armed === id) return false;
  armed = id;
  showTip(id, e.clientX, e.clientY);
  return true;
}

$('overlay').addEventListener('pointermove', e => {
  const b = e.target.closest('[data-buy]');
  b ? showTip(b.dataset.buy, e.clientX, e.clientY) : hideTip();
});
$('overlay').addEventListener('pointerleave', hideTip);
$('overlay').addEventListener('scroll', hideTip, true);
$('overlay').addEventListener('focusin', e => {
  if (!e.target.dataset.buy) return;
  const r = e.target.getBoundingClientRect();
  showTip(e.target.dataset.buy, r.right, r.top);
});

let shopTab = 'train';
const BONUS_LABELS = {
  attack: v => `+${v} Attaque`, cooldown: v => `-${v.toFixed(2)} s de recharge`,
  momentum: v => `+${v} Momentum par but`, coins: v => `+${Math.round(v * 100)} % de 🪙`,
  resist: v => `Gardien -${Math.round(v * 100)} %`, crit: v => `+${Math.round(v * 100)} % de lucarne`
};
const bonusText = item => item.price
  ? Object.entries(item.bonus).map(([k, v]) => BONUS_LABELS[k](v)).join(', ')
  : 'Équipement de base';

let storeSlot = 'jersey', bagFilter = 'all', picked = 'jersey:0';
const SHELVES = {
  jersey: ['Maillots', 'rail'], shorts: ['Shorts', 'rail'], socks: ['Chaussettes', 'packs'],
  boots: ['Crampons', 'wall'], shinguards: ['Protège-tibias', 'packs'], ball: ['Ballons', 'pegs']
};
// [tracé, x et y de l'écusson]
const SHAPES = {
  jersey: ['M14 6L24 3Q32 10 40 3L50 6L62 18L52 27L48 23V60H16V23L12 27L2 18Z', 32, 34],
  shorts: ['M14 10H50L58 54H36L32 32L28 54H6Z', 32, 21],
  socks: ['M22 4H40V36L54 48Q60 58 48 60Q30 58 22 46Z', 31, 24],
  boots: ['M6 24H24L34 36L56 42Q62 46 60 52H6ZM12 52v7M26 52v7M40 52v7M52 52v7', 20, 40],
  shinguards: ['M20 6Q32 2 44 6L40 52Q32 64 24 52Z', 32, 28],
  ball: ['M32 4a28 28 0 1 0 .1 0Z', 32, 32]
};
const EMBLEMS = ['', 'M-8 0H8', 'M-7-4H7M-7 4H7', 'M0-8L2-2H8L3 2L5 8L0 4L-5 8L-3 2L-8-2H-2Z'];

function gearIcon(k, i) {
  const base = { jersey: div.kit, shorts: div.shorts, socks: div.kit, boots: '#151515', shinguards: '#cfd6dd', ball: '#111111' };
  const color = GEAR[k].items[i].color || base[k];
  const [d, x, y] = SHAPES[k], ball = k === 'ball';
  const mark = ball
    ? [[32, 32, 9], [32, 11, 5], [52, 26, 5], [44, 50, 5], [20, 50, 5], [12, 26, 5]]
      .map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`).join('')
    : `<path transform="translate(${x} ${y})" d="${EMBLEMS[i]}" fill="none" stroke="${ink(color)}" stroke-width="2"/>`;
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="${d}" fill="${ball ? '#fff' : color}" stroke="#fff" stroke-width="2"/>${mark}</svg>`;
}

const tabRow = (attr, list, current) => '<div class="tabs">' + list.map(([id, label]) =>
  `<button data-${attr}="${id}" class="${current === id ? 'on' : ''}">${label}</button>`).join('') + '</div>';

function storeView() {
  const k = storeSlot;
  const cards = GEAR[k].items.map((item, i) => {
    const owned = Run.ownedGear[k].includes(i), on = Run.equippedGear[k] === i;
    const status = on ? 'Équipé' : owned ? 'Possédé : équiper' : money(item.price);
    return `<button class="item t${i}" data-gear="${k}:${i}" ${on || !owned && Run.points < item.price ? 'disabled' : ''}>${gearIcon(k, i)}<b>${item.tier}</b><small>${bonusText(item)}</small><small class="tag">${status}</small></button>`;
  }).join('');
  const sets = [1, 2, 3].map(t => `<div>${TIERS[t]} (6/6) : ${setBonusText(SETS[t])}</div>`).join('');
  return tabRow('shelf', Object.entries(SHELVES).map(([id, v]) => [id, v[0]]), k) +
    `<div class="shelf ${SHELVES[k][1]}">${cards}</div><div class="box"><b>Bonus de panoplie</b>${sets}</div>`;
}

const cell = (k, i, extra = '') =>
  `<button class="cell t${i} ${extra} ${picked === `${k}:${i}` ? 'sel' : ''}" data-pick="${k}:${i}" aria-label="${GEAR[k].items[i].name}">${gearIcon(k, i)}</button>`;

function inventoryView(stats, perms) {
  let [k, i] = picked.split(':');
  i = Number(i);
  if (!Run.ownedGear[k].includes(i)) { i = Run.equippedGear[k]; picked = `${k}:${i}`; }
  const owned = Object.keys(GEAR)
    .filter(s => bagFilter === 'all' || s === bagFilter)
    .flatMap(s => [...Run.ownedGear[s]].sort().map(t => cell(s, t, Run.equippedGear[s] === t ? 'worn' : '')));
  while (owned.length < 16 || owned.length % 4) owned.push('<div class="cell"></div>');

  const item = GEAR[k].items[i], on = Run.equippedGear[k] === i;
  const action = !on ? `<button data-gear="${k}:${i}">Équiper</button>`
    : i ? `<button data-gear="${k}:0">Retirer</button>` : '<button disabled>Équipé</button>';
  const slots = Object.keys(SHELVES).map((s, n) => cell(s, Run.equippedGear[s], n < 3 ? 'left' : 'right')).join('');
  const filters = [['all', 'Tout'], ...Object.entries(SHELVES).map(([id, v]) => [id, v[0]])];

  return `<div class="rpg"><section>${tabRow('filter', filters, bagFilter)}<div class="bag">${owned.join('')}</div>
    <div class="box inspect"><b>${item.name}</b><p>${bonusText(item)}</p>${action}</div></section>
    <section><div class="doll">${slots}<canvas id="preview" width="200" height="180" aria-label="Aperçu du joueur"></canvas></div>
    <p class="set">${setLabel()}</p><div class="box">${stats}</div><div class="box inspect"><b>Permanentes actives</b>${perms}</div></section></div>`;
}

function lockerRoom() {
  const stats = statSummary().map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
  const perms = activePerms().map(t => `<div>${t}</div>`).join('') || '<div>Aucune pour le moment</div>';
  const header = `<div class="locker"><canvas id="preview" width="200" height="180" aria-label="Aperçu du joueur"></canvas>
    <div class="box">${stats}</div><div class="box"><b>Permanentes actives</b>${perms}</div></div><p class="set">${setLabel()}</p>`;
  const view = shopTab === 'inventory' ? inventoryView(stats, perms)
    : header + (shopTab === 'store' ? storeView() : runShop());
  return `<div class="room"><h2>Manche ${Run.round} remportée</h2><p>${G.goals} buts. Solde : ${money(Run.points)}.${gained ? ` +${gained} 🏆` : ''}</p>
    ${tabRow('tab', [['train', 'Entraînement'], ['inventory', 'Inventaire'], ['store', 'Boutique']], shopTab)}
    ${view}<button data-action="next">Jouer la manche ${Run.round + 1}</button></div>`;
}

function drawPreview() {
  const view = $('preview');
  if (!view) return;
  const main = ctx;
  ctx = view.getContext('2d');
  ctx.clearRect(0, 0, 200, 180);
  ctx.save(); ctx.translate(-272, -315);
  drawShooter();
  drawBall({ x: 415, y: 471, r: 12 }, 0);
  ctx.restore();
  ctx = main;
}

let gained = 0;
function showOverlay() {
  let html = '';
  const c = getContract(Run.round);
  if (mode === 'menu') html = `<h2>Du District à l’Europe</h2><p>Marque l’objectif avant la fin du chrono. Les buts en plus rapportent 50 % de prime en bonus.</p>${permShop()}<button data-action="start">Commencer ma carrière</button>`;
  if (mode === 'contract') html = `<div class="contract"><h2>${c.title}</h2><p><b>${c.club}</b></p><p>${c.story}</p><p class="bonus">${money(c.base)} par but</p><p>Plus ${money(20)} par but à chaque nouveau match sous ce contrat.</p><button data-action="sign">Signer le contrat</button></div>`;
  if (mode === 'shop') html = lockerRoom();
  if (mode === 'over') html = `<h2>Contrat résilié</h2><p>Manche ${Run.round} : ${G.goals} buts sur ${roundTarget(Run.round)} demandés.</p>${permShop()}<button data-action="restart">Relancer ma carrière</button>`;

  const overlay = $('overlay'), previous = overlay.querySelector('.tree-wrap');
  const wasLocker = overlay.querySelector('.room');
  const scrollX = previous?.scrollLeft, scrollY = overlay.scrollTop;
  overlay.innerHTML = html;
  overlay.scrollTop = wasLocker && mode === 'shop' ? scrollY : 0;
  const wrap = overlay.querySelector('.tree-wrap');
  if (wrap) {
    wrap.scrollLeft = scrollX ?? (wrap.scrollWidth - wrap.clientWidth) / 2;
    if (tipId) showTip(tipId, tipX, tipY);
  } else {
    armed = null;
    hideTip();
  }
}

function showContract() {
  resetRound(); // affiche déjà le nouveau stade et le nouveau maillot
  mode = 'contract';
  showOverlay();
}

function start() {
  resetRound();
  mode = 'play';
  showOverlay();
  AudioFX.whistle();
}

function endRound() {
  AudioFX.whistle();
  gained = 0;
  Run.buffs = {};
  G.event = G.eventBall = null;
  G.hot = 0;
  G.momentum = 0;
  if (G.goals >= roundTarget(Run.round)) {
    mode = 'shop';
    Run.points += getStats().tickets;
    if (Run.round % 5 === 0) { gained = Math.floor(Run.round / 5); Save.sp += gained; persist(); }
  } else mode = 'over';
  G.texts = []; G.flames = [];
  showOverlay();
}

$('overlay').addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button || firstTap(button, e)) return;
  const { tab, shelf, filter, pick, gear } = button.dataset;
  if (tab || shelf || filter || pick) {
    shopTab = tab || shopTab;
    storeSlot = shelf || storeSlot;
    bagFilter = filter || bagFilter;
    picked = pick || picked;
    return showOverlay();
  }
  if (gear) {
    const [k, i] = gear.split(':');
    const done = Run.ownedGear[k].includes(+i) ? equipGear(k, +i) : buyGear(k, +i);
    if (done) { picked = gear; AudioFX.buy(); showOverlay(); }
    return;
  }
  const { buy, perm, action } = button.dataset;
  if (buy || perm) {
    if (buy ? buyUpgrade(buy) : buyPerm(perm)) { AudioFX.buy(); showOverlay(); }
    return;
  }
  if (action === 'next') Run.round++;
  if (action === 'restart') newRun();
  if (action !== 'sign' && CONTRACTS.some(c => c.from === Run.round)) return showContract();
  start();
});

$('zones').addEventListener('click', e => {
  const button = e.target.closest('button');
  if (button) shoot(button.dataset.zone);
});
$('fire').addEventListener('click', () => useSkill('fire'));
$('stun').addEventListener('click', () => useSkill('stun'));
$('panenka').addEventListener('click', () => useSkill('panenka'));
$('aim').addEventListener('click', shootEvent);
$('mute').addEventListener('click', () => {
  AudioFX.muted = !AudioFX.muted;
  $('mute').textContent = AudioFX.muted ? 'Son coupé' : 'Son activé';
});
document.addEventListener('keydown', e => {
  if (mode !== 'play') return;
  const zone = { ArrowLeft: 'left', ArrowUp: 'middle', Space: 'middle', ArrowRight: 'right' }[e.code];
  if (zone) { e.preventDefault(); shoot(zone); }
  if (e.code === 'KeyF') useSkill('fire');
  if (e.code === 'KeyG') useSkill('stun');
  if (e.code === 'KeyP') useSkill('panenka');
  if (e.code === 'KeyE') shootEvent();
});

function loop(now) {
  const dt = Math.min(.05, Math.max(0, (now - last) / 1000));
  last = now;
  update(dt);
  draw();
  drawPreview();
  hud();
  requestAnimationFrame(loop);
}

resetRound();
showOverlay();
requestAnimationFrame(loop);
