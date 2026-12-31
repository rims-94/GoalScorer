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
  power: node('⚽', 'Puissance de base', '+5 Attaque', 80, 1.8, 8, 'v', 50, 40.9, ['heavy', 'boots']),
  heavy: node('🦵', 'Frappe lourde', 'Gardien -6 % efficace, même proche', 220, 2, 5, 'v', 50, 30.3, ['fire']),
  boots: node('👟', 'Crampons en acier', '+4 % d’Attaque totale', 200, 2, 5, 'v', 61.4, 30.3),
  fire: node('🔥', 'Frappe en feu', 'Bonus actif : +50 % Attaque, 5 s', 400, 1, 1, 'v', 50, 19.7, ['mastery']),
  mastery: node('🌋', 'Maîtrise du feu', 'Feu : +2 s et +75 % Attaque', 900, 1, 1, 'v', 50, 9.1),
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
const ROOTS = ['power', 'rate', 'pressure', 'bounty'];
const UPGRADES = NODES;

const isUnlocked = id => ROOTS.includes(id) ||
  Object.entries(NODES).some(([parent, n]) => n.unlocks.includes(id) && Run.levels[parent] > 0);

const PERM = {
  academy: { name: 'Centre de formation', desc: '+5 Attaque au départ', cost: l => 1 + 2 * l },
  time: { name: 'Temps additionnel', desc: '+1 s de chrono', cost: l => 1 + 2 * l },
  sponsor: { name: 'Sponsoring', desc: '+25 % de primes', cost: l => 2 + 3 * l }
};

const Save = { sp: 0, perm: { academy: 0, time: 0, sponsor: 0 } };
try {
  const data = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (data) { Save.sp = data.sp || 0; Object.assign(Save.perm, data.perm); }
} catch (e) { /* sauvegarde absente ou illisible */ }

function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(Save)); } catch (e) { /* stockage bloqué */ }
}

let Run;
function newRun() {
  const levels = Object.fromEntries(Object.keys(UPGRADES).map(k => [k, 0]));
  Run = { round: 1, points: 0, levels };
}
newRun();

function getStats() {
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
    multiplier: (1 + .12 * l.bounty) * (1 + .25 * p.sponsor),
    duration: 20 + p.time
  };
}

const roundTarget = r => 4 + Math.floor((r - 1) * 1.2);
// +10 par manche, et un palier de +8 à chaque nouvelle division
const keeperStrength = r => 22 + (r - 1) * 10 + Math.floor((r - 1) / 5) * 8;

const ZONES = { left: 285, middle: 400, right: 515 };
const zoneOf = x => x < 343 ? 'left' : x > 457 ? 'right' : 'middle';
const upgradeCost = k => Math.round(10 * UPGRADES[k].cost * Math.pow(UPGRADES[k].growth, Run.levels[k]));

function buyUpgrade(k) {
  const cost = upgradeCost(k);
  if (!isUnlocked(k) || Run.levels[k] >= UPGRADES[k].max || Run.points < cost) return false;
  Run.points -= cost;
  Run.levels[k]++;
  return true;
}

function buyPerm(k) {
  const cost = PERM[k].cost(Save.perm[k]);
  if (Save.sp < cost) return false;
  Save.sp -= cost;
  Save.perm[k]++;
  persist();
  return true;
}
