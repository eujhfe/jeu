import test from 'node:test';
import assert from 'node:assert/strict';
import { World, mulberry32 } from '../js/world.js';
import { T, TILE, SURFACE, WORLD_W, WORLD_H, DEEP_Y, RECIPES } from '../js/constants.js';
import { Game } from '../js/game.js';
import { Player } from '../js/player.js';

test('la génération crée un terrain avec minerais, arbres et grottes', () => {
  const w = new World();
  w.generate(12345);
  const counts = {};
  for (const t of w.tiles) counts[t] = (counts[t] || 0) + 1;
  assert.ok(counts[T.GRASS] > 50, 'pelouse présente');
  assert.ok(counts[T.DIRT] > 1000, 'terre présente');
  assert.ok(counts[T.STONE] > 2000, 'pierre présente');
  assert.ok(counts[T.COAL] > 20, 'charbon présent');
  assert.ok(counts[T.IRON] > 10, 'fer présent');
  assert.ok(counts[T.WOOD] > 10, 'arbres présents');
  assert.ok(counts[T.LEAVES] > 10, 'feuillage présent');
  assert.ok((counts[T.BEDROCK] || 0) === WORLD_W * 2, 'bedrock sur 2 rangées');
  assert.equal(w.heights[(WORLD_W / 2) | 0] > 0, true);
});

test('firstBlock et ventilation fonctionnent', () => {
  const w = new World();
  w.generate(999);
  w.ensureVent();
  const wx = (WORLD_W / 2) | 0;
  const surf = w.heights[wx];
  assert.ok(w.skyOpen(wx, surf - 3), 'le ciel est au-dessus du sol');
  assert.ok(!w.skyOpen(wx, surf + 2), 'sous terre, pas de ciel');
  assert.equal(w.ventilated[w.idx(wx, surf - 2)], 1, 'air de surface ventilé');
  assert.equal(w.ventilated[w.idx(wx, surf + 6)], 0, 'terre pleine : non ventilée');
  const deepY = Math.min(surf + 20, WORLD_H - 3);
  w.set(wx, deepY, T.AIR);
  w.ensureVent();
  assert.equal(w.ventilated[w.idx(wx, deepY)], 0, 'poche profonde fermée non ventilée');
  for (let y = surf; y <= deepY; y++) w.set(wx, y, T.AIR);
  w.ensureVent();
  assert.equal(w.ventilated[w.idx(wx, deepY)], 1, 'puits ouvert ventilé');
  for (let y = surf; y <= deepY; y++) w.set(wx, y, y === surf ? T.VENT : T.AIR);
  w.ensureVent();
  assert.equal(w.ventilated[w.idx(wx, deepY)], 1, 'aération : ventilé mais bloqué à la pluie');
  assert.ok(!w.skyOpen(wx, surf), "l'aération bloque la pluie");
});

test("l'eau coule vers le bas puis se stabilise", () => {
  const w = new World();
  w.generate(42);
  const rng = mulberry32(7);
  const x = 10;
  const y = w.heights[x] + 2;
  for (let yy = y; yy < WORLD_H - 2; yy++) w.set(x, yy, T.AIR);
  w.set(x, WORLD_H - 3, T.STONE);
  w.set(x, y, T.WATER);
  for (let step = 0; step < 300; step++) {
    if (w.simWaterStep(rng) === 0) break;
  }
  assert.equal(w.get(x, WORLD_H - 4), T.WATER, "l'eau est tombée au fond");
  assert.equal(w.get(x, y), T.AIR, 'la case de départ est vide');
});

test('la sérialisation RLE fait un aller-retour fidèle', () => {
  const w = new World();
  w.generate(777);
  w.set(50, 40, T.PLANK);
  w.set(51, 40, T.BRICK);
  w.set(52, 40, T.WATER);
  w.doorsOpen.add(w.idx(60, 10));
  w.barrelWater.set(w.idx(61, 10), 2.5);
  w.visited[100] = 1;
  const data = w.serialize();
  const w2 = World.deserialize(data);
  assert.deepEqual([...w2.tiles], [...w.tiles]);
  assert.deepEqual([...w2.visited], [...w.visited]);
  assert.ok(w2.doorsOpen.has(w.idx(60, 10)));
  assert.equal(w2.barrelWater.get(w.idx(61, 10)), 2.5);
  assert.deepEqual([...w2.firstBlock], [...w.firstBlock]);
});

test('les éboulements détectent les blocs flottants et épargnent les poutres', () => {
  const w = new World();
  w.generate(31337);
  const x = 30, y = 45;
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = -2; dy <= 2; dy++) w.set(x + dx, y + dy, T.AIR);
  }
  w.set(x, y, T.DIRT);
  const rng = mulberry32(1);
  let found = false;
  for (let i = 0; i < 300 && !found; i++) {
    found = w.collapseCandidates(rng).some((c) => c.x === x && c.y === y);
  }
  assert.ok(found, 'bloc isolé détecté comme instable');
  w.set(x + 2, y, T.BEAM);
  let safe = true;
  for (let i = 0; i < 300 && safe; i++) {
    safe = !w.collapseCandidates(rng).some((c) => c.x === x && c.y === y);
  }
  assert.ok(safe, 'la poutre protège le bloc');
});

test('les portes bloquent ou laissent passer selon leur état', () => {
  const w = new World();
  w.generate(5);
  const x = 20, y = 50;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) w.set(x + dx, y + dy, T.AIR);
  w.set(x, y, T.DOOR);
  assert.equal(w.isSolid(x, y), true, 'porte fermée : solide');
  const i = w.idx(x, y);
  w.doorsOpen.add(i);
  assert.equal(w.isSolid(x, y), false, 'porte ouverte : traversable');
  w.doorsOpen.delete(i);
  assert.equal(w.isSolid(x, y), true);
});

test('le spawn du joueur est dégagé', () => {
  const w = new World();
  w.generate(2024);
  const wx = (WORLD_W / 2) | 0;
  const surf = w.heights[wx];
  for (let dy = -3; dy < 0; dy++) {
    assert.equal(w.get(wx, surf + dy), T.AIR, `case de spawn libre en y=${dy}`);
  }
  assert.ok(surf >= SURFACE - 2 && surf <= SURFACE + 2);
});

test("un baril à l'air libre voit le ciel, pas s'il est couvert", () => {
  const w = new World();
  w.generate(31);
  const x = 40;
  const surf = w.heights[x];
  w.set(x, surf - 1, T.BARREL);
  assert.ok(w.skyOpen(x, surf - 1), 'le baril posé en plein air est exposé à la pluie');
  w.set(x, surf - 2, T.PLANK);
  assert.ok(!w.skyOpen(x, surf - 1), 'le baril couvert ne se remplit pas');
});

test('la flore repousse : arbres et buissons réapparaissent', () => {
  const g = new Game();
  g.world = new World();
  g.world.generate(2468);
  g.player = new Player(10, 10);
  g.rng = mulberry32(11);
  const count = (id) => {
    let n = 0;
    for (const t of g.world.tiles) if (t === id) n++;
    return n;
  };
  const woodBefore = count(T.WOOD);
  const bushBefore = count(T.BUSH);
  for (let i = 0; i < 40; i++) g.growFlora();
  assert.ok(count(T.WOOD) > woodBefore, 'des arbres repoussent');
  assert.ok(count(T.BUSH) > bushBefore, 'des buissons repoussent');
});

test('simulation complète : un baril dehors se remplit sous la pluie', () => {
  const g = new Game();
  g.world = new World();
  g.world.generate(808);
  const x = 70;
  const surf = g.world.heights[x];
  g.player = new Player(x * TILE, (surf - 3) * TILE);
  g.rng = mulberry32(3);
  g.world.set(x, surf - 1, T.BARREL);
  g.world.barrelWater.set(g.world.idx(x, surf - 1), 0);
  g.weather = { state: 'rain', t: 99999, intensity: 0.55, flashT: 0 };
  g.state = 'play';
  for (let i = 0; i < 2000; i++) g.update(0.05);
  const units = g.world.barrelWater.get(g.world.idx(x, surf - 1));
  assert.ok(units >= 1, `le baril a recueilli au moins 1 dose après 100 s de pluie (reçu : ${units})`);
});

test('simulation complète : un baril couvert ne se remplit pas', () => {
  const g = new Game();
  g.world = new World();
  g.world.generate(808);
  const x = 70;
  const surf = g.world.heights[x];
  g.player = new Player(x * TILE, (surf - 3) * TILE);
  g.rng = mulberry32(3);
  g.world.set(x, surf - 1, T.BARREL);
  g.world.set(x, surf - 2, T.PLANK);
  g.world.barrelWater.set(g.world.idx(x, surf - 1), 0);
  g.weather = { state: 'rain', t: 99999, intensity: 0.55, flashT: 0 };
  g.state = 'play';
  for (let i = 0; i < 2000; i++) g.update(0.05);
  const units = g.world.barrelWater.get(g.world.idx(x, surf - 1));
  assert.equal(units, 0, 'le baril sous un toit reste vide');
});

test('simulation complète : la pluie remplit un trou dans le jardin', () => {
  const g = new Game();
  g.world = new World();
  g.world.generate(5150);
  const x = 80;
  const surf = g.world.heights[x];
  for (let y = surf; y < surf + 4; y++) g.world.set(x, y, T.AIR);
  g.player = new Player((x + 3) * TILE, (g.world.heights[x + 3] - 3) * TILE);
  g.rng = mulberry32(9);
  g.weather = { state: 'rain', t: 99999, intensity: 0.55, flashT: 0 };
  g.state = 'play';
  for (let i = 0; i < 600; i++) g.update(0.05);
  let water = 0;
  for (let y = surf; y < surf + 4; y++) {
    if (g.world.get(x, y) === T.WATER) water++;
  }
  assert.ok(water >= 2, `le trou creusé s'est rempli de pluie (${water} cases d'eau)`);
});

test('le feu de camp est fabricable', () => {
  assert.ok(RECIPES.some((r) => r.out === 'campfire' && !r.station), 'recette feu de camp sans station');
  const g = new Game();
  g.give('wood', 5);
  g.give('stone', 3);
  const idx = RECIPES.findIndex((r) => r.out === 'campfire');
  assert.ok(g.canCraft(RECIPES[idx]), 'craftable avec 5 bois + 3 pierre');
  g.craft(idx);
  assert.ok(g.hasItem('campfire'), 'feu de camp dans l\'inventaire');
});

test('le coffre stocke et restitue n\'importe quel objet', () => {
  const g = new Game();
  g.give('iron', 3);
  g.give('apple', 2);
  const i = 1234;
  g.chestDeposit(i, 'iron');
  g.chestDeposit(i, 'iron');
  g.chestDeposit(i, 'apple');
  assert.equal(g.inv.get('iron') || 0, 1, '2 fers déposés');
  assert.equal((g.chestStores.get(i).get('iron') || 0), 2, '2 fers dans le coffre');
  g.chestWithdraw(i, 'iron');
  assert.equal(g.inv.get('iron') || 0, 2, '1 fer retiré');
  assert.equal((g.chestStores.get(i).get('iron') || 0), 1);
});

test('la chaudière condense de l\'eau même sous terre', () => {
  const g = new Game();
  g.world = new World();
  g.world.generate(4321);
  const x = 50;
  const y = DEEP_Y + 10;
  g.world.set(x, y, T.BOILER);
  g.player = new Player(x * TILE, (g.world.heights[x] - 3) * TILE);
  g.rng = mulberry32(2);
  g.state = 'play';
  g.weather = { state: 'clear', t: 99999, intensity: 0, flashT: 0 };
  for (let i = 0; i < 1400; i++) g.update(0.05);
  const units = g.world.boilerWater.get(g.world.idx(x, y));
  assert.ok(units >= 1, `la chaudière a condensé de l'eau (reçu : ${units})`);
});

test('cuivre et diamant existent dans les profondeurs', () => {
  const w = new World();
  w.generate(13579);
  const counts = {};
  for (const t of w.tiles) counts[t] = (counts[t] || 0) + 1;
  assert.ok(counts[T.COPPER] > 40, 'minerais de cuivre présents');
  assert.ok(counts[T.DIAMOND] > 8, 'diamants présents');
});
