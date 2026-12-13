// Thornbanner Tactics — game flow, input and animation.
// Rules live in rules.js, decisions in ai.js, drawing in render.js; this file
// sequences turns, turns clicks/keys into rule calls, and animates events.

import { BATTLES, CLASSES, GRID_H, GRID_W } from './data.js';
import {
  createBattle, createCampaign, livingUnits, makeUnit, nextActiveUnit,
  pushLog, saveSquadHp, terrainCharAt, unitAt, unitById,
} from './state.js';
import {
  abilityTargets, applyAbility, applyAttack, applyMove, attackPreview,
  attackTargetsFrom, beginUnitTurn, blastTiles, canAttackFrom, dist,
  rangeTiles, reachableTiles, stepTiles,
} from './rules.js';
import { choosePlan } from './ai.js';
import { initAudio, isMuted, setMuted, sfx } from './audio.js';
import {
  BOARD_X, BOARD_Y, PANEL_X, TILE, VIEW_H, VIEW_W, drawBackdrop, drawBanner,
  drawBoard, drawEndScreen, drawHelp, drawHintBar, drawInterlude,
  drawPreviewBox, drawSidePanel, drawTitle, drawTopBar, pxToTile, tileToPx,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed')) || (Math.random() * 1e9) | 0;

const game = {
  screen: 'title', // title | battle | interlude | victory | defeat
  helpFrom: null,
  campaign: createCampaign(SEED),
  state: null,
  mode: 'move', // move | act | attack | ability | enemy | anim
  selectedId: null,
  reachable: null,
  rangeOverlay: null,
  rangeKind: 'attack',
  blastPreview: null,
  pathPreview: null,
  cursor: { x: 2, y: 4 },
  mouse: { x: 0, y: 0 },
  hoverButton: null,
  buttons: [],
  floaters: [],
  particles: [],
  projectiles: [],
  animQueue: [],
  animCurrent: null,
  banner: null,
  spentIds: new Set(),
  preMove: null,
  battleStartHp: null,
  lastSide: null,
  time: 0,
};

const activeUnit = () => (game.state ? unitById(game.state, game.state.activeId) : null);
const isPlayerTurn = () => {
  const u = activeUnit();
  return game.screen === 'battle' && u && u.side === 'player' &&
    ['move', 'act', 'attack', 'ability'].includes(game.mode);
};

// ---- animation queue -------------------------------------------------------
function enqueue(dur, start, update) {
  game.animQueue.push({ dur, start, update, t: 0, started: false });
}
function waitMs(ms) { enqueue(ms, null, null); }

function stepAnimations(dt) {
  if (!game.animCurrent) {
    game.animCurrent = game.animQueue.shift() || null;
    if (game.animCurrent && game.animCurrent.start) game.animCurrent.start();
  }
  const cur = game.animCurrent;
  if (!cur) return;
  cur.t += dt;
  const k = Math.min(1, cur.t / cur.dur);
  if (cur.update) cur.update(k);
  if (k >= 1) game.animCurrent = null;
}
const animBusy = () => !!(game.animCurrent || game.animQueue.length);

function burst(x, y, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    game.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      r: 2 + Math.random() * 3.2, life: 1, decay: 1.5 + Math.random(), color,
    });
  }
}

function floater(unit, text, color, size = 21) {
  game.floaters.push({
    x: BOARD_X + (unit.px + 0.5) * TILE,
    y: BOARD_Y + unit.py * TILE + 6,
    text, color, size, life: 1,
  });
}

function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  const per = 105;
  enqueue(per * (path.length - 1), () => sfx.move(), (k) => {
    const total = path.length - 1;
    const pos = k * total;
    const i = Math.min(total - 1, Math.floor(pos));
    const frac = pos - i;
    unit.px = path[i].x + (path[i + 1].x - path[i].x) * frac;
    unit.py = path[i].y + (path[i + 1].y - path[i].y) * frac;
    if (k >= 1) { unit.px = unit.x; unit.py = unit.y; }
  });
}

// Turn rule events into sound, particles and floating text.
function animateEvents(events, actor) {
  for (const ev of events) {
    if (ev.type === 'attack') {
      const atk = unitById(game.state, ev.attackerId);
      const tgt = unitById(game.state, ev.targetId);
      if (!atk || !tgt) continue;
      if (ev.ranged) {
        enqueue(340, () => {
          if (ev.magic) sfx.magic(); else sfx.bow();
          const sx = BOARD_X + (atk.px + 0.5) * TILE, sy = BOARD_Y + (atk.py + 0.5) * TILE - 8;
          const tx = BOARD_X + (tgt.px + 0.5) * TILE, ty = BOARD_Y + (tgt.py + 0.5) * TILE - 8;
          game.projectiles.push({
            x: sx, y: sy, vx: (tx - sx) / 0.3, vy: (ty - sy) / 0.3,
            color: ev.magic ? '#ffb056' : '#ffe9a8', r: ev.magic ? 5 : 3.2, life: 0.3,
          });
        }, null);
      } else {
        enqueue(320, () => sfx.sword(), (k) => {
          const dirx = Math.sign(tgt.x - atk.x) * 13, diry = Math.sign(tgt.y - atk.y) * 9;
          const swing = Math.sin(k * Math.PI);
          atk.lungeX = dirx * swing; atk.lungeY = diry * swing;
          if (k >= 1) { atk.lungeX = 0; atk.lungeY = 0; }
        });
      }
    } else if (ev.type === 'damage') {
      const tgt = unitById(game.state, ev.unitId);
      enqueue(300, () => {
        if (!tgt) return;
        sfx.hurt();
        floater(tgt, `-${ev.amount}`, ev.crit ? '#ffd97a' : ev.kind === 'burn' ? '#ff9a5c' : '#ff8a75',
          ev.crit ? 27 : 21);
        if (ev.crit) floater(tgt, 'CRIT!', '#ffd97a', 16);
        burst(BOARD_X + (tgt.px + 0.5) * TILE, BOARD_Y + (tgt.py + 0.5) * TILE,
          ev.kind === 'burn' ? '#ff7a30' : '#e0523c', ev.crit ? 26 : 15);
      }, null);
    } else if (ev.type === 'miss') {
      const tgt = unitById(game.state, ev.unitId);
      enqueue(280, () => { sfx.miss(); if (tgt) floater(tgt, 'MISS', '#cfc4ae', 18); }, null);
    } else if (ev.type === 'heal') {
      const tgt = unitById(game.state, ev.unitId);
      enqueue(420, () => {
        sfx.heal();
        if (tgt) {
          floater(tgt, `+${ev.amount}`, '#9fe8a8', 21);
          burst(BOARD_X + (tgt.px + 0.5) * TILE, BOARD_Y + (tgt.py + 0.5) * TILE, '#9fe8a8', 14, 70);
        }
      }, null);
    } else if (ev.type === 'death') {
      const tgt = unitById(game.state, ev.unitId);
      enqueue(460, () => {
        sfx.death();
        if (tgt) {
          floater(tgt, 'FALLEN', '#f2d38a', 19);
          burst(BOARD_X + (tgt.px + 0.5) * TILE, BOARD_Y + (tgt.py + 0.5) * TILE,
            tgt.side === 'player' ? '#7fb2e5' : '#ff8a5c', 30, 170);
        }
      }, null);
    } else if (ev.type === 'status') {
      const tgt = unitById(game.state, ev.unitId);
      enqueue(300, () => {
        if (ev.status.startsWith('Stunned')) sfx.stun();
        if (tgt) floater(tgt, ev.status.toUpperCase(), '#e8c83c', 15);
      }, null);
    } else if (ev.type === 'ability') {
      enqueue(380, () => {
        if (ev.abilityId === 'fireball' || ev.abilityId === 'nova' || ev.abilityId === 'quake') {
          sfx.fire();
          const cx = BOARD_X + (ev.tx + 0.5) * TILE, cy = BOARD_Y + (ev.ty + 0.5) * TILE;
          burst(cx, cy, '#ffb056', 38, 230);
          burst(cx, cy, '#ff5a30', 24, 150);
        } else if (ev.abilityId === 'volley') {
          sfx.bow();
          const cx = BOARD_X + (ev.tx + 0.5) * TILE, cy = BOARD_Y + (ev.ty + 0.5) * TILE;
          burst(cx, cy - 16, '#d9c9a8', 22, 120);
        } else if (ev.abilityId === 'slam') {
          sfx.sword();
        }
      }, null);
    } else if (ev.type === 'teleport') {
      const unit = unitById(game.state, ev.unitId);
      enqueue(360, () => {
        sfx.teleport();
        if (unit) {
          burst(BOARD_X + (ev.fromX + 0.5) * TILE, BOARD_Y + (ev.fromY + 0.5) * TILE, '#c9a7eb', 20, 110);
          unit.px = unit.x; unit.py = unit.y;
          burst(BOARD_X + (unit.px + 0.5) * TILE, BOARD_Y + (unit.py + 0.5) * TILE, '#c9a7eb', 20, 110);
        }
      }, null);
    } else if (ev.type === 'summon') {
      enqueue(420, () => {
        const king = unitById(game.state, ev.nearId);
        if (!king) return;
        const spots = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
        for (const [dx, dy] of spots) {
          const x = king.x + dx, y = king.y + dy;
          if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) continue;
          if (unitAt(game.state, x, y)) continue;
          const imp = makeUnit('imp', 'enemy', x, y);
          imp.summoned = true;
          game.state.units.push(imp);
          game.state.queue.push(imp.id);
          burst(BOARD_X + (x + 0.5) * TILE, BOARD_Y + (y + 0.5) * TILE, '#ff8a5c', 26, 150);
          floater(imp, 'SUMMONED', '#ffb056', 15);
          break;
        }
      }, null);
    }
  }
}

// ---- campaign / battle setup ----------------------------------------------
function startBattle(index) {
  game.battleStartHp = game.campaign.squadHp ? { ...game.campaign.squadHp } : null;
  game.state = createBattle(game.campaign, index, SEED + index * 7919);
  game.screen = 'battle';
  game.spentIds = new Set();
  game.lastSide = null;
  showBanner(game.state.def.name, game.state.def.objective);
  advanceTurn();
}

function startCampaign() {
  game.campaign = createCampaign(SEED);
  startBattle(0);
}

function showBanner(label, sub = '') {
  game.banner = { text: label, sub, alpha: 0, t: 0 };
}

function endStats() {
  const c = game.campaign;
  const survivors = game.state ? livingUnits(game.state, 'player').length : 0;
  return [
    ['Battles won', `${game.screen === 'victory' ? 3 : c.battleIndex} of 3`],
    ['Rounds fought', `${c.totalRounds + (game.state ? game.state.round : 0)}`],
    ['Damage dealt', `${c.damageDealt}`],
    ['Heroes fallen', `${c.unitsLost}`],
    ['Heroes standing', `${survivors} of 5`],
  ];
}

function onBattleEnd() {
  const state = game.state;
  saveSquadHp(state);
  if (state.phase === 'lost') {
    game.screen = 'defeat';
    sfx.defeat();
    return;
  }
  if (state.battleIndex >= BATTLES.length - 1) {
    game.screen = 'victory';
    sfx.victory();
    return;
  }
  game.interludeText = `${state.def.name.split('—')[1].trim()} is yours.`;
  game.nextBattleName = `Next: ${BATTLES[state.battleIndex + 1].name}`;
  game.screen = 'interlude';
  sfx.victory();
}

// ---- turn engine ------------------------------------------------------------
function advanceTurn() {
  const state = game.state;
  if (!state || state.phase !== 'battle') { if (state) onBattleEnd(); return; }
  game.reachable = null;
  game.rangeOverlay = null;
  game.blastPreview = null;
  game.pathPreview = null;
  game.preMove = null;

  const unit = nextActiveUnit(state);
  game.selectedId = unit.id;
  game.cursor = { x: unit.x, y: unit.y };

  const { events, skipped } = beginUnitTurn(state, unit);
  animateEvents(events, unit);
  if (state.phase !== 'battle') { waitMs(500); enqueue(1, onBattleEnd, null); return; }
  if (skipped || !unit.alive) {
    game.spentIds.add(unit.id);
    waitMs(420);
    enqueue(1, advanceTurn, null);
    return;
  }

  if (game.lastSide !== unit.side) {
    game.lastSide = unit.side;
    if (unit.side === 'enemy') { showBanner('ENEMY TURN', 'The Hollow Court moves…'); sfx.enemyTurn(); }
    else { showBanner('YOUR TURN', `${unit.name} to act`); sfx.turn(); }
  }

  if (unit.side === 'player') {
    game.mode = 'move';
    game.reachable = reachableTiles(state, unit);
  } else {
    game.mode = 'enemy';
    waitMs(650);
    enqueue(1, () => runEnemyUnit(unit), null);
  }
}

function finishUnitTurn(unit) {
  game.spentIds.add(unit.id);
  game.mode = 'anim';
  waitMs(300);
  enqueue(1, () => {
    if (game.state.phase !== 'battle') onBattleEnd();
    else advanceTurn();
  }, null);
}

function runEnemyUnit(unit) {
  const state = game.state;
  if (!unit.alive || state.phase !== 'battle') { finishUnitTurn(unit); return; }
  const plan = choosePlan(state, unit);
  const node = plan.node;
  if (node.viaStep) {
    animateEvents(applyAbility(state, unit, { x: node.x, y: node.y }), unit);
    unit.hasMoved = true;
  } else if (node.x !== unit.x || node.y !== unit.y) {
    animateMove(unit, node.path);
    applyMove(state, unit, node);
  }
  waitMs(240);
  enqueue(1, () => {
    if (state.phase !== 'battle') { finishUnitTurn(unit); return; }
    const action = plan.action;
    if (action.type === 'attack') {
      const target = unitById(state, action.targetId);
      if (target && target.alive && canAttackFrom(state, unit, target)) {
        animateEvents(applyAttack(state, unit, target), unit);
      }
    } else if (action.type === 'ability') {
      animateEvents(applyAbility(state, unit, action.target), unit);
    } else {
      pushLog(state, `${unit.shortName} waits.`);
    }
    unit.hasActed = true;
    finishUnitTurn(unit);
  }, null);
}

// ---- player actions ---------------------------------------------------------
function playerMoveTo(node) {
  const unit = activeUnit();
  game.preMove = { x: unit.x, y: unit.y };
  animateMove(unit, node.path);
  applyMove(game.state, unit, node);
  game.mode = 'act';
  game.reachable = null;
  game.pathPreview = null;
  refreshRangeOverlay();
}

function undoMove() {
  const unit = activeUnit();
  if (!unit || !game.preMove || unit.hasActed) return;
  unit.x = game.preMove.x; unit.y = game.preMove.y;
  unit.px = unit.x; unit.py = unit.y;
  unit.hasMoved = false;
  game.preMove = null;
  game.mode = 'move';
  game.reachable = reachableTiles(game.state, unit);
  game.rangeOverlay = null;
  sfx.click();
}

function playerAttack(target) {
  const unit = activeUnit();
  unit.hasActed = true;
  game.mode = 'anim';
  game.rangeOverlay = null;
  animateEvents(applyAttack(game.state, unit, target), unit);
  finishUnitTurn(unit);
}

function playerAbility(target) {
  const unit = activeUnit();
  const ab = unit.ability;
  const events = applyAbility(game.state, unit, target);
  animateEvents(events, unit);
  game.rangeOverlay = null;
  game.blastPreview = null;
  if (ab.kind === 'step') {
    // Shadowstep replaces the move; the rogue may still strike.
    unit.hasMoved = true;
    game.preMove = null;
    game.reachable = null;
    game.mode = 'act';
    refreshRangeOverlay();
    return;
  }
  unit.hasActed = true;
  game.mode = 'anim';
  finishUnitTurn(unit);
}

function refreshRangeOverlay() {
  const unit = activeUnit();
  if (!unit || unit.side !== 'player') { game.rangeOverlay = null; return; }
  if (game.mode === 'attack') {
    game.rangeOverlay = rangeTiles(game.state, unit);
    game.rangeKind = 'attack';
  } else if (game.mode === 'ability' && unit.ability) {
    const ab = unit.ability;
    if (ab.kind === 'blast') { game.rangeOverlay = blastTiles(game.state, unit); game.rangeKind = 'attack'; }
    else if (ab.kind === 'step') { game.rangeOverlay = stepTiles(game.state, unit); game.rangeKind = 'heal'; }
    else if (ab.kind === 'mend') {
      game.rangeOverlay = rangeTiles(game.state, unit, unit.x, unit.y, ab.range, 0);
      game.rangeKind = 'heal';
    } else {
      game.rangeOverlay = rangeTiles(game.state, unit, unit.x, unit.y, ab.range, 0);
      game.rangeKind = 'attack';
    }
  } else {
    game.rangeOverlay = null;
  }
}

function toggleAttackMode() {
  if (!isPlayerTurn()) return;
  game.mode = game.mode === 'attack' ? (activeUnit().hasMoved ? 'act' : 'move') : 'attack';
  if (game.mode === 'move') game.reachable = reachableTiles(game.state, activeUnit());
  refreshRangeOverlay();
  sfx.select();
}

function toggleAbilityMode() {
  const unit = activeUnit();
  if (!isPlayerTurn() || !unit.ability || unit.cooldown > 0) return;
  if (unit.ability.kind === 'nova') { playerAbility(null); return; }
  game.mode = game.mode === 'ability' ? (unit.hasMoved ? 'act' : 'move') : 'ability';
  if (game.mode === 'move') game.reachable = reachableTiles(game.state, unit);
  refreshRangeOverlay();
  sfx.select();
}

function clickTile(tx, ty) {
  if (!isPlayerTurn() || animBusy()) return;
  const state = game.state;
  const unit = activeUnit();
  const clicked = unitAt(state, tx, ty);

  if (game.mode === 'ability') {
    const ab = unit.ability;
    if (ab.kind === 'blast') {
      if (blastTiles(state, unit).some(t => t.x === tx && t.y === ty)) playerAbility({ x: tx, y: ty });
      return;
    }
    if (ab.kind === 'step') {
      if (stepTiles(state, unit).some(t => t.x === tx && t.y === ty)) playerAbility({ x: tx, y: ty });
      return;
    }
    if (clicked && abilityTargets(state, unit).some(u => u.id === clicked.id)) {
      playerAbility(clicked);
      return;
    }
    return;
  }

  // Clicking a foe in range attacks, from move/act/attack modes alike.
  if (clicked && clicked.side === 'enemy' && canAttackFrom(state, unit, clicked)) {
    playerAttack(clicked);
    return;
  }
  if (clicked && clicked.side === 'player') {
    game.selectedId = clicked.id;
    sfx.select();
    return;
  }
  if (game.mode === 'move' && game.reachable) {
    const node = game.reachable.get(tx + ',' + ty);
    if (node && (tx !== unit.x || ty !== unit.y)) { playerMoveTo(node); return; }
  }
  if (game.mode === 'act' && tx === unit.x && ty === unit.y) undoMove();
}

// ---- buttons ----------------------------------------------------------------
function layoutButtons() {
  const b = [];
  const cx = VIEW_W / 2;
  if (game.helpFrom) {
    b.push({ id: 'closeHelp', x: cx - 110, y: 580, w: 220, h: 46, label: 'Back to Battle', primary: true, enabled: true });
  } else if (game.screen === 'title') {
    b.push({ id: 'start', x: cx - 150, y: 484, w: 300, h: 54, label: '⚔  BEGIN THE CAMPAIGN', primary: true, enabled: true, fontSize: 17 });
    b.push({ id: 'help', x: cx - 110, y: 550, w: 220, h: 42, label: 'How to Play', enabled: true });
  } else if (game.screen === 'interlude') {
    b.push({ id: 'next', x: cx - 150, y: 478, w: 300, h: 54, label: '⚔  TO THE NEXT BATTLE', primary: true, enabled: true, fontSize: 16.5 });
  } else if (game.screen === 'victory' || game.screen === 'defeat') {
    b.push({ id: 'again', x: cx - 150, y: 528, w: 300, h: 52, label: '↻  PLAY AGAIN', primary: true, enabled: true, fontSize: 16.5 });
  } else if (game.screen === 'battle') {
    const unit = activeUnit();
    const mine = isPlayerTurn() && !animBusy();
    const targets = mine ? attackTargetsFrom(game.state, unit).length : 0;
    const ab = unit ? unit.ability : null;
    const abReady = !!(mine && ab && unit.cooldown === 0);
    b.push({
      id: 'attack', x: PANEL_X + 14, y: 352, w: 218, h: 54, enabled: mine && targets > 0,
      active: game.mode === 'attack', primary: mine && targets > 0,
      label: '⚔ Attack', sub: targets ? `${targets} foe${targets > 1 ? 's' : ''} in range` : 'no foe in range',
    });
    b.push({
      id: 'ability', x: PANEL_X + 240, y: 352, w: 218, h: 54, enabled: abReady,
      active: game.mode === 'ability',
      label: ab ? `✦ ${ab.name}` : '✦ No Ability',
      sub: !ab ? '' : unit.cooldown > 0 ? `ready in ${unit.cooldown} turn${unit.cooldown > 1 ? 's' : ''}` : ab.desc,
    });
    b.push({ id: 'wait', x: PANEL_X + 14, y: 414, w: 142, h: 46, label: '⏳ Wait', enabled: mine });
    b.push({ id: 'help', x: PANEL_X + 164, y: 414, w: 142, h: 46, label: '？ Help', enabled: true });
    b.push({ id: 'mute', x: PANEL_X + 314, y: 414, w: 142, h: 46, label: isMuted() ? '🔇 Sound Off' : '🔊 Sound On', enabled: true });
    b.push({ id: 'restart', x: 1172, y: 9, w: 96, h: 44, label: '↻ Restart', enabled: true, fontSize: 13.5 });
  }
  game.buttons = b;
  return b;
}

function pressButton(id) {
  initAudio();
  sfx.click();
  if (id === 'start' || id === 'again') startCampaign();
  else if (id === 'next') startBattle(game.state.battleIndex + 1);
  else if (id === 'help') game.helpFrom = game.screen;
  else if (id === 'closeHelp') game.helpFrom = null;
  else if (id === 'attack') toggleAttackMode();
  else if (id === 'ability') toggleAbilityMode();
  else if (id === 'wait' && isPlayerTurn()) {
    const unit = activeUnit();
    pushLog(game.state, `${unit.shortName} waits.`);
    unit.hasActed = true;
    finishUnitTurn(unit);
  } else if (id === 'mute') setMuted(!isMuted());
  else if (id === 'restart' && game.state) {
    game.campaign.squadHp = game.battleStartHp;
    game.animQueue = []; game.animCurrent = null;
    startBattle(game.state.battleIndex);
  }
}

// ---- input ------------------------------------------------------------------
function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) * (VIEW_W / rect.width),
    y: (ev.clientY - rect.top) * (VIEW_H / rect.height),
  };
}

canvas.addEventListener('mousemove', (ev) => {
  const pos = canvasPos(ev);
  game.mouse = pos;
  const tile = pxToTile(pos.x, pos.y);
  if (tile.x >= 0 && tile.x < GRID_W && tile.y >= 0 && tile.y < GRID_H) game.cursor = tile;
  const btn = game.buttons.find(b => b.enabled &&
    pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
  game.hoverButton = btn ? btn.id : null;
  canvas.style.cursor = btn ? 'pointer' : 'default';
});

canvas.addEventListener('click', (ev) => {
  initAudio();
  const pos = canvasPos(ev);
  const btn = game.buttons.find(b => b.enabled &&
    pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
  if (btn) { pressButton(btn.id); return; }
  if (game.helpFrom || game.screen !== 'battle') return;
  const tile = pxToTile(pos.x, pos.y);
  if (tile.x >= 0 && tile.x < GRID_W && tile.y >= 0 && tile.y < GRID_H) clickTile(tile.x, tile.y);
});

canvas.addEventListener('contextmenu', (ev) => {
  ev.preventDefault();
  if (game.mode === 'attack' || game.mode === 'ability') {
    game.mode = activeUnit().hasMoved ? 'act' : 'move';
    if (game.mode === 'move') game.reachable = reachableTiles(game.state, activeUnit());
    refreshRangeOverlay();
  } else undoMove();
});

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'm') { initAudio(); setMuted(!isMuted()); return; }
  if (game.helpFrom) {
    if (k === 'escape' || k === 'h' || k === 'enter') game.helpFrom = null;
    return;
  }
  if (game.screen === 'title' && (k === 'enter' || k === ' ')) { initAudio(); startCampaign(); return; }
  if (game.screen === 'interlude' && k === 'enter') { pressButton('next'); return; }
  if ((game.screen === 'victory' || game.screen === 'defeat') && k === 'enter') { pressButton('again'); return; }
  if (game.screen !== 'battle') return;
  if (k === 'h') { game.helpFrom = 'battle'; return; }
  if (k === 'r') { pressButton('restart'); return; }
  if (!isPlayerTurn() || animBusy()) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    ev.preventDefault();
    game.cursor.x = Math.max(0, Math.min(GRID_W - 1, game.cursor.x + moves[k][0]));
    game.cursor.y = Math.max(0, Math.min(GRID_H - 1, game.cursor.y + moves[k][1]));
  } else if (k === 'enter') {
    clickTile(game.cursor.x, game.cursor.y);
  } else if (k === 'escape') {
    if (game.mode === 'attack' || game.mode === 'ability') {
      game.mode = activeUnit().hasMoved ? 'act' : 'move';
      if (game.mode === 'move') game.reachable = reachableTiles(game.state, activeUnit());
      refreshRangeOverlay();
    } else undoMove();
  } else if (k === ' ') {
    ev.preventDefault();
    pressButton('wait');
  } else if (k === '1') toggleAttackMode();
  else if (k === '2') toggleAbilityMode();
});

// ---- view assembly ------------------------------------------------------------
function hintText() {
  const unit = activeUnit();
  if (game.screen !== 'battle' || !unit) return ['', ''];
  if (unit.side === 'enemy') return [`${unit.name} is acting…`, 'Watch the Hollow Court move. Your heroes act in initiative order.'];
  if (game.mode === 'move') {
    const targets = attackTargetsFrom(game.state, unit).length;
    return [`${unit.name} — move, then act`,
      targets ? 'Blue tiles are movement. A foe is already in range: click it to strike now.'
        : 'Click a blue tile to move. Forest and rubble give cover; hills aid archers.'];
  }
  if (game.mode === 'act') {
    const targets = attackTargetsFrom(game.state, unit).length;
    return [`${unit.name} — choose an action`,
      targets ? 'Click a foe in range, use an ability, or Wait. Esc undoes the move.'
        : 'No foe in range. Use an ability, Wait, or Esc to undo the move.'];
  }
  if (game.mode === 'attack') return ['Choose a target', 'Hover a foe to preview hit chance and damage. Right-click cancels.'];
  if (game.mode === 'ability') {
    return [unit.ability.name, unit.ability.desc + ' Click a highlighted tile or unit. Right-click cancels.'];
  }
  return ['', ''];
}

function buildPreview() {
  if (!isPlayerTurn() || animBusy()) return null;
  const unit = activeUnit();
  const hovered = unitAt(game.state, game.cursor.x, game.cursor.y);
  const mx = game.mouse.x + 18, my = game.mouse.y + 14;

  if (game.mode === 'ability' && unit.ability && unit.ability.kind === 'blast') {
    const tiles = blastTiles(game.state, unit);
    if (tiles.some(t => t.x === game.cursor.x && t.y === game.cursor.y)) {
      const victims = livingUnits(game.state).filter(u =>
        u.side !== unit.side &&
        Math.max(Math.abs(u.x - game.cursor.x), Math.abs(u.y - game.cursor.y)) <= unit.ability.radius);
      return {
        x: mx, y: my, title: unit.ability.name,
        lines: [unit.ability.desc,
          victims.length ? `Hits ${victims.length} foe${victims.length > 1 ? 's' : ''}: ${[...new Set(victims.map(v => v.shortName))].join(', ')}` : 'Hits nothing here.',
          'Click to unleash.'],
      };
    }
    return null;
  }
  if (hovered && hovered.side === 'enemy' && canAttackFrom(game.state, unit, hovered)) {
    const p = attackPreview(game.state, unit, hovered);
    return {
      x: mx, y: my, title: `${unit.shortName} → ${hovered.shortName}`,
      lines: [
        `${p.hit}% to hit · ${p.dmgLo}–${p.dmgHi} damage · ${p.crit}% crit`,
        `Target HP ${hovered.hp}/${hovered.maxHp}${p.dmgHi >= hovered.hp ? ' — could fall!' : ''}`,
        p.notes.length ? p.notes.join(' · ') : 'Clean shot.',
      ],
    };
  }
  if (hovered && hovered.side === 'enemy') {
    const d = dist(unit.x, unit.y, hovered.x, hovered.y);
    return {
      x: mx, y: my, title: hovered.name,
      lines: [`HP ${hovered.hp}/${hovered.maxHp} · ATK ${hovered.atk} · DEF ${hovered.def}`,
        d < unit.rangeMin ? 'Too close for this weapon.' : 'Out of range — move closer.'],
    };
  }
  return null;
}

function buildView() {
  const unit = activeUnit();
  const [hint, hintSub] = hintText();
  // Path preview follows the cursor over reachable tiles.
  game.pathPreview = null;
  game.blastPreview = null;
  if (isPlayerTurn() && game.mode === 'move' && game.reachable) {
    const node = game.reachable.get(game.cursor.x + ',' + game.cursor.y);
    if (node) game.pathPreview = node.path;
  }
  if (isPlayerTurn() && game.mode === 'ability' && unit.ability && unit.ability.kind === 'blast') {
    if (blastTiles(game.state, unit).some(t => t.x === game.cursor.x && t.y === game.cursor.y)) {
      game.blastPreview = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = game.cursor.x + dx, y = game.cursor.y + dy;
        if (x >= 0 && y >= 0 && x < GRID_W && y < GRID_H) game.blastPreview.push({ x, y });
      }
    }
  }
  const cardUnit = (game.selectedId && unitById(game.state, game.selectedId)) || unit;
  return {
    screen: game.screen, state: game.state, time: game.time,
    selectedId: game.selectedId, activeUnit: unit, cardUnit,
    reachable: game.mode === 'move' ? game.reachable : null,
    rangeOverlay: game.rangeOverlay, rangeKind: game.rangeKind,
    blastPreview: game.blastPreview, pathPreview: game.pathPreview,
    cursor: game.screen === 'battle' && !game.helpFrom ? game.cursor : null,
    buttons: game.buttons, hoverButton: game.hoverButton,
    floaters: game.floaters, particles: game.particles, projectiles: game.projectiles,
    banner: game.banner, hint, hintSub, preview: buildPreview(),
    spentIds: game.spentIds, endStats: endStats(),
    interludeText: game.interludeText, nextBattleName: game.nextBattleName,
  };
}

// ---- main loop ----------------------------------------------------------------
let lastTs = 0;
function frame(ts) {
  const dt = Math.min(50, ts - lastTs || 16);
  lastTs = ts;
  game.time = SHOT ? 4200 : ts;

  if (!SHOT) {
    stepAnimations(dt);
    for (const p of game.particles) {
      p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000;
      p.vy += 260 * dt / 1000; p.life -= p.decay * dt / 1000;
    }
    game.particles = game.particles.filter(p => p.life > 0);
    for (const fl of game.floaters) { fl.y -= 34 * dt / 1000; fl.life -= dt / 1150; }
    game.floaters = game.floaters.filter(f => f.life > 0);
    for (const p of game.projectiles) {
      p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; p.life -= dt / 1000;
    }
    game.projectiles = game.projectiles.filter(p => p.life > 0);
    if (game.state) for (const u of game.state.units) u.flash = Math.max(0, u.flash - dt / 260);
    if (game.banner) {
      game.banner.t += dt;
      const t = game.banner.t;
      game.banner.alpha = t < 220 ? t / 220 : t > 1250 ? Math.max(0, 1 - (t - 1250) / 350) : 1;
      if (t > 1650) game.banner = null;
    }
  }

  layoutButtons();
  const view = buildView();
  drawBackdrop(ctx, game.time);
  if (game.screen === 'title') {
    drawTitle(ctx, view);
  } else {
    drawTopBar(ctx, view);
    drawBoard(ctx, view, game.time);
    drawSidePanel(ctx, view);
    drawHintBar(ctx, view);
    if (game.screen === 'interlude') drawInterlude(ctx, view);
    if (game.screen === 'victory' || game.screen === 'defeat') drawEndScreen(ctx, view);
  }
  if (game.helpFrom) drawHelp(ctx, view);
  drawPreviewBox(ctx, view);
  drawBanner(ctx, view);

  if (SHOT) window.__shotReady = true;
  requestAnimationFrame(frame);
}

// ---- screenshot staging ---------------------------------------------------------
// Deterministic scenes built from real battle state for the entry screenshots.
function stageShot(kind) {
  game.campaign = createCampaign(SEED);
  const place = (unit, x, y, hp) => {
    unit.x = x; unit.y = y; unit.px = x; unit.py = y;
    if (hp != null) unit.hp = hp;
  };
  const byCls = (cls) => game.state.units.find(u => u.cls === cls);
  const setActive = (unit) => {
    game.state.activeId = unit.id;
    game.state.queue = game.state.units
      .filter(u => u.alive && u.id !== unit.id)
      .sort((a, b) => b.speed - a.speed).map(u => u.id);
    game.selectedId = unit.id;
    game.cursor = { x: unit.x, y: unit.y };
    game.lastSide = unit.side;
  };

  if (kind === 'cover') {
    game.state = createBattle(game.campaign, 0, SEED);
    game.screen = 'battle';
    place(byCls('knight'), 5, 4); place(byCls('ranger'), 4, 2);
    place(byCls('pyro'), 4, 6); place(byCls('cleric'), 3, 4); place(byCls('rogue'), 5, 6);
    place(byCls('brute'), 8, 4);
    const ranger = byCls('ranger');
    setActive(ranger);
    game.mode = 'move';
    game.reachable = reachableTiles(game.state, ranger);
    game.cursor = { x: 6, y: 2 };
    game.mouse = { x: BOARD_X + 6.5 * TILE, y: BOARD_Y + 2.5 * TILE };
    pushLog(game.state, 'Wren takes the hill road toward the ford.');
    pushLog(game.state, 'The Rust Brute holds the bridge.');
  } else if (kind === 'attack') {
    game.state = createBattle(game.campaign, 0, SEED);
    game.screen = 'battle';
    place(byCls('knight'), 6, 4, 29); place(byCls('ranger'), 4, 2);
    place(byCls('pyro'), 5, 5); place(byCls('cleric'), 4, 6); place(byCls('rogue'), 6, 6, 19);
    place(byCls('brute'), 8, 4, 31);
    const imps = game.state.units.filter(u => u.cls === 'imp');
    place(imps[0], 8, 3, 11); place(imps[1], 8, 5);
    const pyro = byCls('pyro');
    setActive(pyro);
    game.mode = 'ability';
    refreshRangeOverlay();
    game.cursor = { x: 8, y: 4 };
    game.mouse = { x: BOARD_X + 8.5 * TILE, y: BOARD_Y + 4.5 * TILE };
    pushLog(game.state, 'Bram hits Rust Brute for 6 (flanked).');
    pushLog(game.state, 'Hex Archer misses Wren — cover!');
    pushLog(game.state, 'Sella readies a Fireball…');
  } else if (kind === 'mid') {
    game.state = createBattle(game.campaign, 1, SEED);
    game.screen = 'battle';
    game.state.round = 4;
    place(byCls('knight'), 5, 4, 22); place(byCls('ranger'), 3, 2, 15);
    place(byCls('pyro'), 4, 6, 13); place(byCls('cleric'), 3, 5, 20); place(byCls('rogue'), 6, 5, 17);
    place(byCls('brute'), 7, 4, 18);
    const imps = game.state.units.filter(u => u.cls === 'imp');
    place(imps[0], 7, 3, 7); imps[0].burn = 1;
    place(imps[1], 8, 6, 12);
    const archers = game.state.units.filter(u => u.cls === 'hexarcher');
    place(archers[0], 9, 2); place(archers[1], 9, 7, 9);
    place(byCls('acolyte'), 10, 4, 16);
    const knight = byCls('knight');
    setActive(knight);
    game.mode = 'move';
    game.reachable = reachableTiles(game.state, knight);
    game.cursor = { x: 6, y: 4 };
    game.mouse = { x: BOARD_X + 6.5 * TILE, y: BOARD_Y + 4.5 * TILE };
    game.spentIds = new Set([byCls('rogue').id, byCls('ranger').id]);
    pushLog(game.state, 'Finn hits Cinder Imp for 12 CRIT! (flanked)');
    pushLog(game.state, 'Sella unleashes Fireball on 2 foes!');
    pushLog(game.state, 'Cinder Imp burns for 3.', 'burn');
    pushLog(game.state, 'Odile mends Bram for 11.', 'heal');
  } else if (kind === 'victory') {
    game.campaign.battleIndex = 2;
    game.campaign.totalRounds = 17;
    game.campaign.damageDealt = 486;
    game.campaign.unitsLost = 2;
    game.state = createBattle(game.campaign, 2, SEED);
    for (const u of game.state.units) if (u.side === 'enemy') { u.alive = false; u.hp = 0; }
    place(byCls('knight'), 7, 4, 14); place(byCls('ranger'), 5, 2, 9);
    place(byCls('pyro'), 5, 6, 6); place(byCls('cleric'), 4, 4, 18); place(byCls('rogue'), 8, 5, 11);
    game.state.phase = 'won';
    game.state.round = 6;
    game.screen = 'victory';
    setActive(byCls('knight'));
  } else {
    // title backdrop: battle I staged behind the panel
    game.state = createBattle(game.campaign, 0, SEED);
    game.screen = 'title';
    setActive(byCls('ranger'));
  }
  game.banner = null;
}

if (SHOT) {
  stageShot(SHOT);
} else {
  // Title screen over a staged first battle.
  game.state = createBattle(game.campaign, 0, SEED);
  game.screen = 'title';
}
requestAnimationFrame(frame);
