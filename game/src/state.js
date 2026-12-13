// Live battle state: unit instances, initiative order and campaign progress.
// No DOM here — the bot simulator imports this module directly in Node.

import { BATTLES, CLASSES, GRID_H, GRID_W, PLAYER_SQUAD, TERRAIN } from './data.js';
import { makeRng } from './rng.js';

let nextUnitId = 1;

export function makeUnit(clsId, side, x, y) {
  const c = CLASSES[clsId];
  return {
    id: nextUnitId++, cls: clsId, side, x, y,
    name: c.title, shortName: c.name,
    hp: c.hp, maxHp: c.hp, move: c.move, atk: c.atk, def: c.def,
    rangeMin: c.rangeMin, rangeMax: c.rangeMax, speed: c.speed,
    crit: c.crit, magic: c.magic,
    ability: c.ability, cooldown: 0,
    burn: 0, stunned: false, alive: true,
    hasMoved: false, hasActed: false, summoned: false,
    // Render-only fields, ignored by the rules.
    px: x, py: y, flash: 0, lungeX: 0, lungeY: 0, bobSeed: (x * 7 + y * 13) % 10,
  };
}

export function createCampaign(seed) {
  return {
    seed, battleIndex: 0, totalRounds: 0, unitsLost: 0, damageDealt: 0,
    squadHp: null, // carried between battles once set
  };
}

export function createBattle(campaign, battleIndex, seed) {
  const def = BATTLES[battleIndex];
  const rng = makeRng(seed);
  const units = [];
  PLAYER_SQUAD.forEach((cls, i) => {
    const [x, y] = def.playerSpawns[i];
    const u = makeUnit(cls, 'player', x, y);
    if (campaign.squadHp && campaign.squadHp[cls] != null) {
      // Survivors recover most wounds; the fallen return at 60%.
      const carried = campaign.squadHp[cls];
      u.hp = carried <= 0
        ? Math.round(u.maxHp * 0.6)
        : Math.min(u.maxHp, carried + Math.round((u.maxHp - carried) * 0.75));
    }
    units.push(u);
  });
  for (const e of def.enemies) units.push(makeUnit(e.cls, 'enemy', e.x, e.y));

  const state = {
    campaign, battleIndex, def, rng, units,
    round: 1, queue: [], activeId: null,
    phase: 'battle', // 'battle' | 'won' | 'lost'
    log: [], kingSummoned: false,
  };
  startRound(state);
  pushLog(state, `${def.name} begins.`);
  return state;
}

export function terrainAt(state, x, y) {
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return null;
  return TERRAIN[state.def.map[y][x]];
}

export function terrainCharAt(state, x, y) {
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return '#';
  return state.def.map[y][x];
}

export function unitAt(state, x, y) {
  return state.units.find(u => u.alive && u.x === x && u.y === y) || null;
}

export function unitById(state, id) {
  return state.units.find(u => u.id === id) || null;
}

export function livingUnits(state, side) {
  return state.units.filter(u => u.alive && (side == null || u.side === side));
}

export function pushLog(state, text, kind = 'info') {
  state.log.push({ text, kind });
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

// Initiative: fastest first; ties broken by the battle RNG, re-rolled each
// round so the order visibly shifts as units fall.
export function startRound(state) {
  const order = livingUnits(state).map(u => ({ u, tie: state.rng.next() }));
  order.sort((a, b) => (b.u.speed - a.u.speed) || (a.tie - b.tie));
  state.queue = order.map(o => o.u.id);
  state.activeId = null;
}

export function nextActiveUnit(state) {
  while (state.queue.length > 0) {
    const id = state.queue.shift();
    const u = unitById(state, id);
    if (u && u.alive) { state.activeId = id; return u; }
  }
  state.round += 1;
  state.campaign.totalRounds += 1;
  startRound(state);
  return nextActiveUnit(state);
}

export function checkBattleEnd(state) {
  if (state.phase !== 'battle') return state.phase;
  if (livingUnits(state, 'enemy').length === 0) state.phase = 'won';
  else if (livingUnits(state, 'player').length === 0) state.phase = 'lost';
  return state.phase;
}

export function saveSquadHp(state) {
  const hp = {};
  for (const u of state.units) if (u.side === 'player') hp[u.cls] = u.alive ? u.hp : 0;
  state.campaign.squadHp = hp;
}
