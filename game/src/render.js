// Canvas rendering: battlefield, terrain, unit silhouettes, range overlays,
// side panels (turn order, unit card, actions, log) and full-screen overlays.
// Pure drawing — main.js owns input and state transitions.

import { CLASSES, GRID_H, GRID_W, TERRAIN } from './data.js';
import { terrainCharAt, unitById } from './state.js';
import { tileHash } from './rng.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TILE = 60;
export const BOARD_X = 26;
export const BOARD_Y = 88;
export const PANEL_X = 770;
export const PANEL_W = 484;

export const tileToPx = (x, y) => ({ px: BOARD_X + x * TILE, py: BOARD_Y + y * TILE });
export const pxToTile = (px, py) => ({
  x: Math.floor((px - BOARD_X) / TILE),
  y: Math.floor((py - BOARD_Y) / TILE),
});

const INK = '#f3e9d2';
const DIM = '#b8a888';
const PANEL_BG = 'rgba(32,24,17,0.92)';
const PANEL_LINE = '#6b543a';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size = 15, color = INK, align = 'left', weight = '600') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawBackdrop(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#241a12');
  grad.addColorStop(0.55, '#1a130d');
  grad.addColorStop(1, '#120d09');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting embers over the whole scene.
  for (let i = 0; i < 42; i++) {
    const speed = 6 + tileHash(i, 3) * 14;
    const x = (tileHash(i, 1) * VIEW_W + Math.sin(time / 1600 + i) * 18) % VIEW_W;
    const y = VIEW_H - ((tileHash(i, 2) * VIEW_H + time / 1000 * speed) % VIEW_H);
    const r = 1 + tileHash(i, 4) * 2;
    ctx.fillStyle = `rgba(255,${150 + Math.floor(tileHash(i, 5) * 70)},60,${0.25 + tileHash(i, 6) * 0.4})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawTerrainTile(ctx, state, x, y) {
  const { px, py } = tileToPx(x, y);
  const ch = terrainCharAt(state, x, y);
  const checker = (x + y) % 2 === 0;
  const jitter = tileHash(x, y, state.battleIndex) * 0.08;

  const base = {
    '.': checker ? '#5d6b3f' : '#55653a',
    'f': checker ? '#42552f' : '#3c4e2b',
    'h': checker ? '#7a6a45' : '#72623f',
    '~': '#2e5d7a',
    '=': '#8a6b45',
    '#': '#4c463e',
    'r': checker ? '#6a5f4a' : '#625741',
  }[ch];
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = `rgba(255,240,200,${jitter})`;
  ctx.fillRect(px, py, TILE, TILE);

  if (ch === '.') {
    ctx.strokeStyle = 'rgba(30,42,18,0.5)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const gx = px + 8 + tileHash(x, y, i) * 44;
      const gy = py + 34 + tileHash(y, x, i) * 18;
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 7);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 8);
      ctx.stroke();
    }
  } else if (ch === 'f') {
    // Thornwood: three dark pines with ember-lit tips.
    const spots = [[16, 40, 15], [34, 30, 19], [46, 44, 13]];
    for (const [ox, oy, s] of spots) {
      ctx.fillStyle = '#241a10';
      ctx.fillRect(px + ox - 2, py + oy, 4, 9);
      ctx.fillStyle = '#2c4423';
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - s - 12);
      ctx.lineTo(px + ox - s * 0.62, py + oy + 2);
      ctx.lineTo(px + ox + s * 0.62, py + oy + 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#38562c';
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - s - 12);
      ctx.lineTo(px + ox - s * 0.34, py + oy - s * 0.3);
      ctx.lineTo(px + ox + s * 0.34, py + oy - s * 0.3);
      ctx.closePath(); ctx.fill();
    }
  } else if (ch === 'h') {
    ctx.fillStyle = 'rgba(60,48,28,0.55)';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 48); ctx.lineTo(px + 30, py + 16); ctx.lineTo(px + 54, py + 48);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9a8557';
    ctx.beginPath();
    ctx.moveTo(px + 22, py + 28); ctx.lineTo(px + 30, py + 16); ctx.lineTo(px + 38, py + 28);
    ctx.lineTo(px + 33, py + 25); ctx.lineTo(px + 30, py + 29); ctx.lineTo(px + 27, py + 25);
    ctx.closePath(); ctx.fill();
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(170,220,245,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 16 + tileHash(x, y, i) * 5;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + 20, wy - 5, px + 32, wy);
      ctx.quadraticCurveTo(px + 44, wy + 5, px + 54, wy);
      ctx.stroke();
    }
  } else if (ch === '=') {
    ctx.fillStyle = '#75582f';
    ctx.fillRect(px, py + 8, TILE, TILE - 16);
    ctx.strokeStyle = 'rgba(40,26,12,0.8)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px + i * 15, py + 8); ctx.lineTo(px + i * 15, py + TILE - 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#5d4423';
    ctx.fillRect(px, py + 4, TILE, 5);
    ctx.fillRect(px, py + TILE - 9, TILE, 5);
  } else if (ch === '#') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(px + 32, py + 52, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
    const grad = ctx.createLinearGradient(px + 14, py, px + 46, py);
    grad.addColorStop(0, '#6e675c'); grad.addColorStop(0.5, '#8d8577'); grad.addColorStop(1, '#575046');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(px + 18, py + 52); ctx.lineTo(px + 22, py + 12);
    ctx.lineTo(px + 34, py + 6); ctx.lineTo(px + 44, py + 16);
    ctx.lineTo(px + 42, py + 52);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(30,26,20,0.6)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px + 30, py + 14); ctx.lineTo(px + 27, py + 34); ctx.lineTo(px + 33, py + 46);
    ctx.stroke();
    ctx.fillStyle = '#ffb056';
    ctx.beginPath(); ctx.arc(px + 31, py + 24, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (ch === 'r') {
    for (let i = 0; i < 5; i++) {
      const rx = px + 10 + tileHash(x, y, i + 9) * 40;
      const ry = py + 16 + tileHash(y, x, i + 9) * 34;
      const s = 5 + tileHash(x, y, i + 20) * 7;
      ctx.fillStyle = i % 2 ? '#7d7260' : '#8d8170';
      ctx.beginPath();
      ctx.moveTo(rx - s, ry + s * 0.6); ctx.lineTo(rx - s * 0.3, ry - s * 0.7);
      ctx.lineTo(rx + s * 0.7, ry - s * 0.4); ctx.lineTo(rx + s, ry + s * 0.6);
      ctx.closePath(); ctx.fill();
    }
  }

  ctx.strokeStyle = 'rgba(20,14,8,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---- unit silhouettes -----------------------------------------------------
// Each class is drawn from simple shapes with a distinct outline; `f` flips
// the figure to face left for the enemy side.
function drawFigure(ctx, unit, cx, cy, scale, time) {
  const c = CLASSES[unit.cls];
  const f = unit.side === 'player' ? 1 : -1;
  const bob = Math.sin(time / 420 + unit.bobSeed) * 1.6;
  const big = unit.cls === 'brute' || unit.cls === 'king' ? 1.22 : 1;
  const s = scale * big;
  ctx.save();
  ctx.translate(cx + unit.lungeX, cy + bob + unit.lungeY);
  ctx.scale(f * s, s);

  // Shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 24, 17, 5.5, 0, 0, Math.PI * 2); ctx.fill();

  const robe = (color, w = 13, top = -6) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w, 24); ctx.quadraticCurveTo(-w - 2, 4, -6, top);
    ctx.lineTo(6, top); ctx.quadraticCurveTo(w + 2, 4, w, 24);
    ctx.closePath(); ctx.fill();
  };
  const head = (skin = '#e8c39a', y = -14, r = 7) => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, y, r, 0, Math.PI * 2); ctx.fill();
  };
  const eye = (x = 3, y = -14) => {
    ctx.fillStyle = '#1c1410';
    ctx.beginPath(); ctx.arc(x, y, 1.3, 0, Math.PI * 2); ctx.fill();
  };

  switch (unit.cls) {
    case 'knight': {
      robe(c.dark, 12);
      ctx.fillStyle = '#aebfd4'; // breastplate
      ctx.beginPath();
      ctx.moveTo(-9, 16); ctx.lineTo(-8, -8); ctx.lineTo(8, -8); ctx.lineTo(9, 16);
      ctx.quadraticCurveTo(0, 20, -9, 16); ctx.fill();
      ctx.fillStyle = c.color; ctx.fillRect(-8, 2, 16, 3);
      head('#d9b48c');
      ctx.fillStyle = '#c7d3e4'; // helm
      ctx.beginPath(); ctx.arc(0, -16, 8, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8, -17, 16, 3);
      ctx.fillStyle = '#3f74b8'; // plume
      ctx.beginPath();
      ctx.moveTo(-2, -24); ctx.quadraticCurveTo(-13, -26, -15, -17);
      ctx.quadraticCurveTo(-8, -19, -3, -18); ctx.closePath(); ctx.fill();
      eye();
      // Tower shield on the front arm.
      ctx.fillStyle = '#31517d';
      ctx.beginPath();
      ctx.moveTo(9, -6); ctx.lineTo(19, -6); ctx.lineTo(19, 12);
      ctx.quadraticCurveTo(14, 20, 9, 12); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#d9b45c'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#d9b45c';
      ctx.beginPath(); ctx.arc(14, 3, 3, 0, Math.PI * 2); ctx.fill();
      // Sword raised behind.
      ctx.strokeStyle = '#e8eef6'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-9, -4); ctx.lineTo(-17, -20); ctx.stroke();
      ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-11, -1); ctx.lineTo(-7, -7); ctx.stroke();
      break;
    }
    case 'ranger': {
      robe(c.dark, 11);
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.moveTo(-8, 18); ctx.lineTo(-5, -8); ctx.lineTo(5, -8); ctx.lineTo(8, 18);
      ctx.closePath(); ctx.fill();
      head();
      ctx.fillStyle = '#2f4a1e'; // hood
      ctx.beginPath();
      ctx.moveTo(-8, -8); ctx.quadraticCurveTo(-9, -24, 1, -25);
      ctx.quadraticCurveTo(10, -22, 8, -8); ctx.quadraticCurveTo(0, -13, -8, -8);
      ctx.fill();
      eye();
      // Longbow held forward, arrow nocked.
      ctx.strokeStyle = '#7a5228'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(12, -2, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,230,210,0.85)'; ctx.lineWidth = 1.2;
      const bx = 12 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
      ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(6, -2); ctx.lineTo(bx, -2 + by); ctx.stroke();
      ctx.strokeStyle = '#d9c9a8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(24, -2); ctx.stroke();
      ctx.fillStyle = '#e8eef6';
      ctx.beginPath(); ctx.moveTo(24, -4.5); ctx.lineTo(29, -2); ctx.lineTo(24, 0.5); ctx.fill();
      break;
    }
    case 'pyro': {
      robe('#8a3c14', 13);
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.moveTo(-7, 20); ctx.lineTo(-4, -8); ctx.lineTo(4, -8); ctx.lineTo(7, 20);
      ctx.closePath(); ctx.fill();
      head();
      ctx.fillStyle = '#5e2a10'; // pointed hat
      ctx.beginPath();
      ctx.moveTo(-11, -18); ctx.lineTo(13, -18); ctx.lineTo(3, -36);
      ctx.quadraticCurveTo(0, -26, -3, -18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffb056'; ctx.fillRect(-11, -20, 24, 3.4);
      eye();
      // Staff with a burning orb.
      ctx.strokeStyle = '#5d4423'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(13, 22); ctx.lineTo(15, -16); ctx.stroke();
      const flicker = 1 + Math.sin(time / 90 + unit.bobSeed) * 0.18;
      const grad = ctx.createRadialGradient(15, -21, 1, 15, -21, 10 * flicker);
      grad.addColorStop(0, '#fff3c4'); grad.addColorStop(0.45, '#ffb056'); grad.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(15, -21, 10 * flicker, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'cleric': {
      robe('#e8ddc0', 12);
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.moveTo(-6, 20); ctx.lineTo(-4, -8); ctx.lineTo(4, -8); ctx.lineTo(6, 20);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b8923f'; ctx.fillRect(-6, 6, 12, 3);
      head();
      ctx.fillStyle = '#f4ecd4'; // mitre
      ctx.beginPath();
      ctx.moveTo(-7, -16); ctx.quadraticCurveTo(-6, -30, 0, -33);
      ctx.quadraticCurveTo(6, -30, 7, -16); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#b8923f'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#b8923f';
      ctx.fillRect(-1, -29, 2, 8); ctx.fillRect(-3.4, -26.4, 6.8, 2);
      eye();
      // Lantern staff.
      ctx.strokeStyle = '#7a5c2e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(13, 22); ctx.lineTo(14, -14); ctx.stroke();
      ctx.strokeStyle = '#b8923f'; ctx.lineWidth = 1.8;
      ctx.strokeRect(9, -24, 10, 12);
      const glow = ctx.createRadialGradient(14, -18, 1, 14, -18, 11);
      glow.addColorStop(0, 'rgba(255,240,190,0.95)'); glow.addColorStop(1, 'rgba(255,200,90,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(14, -18, 11, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'rogue': {
      ctx.translate(0, 3);
      robe(c.dark, 11, -2);
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.moveTo(-7, 18); ctx.lineTo(-4, -6); ctx.lineTo(5, -6); ctx.lineTo(8, 18);
      ctx.closePath(); ctx.fill();
      head('#d9b48c', -11);
      ctx.fillStyle = '#37244d'; // deep hood + mask
      ctx.beginPath();
      ctx.moveTo(-8, -6); ctx.quadraticCurveTo(-10, -22, 2, -23);
      ctx.quadraticCurveTo(11, -20, 8, -6); ctx.quadraticCurveTo(0, -11, -8, -6);
      ctx.fill();
      ctx.fillRect(-2, -10, 9, 5);
      eye(4, -12);
      // Twin daggers, one forward one back.
      ctx.strokeStyle = '#e8eef6'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(19, -3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8, 4); ctx.lineTo(-16, 10); ctx.stroke();
      break;
    }
    case 'imp': {
      robe('#7a3418', 10, -2);
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.ellipse(0, 6, 8, 12, 0, 0, Math.PI * 2); ctx.fill();
      head('#e07a4a', -10, 7.5);
      ctx.fillStyle = '#f2d38a'; // horns
      ctx.beginPath();
      ctx.moveTo(-6, -15); ctx.quadraticCurveTo(-13, -24, -8, -27);
      ctx.quadraticCurveTo(-4, -21, -2, -16); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(6, -15); ctx.quadraticCurveTo(13, -24, 8, -27);
      ctx.quadraticCurveTo(4, -21, 2, -16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath(); ctx.arc(3, -11, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f2d38a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(1, -5); ctx.lineTo(4, -2); ctx.lineTo(7, -5); ctx.stroke();
      // Little pitchfork.
      ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(12, 20); ctx.lineTo(14, -12); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(10, -12); ctx.lineTo(10, -19);
      ctx.moveTo(14, -12); ctx.lineTo(14, -20);
      ctx.moveTo(18, -12); ctx.lineTo(18, -19);
      ctx.stroke();
      // Tail.
      ctx.strokeStyle = '#c25a30'; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-8, 16); ctx.quadraticCurveTo(-18, 14, -17, 4);
      ctx.stroke();
      ctx.fillStyle = '#ffb056';
      ctx.beginPath(); ctx.moveTo(-17, -2); ctx.lineTo(-13.5, 5); ctx.lineTo(-20.5, 5); ctx.fill();
      break;
    }
    case 'brute': {
      robe('#8a4a38', 15, -4);
      ctx.fillStyle = '#b07a5e';
      ctx.beginPath();
      ctx.moveTo(-13, 20); ctx.lineTo(-11, -10); ctx.lineTo(11, -10); ctx.lineTo(13, 20);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6e4638'; ctx.fillRect(-11, 4, 22, 5);
      // Huge pauldrons.
      for (const sx of [-14, 14]) {
        ctx.fillStyle = '#a06a52';
        ctx.beginPath(); ctx.arc(sx, -8, 9, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#c9c9c9';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(sx + i * 6 - 2.4, -15); ctx.lineTo(sx + i * 6, -22); ctx.lineTo(sx + i * 6 + 2.4, -15);
          ctx.fill();
        }
      }
      head('#c98f6a', -15, 7);
      ctx.fillStyle = '#3a2a20'; ctx.fillRect(-7, -20, 14, 5); // iron brow band
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath(); ctx.arc(3, -14, 1.6, 0, Math.PI * 2); ctx.fill();
      // Massive maul.
      ctx.strokeStyle = '#5d4423'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(15, 18); ctx.lineTo(20, -14); ctx.stroke();
      ctx.fillStyle = '#7d7260';
      ctx.save(); ctx.translate(21, -18); ctx.rotate(0.5);
      ctx.fillRect(-6, -8, 13, 16); ctx.restore();
      break;
    }
    case 'hexarcher': {
      robe(c.dark, 11);
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.moveTo(-7, 18); ctx.lineTo(-4, -8); ctx.lineTo(5, -8); ctx.lineTo(8, 18);
      ctx.closePath(); ctx.fill();
      head('#d8c8d8');
      ctx.fillStyle = '#40203a';
      ctx.beginPath();
      ctx.moveTo(-8, -8); ctx.quadraticCurveTo(-9, -25, 2, -26);
      ctx.quadraticCurveTo(11, -22, 8, -8); ctx.quadraticCurveTo(0, -13, -8, -8);
      ctx.fill();
      ctx.fillStyle = '#ff7ad9';
      ctx.beginPath(); ctx.arc(3, -14, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a2436'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(12, -2, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,160,230,0.8)'; ctx.lineWidth = 1.2;
      const bx = 12 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
      ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(6, -2); ctx.lineTo(bx, -2 + by); ctx.stroke();
      ctx.strokeStyle = '#c9a7d9'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(24, -2); ctx.stroke();
      ctx.fillStyle = '#ff7ad9';
      ctx.beginPath(); ctx.moveTo(24, -4.5); ctx.lineTo(29, -2); ctx.lineTo(24, 0.5); ctx.fill();
      break;
    }
    case 'acolyte': {
      robe('#1f3d38', 12);
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.moveTo(-6, 20); ctx.lineTo(-4, -8); ctx.lineTo(4, -8); ctx.lineTo(6, 20);
      ctx.closePath(); ctx.fill();
      head('#e8e4d8', -14, 7);
      ctx.fillStyle = '#14201e'; // hood shadow + skull eyes
      ctx.beginPath();
      ctx.moveTo(-8, -10); ctx.quadraticCurveTo(-9, -26, 1, -27);
      ctx.quadraticCurveTo(10, -23, 8, -10); ctx.quadraticCurveTo(0, -15, -8, -10);
      ctx.fill();
      ctx.fillStyle = '#7ae8d4';
      ctx.beginPath(); ctx.arc(3.4, -14, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-2.4, -14, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a5c54'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(13, 22); ctx.lineTo(14, -16); ctx.stroke();
      ctx.fillStyle = '#e8e4d8'; // skull atop staff
      ctx.beginPath(); ctx.arc(14, -20, 5.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#14201e';
      ctx.beginPath(); ctx.arc(12.4, -20.6, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(15.8, -20.6, 1.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'king': {
      // Tattered cape behind.
      ctx.fillStyle = '#33240f';
      ctx.beginPath();
      ctx.moveTo(-8, -12); ctx.quadraticCurveTo(-24, 4, -19, 25);
      ctx.lineTo(-12, 20); ctx.lineTo(-9, 26); ctx.lineTo(-4, 18);
      ctx.lineTo(-3, -8); ctx.closePath(); ctx.fill();
      robe('#4a3510', 14);
      ctx.fillStyle = '#6e5320';
      ctx.beginPath();
      ctx.moveTo(-10, 20); ctx.lineTo(-8, -10); ctx.lineTo(8, -10); ctx.lineTo(10, 20);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.color; ctx.fillRect(-8, 0, 16, 3.4);
      head('#e8e0cc', -16, 7.4);
      ctx.fillStyle = '#20180c'; // hollow eyes
      ctx.beginPath(); ctx.arc(3.2, -16, 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-2.6, -16, 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb056';
      ctx.beginPath(); ctx.arc(3.2, -16, 0.8, 0, Math.PI * 2); ctx.fill();
      // Crown.
      ctx.fillStyle = '#e8bc4a';
      ctx.beginPath();
      ctx.moveTo(-8, -21); ctx.lineTo(-8, -30); ctx.lineTo(-4, -24);
      ctx.lineTo(0, -32); ctx.lineTo(4, -24); ctx.lineTo(8, -30); ctx.lineTo(8, -21);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c23b2e';
      ctx.beginPath(); ctx.arc(0, -23.4, 1.8, 0, Math.PI * 2); ctx.fill();
      // Greatsword point-down in both hands.
      ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.moveTo(15, -12); ctx.lineTo(15, 16); ctx.stroke();
      ctx.fillStyle = '#dfe6ee';
      ctx.beginPath(); ctx.moveTo(12.6, 16); ctx.lineTo(17.4, 16); ctx.lineTo(15, 23); ctx.fill();
      ctx.strokeStyle = '#b8923f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(9, -10); ctx.lineTo(21, -10); ctx.stroke();
      break;
    }
    default: {
      robe(c.dark, 12);
      head();
      eye();
    }
  }
  ctx.restore();
}

function drawUnit(ctx, state, unit, view, time) {
  const cx = BOARD_X + (unit.px + 0.5) * TILE;
  const cy = BOARD_Y + (unit.py + 0.5) * TILE + 2;
  const isActive = state.activeId === unit.id;
  const isSelected = view.selectedId === unit.id;

  // Team ring under the figure.
  ctx.strokeStyle = unit.side === 'player' ? 'rgba(110,180,255,0.9)' : 'rgba(255,105,85,0.9)';
  ctx.lineWidth = isActive ? 3.4 : 2.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 24, 20, 7, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (isActive) {
    const pulse = 0.5 + Math.sin(time / 240) * 0.5;
    ctx.strokeStyle = `rgba(255,220,130,${0.45 + pulse * 0.5})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 24, 24 + pulse * 3, 8.6 + pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Bouncing marker above the active unit.
    const my = cy - 52 + Math.sin(time / 260) * 3.4;
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.moveTo(cx - 7, my); ctx.lineTo(cx + 7, my); ctx.lineTo(cx, my + 10);
    ctx.closePath(); ctx.fill();
  }
  if (isSelected && !isActive) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.ellipse(cx, cy + 24, 23, 8.4, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }

  const spent = unit.side === 'player' && view.spentIds && view.spentIds.has(unit.id);
  ctx.save();
  if (spent && !isActive) ctx.globalAlpha = 0.55;
  drawFigure(ctx, unit, cx, cy, 1, time);
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(cx, cy, 17, 26, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // HP bar.
  const bw = 42, bx = cx - bw / 2, by = cy - 42;
  ctx.fillStyle = 'rgba(10,8,6,0.78)';
  rr(ctx, bx - 1.5, by - 1.5, bw + 3, 8, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#7ec850' : frac > 0.25 ? '#e8b13c' : '#e0523c';
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 5, 2.4); ctx.fill(); }
  text(ctx, `${unit.hp}`, cx, by - 8, 11.5, '#fff', 'center', '700');

  // Status pips.
  let pipX = cx - 14;
  if (unit.burn > 0) {
    ctx.fillStyle = '#ff7a30';
    ctx.beginPath(); ctx.arc(pipX, by + 13, 5.4, 0, Math.PI * 2); ctx.fill();
    text(ctx, '🔥'.length ? 'B' : 'B', pipX, by + 13.4, 8.5, '#fff', 'center', '800');
    pipX += 13;
  }
  if (unit.stunned) {
    ctx.fillStyle = '#e8c83c';
    ctx.beginPath(); ctx.arc(pipX, by + 13, 5.4, 0, Math.PI * 2); ctx.fill();
    text(ctx, 'S', pipX, by + 13.4, 8.5, '#4a3808', 'center', '800');
  }
}

export function drawBoard(ctx, view, time) {
  const state = view.state;
  // Board frame.
  ctx.fillStyle = '#2a1f14';
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, GRID_W * TILE + 16, GRID_H * TILE + 16, 10); ctx.fill();
  ctx.strokeStyle = PANEL_LINE; ctx.lineWidth = 2; ctx.stroke();

  for (let y = 0; y < GRID_H; y++)
    for (let x = 0; x < GRID_W; x++) drawTerrainTile(ctx, state, x, y);

  // Movement range overlay.
  if (view.reachable) {
    for (const node of view.reachable.values()) {
      if (node.x === view.activeUnit?.x && node.y === view.activeUnit?.y) continue;
      const { px, py } = tileToPx(node.x, node.y);
      ctx.fillStyle = 'rgba(90,170,255,0.22)';
      ctx.fillRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
      ctx.strokeStyle = 'rgba(160,215,255,0.75)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  }
  // Attack / ability range overlay.
  if (view.rangeOverlay) {
    for (const t of view.rangeOverlay) {
      const { px, py } = tileToPx(t.x, t.y);
      ctx.fillStyle = view.rangeKind === 'heal' ? 'rgba(110,230,150,0.20)' : 'rgba(255,90,70,0.20)';
      ctx.fillRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
      ctx.strokeStyle = view.rangeKind === 'heal' ? 'rgba(160,255,190,0.8)' : 'rgba(255,150,130,0.85)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  }
  // Blast footprint preview.
  if (view.blastPreview) {
    for (const t of view.blastPreview) {
      const { px, py } = tileToPx(t.x, t.y);
      ctx.fillStyle = 'rgba(255,160,60,0.45)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  // Path preview dots.
  if (view.pathPreview && view.pathPreview.length > 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const step of view.pathPreview.slice(1)) {
      const { px, py } = tileToPx(step.x, step.y);
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 4.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Hover / keyboard cursor.
  if (view.cursor) {
    const { px, py } = tileToPx(view.cursor.x, view.cursor.y);
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 2.6;
    const c = 13;
    for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + TILE, py, -1, 1], [px, py + TILE, 1, -1], [px + TILE, py + TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * c);
      ctx.stroke();
    }
  }

  const sorted = state.units.filter(u => u.alive).slice().sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, state, unit, view, time);

  // Projectiles.
  for (const p of view.projectiles || []) {
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r || 3.4, 0, Math.PI * 2); ctx.fill();
  }
  // Particles.
  for (const p of view.particles || []) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floating combat text.
  for (const fl of view.floaters || []) {
    ctx.globalAlpha = Math.min(1, fl.life * 1.6);
    ctx.font = `800 ${fl.size}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,6,4,0.85)';
    ctx.strokeText(fl.text, fl.x, fl.y);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x, fl.y);
  }
  ctx.globalAlpha = 1;
}

export function drawTopBar(ctx, view) {
  const state = view.state;
  ctx.fillStyle = 'rgba(24,17,11,0.94)';
  ctx.fillRect(0, 0, VIEW_W, 62);
  ctx.strokeStyle = PANEL_LINE; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, 62); ctx.lineTo(VIEW_W, 62); ctx.stroke();

  // Banner emblem.
  ctx.fillStyle = '#7a2e22';
  ctx.beginPath();
  ctx.moveTo(26, 10); ctx.lineTo(52, 10); ctx.lineTo(52, 40); ctx.lineTo(39, 32); ctx.lineTo(26, 40);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#d9b45c'; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, '♜', 39, 24, 19, '#f2d38a', 'center', '700');

  text(ctx, 'THORNBANNER TACTICS', 66, 22, 21, '#f2d38a', 'left', '800');
  text(ctx, state.def.name, 66, 46, 14.5, DIM, 'left', '600');

  const foes = state.units.filter(u => u.alive && u.side === 'enemy').length;
  const allies = state.units.filter(u => u.alive && u.side === 'player').length;
  text(ctx, `Round ${state.round}`, 560, 22, 18, INK, 'center', '700');
  text(ctx, state.def.objective, 560, 46, 13.5, DIM, 'center', '600');
  text(ctx, `Banner ${allies}  ·  Foes ${foes}`, 1010, 22, 17, INK, 'center', '700');
  text(ctx, `Battle ${state.battleIndex + 1} of 3`, 1010, 46, 13.5, DIM, 'center', '600');
}

function drawTurnOrder(ctx, view, y) {
  const state = view.state;
  text(ctx, 'TURN ORDER', PANEL_X + 16, y + 12, 13, '#d9b45c', 'left', '800');
  const ids = [state.activeId, ...state.queue].filter(id => id != null);
  const shown = ids.slice(0, 8);
  const chipW = 51, gap = 4;
  shown.forEach((id, i) => {
    const u = unitById(state, id);
    if (!u) return;
    const x = PANEL_X + 14 + i * (chipW + gap);
    const active = i === 0;
    ctx.fillStyle = active ? 'rgba(122,84,32,0.95)' : 'rgba(46,36,24,0.92)';
    rr(ctx, x, y + 24, chipW, 62, 7); ctx.fill();
    ctx.strokeStyle = active ? '#ffd97a' : (u.side === 'player' ? '#4a74a8' : '#a84a3a');
    ctx.lineWidth = active ? 2.6 : 1.6;
    ctx.stroke();
    ctx.save();
    ctx.beginPath(); rr(ctx, x + 2, y + 26, chipW - 4, 40, 5); ctx.clip();
    drawFigure(ctx, u, x + chipW / 2, y + 52, 0.62, 0);
    ctx.restore();
    text(ctx, u.shortName.split(' ').pop().slice(0, 7), x + chipW / 2, y + 76, 10.5, INK, 'center', '700');
    // mini HP
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x + 5, y + 66, chipW - 10, 3.4);
    ctx.fillStyle = frac > 0.5 ? '#7ec850' : frac > 0.25 ? '#e8b13c' : '#e0523c';
    ctx.fillRect(x + 5, y + 66, (chipW - 10) * frac, 3.4);
  });
  if (ids.length > shown.length) {
    text(ctx, `+${ids.length - shown.length}`, PANEL_X + 14 + shown.length * (chipW + gap) + 8, y + 55, 13, DIM, 'left', '700');
  }
  return y + 96;
}

function drawUnitCard(ctx, view, y) {
  const u = view.cardUnit;
  ctx.fillStyle = PANEL_BG;
  rr(ctx, PANEL_X + 8, y, PANEL_W - 16, 148, 9); ctx.fill();
  ctx.strokeStyle = PANEL_LINE; ctx.lineWidth = 1.6; ctx.stroke();
  if (!u) {
    text(ctx, 'Select a unit to inspect it.', PANEL_X + 24, y + 30, 15, DIM);
    return y + 156;
  }
  const c = CLASSES[u.cls];
  // Portrait.
  ctx.save();
  ctx.beginPath(); rr(ctx, PANEL_X + 18, y + 12, 76, 96, 8); ctx.clip();
  const grad = ctx.createLinearGradient(0, y, 0, y + 120);
  grad.addColorStop(0, u.side === 'player' ? '#33455e' : '#5e332c');
  grad.addColorStop(1, '#1c150e');
  ctx.fillStyle = grad;
  ctx.fillRect(PANEL_X + 18, y + 12, 76, 96);
  drawFigure(ctx, u, PANEL_X + 56, y + 72, 1.12, view.time);
  ctx.restore();
  ctx.strokeStyle = u.side === 'player' ? '#4a74a8' : '#a84a3a';
  ctx.lineWidth = 2;
  rr(ctx, PANEL_X + 18, y + 12, 76, 96, 8); ctx.stroke();

  const tx = PANEL_X + 108;
  text(ctx, u.name, tx, y + 24, 18.5, INK, 'left', '800');
  text(ctx, `${c.name} · ${u.side === 'player' ? 'Thornbanner' : 'Hollow Court'}`, tx, y + 45, 13, DIM);
  // HP bar with numbers.
  const bw = 330;
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  rr(ctx, tx, y + 56, bw, 15, 4); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#7ec850' : frac > 0.25 ? '#e8b13c' : '#e0523c';
  if (frac > 0) { rr(ctx, tx + 1.5, y + 57.5, (bw - 3) * frac, 12, 3.4); ctx.fill(); }
  text(ctx, `${u.hp} / ${u.maxHp} HP`, tx + bw / 2, y + 64, 12.5, '#fff', 'center', '800');

  const range = u.rangeMin === u.rangeMax ? `${u.rangeMax}` : `${u.rangeMin}–${u.rangeMax}`;
  text(ctx, `⚔ ${u.atk}${u.magic ? ' magic' : ''}    🛡 ${u.def}    👢 ${u.move}    ◎ range ${range}    ⚡ ${u.speed}    ✦ crit ${u.crit}%`,
    tx, y + 88, 14.5, INK, 'left', '600');
  const terrain = TERRAIN[terrainCharAt(view.state, u.x, u.y)];
  let status = `On ${terrain.name}${terrain.cover ? ` (cover −${terrain.cover}% to be hit)` : ''}${terrain.high ? ' (high ground)' : ''}`;
  if (u.burn > 0) status += ` · Burning ${u.burn}`;
  if (u.stunned) status += ' · Stunned';
  text(ctx, status, tx, y + 110, 13, '#e8c98a');
  text(ctx, c.blurb, tx, y + 131, 12.5, DIM, 'left', 'italic 600');
  return y + 156;
}

export function drawButtons(ctx, view) {
  for (const b of view.buttons) {
    const hover = view.hoverButton === b.id;
    ctx.fillStyle = !b.enabled ? 'rgba(52,42,30,0.85)'
      : b.primary ? (hover ? '#a86a28' : '#8a5520')
      : hover ? 'rgba(96,72,44,0.97)' : 'rgba(62,48,32,0.95)';
    rr(ctx, b.x, b.y, b.w, b.h, 8); ctx.fill();
    ctx.strokeStyle = b.active ? '#ffd97a' : PANEL_LINE;
    ctx.lineWidth = b.active ? 2.6 : 1.6;
    ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + (b.sub ? b.h / 2 - 9 : b.h / 2),
      b.fontSize || 15.5, b.enabled ? INK : '#8a7a62', 'center', '700');
    if (b.sub) {
      text(ctx, b.sub, b.x + b.w / 2, b.y + b.h / 2 + 11, 11.5,
        b.enabled ? '#d9c9a8' : '#77694f', 'center', '600');
    }
  }
}

function drawLog(ctx, view, y, h) {
  ctx.fillStyle = 'rgba(24,18,12,0.9)';
  rr(ctx, PANEL_X + 8, y, PANEL_W - 16, h, 9); ctx.fill();
  ctx.strokeStyle = PANEL_LINE; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, 'BATTLE LOG', PANEL_X + 22, y + 15, 12, '#d9b45c', 'left', '800');
  const colors = {
    info: DIM, hit: INK, crit: '#ffd97a', miss: '#9a8a72', death: '#ff9a85',
    heal: '#9fe8a8', ability: '#c9a7eb', warn: '#ffb056', burn: '#ff9a5c',
  };
  const lines = view.state.log.slice(-6);
  lines.forEach((entry, i) => {
    text(ctx, entry.text, PANEL_X + 22, y + 38 + i * 19, 13.5,
      colors[entry.kind] || INK, 'left', i === lines.length - 1 ? '700' : '600');
  });
}

export function drawSidePanel(ctx, view) {
  ctx.fillStyle = 'rgba(20,15,10,0.72)';
  rr(ctx, PANEL_X, 76, PANEL_W, 556, 12); ctx.fill();
  ctx.strokeStyle = PANEL_LINE; ctx.lineWidth = 1.6; ctx.stroke();
  let y = drawTurnOrder(ctx, view, 84);
  y = drawUnitCard(ctx, view, y + 4);
  // Action buttons are positioned by main.js starting here.
  drawButtons(ctx, view);
  drawLog(ctx, view, 478, 146);
}

export function drawHintBar(ctx, view) {
  ctx.fillStyle = 'rgba(24,17,11,0.92)';
  rr(ctx, BOARD_X - 8, 640, GRID_W * TILE + 16, 68, 9); ctx.fill();
  ctx.strokeStyle = PANEL_LINE; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, view.hint || '', BOARD_X + 8, 662, 16, '#ffe9a8', 'left', '700');
  text(ctx, view.hintSub || 'Click a blue tile to move · click a foe in range to attack · Space = wait · H = help · M = mute',
    BOARD_X + 8, 688, 13, DIM, 'left', '600');
}

export function drawPreviewBox(ctx, view) {
  const p = view.preview;
  if (!p) return;
  const w = 268, h = 118;
  const x = Math.max(14, Math.min(p.x, 486));
  const y = Math.min(p.y, VIEW_H - h - 14);
  ctx.fillStyle = 'rgba(26,19,12,0.96)';
  rr(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = '#d9b45c'; ctx.lineWidth = 1.8; ctx.stroke();
  text(ctx, p.title, x + 14, y + 20, 15.5, INK, 'left', '800');
  p.lines.forEach((line, i) => {
    text(ctx, line, x + 14, y + 44 + i * 19, 13.5, i === 0 ? '#ffd97a' : DIM, 'left', '600');
  });
}

export function drawBanner(ctx, view) {
  if (!view.banner) return;
  const { text: label, sub, alpha } = view.banner;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(16,11,7,0.72)';
  ctx.fillRect(0, 300, VIEW_W, 104);
  ctx.strokeStyle = '#d9b45c'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, 300); ctx.lineTo(VIEW_W, 300); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 404); ctx.lineTo(VIEW_W, 404); ctx.stroke();
  text(ctx, label, VIEW_W / 2, sub ? 338 : 352, 40, '#f2d38a', 'center', '800');
  if (sub) text(ctx, sub, VIEW_W / 2, 376, 17, INK, 'center', '600');
  ctx.restore();
}

function overlayPanel(ctx, w, h) {
  const x = (VIEW_W - w) / 2, y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(10,7,5,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(34,25,16,0.97)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#d9b45c'; ctx.lineWidth = 2.2; ctx.stroke();
  return { x, y };
}

export function drawTitle(ctx, view) {
  // A staged battle glows behind the title panel.
  drawBoard(ctx, view, view.time);
  const { x, y } = overlayPanel(ctx, 640, 540);
  ctx.fillStyle = '#7a2e22';
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2 - 30, y + 34); ctx.lineTo(VIEW_W / 2 + 30, y + 34);
  ctx.lineTo(VIEW_W / 2 + 30, y + 104); ctx.lineTo(VIEW_W / 2, y + 88);
  ctx.lineTo(VIEW_W / 2 - 30, y + 104); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#d9b45c'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '♜', VIEW_W / 2, y + 66, 42, '#f2d38a', 'center', '700');
  text(ctx, 'THORNBANNER', VIEW_W / 2, y + 148, 52, '#f2d38a', 'center', '800');
  text(ctx, 'T A C T I C S', VIEW_W / 2, y + 190, 24, INK, 'center', '700');
  const lines = [
    'The Hollow King has risen from his barrow, and five souls',
    'carry the thorn banner against his court. Three battles:',
    'a river ford, a thornwood ambush, and the Hollow Throne.',
    '',
    'Every unit acts in initiative order — move, then strike,',
    'mend, burn or vanish. Forest gives cover, hills give range,',
    'flanked foes fall fast. Preview every blow before you commit.',
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, y + 232 + i * 24, 16.5, DIM, 'center', '600'));
  drawButtons(ctx, view);
  text(ctx, 'Keyboard + mouse · fully offline', VIEW_W / 2, y + 516, 13, '#8a7a62', 'center', '600');
}

export function drawHelp(ctx, view) {
  const { x, y } = overlayPanel(ctx, 760, 560);
  text(ctx, 'HOW TO PLAY', VIEW_W / 2, y + 42, 30, '#f2d38a', 'center', '800');
  const rows = [
    ['Turn order', 'Units act fastest-first each round. The strip at top-right shows who is next.'],
    ['Move + act', 'On a hero\u2019s turn: click a blue tile to move, then attack, use an ability, or Wait.'],
    ['Preview', 'Hover a foe in red range to see hit chance, damage and crit before committing.'],
    ['Cover', 'Thornwood and rubble cut ranged hit chance by 20/15%. Hills grant +1 range feel:'],
    ['', '+10% hit for archers and mages, and foes shooting uphill suffer −10%.'],
    ['Flanking', 'Attack a foe with an ally beside it: +10% hit. Finn\u2019s flanked strikes deal +50%.'],
    ['Abilities', 'Shield Slam stuns · Thorn Volley & Fireball splash 3×3 · Mend heals ·'],
    ['', 'Shadowstep teleports, then Finn may still attack. Cooldowns tick each turn.'],
    ['Status', 'Burn deals 3 at turn start. Stunned units lose their turn.'],
    ['Keys', 'Arrows/WASD cursor · Enter confirm · Esc cancel · Space wait · 1–2 actions'],
    ['', 'H help · M mute · R restart battle'],
    ['Campaign', 'Win all three battles. Heroes heal most wounds between battles;'],
    ['', 'the fallen return at 60% health. Lose everyone and the banner falls.'],
  ];
  rows.forEach(([head, body], i) => {
    if (head) text(ctx, head, x + 44, y + 92 + i * 31, 15.5, '#e8c98a', 'left', '800');
    text(ctx, body, x + 176, y + 92 + i * 31, 15, INK, 'left', '600');
  });
  drawButtons(ctx, view);
}

export function drawEndScreen(ctx, view) {
  drawBoard(ctx, view, view.time);
  const won = view.screen === 'victory';
  const { x, y } = overlayPanel(ctx, 620, 470);
  text(ctx, won ? '♛' : '♜', VIEW_W / 2, y + 66, 54, won ? '#f2d38a' : '#9a8a72', 'center', '700');
  text(ctx, won ? 'THE BANNER STANDS' : 'THE BANNER FALLS', VIEW_W / 2, y + 128, 38,
    won ? '#f2d38a' : '#e8a898', 'center', '800');
  const lines = won
    ? ['The Hollow King crumbles to grave-dust, and the thorn',
       'banner flies over the vale once more.']
    : ['The Hollow Court keeps the vale tonight.',
       'Gather the banner and try again, commander.'];
  lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, y + 168 + i * 25, 16.5, DIM, 'center', '600'));
  const stats = view.endStats || [];
  stats.forEach(([label, value], i) => {
    const sy = y + 238 + i * 30;
    text(ctx, label, VIEW_W / 2 - 150, sy, 16, DIM, 'left', '600');
    text(ctx, value, VIEW_W / 2 + 150, sy, 16.5, INK, 'right', '800');
  });
  drawButtons(ctx, view);
}

export function drawInterlude(ctx, view) {
  drawBoard(ctx, view, view.time);
  const { x, y } = overlayPanel(ctx, 600, 380);
  text(ctx, 'VICTORY', VIEW_W / 2, y + 64, 40, '#f2d38a', 'center', '800');
  text(ctx, view.interludeText || '', VIEW_W / 2, y + 112, 17, INK, 'center', '600');
  const lines = [
    'The banner rests. Wounds are bound — heroes recover',
    'most of their lost health, and the fallen rise at 60%.',
    '',
    view.nextBattleName || '',
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, y + 152 + i * 26, 16, DIM, 'center', '600'));
  drawButtons(ctx, view);
}
