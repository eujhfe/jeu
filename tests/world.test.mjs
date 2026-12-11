import test from 'node:test';
import assert from 'node:assert/strict';
import { World, mulberry32 } from '../js/world.js';
import { T, TILE, SURFACE, WORLD_W, WORLD_H } from '../js/constants.js';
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
  for (let i = 0; i < 30 && !found; i++) {
    found = w.collapseCandidates(rng).some((c) => c.x === x && c.y === y);
  }
  assert.ok(found, 'bloc isolé détecté comme instable');
  w.set(x + 2, y, T.BEAM);
  let safe = true;
  for (let i = 0; i < 30 && safe; i++) {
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
