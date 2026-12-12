import { T, TILE, SOLID, DAY_LENGTH, CYCLE } from './constants.js';

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export class Renderer {
  constructor(canvas, minimap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mm = minimap;
    this.mmx = minimap.getContext('2d');
    this.dark = document.createElement('canvas');
    this.dctx = this.dark.getContext('2d');
    this.zoom = 2;
    this.cam = { x: 0, y: 0 };
    this.rain = [];
    this.stars = [];
    for (let i = 0; i < 90; i++) {
      this.stars.push({ x: Math.random(), y: Math.random() * 0.6, s: Math.random() * 1.6 + 0.4 });
    }
    this.clouds = [];
    for (let i = 0; i < 8; i++) {
      this.clouds.push({ x: Math.random() * 2000, y: 40 + Math.random() * 140, s: 0.6 + Math.random() * 1.4, v: 6 + Math.random() * 10 });
    }
    this.mmTimer = 0;
    this.resize();
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    this.dark.width = this.canvas.width;
    this.dark.height = this.canvas.height;
    this.zoom = window.innerHeight > 860 ? 2 : window.innerHeight > 480 ? 1.5 : 1;
  }

  dayFactor(time) {
    const t2 = time % CYCLE;
    let f;
    if (t2 < 14) f = t2 / 14;
    else if (t2 < DAY_LENGTH - 14) f = 1;
    else if (t2 < DAY_LENGTH) f = 1 - (t2 - (DAY_LENGTH - 14)) / 14;
    else if (t2 < DAY_LENGTH + 12) f = 0;
    else f = (t2 - (DAY_LENGTH + 12)) / (CYCLE - DAY_LENGTH - 12) * 0;
    return clamp(f, 0, 1);
  }

  draw(game, dt) {
    const g = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const z = this.zoom;
    const inGame = game.state !== 'menu' && game.world;
    let camX = 0, camY = 0;

    if (inGame) {
      const world = game.world, p = game.player;
      const viewW = W / z, viewH = H / z;
      camX = clamp(p.cx() - viewW / 2, 0, Math.max(0, world.w * TILE - viewW));
      camY = clamp(p.cy() - viewH / 2, 0, Math.max(0, world.h * TILE - viewH));
      if (viewW > world.w * TILE) camX = (world.w * TILE - viewW) / 2;
      if (viewH > world.h * TILE) camY = (world.h * TILE - viewH) / 2;
    }
    this.cam.x = camX;
    this.cam.y = camY;

    const dayF = inGame ? this.dayFactor(game.time) : 1;
    const nightF = 1 - dayF;

    g.setTransform(1, 0, 0, 1, 0, 0);
    this.drawSky(g, W, H, inGame ? game : null, dayF, nightF, camX);

    if (!inGame) return;

    const world = game.world, p = game.player;
    g.setTransform(z, 0, 0, z, -camX * z, -camY * z);

    this.drawGarden(g, world, camX, W / z, game, dayF);

    const x0 = Math.max(0, Math.floor(camX / TILE));
    const x1 = Math.min(world.w - 1, Math.ceil((camX + W / z) / TILE));
    const y0 = Math.max(0, Math.floor(camY / TILE));
    const y1 = Math.min(world.h - 1, Math.ceil((camY + H / z) / TILE));

    this.markVisible(world, p, x0, x1, y0, y1);

    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const i = ty * world.w + tx;
        const id = world.tiles[i];
        if (id === T.WATER) continue;
        const visible = world.skyOpen(tx, ty) || world.visited[i];
        if (!visible) {
          g.fillStyle = '#04050a';
          g.fillRect(tx * TILE, ty * TILE, TILE, TILE);
          continue;
        }
        this.drawTile(g, world, tx, ty, id, game);
      }
    }

    for (const f of game.falling) {
      g.fillStyle = '#6b6b73';
      g.fillRect(f.tx * TILE + 2, f.py, TILE - 4, TILE - 4);
      g.fillStyle = '#55555c';
      g.fillRect(f.tx * TILE + 6, f.py + 8, 8, 6);
      g.fillRect(f.tx * TILE + 18, f.py + 18, 9, 7);
    }

    this.drawPlayer(g, p, game);

    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const i = ty * world.w + tx;
        if (world.tiles[i] !== T.WATER) continue;
        const above = world.get(tx, ty - 1);
        const wave = above !== T.WATER ? Math.sin(game.time * 2.2 + tx * 0.9) * 2 : 0;
        g.fillStyle = 'rgba(48,110,190,0.62)';
        g.fillRect(tx * TILE, ty * TILE + (above !== T.WATER ? 4 + wave : 0), TILE, TILE - (above !== T.WATER ? 4 + wave : 0));
        if (above !== T.WATER) {
          g.fillStyle = 'rgba(180,215,255,0.5)';
          g.fillRect(tx * TILE, ty * TILE + 3 + wave, TILE, 2);
        }
      }
    }

    this.drawLighting(g, world, game, x0, x1, y0, y1, nightF, camX, camY, W, H, z);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.dark, 0, 0);

    g.setTransform(z, 0, 0, z, -camX * z, -camY * z);
    if (game.state === 'play' && game.target && game.target.inRange) {
      const { tx, ty } = game.target;
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = 1.5;
      g.strokeRect(tx * TILE + 1, ty * TILE + 1, TILE - 2, TILE - 2);
      const prog = world.digProgress.get(ty * world.w + tx);
      if (prog > 0) this.drawCracks(g, tx, ty, prog);
    }

    if (p.hurtFlash > 0) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = `rgba(190,30,30,${Math.min(0.35, p.hurtFlash)})`;
      g.fillRect(0, 0, W, H);
    }
    if (p.oxygen < 35 && game.state === 'play') {
      g.setTransform(1, 0, 0, 1, 0, 0);
      const a = 0.12 + Math.sin(game.time * 5) * 0.06;
      g.fillStyle = `rgba(30,80,180,${a})`;
      g.fillRect(0, 0, W, H);
    }

    this.drawRain(g, game, W, H, dt);

    this.mmTimer -= dt;
    if (this.mmTimer <= 0) {
      this.mmTimer = 0.4;
      this.drawMinimap(game);
    }
  }

  drawSky(g, W, H, game, dayF, nightF, camX) {
    const skyTop = this.mix([13, 17, 38], [108, 176, 232], dayF);
    const skyBot = this.mix([26, 30, 58], [176, 216, 240], dayF);
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, `rgb(${skyTop.join(',')})`);
    grad.addColorStop(1, `rgb(${skyBot.join(',')})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    if (nightF > 0.15) {
      g.fillStyle = `rgba(255,255,255,${(nightF - 0.15) * 0.9})`;
      for (const s of this.stars) {
        g.fillRect(s.x * W, s.y * H, s.s, s.s);
      }
    }

    if (game) {
      const t2 = game.time % CYCLE;
      let cx, cy, col;
      if (t2 < DAY_LENGTH) {
        const f = t2 / DAY_LENGTH;
        cx = W * (0.08 + f * 0.84);
        cy = H * 0.32 - Math.sin(f * Math.PI) * H * 0.2;
        col = f < 0.1 || f > 0.9 ? '#ff9a4d' : '#ffe37a';
      } else {
        const f = (t2 - DAY_LENGTH) / (CYCLE - DAY_LENGTH);
        cx = W * (0.08 + f * 0.84);
        cy = H * 0.3 - Math.sin(f * Math.PI) * H * 0.16;
        col = '#dfe7f5';
      }
      g.fillStyle = col;
      g.beginPath();
      g.arc(cx, cy, 26, 0, Math.PI * 2);
      g.fill();
      if (t2 >= DAY_LENGTH) {
        g.fillStyle = 'rgba(160,170,190,0.7)';
        g.beginPath();
        g.arc(cx + 9, cy - 5, 22, 0, Math.PI * 2);
        g.fill();
      }
    }

    g.fillStyle = `rgba(255,255,255,${0.5 + dayF * 0.35})`;
    for (const c of this.clouds) {
      const cx = ((c.x - camX * 0.25) % (W + 400) + W + 400) % (W + 400) - 200;
      g.beginPath();
      g.ellipse(cx, c.y, 46 * c.s, 15 * c.s, 0, 0, Math.PI * 2);
      g.ellipse(cx + 30 * c.s, c.y + 4, 34 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      g.ellipse(cx - 30 * c.s, c.y + 5, 28 * c.s, 10 * c.s, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  mix(a, b, f) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * f),
      Math.round(a[1] + (b[1] - a[1]) * f),
      Math.round(a[2] + (b[2] - a[2]) * f),
    ];
  }

  drawGarden(g, world, camX, viewW, game, dayF) {
    const w = world.w;
    for (let x = 0; x < w; x += 5) {
      const surf = world.heights[x];
      const px = x * TILE + 10, py = (surf - 1) * TILE;
      g.fillStyle = '#8a6a4a';
      g.fillRect(px, py, 5, TILE + 2);
      g.fillRect(px - 3, py + 4, 11, 4);
    }

    const hx = 3 * TILE, surfH = world.heights[5];
    const hy = (surfH - 5) * TILE;
    g.fillStyle = '#a8845c';
    g.fillRect(hx, hy + TILE * 2, TILE * 5, TILE * 3);
    g.fillStyle = '#8a6a4a';
    g.fillRect(hx, hy + TILE * 2, TILE * 5, 6);
    g.fillStyle = '#7a3b2e';
    g.beginPath();
    g.moveTo(hx - TILE * 0.5, hy + TILE * 2);
    g.lineTo(hx + TILE * 2.5, hy - TILE * 0.9);
    g.lineTo(hx + TILE * 5.5, hy + TILE * 2);
    g.closePath();
    g.fill();
    g.fillStyle = '#4a2f1d';
    g.fillRect(hx + TILE * 2.1, hy + TILE * 3.2, TILE * 0.8, TILE * 1.8);
    g.fillStyle = nightF2(dayF) ? '#ffd97a' : '#9ecbe8';
    g.fillRect(hx + TILE * 0.5, hy + TILE * 2.6, TILE * 0.9, TILE * 0.9);
  }

  markVisible(world, p, x0, x1, y0, y1) {
    const pr = 7;
    const pcx = Math.floor(p.cx() / TILE), pcy = Math.floor(p.cy() / TILE);
    for (let dy = -pr; dy <= pr; dy++) {
      for (let dx = -pr; dx <= pr; dx++) {
        if (dx * dx + dy * dy > pr * pr) continue;
        const tx = pcx + dx, ty = pcy + dy;
        if (world.inB(tx, ty)) world.visited[ty * world.w + tx] = 1;
      }
    }
    for (const i of world.lightSources) {
      const lx = i % world.w, ly = (i / world.w) | 0;
      if (lx < x0 - 8 || lx > x1 + 8 || ly < y0 - 8 || ly > y1 + 8) continue;
      const t = world.tiles[i];
      const r = t === T.LANTERN ? 8 : t === T.CAMPFIRE ? 7 : 5;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r) continue;
          const tx = lx + dx, ty = ly + dy;
          if (world.inB(tx, ty)) world.visited[ty * world.w + tx] = 1;
        }
      }
    }
  }

  drawTile(g, world, tx, ty, id, game) {
    const px = tx * TILE, py = ty * TILE;
    const h1 = hash2(tx, ty), h2 = hash2(tx + 7777, ty - 333);
    switch (id) {
      case T.GRASS:
        g.fillStyle = '#7a5230';
        g.fillRect(px, py, TILE, TILE);
        g.fillStyle = '#4f8f3a';
        g.fillRect(px, py, TILE, 9);
        g.fillStyle = '#5da344';
        g.fillRect(px + (h1 * 20 | 0), py + 2, 4, 4);
        g.fillRect(px + (h2 * 24 | 0), py + 5, 3, 3);
        this.speckle(g, px, py, '#5e3d22', h1);
        break;
      case T.DIRT:
        g.fillStyle = '#7a5230';
        g.fillRect(px, py, TILE, TILE);
        this.speckle(g, px, py, '#5e3d22', h1);
        this.speckle(g, px, py, '#8f6238', h2);
        break;
      case T.STONE:
        g.fillStyle = '#7d7d84';
        g.fillRect(px, py, TILE, TILE);
        this.speckle(g, px, py, '#6a6a71', h1);
        g.fillStyle = '#8d8d95';
        g.fillRect(px + (h2 * 22 | 0), py + (h1 * 22 | 0), 6, 3);
        break;
      case T.DEEP:
        g.fillStyle = '#56565e';
        g.fillRect(px, py, TILE, TILE);
        this.speckle(g, px, py, '#47474e', h1);
        break;
      case T.BEDROCK:
        g.fillStyle = '#2c2c31';
        g.fillRect(px, py, TILE, TILE);
        this.speckle(g, px, py, '#1d1d21', h1);
        break;
      case T.COAL:
        this.ore(g, px, py, '#2a2a2e', h1, h2);
        break;
      case T.IRON:
        this.ore(g, px, py, '#c98d5f', h1, h2);
        break;
      case T.GOLD:
        this.ore(g, px, py, '#e8c14a', h1, h2);
        break;
      case T.CRYSTAL: {
        g.fillStyle = '#56565e';
        g.fillRect(px, py, TILE, TILE);
        g.fillStyle = '#7fe3ff';
        const cx = px + 10 + (h1 * 8 | 0), cy = py + 8 + (h2 * 8 | 0);
        g.beginPath();
        g.moveTo(cx, cy - 8); g.lineTo(cx + 6, cy + 2); g.lineTo(cx, cy + 8); g.lineTo(cx - 6, cy + 2);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.7)';
        g.fillRect(cx - 1, cy - 5, 2, 6);
        break;
      }
      case T.WOOD:
        g.fillStyle = '#6b4a2a';
        g.fillRect(px + 4, py, TILE - 8, TILE);
        g.fillStyle = '#543a20';
        g.fillRect(px + 8, py, 3, TILE);
        g.fillRect(px + 20, py, 3, TILE);
        break;
      case T.LEAVES:
        g.fillStyle = '#3f7d33';
        g.fillRect(px, py, TILE, TILE);
        g.fillStyle = '#4c9440';
        g.beginPath();
        g.arc(px + 8 + h1 * 14, py + 9 + h2 * 12, 6, 0, Math.PI * 2);
        g.arc(px + 20 - h1 * 10, py + 20 - h2 * 8, 5, 0, Math.PI * 2);
        g.fill();
        break;
      case T.BUSH:
        g.fillStyle = '#2f6b2a';
        g.beginPath();
        g.arc(px + 16, py + 20, 13, 0, Math.PI * 2);
        g.arc(px + 8, py + 24, 9, 0, Math.PI * 2);
        g.arc(px + 24, py + 24, 9, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#b83a6e';
        g.fillRect(px + 10, py + 16, 4, 4);
        g.fillRect(px + 20, py + 22, 4, 4);
        g.fillRect(px + 14, py + 26, 4, 4);
        break;
      case T.PLANK:
        g.fillStyle = '#9a6b3f';
        g.fillRect(px, py, TILE, TILE);
        g.fillStyle = '#7f5731';
        g.fillRect(px, py + 10, TILE, 2);
        g.fillRect(px, py + 21, TILE, 2);
        g.fillStyle = '#b08050';
        g.fillRect(px + 3 + h1 * 6, py + 3, 10, 2);
        break;
      case T.BRICK:
        g.fillStyle = '#8f8f96';
        g.fillRect(px, py, TILE, TILE);
        g.strokeStyle = '#6f6f76';
        g.lineWidth = 2;
        g.strokeRect(px + 1, py + 1, TILE - 2, TILE / 2 - 2);
        g.strokeRect(px + 1, py + TILE / 2 + 1, TILE - 2, TILE / 2 - 2);
        break;
      case T.LADDER:
        g.fillStyle = '#a97b46';
        g.fillRect(px + 4, py, 4, TILE);
        g.fillRect(px + TILE - 8, py, 4, TILE);
        g.fillRect(px + 4, py + 4, TILE - 8, 3);
        g.fillRect(px + 4, py + TILE - 8, TILE - 8, 3);
        break;
      case T.TORCH: {
        g.fillStyle = '#8a5a33';
        g.fillRect(px + 14, py + 12, 4, 16);
        const fl = Math.sin(game.time * 9 + tx * 3) * 2;
        g.fillStyle = '#ff9a3d';
        g.beginPath();
        g.ellipse(px + 16, py + 8 + fl * 0.4, 5, 8 + fl, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#ffe37a';
        g.beginPath();
        g.ellipse(px + 16, py + 9, 2.5, 4, 0, 0, Math.PI * 2);
        g.fill();
        break;
      }
      case T.CAMPFIRE: {
        g.fillStyle = '#543a20';
        g.fillRect(px + 4, py + 24, 24, 5);
        g.fillRect(px + 8, py + 20, 16, 4);
        const fl = Math.sin(game.time * 11 + tx) * 3;
        g.fillStyle = '#ff7a2d';
        g.beginPath();
        g.ellipse(px + 16, py + 14 + fl * 0.3, 9, 13 + fl, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#ffd257';
        g.beginPath();
        g.ellipse(px + 16, py + 18, 5, 8, 0, 0, Math.PI * 2);
        g.fill();
        break;
      }
      case T.BED:
        g.fillStyle = '#8a4a5c';
        g.fillRect(px, py + 8, TILE, 20);
        g.fillStyle = '#c05a78';
        g.fillRect(px, py + 12, TILE, 14);
        g.fillStyle = '#f0e6d8';
        g.fillRect(px + 2, py + 10, 10, 8);
        break;
      case T.CHEST:
        g.fillStyle = '#7a5527';
        g.fillRect(px + 2, py + 10, TILE - 4, 20);
        g.fillStyle = '#9a6b3f';
        g.fillRect(px + 2, py + 8, TILE - 4, 8);
        g.fillStyle = '#e8c14a';
        g.fillRect(px + 14, py + 14, 4, 6);
        break;
      case T.BARREL:
        g.fillStyle = '#7a5230';
        g.fillRect(px + 4, py + 4, TILE - 8, TILE - 6);
        g.fillStyle = '#5e3d22';
        g.fillRect(px + 4, py + 10, TILE - 8, 3);
        g.fillRect(px + 4, py + 20, TILE - 8, 3);
        g.fillStyle = '#4f8f8f';
        g.fillRect(px + 8, py + 6, TILE - 16, 3);
        break;
      case T.VENT:
        g.fillStyle = '#8f9793';
        g.fillRect(px, py, TILE, 5);
        g.fillRect(px, py + TILE - 5, TILE, 5);
        g.fillStyle = '#b8c4c0';
        for (let k = 0; k < 4; k++) g.fillRect(px + 3, py + 6 + k * 6, TILE - 6, 3);
        break;
      case T.DOOR: {
        const open = world.doorsOpen.has(ty * world.w + tx);
        g.fillStyle = '#8a5a33';
        if (open) g.fillRect(px + 2, py, 6, TILE);
        else {
          g.fillRect(px + 3, py, TILE - 6, TILE);
          g.fillStyle = '#e8c14a';
          g.fillRect(px + TILE - 11, py + 15, 4, 4);
        }
        break;
      }
      case T.RUBBLE:
        g.fillStyle = '#6b6b73';
        g.fillRect(px, py, TILE, TILE);
        this.speckle(g, px, py, '#55555c', h1);
        this.speckle(g, px, py, '#7d7d84', h2);
        break;
      case T.BEAM:
        g.fillStyle = '#a97b46';
        g.fillRect(px + 12, py, 8, TILE);
        g.strokeStyle = '#7f5731';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(px + 6, py + 6); g.lineTo(px + 26, py + 26);
        g.moveTo(px + 26, py + 6); g.lineTo(px + 6, py + 26);
        g.stroke();
        break;
      case T.LANTERN: {
        g.fillStyle = '#4a4a52';
        g.fillRect(px + 9, py + 6, 14, 20);
        g.fillStyle = '#ffe9a8';
        g.fillRect(px + 12, py + 9, 8, 14);
        const pulse = 0.7 + Math.sin(game.time * 3 + tx) * 0.1;
        g.fillStyle = `rgba(255,240,180,${pulse})`;
        g.fillRect(px + 13, py + 10, 6, 12);
        break;
      }
      case T.COPPER:
        this.ore(g, px, py, '#e08050', h1, h2);
        break;
      case T.DIAMOND: {
        g.fillStyle = '#56565e';
        g.fillRect(px, py, TILE, TILE);
        g.fillStyle = '#e8f7ff';
        const dx = px + 16, dy = py + 15;
        g.beginPath();
        g.moveTo(dx, dy - 9); g.lineTo(dx + 8, dy - 2); g.lineTo(dx, dy + 9); g.lineTo(dx - 8, dy - 2);
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(120,190,255,0.8)';
        g.lineWidth = 1.5;
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.fillRect(dx - 2, dy - 5, 3, 5);
        break;
      }
      case T.BOILER: {
        g.fillStyle = '#b06f35';
        g.fillRect(px + 3, py + 4, TILE - 6, TILE - 8);
        g.fillStyle = '#d98e4a';
        g.fillRect(px + 5, py + 6, TILE - 10, TILE - 12);
        g.fillStyle = '#3a6ea8';
        g.fillRect(px + 9, py + 10, TILE - 18, 10);
        g.fillStyle = 'rgba(160,215,255,0.8)';
        g.fillRect(px + 9, py + 14 + Math.sin(game.time * 2 + tx) * 2, TILE - 18, 6);
        g.fillStyle = '#7a4a20';
        g.fillRect(px + 3, py + TILE - 8, TILE - 6, 3);
        break;
      }
      case T.MUSHROOM:
        g.fillStyle = '#d8c8b8';
        g.fillRect(px + 14, py + 18, 4, 12);
        g.fillStyle = '#c25b4a';
        g.beginPath();
        g.ellipse(px + 16, py + 18, 9, 6, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#f0e6d8';
        g.fillRect(px + 12, py + 15, 3, 3);
        g.fillRect(px + 18, py + 17, 3, 3);
        break;
      default:
        g.fillStyle = '#888';
        g.fillRect(px, py, TILE, TILE);
    }
  }

  speckle(g, px, py, color, h) {
    g.fillStyle = color;
    g.fillRect(px + 4 + (h * 22 | 0), py + 6 + ((h * 7 % 1) * 20 | 0), 3, 3);
    g.fillRect(px + 18 - (h * 12 | 0), py + 20, 3, 3);
  }

  ore(g, px, py, color, h1, h2) {
    g.fillStyle = '#7d7d84';
    g.fillRect(px, py, TILE, TILE);
    g.fillStyle = color;
    g.beginPath();
    g.arc(px + 9 + h1 * 6, py + 10 + h2 * 5, 4, 0, Math.PI * 2);
    g.arc(px + 21 - h2 * 5, py + 20 - h1 * 6, 3.5, 0, Math.PI * 2);
    g.arc(px + 13, py + 24, 3, 0, Math.PI * 2);
    g.fill();
  }

  drawCracks(g, tx, ty, prog) {
    const px = tx * TILE, py = ty * TILE;
    g.strokeStyle = `rgba(10,10,10,${Math.min(0.8, prog + 0.15)})`;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(px + 8, py + 4); g.lineTo(px + 14, py + 14); g.lineTo(px + 6, py + 24);
    if (prog > 0.4) { g.moveTo(px + 22, py + 6); g.lineTo(px + 18, py + 16); g.lineTo(px + 26, py + 26); }
    if (prog > 0.7) { g.moveTo(px + 14, py + 14); g.lineTo(px + 24, py + 12); }
    g.stroke();
  }

  drawPlayer(g, p, game) {
    const px = Math.round(p.x), py = Math.round(p.y);
    const walk = p.onGround && Math.abs(p.vx) > 1 ? Math.sin(p.animT * 2) : 0;
    const f = p.face;
    g.save();
    g.translate(px + p.w / 2, py);
    g.scale(f, 1);

    g.fillStyle = '#33415c';
    g.fillRect(-8 + walk * 3, p.h - 24, 7, 24);
    g.fillRect(1 - walk * 3, p.h - 24, 7, 24);
    g.fillStyle = '#3b6ea5';
    g.fillRect(-9, 22, 18, p.h - 44);
    g.fillStyle = '#2d5a8a';
    g.fillRect(-9, 22, 18, 5);
    const swing = p.swing > 0 ? -1.2 : 0;
    g.fillStyle = '#e8b98c';
    g.fillRect(6, 26 + walk * 2 + swing * 6, 6, 16);
    g.fillRect(-12, 26 - walk * 2, 6, 16);
    g.fillStyle = '#e8b98c';
    g.fillRect(-8, 4, 16, 18);
    g.fillStyle = '#4a2f1d';
    g.fillRect(-9, 2, 18, 6);
    g.fillRect(-9, 2, 4, 12);
    g.fillStyle = '#222';
    g.fillRect(4, 11, 2, 3);
    g.fillStyle = '#c9925e';
    g.fillRect(8, 13, 3, 2);
    g.restore();

    if (p.headWater) {
      g.fillStyle = 'rgba(180,220,255,0.9)';
      g.beginPath();
      g.arc(px + p.w / 2 + f * 10, py + 2 + Math.sin(game.time * 4) * 2, 3, 0, Math.PI * 2);
      g.fill();
    }
  }

  drawLighting(g, world, game, x0, x1, y0, y1, nightF, camX, camY, W, H, z) {
    const d = this.dctx;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.clearRect(0, 0, W, H);
    d.setTransform(z, 0, 0, z, -camX * z, -camY * z);
    d.fillStyle = `rgba(4,6,14,1)`;
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const i = ty * world.w + tx;
        let a;
        if (world.skyOpen(tx, ty)) a = nightF * 0.62;
        else {
          const depth = ty - world.firstBlock[tx];
          a = clamp(0.32 + depth * 0.05, 0.32, 0.965);
          if (nightF > 0) a = clamp(a + nightF * 0.06, a, 0.975);
        }
        if (a < 0.03) continue;
        d.fillStyle = `rgba(4,6,14,${a})`;
        d.fillRect(tx * TILE, ty * TILE, TILE, TILE);
      }
    }

    d.globalCompositeOperation = 'destination-out';
    const punch = (wx, wy, r, strength) => {
      if (wx < camX - r * TILE || wx > camX + W / z + r * TILE) return;
      if (wy < camY - r * TILE || wy > camY + H / z + r * TILE) return;
      const rad = r * TILE;
      const grad = d.createRadialGradient(wx, wy, rad * 0.15, wx, wy, rad);
      grad.addColorStop(0, `rgba(0,0,0,${strength})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = grad;
      d.fillRect(wx - rad, wy - rad, rad * 2, rad * 2);
    };

    for (const i of world.lightSources) {
      const lx = i % world.w, ly = (i / world.w) | 0;
      const t = world.tiles[i];
      let r = 6, s = 0.95;
      if (t === T.CAMPFIRE) { r = 7.2; s = 0.95; }
      else if (t === T.LANTERN) { r = 9; s = 0.98; }
      if (t === T.TORCH || t === T.CAMPFIRE) r += Math.sin(game.time * 8 + i) * 0.25;
      punch(lx * TILE + TILE / 2, ly * TILE + TILE / 2, r, s);
    }
    punch(game.player.cx(), game.player.cy(), 3, 0.5);
    d.globalCompositeOperation = 'source-over';
  }

  drawRain(g, game, W, H, dt) {
    const inten = game.weather ? game.weather.intensity : 0;
    const target = Math.floor(inten * 130);
    while (this.rain.length < target) {
      this.rain.push({ x: Math.random() * (W + 200) - 100, y: Math.random() * H, v: 620 + Math.random() * 260 });
    }
    if (this.rain.length > target) this.rain.length = target;
    if (target === 0) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.strokeStyle = 'rgba(175,205,255,0.45)';
    g.lineWidth = 1.4;
    g.beginPath();
    for (const r of this.rain) {
      r.y += r.v * dt;
      r.x -= r.v * dt * 0.12;
      if (r.y > H) { r.y = -20; r.x = Math.random() * (W + 200) - 100; }
      g.moveTo(r.x, r.y);
      g.lineTo(r.x - 3, r.y + 12);
    }
    g.stroke();
    if (game.weather.flashT > 0) {
      g.fillStyle = `rgba(255,255,255,${game.weather.flashT * 2.2})`;
      g.fillRect(0, 0, W, H);
    }
  }

  drawMinimap(game) {
    const world = game.world;
    if (!world) return;
    this.mm.style.display = game.state === 'menu' ? 'none' : 'block';
    const m = this.mmx, mw = this.mm.width, mh = this.mm.height;
    const sx = mw / world.w, sy = mh / world.h;
    m.fillStyle = '#101218';
    m.fillRect(0, 0, mw, mh);
    for (let y = 0; y < world.h; y++) {
      for (let x = 0; x < world.w; x++) {
        const i = y * world.w + x;
        const t = world.tiles[i];
        if (t === T.AIR) {
          m.fillStyle = world.skyOpen(x, y) ? '#25314a' : '#0a0c12';
        } else {
          m.fillStyle = MINI_COLORS[t] || '#444';
        }
        m.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
      }
    }
    const p = game.player;
    const px = (p.cx() / TILE) * sx, py = (p.cy() / TILE) * sy;
    m.fillStyle = '#ff4d4d';
    m.fillRect(px - 2, py - 2, 4, 4);
  }
}

function nightF2(dayF) { return dayF < 0.35; }

const MINI_COLORS = {
  [T.GRASS]: '#4f8f3a', [T.DIRT]: '#7a5230', [T.STONE]: '#7d7d84', [T.DEEP]: '#56565e',
  [T.BEDROCK]: '#2c2c31', [T.COAL]: '#2a2a2e', [T.IRON]: '#c98d5f', [T.GOLD]: '#e8c14a',
  [T.CRYSTAL]: '#7fe3ff', [T.WOOD]: '#6b4a2a', [T.LEAVES]: '#3f7d33', [T.BUSH]: '#2f6b2a',
  [T.PLANK]: '#9a6b3f', [T.BRICK]: '#8f8f96', [T.LADDER]: '#a97b46', [T.TORCH]: '#ffb347',
  [T.CAMPFIRE]: '#ff8c42', [T.BED]: '#c05a78', [T.CHEST]: '#8a6b3f', [T.BARREL]: '#7a5230',
  [T.VENT]: '#b8c4c0', [T.DOOR]: '#8a5a33', [T.WATER]: '#3070be', [T.RUBBLE]: '#6b6b73',
  [T.BEAM]: '#a97b46', [T.LANTERN]: '#ffe9a8', [T.MUSHROOM]: '#c25b4a',
  [T.COPPER]: '#e08050', [T.DIAMOND]: '#e8f7ff', [T.BOILER]: '#d98e4a',
};
