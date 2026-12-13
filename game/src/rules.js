// Combat rules: movement flood-fill, line of sight, hit/damage maths and
// applying attacks and abilities. Every apply* returns a list of events the
// renderer animates; the bot simulator just reads the resulting state.

import { GRID_H, GRID_W } from './data.js';
import { checkBattleEnd, livingUnits, pushLog, terrainAt, unitAt } from './state.js';

export const dist = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const key = (x, y) => x + ',' + y;

// Tiles a unit can end its move on, with the cheapest path to each.
// Allies can be passed through; enemies block; terrain costs apply.
export function reachableTiles(state, unit) {
  const best = new Map();
  const start = key(unit.x, unit.y);
  best.set(start, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const frontier = [best.get(start)];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      const t = terrainAt(state, nx, ny);
      if (!t || t.blocksMove) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      const prev = best.get(k);
      if (prev && prev.cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(k, node);
      frontier.push(node);
    }
  }
  // Cannot stop on an occupied tile (other than its own start).
  for (const [k, node] of best) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ.id !== unit.id) best.delete(k);
  }
  return best;
}

// Bresenham line between tile centres; standing stones block ranged sight.
export function hasLineOfSight(state, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx - dy, guard = 0;
  while (!(x === bx && y === by) && guard++ < 64) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === bx && y === by) break;
    const t = terrainAt(state, x, y);
    if (t && t.blocksSight) return false;
  }
  return true;
}

export function isFlanked(state, attacker, target) {
  // A foe with another of the attacker's allies beside it is flanked.
  return livingUnits(state, attacker.side).some(u =>
    u.id !== attacker.id && dist(u.x, u.y, target.x, target.y) === 1);
}

// Full attack preview: the UI shows exactly these numbers before committing,
// and applyAttack rolls against the same figures — no hidden maths.
export function attackPreview(state, attacker, target, fromX = attacker.x, fromY = attacker.y) {
  const d = dist(fromX, fromY, target.x, target.y);
  const ranged = attacker.rangeMax > 1;
  let hit = ranged ? 85 : 92;
  const notes = [];
  if (ranged && d > 3) { hit -= (d - 3) * 4; notes.push('long shot'); }
  const atkTerrain = terrainAt(state, fromX, fromY);
  const tgtTerrain = terrainAt(state, target.x, target.y);
  if (atkTerrain && atkTerrain.high && ranged) { hit += 10; notes.push('high ground'); }
  if (tgtTerrain && tgtTerrain.cover > 0 && ranged) { hit -= tgtTerrain.cover; notes.push('cover'); }
  if (tgtTerrain && tgtTerrain.high && ranged && !(atkTerrain && atkTerrain.high)) {
    hit -= 10; notes.push('target uphill');
  }
  const flanked = isFlanked(state, attacker, target);
  if (flanked) { hit += 10; notes.push('flanked'); }
  hit = Math.max(30, Math.min(98, hit));

  let dmg = attacker.atk;
  if (flanked && attacker.cls === 'rogue') dmg = Math.round(dmg * 1.5);
  const armour = attacker.magic ? Math.floor(target.def / 2) : target.def;
  const dmgLo = Math.max(1, dmg - 1 - armour);
  const dmgHi = Math.max(1, dmg + 2 - armour);
  return { hit, dmgLo, dmgHi, crit: attacker.crit, flanked, notes, distance: d };
}

export function canAttackFrom(state, attacker, target, fromX = attacker.x, fromY = attacker.y) {
  const d = dist(fromX, fromY, target.x, target.y);
  if (d < attacker.rangeMin || d > attacker.rangeMax) return false;
  if (attacker.rangeMax > 1 && !hasLineOfSight(state, fromX, fromY, target.x, target.y)) return false;
  return true;
}

export function attackTargetsFrom(state, attacker, fromX = attacker.x, fromY = attacker.y) {
  return livingUnits(state).filter(u =>
    u.side !== attacker.side && canAttackFrom(state, attacker, u, fromX, fromY));
}

// Tiles shown as the attack-range overlay from a position.
export function rangeTiles(state, unit, fromX = unit.x, fromY = unit.y, rangeMax = unit.rangeMax, rangeMin = unit.rangeMin) {
  const tiles = [];
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const d = dist(fromX, fromY, x, y);
    if (d >= rangeMin && d <= rangeMax) tiles.push({ x, y });
  }
  return tiles;
}

function dealDamage(state, source, target, amount, events, opts = {}) {
  const dealt = Math.max(0, Math.min(amount, target.hp));
  target.hp -= amount;
  target.flash = 1;
  if (source && source.side === 'player') state.campaign.damageDealt += dealt;
  events.push({ type: 'damage', unitId: target.id, amount, crit: !!opts.crit, kind: opts.kind || 'hit' });
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    if (target.side === 'player') state.campaign.unitsLost += 1;
    events.push({ type: 'death', unitId: target.id });
    pushLog(state, `${target.name} falls!`, 'death');
  }
  // The Hollow King calls a servant when first bloodied below half health.
  if (target.cls === 'king' && target.alive && !state.kingSummoned && target.hp <= target.maxHp / 2) {
    state.kingSummoned = true;
    events.push({ type: 'summon', nearId: target.id });
    pushLog(state, 'The Hollow King calls a cinder imp from the grave!', 'warn');
  }
  return dealt;
}

export function applyAttack(state, attacker, target) {
  const events = [];
  const p = attackPreview(state, attacker, target);
  const roll = state.rng.int(1, 100);
  events.push({ type: 'attack', attackerId: attacker.id, targetId: target.id,
    ranged: attacker.rangeMax > 1, magic: attacker.magic });
  if (roll > p.hit) {
    const why = p.notes.includes('cover') ? ' — cover!' : p.notes.includes('long shot') ? ' — too far!' : '';
    events.push({ type: 'miss', unitId: target.id });
    pushLog(state, `${attacker.shortName} misses ${target.shortName}${why}`, 'miss');
    return events;
  }
  const crit = state.rng.chance(attacker.crit / 100);
  let dmg = state.rng.int(p.dmgLo, p.dmgHi);
  if (crit) dmg = Math.round(dmg * 1.5);
  dealDamage(state, attacker, target, dmg, events, { crit });
  pushLog(state,
    `${attacker.shortName} hits ${target.shortName} for ${dmg}${crit ? ' CRIT!' : ''}${p.flanked ? ' (flanked)' : ''}`,
    crit ? 'crit' : 'hit');
  checkBattleEnd(state);
  return events;
}

// Ability targeting helpers shared by UI and AI.
export function abilityTargets(state, unit) {
  const ab = unit.ability;
  if (!ab || unit.cooldown > 0) return [];
  if (ab.kind === 'strike') {
    return livingUnits(state).filter(u =>
      u.side !== unit.side && dist(unit.x, unit.y, u.x, u.y) <= ab.range);
  }
  if (ab.kind === 'mend') {
    return livingUnits(state, unit.side).filter(u =>
      u.hp < u.maxHp && dist(unit.x, unit.y, u.x, u.y) <= ab.range);
  }
  return []; // blast/step/nova target tiles, handled by the caller
}

export function blastTiles(state, unit) {
  const ab = unit.ability;
  if (!ab || ab.kind !== 'blast' || unit.cooldown > 0) return [];
  return rangeTiles(state, unit, unit.x, unit.y, ab.range, 1)
    .filter(t => hasLineOfSight(state, unit.x, unit.y, t.x, t.y));
}

export function stepTiles(state, unit) {
  const ab = unit.ability;
  if (!ab || ab.kind !== 'step' || unit.cooldown > 0) return [];
  const tiles = [];
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    if (dist(unit.x, unit.y, x, y) > ab.range || dist(unit.x, unit.y, x, y) === 0) continue;
    const t = terrainAt(state, x, y);
    if (!t || t.blocksMove || unitAt(state, x, y)) continue;
    tiles.push({ x, y });
  }
  return tiles;
}

export function applyAbility(state, unit, target) {
  // target: a unit for strike/mend, {x,y} for blast/step, null for nova.
  const ab = unit.ability;
  const events = [{ type: 'ability', unitId: unit.id, abilityId: ab.id,
    tx: target ? target.x : unit.x, ty: target ? target.y : unit.y }];
  unit.cooldown = ab.cooldown;

  if (ab.kind === 'strike') {
    const armour = unit.magic ? Math.floor(target.def / 2) : target.def;
    const dmg = Math.max(1, ab.power - armour);
    dealDamage(state, unit, target, dmg, events, { kind: 'ability' });
    if (target.alive && ab.id === 'slam') {
      target.stunned = true;
      events.push({ type: 'status', unitId: target.id, status: 'Stunned' });
      pushLog(state, `${unit.shortName} slams ${target.shortName} for ${dmg} — stunned!`, 'ability');
    } else {
      pushLog(state, `${unit.shortName} uses ${ab.name} on ${target.shortName} for ${dmg}.`, 'ability');
    }
  } else if (ab.kind === 'mend') {
    const healed = Math.min(ab.power, target.maxHp - target.hp);
    target.hp += healed;
    events.push({ type: 'heal', unitId: target.id, amount: healed });
    pushLog(state, `${unit.shortName} mends ${target.shortName} for ${healed}.`, 'heal');
  } else if (ab.kind === 'blast') {
    const victims = livingUnits(state).filter(u =>
      u.side !== unit.side && Math.max(Math.abs(u.x - target.x), Math.abs(u.y - target.y)) <= ab.radius);
    for (const v of victims) {
      const armour = unit.magic ? Math.floor(v.def / 2) : v.def;
      dealDamage(state, unit, v, Math.max(1, ab.power - armour), events, { kind: 'ability' });
      if (v.alive && ab.id === 'fireball') {
        v.burn = Math.max(v.burn, 2);
        events.push({ type: 'status', unitId: v.id, status: 'Burn' });
      }
    }
    pushLog(state, `${unit.shortName} unleashes ${ab.name}${victims.length ? ` on ${victims.length} foe${victims.length > 1 ? 's' : ''}` : ' — hitting nothing'}!`, 'ability');
  } else if (ab.kind === 'nova') {
    const victims = livingUnits(state).filter(u =>
      u.side !== unit.side && dist(unit.x, unit.y, u.x, u.y) <= ab.radius);
    for (const v of victims) {
      dealDamage(state, unit, v, Math.max(1, ab.power - v.def), events, { kind: 'ability' });
    }
    pushLog(state, `${unit.shortName} erupts with ${ab.name}!`, 'ability');
  } else if (ab.kind === 'step') {
    events.push({ type: 'teleport', unitId: unit.id, fromX: unit.x, fromY: unit.y, toX: target.x, toY: target.y });
    unit.x = target.x; unit.y = target.y;
    pushLog(state, `${unit.shortName} shadowsteps across the field.`, 'ability');
  }
  checkBattleEnd(state);
  return events;
}

// Start-of-turn upkeep: burn ticks, stun skips, cooldowns fall.
// Returns events; `skipped` true when the unit loses this turn.
export function beginUnitTurn(state, unit) {
  const events = [];
  unit.hasMoved = false;
  unit.hasActed = false;
  if (unit.cooldown > 0) unit.cooldown -= 1;
  if (unit.burn > 0 && unit.alive) {
    unit.burn -= 1;
    dealDamage(state, null, unit, 3, events, { kind: 'burn' });
    pushLog(state, `${unit.shortName} burns for 3.`, 'burn');
    checkBattleEnd(state);
  }
  if (!unit.alive) return { events, skipped: true };
  if (unit.stunned) {
    unit.stunned = false;
    events.push({ type: 'status', unitId: unit.id, status: 'Stunned — turn lost' });
    pushLog(state, `${unit.shortName} is stunned and loses the turn.`, 'warn');
    return { events, skipped: true };
  }
  return { events, skipped: false };
}

export function applyMove(state, unit, node) {
  unit.x = node.x;
  unit.y = node.y;
  unit.hasMoved = true;
  return [{ type: 'move', unitId: unit.id, path: node.path }];
}
