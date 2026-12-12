import { T, WORLD_W, WORLD_H, SOLID, SURFACE, DEEP_Y } from './constants.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const AIR_PASS = new Set([
  T.AIR, T.LADDER, T.TORCH, T.MUSHROOM, T.CAMPFIRE, T.VENT, T.BEAM, T.RUBBLE, T.BUSH,
]);

export const ENC_PASS = new Set([
  T.AIR, T.LADDER, T.TORCH, T.MUSHROOM, T.CAMPFIRE, T.BEAM, T.RUBBLE, T.BUSH,
  T.WATER, T.BED, T.CHEST, T.BARREL,
]);

const RAIN_BLOCK = new Set([T.LEAVES, T.VENT, T.WATER, T.DOOR]);

const NATURAL = new Set([T.GRASS, T.DIRT, T.STONE, T.DEEP, T.COAL, T.IRON, T.GOLD, T.CRYSTAL, T.COPPER, T.DIAMOND]);

function rle(arr) {
  const out = [];
  let cur = arr[0], n = 1;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] === cur && n < 65535) n++;
    else { out.push(cur, n); cur = arr[i]; n = 1; }
  }
  out.push(cur, n);
  return out;
}

function unrle(data, target) {
  let p = 0;
  for (let i = 0; i < data.length; i += 2) {
    const v = data[i], n = data[i + 1];
    target.fill(v, p, p + n);
    p += n;
  }
}

export class World {
  constructor(w = WORLD_W, h = WORLD_H) {
    this.w = w;
    this.h = h;
    this.tiles = new Uint8Array(w * h);
    this.visited = new Uint8Array(w * h);
    this.digProgress = new Map();
    this.firstBlock = new Int16Array(w);
    this.ventilated = new Uint8Array(w * h);
    this.ventDirty = true;
    this.doorsOpen = new Set();
    this.lightSources = new Set();
    this.waterActive = new Set();
    this.barrelWater = new Map();
    this.boilerWater = new Map();
    this.heights = new Int16Array(w);
  }

  idx(x, y) { return y * this.w + x; }
  inB(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) { return this.inB(x, y) ? this.tiles[y * this.w + x] : T.BEDROCK; }

  isSolid(x, y) {
    if (!this.inB(x, y)) return true;
    const i = y * this.w + x, t = this.tiles[i];
    if (t === T.DOOR) return !this.doorsOpen.has(i);
    return SOLID.has(t);
  }

  set(x, y, id) {
    if (!this.inB(x, y)) return;
    const i = y * this.w + x;
    const old = this.tiles[i];
    if (old === id) return;
    this.tiles[i] = id;
    this.digProgress.delete(i);
    if (old === T.DOOR) this.doorsOpen.delete(i);
    if (id === T.WATER) this.waterActive.add(i);
    if (old === T.WATER) this.waterActive.delete(i);
    if (old === T.TORCH || old === T.CAMPFIRE || old === T.LANTERN) this.lightSources.delete(i);
    if (id === T.TORCH || id === T.CAMPFIRE || id === T.LANTERN) this.lightSources.add(i);
    if (id === T.BARREL) this.barrelWater.set(i, 0);
    else if (old === T.BARREL) this.barrelWater.delete(i);
    if (id === T.BOILER) this.boilerWater.set(i, 0);
    else if (old === T.BOILER) this.boilerWater.delete(i);
    this.computeCol(x);
    this.ventDirty = true;
  }

  computeCol(x) {
    let fb = this.h;
    for (let y = 0; y < this.h; y++) {
      const t = this.tiles[y * this.w + x];
      if (SOLID.has(t) || RAIN_BLOCK.has(t)) { fb = y; break; }
    }
    this.firstBlock[x] = fb;
  }

  computeAllCols() {
    for (let x = 0; x < this.w; x++) this.computeCol(x);
  }

  skyOpen(x, y) { return x >= 0 && x < this.w && y < this.firstBlock[x]; }

  recomputeVent() {
    this.ventilated.fill(0);
    const w = this.w, h = this.h, stack = [];
    for (let x = 0; x < w; x++) {
      const fb = this.firstBlock[x];
      for (let y = 0; y < fb; y++) {
        const i = y * w + x, t = this.tiles[i];
        const pass = t === T.DOOR ? this.doorsOpen.has(i) : AIR_PASS.has(t);
        if (pass) { this.ventilated[i] = 1; stack.push(i); }
      }
    }
    while (stack.length) {
      const i = stack.pop();
      const x = i % w, y = (i / w) | 0;
      if (x > 0) this._ventTry(i - 1, stack);
      if (x < w - 1) this._ventTry(i + 1, stack);
      if (y > 0) this._ventTry(i - w, stack);
      if (y < h - 1) this._ventTry(i + w, stack);
    }
    this.ventDirty = false;
  }

  _ventTry(i, stack) {
    if (this.ventilated[i]) return;
    const t = this.tiles[i];
    const pass = t === T.DOOR ? this.doorsOpen.has(i) : AIR_PASS.has(t);
    if (pass) { this.ventilated[i] = 1; stack.push(i); }
  }

  ensureVent() { if (this.ventDirty) this.recomputeVent(); }

  _wake(x, y) {
    const w = this.w, h = this.h;
    const tryAdd = (tx, ty) => {
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) return;
      const j = ty * w + tx;
      if (this.tiles[j] === T.WATER) this.waterActive.add(j);
    };
    tryAdd(x - 1, y); tryAdd(x + 1, y); tryAdd(x, y - 1); tryAdd(x, y + 1);
  }

  simWaterStep(rng, maxOps = 600) {
    if (this.waterActive.size === 0) return 0;
    const list = [...this.waterActive].sort((a, b) => a - b);
    const w = this.w, h = this.h;
    let ops = 0;
    for (const i of list) {
      if (this.tiles[i] !== T.WATER) { this.waterActive.delete(i); continue; }
      if (ops >= maxOps) break;
      const x = i % w, y = (i / w) | 0;
      if (y < h - 1 && this.tiles[i + w] === T.AIR) {
        this.set(x, y, T.AIR);
        this.set(x, y + 1, T.WATER);
        this._wake(x, y);
        ops++;
        continue;
      }
      const dirs = rng() < 0.5 ? [-1, 1] : [1, -1];
      let moved = false;
      for (const d of dirs) {
        const nx = x + d;
        if (nx < 0 || nx >= w) continue;
        const j = y * w + nx;
        if (this.tiles[j] === T.AIR && y < h - 1 && this.tiles[j + w] === T.AIR) {
          this.set(x, y, T.AIR);
          this.set(nx, y, T.WATER);
          this._wake(x, y);
          ops++;
          moved = true;
          break;
        }
      }
      if (!moved) this.waterActive.delete(i);
    }
    return ops;
  }

  hasBeamNear(x, y, r) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        if (this.get(x + dx, y + dy) === T.BEAM) return true;
      }
    }
    return false;
  }

  collapseCandidates(rng) {
    const out = [];
    for (let k = 0; k < 600; k++) {
      const x = (rng() * this.w) | 0;
      const y = SURFACE + 1 + ((rng() * (this.h - SURFACE - 2)) | 0);
      const t = this.tiles[this.idx(x, y)];
      if (!NATURAL.has(t)) continue;
      const below = this.get(x, y + 1);
      if (below !== T.AIR && below !== T.WATER) continue;
      const up = this.get(x, y - 1), lf = this.get(x - 1, y), rt = this.get(x + 1, y);
      if (this.isSolid(x, y - 1) || this.isSolid(x - 1, y) || this.isSolid(x + 1, y)) continue;
      if (this.hasBeamNear(x, y, 2)) continue;
      if (rng() < 0.3) out.push({ x, y });
    }
    return out;
  }

  generate(seed = (Math.random() * 2 ** 31) | 0) {
    const rng = mulberry32(seed);
    const w = this.w, h = this.h;
    this.tiles.fill(T.AIR);
    this.visited.fill(0);
    this.digProgress.clear();
    this.doorsOpen.clear();
    this.lightSources.clear();
    this.waterActive.clear();
    this.barrelWater.clear();
    this.boilerWater.clear();

    let hh = SURFACE;
    for (let x = 0; x < w; x++) {
      hh += Math.floor(rng() * 3) - 1;
      if (hh < SURFACE - 2) hh = SURFACE - 2;
      if (hh > SURFACE + 2) hh = SURFACE + 2;
      this.heights[x] = hh;
    }

    for (let x = 0; x < w; x++) {
      const surf = this.heights[x];
      const dirtDepth = 9 + Math.floor(rng() * 7);
      for (let y = surf; y < h; y++) {
        let t;
        if (y === surf) t = T.GRASS;
        else if (y < surf + dirtDepth) t = T.DIRT;
        else if (y >= h - 2) t = T.BEDROCK;
        else if (y > DEEP_Y) t = T.DEEP;
        else t = T.STONE;
        this.tiles[y * w + x] = t;
      }
    }

    const vein = (tile, count, yMin, yMax, size) => {
      for (let v = 0; v < count; v++) {
        let x = 2 + ((rng() * (w - 4)) | 0);
        let y = yMin + ((rng() * (yMax - yMin)) | 0);
        for (let s = 0; s < size; s++) {
          if (this.inB(x, y)) {
            const cur = this.tiles[y * w + x];
            if (cur === T.STONE || cur === T.DEEP) this.tiles[y * w + x] = tile;
          }
          x += ((rng() * 3) | 0) - 1;
          y += ((rng() * 3) | 0) - 1;
        }
      }
    };
    vein(T.COAL, 130, 26, 85, 6);
    vein(T.COPPER, 70, 30, 68, 5);
    vein(T.IRON, 80, 40, 98, 5);
    vein(T.GOLD, 30, 62, 102, 4);
    vein(T.CRYSTAL, 16, 72, 106, 3);
    vein(T.DIAMOND, 14, 88, 106, 3);

    for (let c = 0; c < 16; c++) {
      let x = 8 + ((rng() * (w - 16)) | 0);
      let y = 30 + ((rng() * (h - 60)) | 0);
      const steps = 30 + ((rng() * 50) | 0);
      for (let s = 0; s < steps; s++) {
        const r = 1 + ((rng() * 2) | 0);
        for (let dx = -r; dx <= r; dx++) {
          for (let dy = -r; dy <= r; dy++) {
            const tx = x + dx, ty = y + dy;
            if (this.inB(tx, ty) && ty > SURFACE + 6 && ty < h - 2) {
              const cur = this.tiles[ty * w + tx];
              if (cur !== T.BEDROCK) this.tiles[ty * w + tx] = T.AIR;
            }
          }
        }
        x += ((rng() * 3) | 0) - 1;
        y += ((rng() * 3) | 0) - 1;
        if (y < SURFACE + 8) y = SURFACE + 8;
        if (y > h - 4) y = h - 4;
        if (x < 4) x = 4;
        if (x > w - 5) x = w - 5;
      }
    }

    let x = 4;
    while (x < w - 4) {
      x += 5 + ((rng() * 8) | 0);
      if (x >= w - 4) break;
      const surf = this.heights[x];
      if (rng() < 0.55) {
        const th = 4 + ((rng() * 3) | 0);
        for (let ty = surf - th; ty < surf; ty++) this.tiles[ty * w + x] = T.WOOD;
        const top = surf - th;
        for (let dx = -2; dx <= 2; dx++) {
          for (let dy = -2; dy <= 1; dy++) {
            const tx = x + dx, ty = top + dy;
            if (this.inB(tx, ty) && this.tiles[ty * w + tx] === T.AIR && Math.abs(dx) + Math.abs(dy) < 4) {
              this.tiles[ty * w + tx] = T.LEAVES;
            }
          }
        }
      } else if (rng() < 0.6) {
        this.tiles[(surf - 1) * w + x] = T.BUSH;
      }
    }
    for (let bx = 2; bx < w - 2; bx += 3) {
      if (rng() < 0.12) {
        const surf = this.heights[bx];
        if (this.tiles[(surf - 1) * w + bx] === T.AIR) this.tiles[(surf - 1) * w + bx] = T.BUSH;
      }
    }

    const wx = (w / 2) | 0;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -4; dy < 0; dy++) {
        this.tiles[(this.heights[wx + dx] + dy) * w + (wx + dx)] = T.AIR;
      }
    }

    this.computeAllCols();
    this.ventDirty = true;
    return seed;
  }

  serialize() {
    return {
      v: 3,
      w: this.w,
      h: this.h,
      tiles: rle(this.tiles),
      visited: rle(this.visited),
      doors: [...this.doorsOpen],
      barrels: [...this.barrelWater.entries()],
      boilers: [...this.boilerWater.entries()],
    };
  }

  static deserialize(d) {
    const wd = new World(d.w, d.h);
    unrle(d.tiles, wd.tiles);
    unrle(d.visited, wd.visited);
    wd.doorsOpen = new Set(d.doors);
    wd.barrelWater = new Map(d.barrels);
    wd.boilerWater = new Map(d.boilers || []);
    wd.computeAllCols();
    wd.ventDirty = true;
    for (let i = 0; i < wd.tiles.length; i++) {
      const t = wd.tiles[i];
      if (t === T.WATER) wd.waterActive.add(i);
      if (t === T.TORCH || t === T.CAMPFIRE || t === T.LANTERN) wd.lightSources.add(i);
      if (t === T.BOILER && !wd.boilerWater.has(i)) wd.boilerWater.set(i, 0);
    }
    return wd;
  }
}
