'use strict';

const SAVE_KEY = 'foot_roguelite_v1';

const DIVISIONS = [
  { name: 'District', accent: '#3d8bff', kit: '#1e66d0', shorts: '#f2f2f2', sky: ['#8ec9f0', '#d8eefb'], grass: ['#5d8a35', '#547d30'], rows: 2, density: .25 },
  { name: 'National', accent: '#ff5a4f', kit: '#c8202b', shorts: '#ffffff', sky: ['#5b8fc7', '#f3c89a'], grass: ['#3f8f3a', '#378233'], rows: 5, density: .6 },
  { name: 'Ligue 1', accent: '#e8bc45', kit: '#d9a92e', shorts: '#111111', sky: ['#040817', '#172544'], grass: ['#23883f', '#1d7736'], rows: 7, density: .85, lights: true },
  { name: 'Coupe d’Europe', accent: '#8fa6ff', kit: '#f4f6ff', shorts: '#14206b', sky: ['#02021a', '#1b1360'], grass: ['#1f8a55', '#197647'], rows: 8, density: 1, lights: true, stars: true, tifo: true }
];
const getDivision = round => DIVISIONS[Math.min(3, Math.floor((round - 1) / 5))];
const CONTRACTS = [
  { from: 1, club: 'FC Local', title: 'Contrat Amateur', base: 100, story: 'Tes primes financent tes entraînements.' },
  { from: 6, club: 'US Rivière-Neuve', title: 'Contrat Fédéral', base: 200, story: 'Un recruteur t’a repéré. Le National t’attend.' },
  { from: 11, club: 'Olympique des Lumières', title: 'Contrat Professionnel', base: 300, story: 'Les projecteurs de la Ligue 1 s’allument pour toi.' },
  { from: 16, club: 'AS Constellation', title: 'Contrat Star', base: 400, story: 'L’Europe entière connaît ton nom.' }
];
const getContract = round => [...CONTRACTS].reverse().find(c => round >= c.from);
// Prime du contrat + 20 par match joué sous ce contrat : même courbe qu'avant, x10
const goalBonus = round => getContract(round).base + 20 * (round - getContract(round).from);
const money = n => `${n.toLocaleString('fr-FR')} 🪙`;

// axis : sens de la branche ('v' vertical, 'h' horizontal) ; x, y en %
const node = (icon, name, desc, cost, growth, max, axis, x, y, unlocks = []) =>
  ({ icon, name, desc, cost, growth, max, axis, x, y, unlocks });

const NODES = {
  // Frappe (haut)
  power: node('⚽', 'Puissance de base', '+5 Attaque', 80, 1.8, 8, 'v', 50, 40.9, ['heavy', 'boots', 'killer']),
  heavy: node('🦵', 'Frappe lourde', 'Gardien -6 % efficace, même proche', 220, 2, 5, 'v', 50, 30.3, ['fire']),
  boots: node('👟', 'Crampons en acier', '+4 % d’Attaque totale', 200, 2, 5, 'v', 61.4, 30.3),
  fire: node('🔥', 'Frappe en feu', 'Bonus actif : +50 % Attaque, 5 s', 400, 1, 1, 'v', 50, 19.7, ['mastery']),
  mastery: node('🌋', 'Maîtrise du feu', 'Feu : +2 s et +75 % Attaque', 900, 1, 1, 'v', 50, 9.1),
  killer: node('🦈', 'Instinct de tueur', 'Momentum : +3 par but, -12 % de perte sur arrêt', 150, 1.9, 5, 'v', 38.6, 30.3, ['zone', 'fervor']),
  zone: node('🌡️', 'Zone chaude', 'Temps fort : +1,5 s et recharge encore réduite', 450, 2.2, 2, 'v', 38.6, 19.7),
  fervor: node('📣', 'Ferveur payante', '+20 % de 🪙 pendant le Temps fort', 300, 2, 3, 'v', 27.2, 19.7),
  // Technique (droite)
  rate: node('⚡', 'Cadence de tir', '-0,07 s de recharge', 100, 1.9, 6, 'h', 59.3, 50, ['precision', 'focus']),
  precision: node('🎯', 'Précision chirurgicale', '+3 % de lucarne sur les côtés', 200, 1.9, 6, 'h', 69.3, 50, ['curl']),
  focus: node('🧊', 'Sang-froid', 'Bonus actifs : recharge -8 %', 250, 2, 3, 'h', 69.3, 60.6),
  curl: node('🌀', 'Tir enroulé', 'Lucarnes x4 au lieu de x3', 600, 1, 1, 'h', 79.3, 50, ['panenka']),
  panenka: node('🥄', 'Tir Panenka', 'Bonus actif : lob au milieu', 900, 1, 1, 'h', 89.3, 50),
  // Mental (bas)
  pressure: node('🧠', 'Pression psychologique', 'Gardien -5 % de vitesse', 90, 1.85, 5, 'v', 50, 59.1, ['stun', 'video']),
  stun: node('🧤', 'Gardien étourdi', 'Bonus actif : gardien affaibli, 4 s', 400, 1, 1, 'v', 50, 69.7, ['hypnosis']),
  video: node('📹', 'Analyse vidéo', 'Gardien -3 % efficace', 220, 2, 3, 'v', 38.6, 69.7),
  hypnosis: node('💫', 'Hypnose', '+0,7 s d’étourdissement', 300, 2.2, 3, 'v', 50, 80.3, ['bluff']),
  bluff: node('🃏', 'Coup de bluff', '+5 % qu’il parte du mauvais côté', 500, 2, 4, 'v', 50, 90.9),
  // Économie (gauche)
  bounty: node('💰', 'Prime de match', '+12 % de prime par but', 90, 1.85, 8, 'h', 40.7, 50, ['combo', 'tickets']),
  combo: node('🔗', 'Combo de buts', '+3 % par but consécutif (10 max)', 250, 2, 5, 'h', 30.7, 50, ['hunter']),
  tickets: node('🎟️', 'Billetterie', '+400 🪙 par manche gagnée', 180, 2, 5, 'h', 30.7, 39.4),
  hunter: node('🏹', 'Chasseur de lucarnes', '+40 % sur les lucarnes', 500, 2.2, 4, 'h', 20.7, 50)
};
// Nouveaux [coût, croissance] ; upgradeCost applique toujours le x10
const TUNING = {
  power: [40, 1.5], heavy: [110, 1.65], boots: [100, 1.65], fire: [220, 1], mastery: [750, 1],
  killer: [70, 1.6], zone: [300, 2], fervor: [180, 1.7],
  rate: [55, 1.6], precision: [100, 1.6], focus: [120, 1.65], curl: [450, 1], panenka: [800, 1],
  pressure: [45, 1.55], stun: [220, 1], video: [110, 1.65], hypnosis: [160, 1.8], bluff: [350, 1.9],
  bounty: [45, 1.55], combo: [120, 1.65], tickets: [90, 1.65], hunter: [300, 1.9]
};
for (const [id, [cost, growth]] of Object.entries(TUNING)) Object.assign(NODES[id], { cost, growth });
// Événements de stade : branche rattachée à « Pression psychologique »
Object.assign(NODES, {
  crowd: node('🎪', 'Ambiance de stade', 'Événements : délai -15 %', 70, 1.7, 4, 'v', 61.4, 69.7, ['showman', 'souvenir']),
  showman: node('🎭', 'Sens du spectacle', 'Événements : effet +10 %, durée +20 %', 150, 1.8, 3, 'v', 61.4, 80.3),
  souvenir: node('🎁', 'Chasseur de souvenirs', 'Rebond : +50 % d’une prime de but et +5 Momentum', 120, 1.7, 3, 'v', 72.8, 80.3)
});
NODES.pressure.unlocks.push('crowd');
const ROOTS = ['power', 'rate', 'pressure', 'bounty'];
const UPGRADES = NODES;

const isUnlocked = id => ROOTS.includes(id) ||
  Object.entries(NODES).some(([parent, n]) => n.unlocks.includes(id) && Run.levels[parent] > 0);

const PERM = {
  academy: { name: 'Centre de formation', desc: '+5 Attaque au départ', cost: l => 1 + 2 * l },
  time: { name: 'Temps additionnel', desc: '+1 s de chrono', cost: l => 1 + 2 * l },
  sponsor: { name: 'Sponsoring', desc: '+25 % de primes', cost: l => 2 + 3 * l },
  mental: { name: 'Préparation mentale', desc: '+2 Momentum par but, jauge plus stable', cost: l => 1 + l, max: 5 }
};

const Save = { sp: 0, perm: { academy: 0, time: 0, sponsor: 0, mental: 0 } };
try {
  const data = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (data) { Save.sp = data.sp || 0; Object.assign(Save.perm, data.perm); }
} catch (e) { /* sauvegarde absente ou illisible */ }

function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(Save)); } catch (e) { /* stockage bloqué */ }
}

const TIERS = ['Amateur', 'Club', 'Pro', 'Légende'];
const PRICES = [0, 1500, 4500, 12000];
// Couleur null (Amateur) : on garde les couleurs de la division
const slot = (name, stat, values, colors) => ({
  name,
  items: TIERS.map((tier, i) => ({
    tier, name: `${name} ${tier}`, price: PRICES[i], color: colors[i], bonus: { [stat]: values[i] }
  }))
});
const GEAR = {
  boots: slot('Chaussures', 'attack', [0, 2, 4, 7], [null, '#1e6bff', '#ff2d55', '#ffd23f']),
  shorts: slot('Short', 'cooldown', [0, .02, .04, .06], [null, '#2b2f38', '#7b2ff7', '#d4af37']),
  socks: slot('Chaussettes', 'momentum', [0, 1, 2, 3], [null, '#ff8a00', '#00c2a8', '#d4af37']),
  jersey: slot('Maillot', 'coins', [0, .05, .1, .18], [null, '#12805c', '#6d1b7b', '#f5c542']),
  shinguards: slot('Protège-tibias', 'resist', [0, .02, .04, .06], [null, '#9aa4b2', '#222831', '#ffd23f']),
  ball: slot('Ballon', 'crit', [0, .01, .02, .04], [null, '#ff5a00', '#009dcc', '#c79a00'])
};
const perSlot = value => Object.fromEntries(Object.keys(GEAR).map(k => [k, value()]));
const equipped = k => GEAR[k].items[Run.equippedGear[k]];

function gearBonus() {
  const total = { attack: 0, cooldown: 0, momentum: 0, coins: 0, resist: 0, crit: 0 };
  for (const k of Object.keys(GEAR))
    for (const [stat, v] of Object.entries(equipped(k).bonus)) total[stat] += v;
  return total;
}

function equipGear(k, i) {
  if (!Run.ownedGear[k].includes(i)) return false;
  Run.equippedGear[k] = i;
  return true;
}

function buyGear(k, i) {
  const price = GEAR[k].items[i].price;
  if (Run.ownedGear[k].includes(i) || Run.points < price) return false;
  Run.points -= price;
  Run.ownedGear[k].push(i);
  return equipGear(k, i);
}

// Index = tier ; l'équipement Amateur ne donne pas de panoplie
const SETS = [null,
  { attack: 2, coins: .05, momentum: 0, resist: 0, hotTime: 0 },
  { attack: 3, coins: .10, momentum: 1, resist: .02, hotTime: 0 },
  { attack: 5, coins: .15, momentum: 2, resist: .04, hotTime: 1 }
];
function activeSet() {
  const t = Run.equippedGear.jersey;
  return Object.values(Run.equippedGear).every(v => v === t) ? t : 0;
}
const setBonusText = s => [
  `+${s.attack} Attaque`, `+${Math.round(s.coins * 100)} % de 🪙`,
  s.momentum && `+${s.momentum} Momentum`, s.resist && `gardien -${Math.round(s.resist * 100)} %`,
  s.hotTime && `Zone chaude +${s.hotTime} s`
].filter(Boolean).join(', ');
function setLabel() {
  const t = activeSet();
  if (t) return `Panoplie ${TIERS[t]} active : ${setBonusText(SETS[t])}`;
  const worn = Object.values(Run.equippedGear);
  const counts = [1, 2, 3].map(i => worn.filter(v => v === i).length);
  const best = Math.max(...counts);
  return best ? `Panoplie ${TIERS[counts.indexOf(best) + 1]} : ${best}/6 pièces` : 'Aucune panoplie';
}

let Run;
function newRun() {
  const levels = Object.fromEntries(Object.keys(UPGRADES).map(k => [k, 0]));
  Run = { round: 1, points: 0, levels, ownedGear: perSlot(() => [0]), equippedGear: perSlot(() => 0) };
}
newRun();

function baseStats() {
  const l = Run.levels, p = Save.perm;
  return {
    attack: (20 + 5 * p.academy + 5 * l.power) * (1 + .04 * l.boots),
    heavy: .06 * l.heavy + .03 * l.video,
    recharge: 1 - .08 * l.focus,
    tickets: 400 * l.tickets,
    fireTime: l.mastery ? 7 : 5,
    fireMult: l.mastery ? 1.75 : 1.5,
    cooldown: 1 - .07 * l.rate,
    crit: .05 + .03 * l.precision,
    critMult: l.curl ? 4 : 3,
    critBonus: .4 * l.hunter,
    speed: 1 - .05 * l.pressure,
    stunTime: 4 + .7 * l.hypnosis,
    bluff: .05 * l.bluff,
    combo: .03 * l.combo,
    momentumGain: 9 + 2 * l.killer + p.mental,
    momentumLoss: 20 * (1 - .12 * l.killer) * (1 - .1 * p.mental),
    momentumDecay: 8 * (1 - .1 * p.mental),
    idleDelay: 1.5 + .2 * p.mental,
    hotRate: .55 - .08 * l.zone,
    hotTime: 4.5 + 1.5 * l.zone,
    fervor: .2 * l.fervor,
    eventDelay: 1 - .15 * l.crowd,
    eventBoost: l.showman,
    eventCoins: .5 * l.souvenir,
    eventMomentum: 5 * l.souvenir,
    multiplier: (1 + .12 * l.bounty) * (1 + .25 * p.sponsor),
    duration: 20 + p.time
  };
}

const buff = (icon, bonus, time, apply) => ({ icon, bonus, time, apply });
const EVENTS = {
  paper: buff('📄', 'Recharge réduite', 8, (s, p) => s.cooldown *= 1 - .2 * p),
  scarf: buff('🧣', 'Primes en hausse', 10, (s, p) => s.multiplier *= 1 + .3 * p),
  streaker: buff('🏃', 'Gardien distrait', 7, (s, p) => { s.speed *= 1 - .3 * p; s.heavy += .12 * p; }),
  drone: buff('🛸', 'Analyse TV', 8, (s, p) => s.crit += .12 * p),
  hat: buff('🎩', 'Coup de bluff', 8, (s, p) => s.bluff += .15 * p),
  beer: buff('🍺', 'Coup de chaud', 0),   // effet immédiat
  pigeon: buff('🐦', 'Temps additionnel', 0) // effet immédiat
};

function getStats() {
  const s = baseStats(), g = gearBonus();
  s.attack += g.attack;
  s.crit += g.crit;
  s.cooldown = Math.max(.45, s.cooldown - g.cooldown);
  s.momentumGain += g.momentum;
  s.heavy += g.resist;
  s.multiplier *= 1 + g.coins;
  const set = SETS[activeSet()];
  if (set) {
    s.attack += set.attack;
    s.multiplier *= 1 + set.coins;
    s.momentumGain += set.momentum;
    s.heavy += set.resist;
    s.hotTime += set.hotTime;
  }
  const power = 1 + .1 * s.eventBoost;
  for (const [id, left] of Object.entries(Run.buffs || {}))
    if (left > 0) EVENTS[id].apply(s, power);
  return s;
}

function statSummary() {
  const s = getStats(), pct = v => `${Math.round(v * 100)} %`;
  return [
    ['Attaque', Math.round(s.attack)], ['Recharge', `${s.cooldown.toFixed(2)} s`],
    ['Lucarne (côtés)', pct(s.crit)], ['Multiplicateur lucarne', `x${(s.critMult * (1 + s.critBonus)).toFixed(1)}`],
    ['Gardien affaibli de', pct(s.heavy)], ['Vitesse du gardien', pct(s.speed)],
    ['Multiplicateur 🪙', `x${s.multiplier.toFixed(2)}`], ['Momentum par but', `+${s.momentumGain}`]
  ];
}

const activePerms = () => Object.entries(PERM)
  .filter(([k]) => Save.perm[k] > 0)
  .map(([k, u]) => `${u.name} : niv. ${Save.perm[k]}`);

const roundTarget = r => 4 + Math.floor((r - 1) * 1.3);
const keeperStrength = r => 24 + 10 * Math.min(r - 1, 4) + 8 * Math.max(0, r - 5);

const ZONES = { left: 285, middle: 400, right: 515 };
const zoneOf = x => x < 343 ? 'left' : x > 457 ? 'right' : 'middle';
const upgradeCost = k => Math.round(13 * UPGRADES[k].cost * Math.pow(UPGRADES[k].growth, Run.levels[k]));

function buyUpgrade(k) {
  const cost = upgradeCost(k);
  if (!isUnlocked(k) || Run.levels[k] >= UPGRADES[k].max || Run.points < cost) return false;
  Run.points -= cost;
  Run.levels[k]++;
  return true;
}

function buyPerm(k) {
  const cost = PERM[k].cost(Save.perm[k]);
  if (Save.perm[k] >= (PERM[k].max ?? Infinity) || Save.sp < cost) return false;
  Save.sp -= cost;
  Save.perm[k]++;
  persist();
  return true;
}
