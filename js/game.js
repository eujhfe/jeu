import {
  T, TILE, SOLID, HARDNESS, DROPS, ITEMS, RECIPES, DAY_LENGTH, CYCLE, SURFACE, WORLD_W, GAME_VERSION,
} from './constants.js';
import { World, mulberry32, ENC_PASS } from './world.js';
import { Player } from './player.js';
import { Sfx } from './audio.js';

const SAVE_KEY = 'abri-souterrain-save-v1';
const REACH = 4.2;

export class Game {
  constructor() {
    this.state = 'menu';
    this.paused = false;
    this.world = null;
    this.player = null;
    this.renderer = null;
    this.ui = null;
    this.sfx = new Sfx();
    this.rng = mulberry32((Math.random() * 2 ** 31) | 0);
    this.input = { left: false, right: false, up: false, down: false, jump: false, sprint: false };
    this.mouse = { x: 0, y: 0, lmb: false };
    this.time = 0;
    this.playTime = 0;
    this.day = 1;
    this.inv = new Map();
    this.order = [];
    this.invVersion = 0;
    this.selected = 0;
    this.toolPower = 0.9;
    this.chestStores = new Map();
    this.stats = { dug: 0, walls: 0, lights: 0, deaths: 0 };
    this.collected = {};
    this.placed = { bed: false, chest: false, barrel: false };
    this.falling = [];
    this.weather = { state: 'clear', t: 120, intensity: 0, flashT: 0 };
    this.target = null;
    this.shelterValid = false;
    this.shelterInfo = null;
    this.won = false;
    this.quests = [];
    this.questsVersion = 0;
    this.timers = { water: 0.25, collapse: 2, mushroom: 5, quests: 0.5, shelter: 1.5, autosave: 30, place: 0, eat: 0, thunder: 5, trees: 12 };
    this.msgCd = {};
  }

  isNight() { return (this.time % CYCLE) >= DAY_LENGTH; }

  newGame() {
    const seed = (Math.random() * 2 ** 31) | 0;
    this.world = new World();
    this.world.generate(seed);
    this.rng = mulberry32(seed ^ 0x9e3779b9);
    const wx = (WORLD_W / 2) | 0;
    const surf = this.world.heights[wx];
    this.player = new Player(wx * TILE - 9, (surf - 3) * TILE);
    this.player.onHurt = () => this.sfx.play('hurt');
    this.time = 20;
    this.playTime = 0;
    this.day = 1;
    this.inv = new Map();
    this.order = [];
    this.invVersion++;
    this.selected = 0;
    this.chestStores = new Map();
    this.stats = { dug: 0, walls: 0, lights: 0, deaths: 0 };
    this.collected = {};
    this.placed = { bed: false, chest: false, barrel: false };
    this.falling = [];
    this.weather = { state: 'clear', t: 100 + this.rng() * 120, intensity: 0, flashT: 0 };
    this.shelterValid = false;
    this.won = false;
    this.timers = { water: 0.25, collapse: 2, mushroom: 5, quests: 0.5, shelter: 1.5, autosave: 30, place: 0, eat: 0, thunder: 5, trees: 12 };
    this.initQuests();
    this.give('apple', 2);
    this.give('berry', 3);
    this.recomputeTool();
    this.state = 'play';
    this.paused = false;
    if (this.ui) {
      this.ui.showOverlay(null);
      this.ui.toast(`Creuse ton abri ! Récolte du bois et de la pierre pour commencer. (v${GAME_VERSION})`, 'info');
    }
  }

  initQuests() {
    this.quests = [
      { id: 'dig', label: 'Creuser ta première motte de terre', done: false, test: (g) => g.stats.dug >= 1 },
      { id: 'wood', label: 'Récolter 10 bois (casse les arbres)', done: false, test: (g) => (g.collected.wood || 0) >= 10 },
      { id: 'tool', label: 'Fabriquer une pioche (touche C)', done: false, test: (g) => g.hasItem('pickaxe_wood') || g.hasItem('pickaxe_stone') || g.hasItem('pickaxe_iron') || g.hasItem('pickaxe_diamond') },
      { id: 'stone', label: 'Récolter 10 pierre', done: false, test: (g) => (g.collected.stone || 0) >= 10 },
      { id: 'walls', label: 'Poser 20 blocs de murs', done: false, test: (g) => g.stats.walls >= 20 },
      { id: 'furn', label: 'Installer un lit, un coffre et un baril', done: false, test: (g) => g.placed.bed && g.placed.chest && g.placed.barrel },
      { id: 'light', label: 'Éclairer ton abri (2 sources de lumière posées)', done: false, test: (g) => g.stats.lights >= 2 },
      { id: 'shelter', label: 'Abri validé : pièce close, aérée, éclairée et meublée', done: false, test: (g) => g.shelterValid },
    ];
    this.questsVersion++;
  }

  hasSave() {
    try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
  }

  saveGame(quiet = false) {
    if (!this.world) return;
    try {
      const p = this.player;
      const data = {
        v: 1,
        time: this.time,
        playTime: this.playTime,
        day: this.day,
        world: this.world.serialize(),
        player: { x: p.x, y: p.y, hp: p.hp, hunger: p.hunger, thirst: p.thirst, energy: p.energy, oxygen: p.oxygen },
        inv: [...this.inv.entries()],
        order: [...this.order],
        selected: this.selected,
        chest: [...this.chestStores.entries()].map(([i, m]) => [i, [...m.entries()]]),
        stats: this.stats,
        collected: this.collected,
        placed: this.placed,
        weather: this.weather,
        quests: this.quests.filter((q) => q.done).map((q) => q.id),
        won: this.won,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      if (!quiet && this.ui) this.ui.toast('Partie sauvegardée.', 'info');
    } catch {
      if (this.ui) this.ui.toast('Sauvegarde impossible.', 'warn');
    }
  }

  continueGame() {
    let data = null;
    try { data = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { data = null; }
    if (!data) return this.newGame();
    this.world = World.deserialize(data.world);
    this.rng = mulberry32((Math.random() * 2 ** 31) | 0);
    const sp = data.player;
    this.player = new Player(sp.x, sp.y);
    this.player.onHurt = () => this.sfx.play('hurt');
    Object.assign(this.player, {
      hp: sp.hp, hunger: sp.hunger, thirst: sp.thirst, energy: sp.energy, oxygen: sp.oxygen,
    });
    this.time = data.time || 0;
    this.playTime = data.playTime || 0;
    this.day = data.day || 1;
    this.inv = new Map(data.inv);
    this.order = data.order || [];
    this.invVersion++;
    this.selected = data.selected || 0;
    this.chestStores = new Map((data.chest || []).map(([i, arr]) => [i, new Map(arr)]));
    this.stats = data.stats || { dug: 0, walls: 0, lights: 0, deaths: 0 };
    this.collected = data.collected || {};
    this.placed = data.placed || { bed: false, chest: false, barrel: false };
    this.weather = data.weather || { state: 'clear', t: 120, intensity: 0, flashT: 0 };
    this.won = !!data.won;
    this.falling = [];
    this.shelterValid = false;
    this.timers = { water: 0.25, collapse: 2, mushroom: 5, quests: 0.5, shelter: 1.5, autosave: 30, place: 0, eat: 0, thunder: 5, trees: 12 };
    this.initQuests();
    for (const id of data.quests || []) {
      const q = this.quests.find((qq) => qq.id === id);
      if (q) q.done = true;
    }
    this.recomputeTool();
    this.state = 'play';
    this.paused = false;
    if (this.ui) {
      this.ui.showOverlay(null);
      this.ui.toast('Partie chargée. Bon courage !', 'info');
    }
  }

  update(dt) {
    if (this.state !== 'play' || this.paused) return;
    this.time += dt;
    this.playTime += dt;
    this.day = 1 + Math.floor(this.time / CYCLE);
    const world = this.world;
    world.ensureVent();
    this.player.update(dt, world, this.input);
    this.updateNeeds(dt);
    this.updateActions(dt);
    this.updateWeather(dt);
    this.timers.water -= dt;
    if (this.timers.water <= 0) {
      world.simWaterStep(this.rng);
      this.timers.water = 0.22;
    }
    for (const [i, units] of world.boilerWater) {
      world.boilerWater.set(i, Math.min(5, units + 0.022 * dt));
    }
    this.timers.collapse -= dt;
    if (this.timers.collapse <= 0) {
      this.timers.collapse = 1.7;
      this.doCollapse();
    }
    this.timers.mushroom -= dt;
    if (this.timers.mushroom <= 0) {
      this.timers.mushroom = 5;
      this.growMushrooms();
    }
    this.timers.trees -= dt;
    if (this.timers.trees <= 0) {
      this.timers.trees = 12;
      this.growFlora();
    }
    this.updateFalling(dt);
    this.timers.quests -= dt;
    if (this.timers.quests <= 0) {
      this.timers.quests = 0.5;
      this.checkQuests();
    }
    this.timers.shelter -= dt;
    if (this.timers.shelter <= 0) {
      this.timers.shelter = 1.5;
      this.shelterCheck();
    }
    this.timers.autosave -= dt;
    if (this.timers.autosave <= 0) {
      this.timers.autosave = 30;
      this.saveGame(true);
    }
    if (this.timers.place > 0) this.timers.place -= dt;
    if (this.timers.eat > 0) this.timers.eat -= dt;
    if (this.weather.flashT > 0) this.weather.flashT -= dt;
    if (this.timers.thunder > 0) this.timers.thunder -= dt;
  }

  updateNeeds(dt) {
    const p = this.player, world = this.world;
    const sprinting = this.input.sprint && Math.abs(p.vx) > 1 && p.energy > 0;
    p.hunger = Math.max(0, p.hunger - 0.20 * dt);
    p.thirst = Math.max(0, p.thirst - 0.28 * dt);
    let eDrain = 0.10 + (sprinting ? 0.22 : 0);
    const ptx = Math.floor(p.cx() / TILE), pty = Math.floor(p.cy() / TILE);
    if (this.isNight() && world.skyOpen(ptx, pty)) eDrain += 0.10;
    p.energy = Math.max(0, p.energy - eDrain * dt);

    const inB = world.inB(ptx, pty);
    if (p.headWater) p.oxygen = Math.max(0, p.oxygen - 26 * dt);
    else if (!inB || world.ventilated[world.idx(ptx, pty)]) p.oxygen = Math.min(100, p.oxygen + 35 * dt);
    else p.oxygen = Math.max(0, p.oxygen - 4.5 * dt);

    if (p.oxygen <= 0) p.hp -= 6 * dt;
    if (p.hunger <= 0 || p.thirst <= 0) p.hp -= 1.5 * dt;
    if (p.diseaseT > 0) {
      p.hp -= 3 * dt;
      p.diseaseT -= dt;
    }
    if (p.hunger > 60 && p.thirst > 60 && p.hp < 100) p.hp = Math.min(100, p.hp + 1.0 * dt);
    if (p.hp <= 0) this.die();
  }

  updateActions(dt) {
    const world = this.world, p = this.player, r = this.renderer;
    if (!r) return;
    const mtx = Math.floor((this.mouse.x / r.zoom + r.cam.x) / TILE);
    const mty = Math.floor((this.mouse.y / r.zoom + r.cam.y) / TILE);
    const dx = mtx * TILE + TILE / 2 - p.cx();
    const dy = mty * TILE + TILE / 2 - p.cy();
    const inRange = Math.hypot(dx, dy) <= REACH * TILE;
    this.target = { tx: mtx, ty: mty, inRange };
    if (!this.mouse.lmb || !inRange || this.state !== 'play') return;
    const sel = this.selectedItem();
    if (sel && ITEMS[sel].tile !== undefined) {
      if (this.timers.place <= 0 && this.canPlaceAt(mtx, mty, ITEMS[sel].tile)) {
        this.placeAt(mtx, mty, sel);
        this.timers.place = 0.22;
      }
      return;
    }
    if (sel && ITEMS[sel].food) {
      if (this.timers.eat <= 0) {
        this.eatSelected();
        this.timers.eat = 0.8;
      }
      return;
    }
    this.digAt(mtx, mty, dt);
  }

  digAt(tx, ty, dt) {
    const world = this.world;
    const t = world.get(tx, ty);
    if (t === T.AIR || t === T.WATER) return;
    if (t === T.BEDROCK) {
      this.throttledMsg('bedrock', 'Le roc est indestructible.');
      return;
    }
    const hard = HARDNESS[t] !== undefined ? HARDNESS[t] : 1;
    const i = world.idx(tx, ty);
    const prog = (world.digProgress.get(i) || 0) + (this.toolPower * dt) / hard;
    this.player.swing = 1;
    if (Math.random() < dt * 6) this.sfx.play('dig');
    if (prog >= 1) {
      world.digProgress.delete(i);
      this.breakTile(tx, ty, t);
    } else {
      world.digProgress.set(i, prog);
    }
  }

  breakTile(tx, ty, t) {
    const world = this.world;
    world.set(tx, ty, T.AIR);
    this.stats.dug++;
    if (t === T.CHEST) {
      const i = world.idx(tx, ty);
      const m = this.chestStores.get(i);
      if (m) {
        for (const [item, n] of m) this.give(item, n);
        this.chestStores.delete(i);
        if (this.ui) this.ui.toast('Le contenu du coffre est récupéré.', 'info');
      }
    }
    let drops = [];
    if (t === T.BUSH) {
      drops = [['berry', 2], ['fiber', 1]];
    } else if (t === T.LEAVES) {
      const r = Math.random();
      if (r < 0.18) drops = [['apple', 1]];
      else if (r < 0.55) drops = [['fiber', 1]];
    } else if (t === T.WOOD) {
      drops = [['wood', Math.random() < 0.3 ? 2 : 1]];
    } else {
      const d = DROPS[t];
      if (d) drops = [[d[0], d[1]]];
    }
    for (const [item, n] of drops) {
      this.give(item, n);
      this.collected[item] = (this.collected[item] || 0) + n;
    }
    this.sfx.play('break');
    if (drops.length) this.sfx.play('pop');
  }

  give(item, n = 1) {
    if (n <= 0) return;
    if (!this.inv.has(item)) this.order.push(item);
    this.inv.set(item, (this.inv.get(item) || 0) + n);
    this.invVersion++;
    this.recomputeTool();
  }

  take(item, n = 1) {
    const c = (this.inv.get(item) || 0) - n;
    if (c > 0) {
      this.inv.set(item, c);
    } else {
      this.inv.delete(item);
      const k = this.order.indexOf(item);
      if (k >= 0) this.order.splice(k, 1);
      if (this.selected >= this.order.length) this.selected = Math.max(0, this.order.length - 1);
    }
    this.invVersion++;
    this.recomputeTool();
  }

  hasItem(item) { return (this.inv.get(item) || 0) > 0; }

  selectedItem() {
    const it = this.order[this.selected];
    return it && (this.inv.get(it) || 0) > 0 ? it : null;
  }

  selectSlot(i) {
    this.selected = Math.max(0, Math.min(i, this.order.length - 1));
    this.invVersion++;
  }

  cycleSlot(dir) {
    const max = Math.min(this.order.length, 8);
    if (max === 0) return;
    this.selected = (this.selected + dir + max) % max;
    this.invVersion++;
  }

  moveToFront(item) {
    const k = this.order.indexOf(item);
    if (k > 0) {
      this.order.splice(k, 1);
      this.order.unshift(item);
      this.selected = 0;
      this.invVersion++;
    }
  }

  recomputeTool() {
    this.toolPower = 0.9;
    if (this.hasItem('pickaxe_wood')) this.toolPower = 1.6;
    if (this.hasItem('pickaxe_stone')) this.toolPower = 2.6;
    if (this.hasItem('pickaxe_iron')) this.toolPower = 4.2;
    if (this.hasItem('pickaxe_diamond')) this.toolPower = 6.5;
  }

  canPlaceAt(tx, ty, tileId) {
    const world = this.world;
    const cur = world.get(tx, ty);
    if (cur !== T.AIR && cur !== T.WATER && cur !== T.RUBBLE && cur !== T.MUSHROOM) return false;
    if (SOLID.has(tileId)) {
      const p = this.player;
      const px0 = tx * TILE, py0 = ty * TILE;
      if (p.x < px0 + TILE && p.x + p.w > px0 && p.y < py0 + TILE && p.y + p.h > py0) return false;
    }
    return true;
  }

  placeAt(tx, ty, item) {
    const world = this.world;
    const tileId = ITEMS[item].tile;
    world.set(tx, ty, tileId);
    if (tileId === T.DOOR) world.doorsOpen.delete(world.idx(tx, ty));
    if (tileId === T.BARREL) world.barrelWater.set(world.idx(tx, ty), 0);
    this.take(item, 1);
    this.sfx.play('place');
    if (tileId === T.PLANK || tileId === T.BRICK) this.stats.walls++;
    if (tileId === T.TORCH || tileId === T.CAMPFIRE || tileId === T.LANTERN) this.stats.lights++;
    if (tileId === T.BED) this.placed.bed = true;
    if (tileId === T.CHEST) this.placed.chest = true;
    if (tileId === T.BARREL) this.placed.barrel = true;
  }

  eatSelected() {
    const sel = this.selectedItem();
    if (!sel || !ITEMS[sel].food) {
      this.throttledMsg('nofood', 'Sélectionne une nourriture, puis F ou clic gauche pour manger.');
      return;
    }
    const f = ITEMS[sel].food;
    const p = this.player;
    p.hunger = Math.min(100, p.hunger + (f.hunger || 0));
    p.thirst = Math.min(100, p.thirst + (f.thirst || 0));
    if (sel === 'mushroom' && Math.random() < 0.35) {
      p.diseaseT = 8;
      if (this.ui) this.ui.toast('Ce champignon cru était douteux... tu te sens malade.', 'warn');
    }
    this.take(sel, 1);
    this.sfx.play('eat');
  }

  interact() {
    if (this.state !== 'play' || this.paused || !this.target || !this.target.inRange) return;
    const world = this.world;
    const tx = this.target.tx, ty = this.target.ty;
    const t = world.get(tx, ty);
    const i = world.idx(tx, ty);
    switch (t) {
      case T.DOOR:
        if (world.doorsOpen.has(i)) world.doorsOpen.delete(i);
        else world.doorsOpen.add(i);
        world.ventDirty = true;
        world.computeCol(tx);
        this.sfx.play('place');
        break;
      case T.BED:
        if (this.isNight()) this.sleep();
        else this.throttledMsg('bed', "Tu ne peux t'endormir que la nuit.");
        break;
      case T.CAMPFIRE:
        if (this.ui) this.ui.openCraft('campfire');
        break;
      case T.BOILER:
      case T.BARREL: {
        const store = t === T.BARREL ? world.barrelWater : world.boilerWater;
        const units = store.get(i) || 0;
        if (units >= 1) {
          store.set(i, units - 1);
          this.player.thirst = Math.min(100, this.player.thirst + 45);
          this.sfx.play('drink');
          if (this.ui) this.ui.toast(t === T.BARREL ? "Tu bois une gourde d'eau de pluie." : 'Tu bois une gourde d\'eau condensée.', 'info');
        } else if (t === T.BARREL) {
          this.throttledMsg('barrel', "Le baril est vide : il se remplit sous la pluie, à l'air libre.");
        } else {
          this.throttledMsg('boiler', 'La chaudière est vide : elle condense l\'eau lentement, même sous terre.');
        }
        break;
      }
      case T.CHEST:
        if (this.ui) this.ui.openChest(i);
        break;
      case T.WATER:
        this.player.thirst = Math.min(100, this.player.thirst + 30);
        if (Math.random() < 0.25) {
          this.player.diseaseT = 8;
          if (this.ui) this.ui.toast('Cette eau est douteuse... tu te sens malade.', 'warn');
        } else if (this.ui) {
          this.ui.toast('Tu bois à la flaque.', 'info');
        }
        this.sfx.play('drink');
        break;
      case T.BUSH:
        this.breakTile(tx, ty, T.BUSH);
        break;
      default:
        break;
    }
  }

  chestDeposit(i, item) {
    if ((this.inv.get(item) || 0) < 1) return;
    this.take(item, 1);
    let m = this.chestStores.get(i);
    if (!m) {
      m = new Map();
      this.chestStores.set(i, m);
    }
    m.set(item, (m.get(item) || 0) + 1);
    this.sfx.play('place');
    this.invVersion++;
  }

  chestWithdraw(i, item) {
    const m = this.chestStores.get(i);
    const c = m ? (m.get(item) || 0) : 0;
    if (c < 1) return;
    if (c <= 1) m.delete(item);
    else m.set(item, c - 1);
    this.give(item, 1);
    this.sfx.play('pop');
    this.invVersion++;
  }

  sleep() {
    const t2 = this.time % CYCLE;
    this.time += CYCLE - t2 + 1;
    this.player.energy = 100;
    this.player.hunger = Math.max(0, this.player.hunger - 12);
    this.player.thirst = Math.max(0, this.player.thirst - 12);
    if (this.ui) this.ui.toast("Tu dors jusqu'au matin...", 'info');
    this.sfx.play('sleep');
  }

  nearCampfire() {
    const world = this.world;
    if (!world) return false;
    for (const i of world.lightSources) {
      if (world.tiles[i] !== T.CAMPFIRE) continue;
      const x = i % world.w, y = (i / world.w) | 0;
      if (Math.hypot(x - this.player.cx() / TILE, y - this.player.cy() / TILE) <= 4.5) return true;
    }
    return false;
  }

  canCraft(r) {
    if (r.station === 'campfire' && !this.nearCampfire()) return false;
    for (const [item, n] of Object.entries(r.cost)) {
      if ((this.inv.get(item) || 0) < n) return false;
    }
    return true;
  }

  craft(idx) {
    const r = RECIPES[idx];
    if (!r || !this.canCraft(r)) {
      this.sfx.play('deny');
      return;
    }
    for (const [item, n] of Object.entries(r.cost)) this.take(item, n);
    this.give(r.out, r.n);
    this.sfx.play('craft');
    if (this.ui) this.ui.toast(`Fabriqué : ${ITEMS[r.out].name}${r.n > 1 ? ` x${r.n}` : ''}`, 'info');
  }

  updateWeather(dt) {
    const w = this.weather, world = this.world;
    w.t -= dt;
    if (w.t <= 0) {
      if (w.state === 'clear') {
        w.state = this.rng() < 0.3 ? 'storm' : 'rain';
        w.intensity = w.state === 'storm' ? 1 : 0.55;
        w.t = 60 + this.rng() * 110;
        if (this.ui) this.ui.toast(w.state === 'storm' ? 'Un orage éclate ! Couvre tes excavations.' : 'Il commence à pleuvoir...', 'warn');
      } else {
        w.state = 'clear';
        w.intensity = 0;
        w.t = 90 + this.rng() * 150;
        if (this.ui) this.ui.toast('Le ciel se dégage.', 'info');
      }
    }
    if (w.intensity > 0) {
      for (let x = 0; x < world.w; x++) {
        const y0 = world.firstBlock[x];
        if (y0 <= 0 || y0 >= world.h) continue;
        const blocker = world.tiles[world.idx(x, y0)];
        if (!(SOLID.has(blocker) || blocker === T.WATER)) continue;
        if (y0 <= world.heights[x]) continue;
        const above = y0 - 1;
        if (world.tiles[world.idx(x, above)] !== T.AIR) continue;
        if (this.rng() < 0.1 * w.intensity) world.set(x, above, T.WATER);
      }
      for (const [i, units] of world.barrelWater) {
        const x = i % world.w, y = (i / world.w) | 0;
        if (world.skyOpen(x, y)) {
          world.barrelWater.set(i, Math.min(5, units + 0.15 * w.intensity * dt));
        }
      }
      if (w.state === 'storm' && this.timers.thunder <= 0) {
        this.timers.thunder = 4 + this.rng() * 8;
        w.flashT = 0.18;
        this.sfx.play('thunder');
      }
    }
  }

  doCollapse() {
    const world = this.world;
    const cands = world.collapseCandidates(this.rng);
    if (!cands.length) return;
    for (const { x, y } of cands) {
      world.set(x, y, T.AIR);
      this.falling.push({ tx: x, py: y * TILE, vy: 0, hit: false });
    }
    this.sfx.play('rumble');
    this.throttledMsg('collapse', 'Éboulement ! Place des poutres pour soutenir la terre.');
  }

  updateFalling(dt) {
    const world = this.world, p = this.player;
    for (let k = this.falling.length - 1; k >= 0; k--) {
      const f = this.falling[k];
      f.vy = Math.min(700, f.vy + 1100 * dt);
      f.py += f.vy * dt;
      const fpx = f.tx * TILE + TILE / 2;
      if (!f.hit && p.x < fpx + 14 && p.x + p.w > fpx - 14 && p.y < f.py + TILE && p.y + p.h > f.py) {
        f.hit = true;
        p.hurt(14);
        if (this.ui) this.ui.toast('Touché par un éboulement !', 'warn');
      }
      let ty = Math.floor(f.py / TILE);
      while (ty < world.h - 1 && !world.isSolid(f.tx, ty + 1)) ty++;
      while (ty > 0 && world.tiles[world.idx(f.tx, ty)] !== T.AIR && world.tiles[world.idx(f.tx, ty)] !== T.WATER) ty--;
      world.set(f.tx, ty, T.RUBBLE);
      this.sfx.play('place');
      this.falling.splice(k, 1);
    }
  }

  growFlora() {
    const world = this.world;
    let woodCount = 0;
    for (const t of world.tiles) if (t === T.WOOD) woodCount++;
    let grew = false;
    for (let k = 0; k < 8; k++) {
      const x = 2 + ((this.rng() * (world.w - 4)) | 0);
      const surf = world.heights[x];
      if (world.get(x, surf) !== T.GRASS) continue;
      if (this.rng() < 0.5 && woodCount < 400) {
        const th = 3 + ((this.rng() * 3) | 0);
        let ok = true;
        for (let ty = surf - th - 2; ty < surf; ty++) {
          const t = world.get(x, ty);
          if (t !== T.AIR && t !== T.LEAVES) { ok = false; break; }
        }
        for (let dx = -2; dx <= 2 && ok; dx++) {
          if (world.get(x + dx, surf - 1) === T.WOOD || world.get(x + dx, surf - 2) === T.WOOD) ok = false;
        }
        if (!ok) continue;
        for (let ty = surf - th; ty < surf; ty++) world.set(x, ty, T.WOOD);
        const top = surf - th;
        for (let dx = -2; dx <= 2; dx++) {
          for (let dy = -2; dy <= 1; dy++) {
            if (Math.abs(dx) + Math.abs(dy) < 4 && world.get(x + dx, top + dy) === T.AIR) {
              world.set(x + dx, top + dy, T.LEAVES);
            }
          }
        }
        woodCount += th;
        grew = true;
      } else if (this.rng() < 0.3) {
        if (world.get(x, surf - 1) === T.AIR && world.get(x, surf - 2) === T.AIR) {
          world.set(x, surf - 1, T.BUSH);
          grew = true;
        }
      }
    }
    if (grew && (this.msgCd.grow === undefined || this.msgCd.grow + 180 < this.playTime)) {
      this.msgCd.grow = this.playTime;
      if (this.ui) this.ui.toast('La nature reprend ses droits : arbres et buissons repoussent. 🌱', 'info');
    }
  }

  growMushrooms() {
    const world = this.world;
    world.ensureVent();
    for (let k = 0; k < 16; k++) {
      const x = 2 + ((this.rng() * (world.w - 4)) | 0);
      const y = SURFACE + 6 + ((this.rng() * (world.h - SURFACE - 10)) | 0);
      const i = world.idx(x, y);
      if (world.tiles[i] !== T.AIR) continue;
      const below = world.get(x, y + 1);
      if (below !== T.DIRT && below !== T.STONE && below !== T.DEEP) continue;
      if (world.ventilated[i]) continue;
      let lit = false;
      for (const li of world.lightSources) {
        const lx = li % world.w, ly = (li / world.w) | 0;
        if (Math.abs(lx - x) <= 4 && Math.abs(ly - y) <= 4) { lit = true; break; }
      }
      if (lit) continue;
      if (this.rng() < 0.4) world.set(x, y, T.MUSHROOM);
    }
  }

  shelterCheck() {
    if (!this.world || !this.player || this.won) return;
    const world = this.world, p = this.player;
    world.ensureVent();
    const sx = Math.floor(p.cx() / TILE), sy = Math.floor(p.cy() / TILE);
    if (!world.inB(sx, sy)) { this.shelterValid = false; return; }
    const start = world.idx(sx, sy);
    const pass = (i) => {
      const t = world.tiles[i];
      if (t === T.DOOR) return world.doorsOpen.has(i);
      return ENC_PASS.has(t);
    };
    if (!pass(start)) { this.shelterValid = false; return; }
    const seen = new Set([start]);
    const stack = [start];
    let bed = 0, chest = 0, barrel = 0, lights = 0, air = 0, size = 0, escaped = false;
    while (stack.length && !escaped) {
      const i = stack.pop();
      size++;
      const t = world.tiles[i];
      if (t === T.BED) bed++;
      else if (t === T.CHEST) chest++;
      else if (t === T.BARREL) barrel++;
      if (t === T.TORCH || t === T.CAMPFIRE || t === T.LANTERN) lights++;
      if (world.ventilated[i]) air++;
      if (size > 500) { escaped = true; break; }
      const x = i % world.w, y = (i / world.w) | 0;
      const tryN = (nx, ny) => {
        if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) { escaped = true; return; }
        const j = ny * world.w + nx;
        if (seen.has(j) || !pass(j)) return;
        seen.add(j);
        stack.push(j);
      };
      tryN(x - 1, y);
      tryN(x + 1, y);
      tryN(x, y - 1);
      tryN(x, y + 1);
    }
    this.shelterInfo = { size, bed, chest, barrel, lights, air };
    this.shelterValid = !escaped && size >= 24 && bed >= 1 && chest >= 1 && barrel >= 1 && lights >= 2 && air >= 1;
    if (this.shelterValid && !this.won) this.win();
  }

  checkQuests() {
    let changed = false;
    for (const q of this.quests) {
      if (!q.done && q.test(this)) {
        q.done = true;
        changed = true;
        if (this.ui) this.ui.toast(`Objectif accompli : ${q.label}`, 'quest');
        this.sfx.play('quest');
      }
    }
    if (changed) this.questsVersion++;
  }

  win() {
    this.won = true;
    this.state = 'win';
    this.saveGame(true);
    this.sfx.play('win');
    if (this.ui) this.ui.showOverlay('win');
  }

  die() {
    if (this.state !== 'play') return;
    this.state = 'dead';
    this.stats.deaths = (this.stats.deaths || 0) + 1;
    this.sfx.play('hurt');
    if (this.ui) this.ui.showOverlay('death');
  }

  respawn() {
    const p = this.player, world = this.world;
    let bx = null, by = null;
    for (let i = 0; i < world.tiles.length; i++) {
      if (world.tiles[i] === T.BED) {
        bx = i % world.w;
        by = (i / world.w) | 0;
        break;
      }
    }
    if (bx !== null) {
      p.x = bx * TILE + 2;
      p.y = (by - 2) * TILE;
    } else {
      const wx = (world.w / 2) | 0;
      p.x = wx * TILE;
      p.y = (world.heights[wx] - 3) * TILE;
    }
    p.vx = 0;
    p.vy = 0;
    p.fallStart = null;
    p.hp = 60;
    p.hunger = Math.max(50, p.hunger);
    p.thirst = Math.max(50, p.thirst);
    p.energy = 80;
    p.oxygen = 100;
    p.diseaseT = 0;
    this.state = 'play';
    if (this.ui) {
      this.ui.showOverlay(null);
      this.ui.toast('Tu reprends tes esprits...', 'info');
    }
  }

  throttledMsg(key, msg) {
    const now = this.playTime;
    if ((this.msgCd[key] !== undefined) && this.msgCd[key] + 3 > now) return;
    this.msgCd[key] = now;
    if (this.ui) this.ui.toast(msg, 'warn');
  }
}
