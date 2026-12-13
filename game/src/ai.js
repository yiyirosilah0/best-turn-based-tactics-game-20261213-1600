// Tactical AI used by the enemy squad (and by both sides in bot simulations).
// It scores every reachable tile combined with every action available from
// there: expected damage, kills, healing, terrain and exposure.

import { livingUnits, terrainAt } from './state.js';
import {
  abilityTargets, attackPreview, attackTargetsFrom, blastTiles, dist,
  reachableTiles, stepTiles,
} from './rules.js';

function expectedDamage(state, attacker, target, fromX, fromY) {
  const p = attackPreview(state, attacker, target, fromX, fromY);
  const avg = (p.dmgLo + p.dmgHi) / 2 * (1 + attacker.crit / 200);
  return { ev: avg * p.hit / 100, avg, hit: p.hit };
}

// How much damage foes could deal to a unit standing on (x, y) next turn.
function threatAt(state, unit, x, y) {
  let threat = 0;
  for (const foe of livingUnits(state)) {
    if (foe.side === unit.side) continue;
    const reach = foe.move + foe.rangeMax;
    if (dist(x, y, foe.x, foe.y) <= reach) threat += foe.atk * 0.55;
  }
  return threat;
}

function tileBonus(state, unit, x, y) {
  const t = terrainAt(state, x, y);
  let bonus = 0;
  if (t && t.cover > 0) bonus += unit.rangeMax > 1 ? 2.2 : 1.2;
  if (t && t.high) bonus += unit.rangeMax > 1 ? 3.0 : 0.8;
  return bonus;
}

// Score one candidate plan. `action` may be null (move only / wait).
function scorePlan(state, unit, node, action) {
  let score = tileBonus(state, unit, node.x, node.y);
  const foes = livingUnits(state).filter(u => u.side !== unit.side);
  const nearest = Math.min(...foes.map(f => dist(node.x, node.y, f.x, f.y)));

  if (action && action.type === 'attack') {
    const target = foes.find(f => f.id === action.targetId);
    const { ev, avg } = expectedDamage(state, unit, target, node.x, node.y);
    score += ev * 2.4;
    if (avg >= target.hp) score += 26;                 // likely kill
    else if (avg >= target.hp * 0.6) score += 7;       // heavy wound
    score += (1 - target.hp / target.maxHp) * 5;       // focus the wounded
    if (target.cls === 'cleric' || target.cls === 'acolyte') score += 4;
    if (target.cls === 'king') score += 3; // bring the crown down
    if (target.cls === 'pyro' || target.cls === 'ranger') score += 2.5;
  } else if (action && action.type === 'ability') {
    score += action.value;
  } else {
    // No attack from here: closing distance is what matters.
    score -= nearest * 2.1;
    if (unit.rangeMax > 1) score -= Math.max(0, 3 - nearest) * 2.5; // keep range
  }

  // Fragile units dislike standing in the open within enemy reach.
  const frailty = unit.maxHp <= 25 ? 1 : 0.45;
  score -= threatAt(state, unit, node.x, node.y) * 0.32 * frailty;
  if (unit.hp <= unit.maxHp * 0.35) score -= threatAt(state, unit, node.x, node.y) * 0.35;
  return score;
}

function abilityOptions(state, unit, node) {
  const ab = unit.ability;
  if (!ab || unit.cooldown > 0) return [];
  const options = [];
  // Ability targeting is judged from the destination tile, so temporarily
  // stand there while asking the rules helpers.
  const ox = unit.x, oy = unit.y;
  unit.x = node.x; unit.y = node.y;
  try {
    if (ab.kind === 'strike') {
      for (const t of abilityTargets(state, unit)) {
        let value = Math.max(1, ab.power - t.def) * 2.4 + 9; // stun is strong
        if (ab.power >= t.hp) value += 26;
        options.push({ type: 'ability', target: t, value });
      }
    } else if (ab.kind === 'mend') {
      for (const t of abilityTargets(state, unit)) {
        const healed = Math.min(ab.power, t.maxHp - t.hp);
        if (healed >= 5) options.push({ type: 'ability', target: t, value: healed * 2.1 });
      }
    } else if (ab.kind === 'blast') {
      for (const tile of blastTiles(state, unit)) {
        const victims = livingUnits(state).filter(u =>
          u.side !== unit.side &&
          Math.max(Math.abs(u.x - tile.x), Math.abs(u.y - tile.y)) <= ab.radius);
        if (!victims.length) continue;
        let value = 0;
        for (const v of victims) {
          value += Math.max(1, ab.power - v.def) * 2.2;
          if (ab.power >= v.hp) value += 22;
        }
        options.push({ type: 'ability', target: tile, value });
      }
    } else if (ab.kind === 'nova') {
      const victims = livingUnits(state).filter(u =>
        u.side !== unit.side && dist(node.x, node.y, u.x, u.y) <= ab.radius);
      if (victims.length) {
        let value = 0;
        for (const v of victims) {
          value += Math.max(1, ab.power - v.def) * 2.2;
          if (ab.power >= v.hp) value += 22;
        }
        options.push({ type: 'ability', target: null, value });
      }
    }
  } finally {
    unit.x = ox; unit.y = oy;
  }
  return options;
}

// Returns { node, action } — node is a reachableTiles entry (may be the
// unit's current tile), action is attack/ability/wait.
export function choosePlan(state, unit) {
  const nodes = [...reachableTiles(state, unit).values()];
  // The rogue may also shadowstep: treat step destinations as extra nodes
  // whose "move" is the teleport (flagged so the caller applies it right).
  const stepNodes = stepTiles(state, unit).map(t => ({
    x: t.x, y: t.y, cost: 0, path: [{ x: unit.x, y: unit.y }, { x: t.x, y: t.y }], viaStep: true,
  }));

  let best = null;
  const consider = (node, action) => {
    const score = scorePlan(state, unit, node, action) + state.rng.range(0, 0.6);
    if (!best || score > best.score) best = { node, action, score };
  };

  for (const node of [...nodes, ...stepNodes]) {
    consider(node, null);
    for (const t of attackTargetsFrom(state, unit, node.x, node.y)) {
      consider(node, { type: 'attack', targetId: t.id });
    }
    for (const opt of abilityOptions(state, unit, node)) consider(node, opt);
  }
  if (!best.action) best.action = { type: 'wait' };
  return best;
}
