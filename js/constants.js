export const GAME_VERSION = '1.4';

export const TILE = 32;
export const WORLD_W = 200;
export const WORLD_H = 110;
export const SURFACE = 16;
export const DEEP_Y = 72;
export const DAY_LENGTH = 200;
export const NIGHT_LENGTH = 100;
export const CYCLE = DAY_LENGTH + NIGHT_LENGTH;

export const T = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, DEEP: 4, BEDROCK: 5,
  COAL: 6, IRON: 7, GOLD: 8, CRYSTAL: 9,
  WOOD: 10, LEAVES: 11, BUSH: 12,
  PLANK: 13, BRICK: 14, LADDER: 15, TORCH: 16, CAMPFIRE: 17,
  BED: 18, CHEST: 19, BARREL: 20, VENT: 21, DOOR: 22,
  WATER: 23, RUBBLE: 24, BEAM: 25, LANTERN: 26, MUSHROOM: 27,
  COPPER: 28, DIAMOND: 29, BOILER: 30,
};

export const SOLID = new Set([
  T.GRASS, T.DIRT, T.STONE, T.DEEP, T.BEDROCK, T.COAL, T.IRON, T.GOLD, T.CRYSTAL,
  T.WOOD, T.PLANK, T.BRICK, T.DOOR, T.COPPER, T.DIAMOND,
]);

export const HARDNESS = {
  [T.GRASS]: 0.6, [T.DIRT]: 0.8, [T.STONE]: 2.2, [T.DEEP]: 3.0,
  [T.COAL]: 2.6, [T.IRON]: 3.2, [T.GOLD]: 3.4, [T.CRYSTAL]: 4.0,
  [T.WOOD]: 1.2, [T.LEAVES]: 0.2, [T.BUSH]: 0.3, [T.MUSHROOM]: 0.1,
  [T.PLANK]: 1.0, [T.BRICK]: 2.0, [T.LADDER]: 0.3, [T.TORCH]: 0.1,
  [T.CAMPFIRE]: 0.4, [T.BED]: 0.4, [T.CHEST]: 0.5, [T.BARREL]: 0.5,
  [T.VENT]: 0.5, [T.DOOR]: 0.6, [T.RUBBLE]: 0.4, [T.BEAM]: 0.6,
  [T.LANTERN]: 0.4, [T.COPPER]: 2.8, [T.DIAMOND]: 4.5, [T.BOILER]: 0.6,
};

export const DROPS = {
  [T.GRASS]: ['dirt', 1], [T.DIRT]: ['dirt', 1], [T.STONE]: ['stone', 1],
  [T.DEEP]: ['stone', 1], [T.COAL]: ['coal', 1], [T.IRON]: ['iron_ore', 1],
  [T.GOLD]: ['gold', 1], [T.CRYSTAL]: ['crystal', 1], [T.WOOD]: ['wood', 1],
  [T.PLANK]: ['plank', 1], [T.BRICK]: ['brick', 1], [T.LADDER]: ['ladder', 1],
  [T.TORCH]: ['torch', 1], [T.CAMPFIRE]: ['campfire', 1], [T.BED]: ['bed', 1],
  [T.CHEST]: ['chest', 1], [T.BARREL]: ['barrel', 1], [T.VENT]: ['vent', 1],
  [T.DOOR]: ['door', 1], [T.RUBBLE]: ['dirt', 1], [T.BEAM]: ['beam', 1],
  [T.LANTERN]: ['lantern', 1], [T.MUSHROOM]: ['mushroom', 1],
  [T.COPPER]: ['copper_ore', 1], [T.DIAMOND]: ['diamond', 1], [T.BOILER]: ['boiler', 1],
};

export const TILE_NAME = {
  [T.GRASS]: 'Pelouse', [T.DIRT]: 'Terre', [T.STONE]: 'Pierre',
  [T.DEEP]: 'Roche profonde', [T.BEDROCK]: 'Roc', [T.COAL]: 'Charbon',
  [T.IRON]: 'Minerai de fer', [T.GOLD]: 'Or', [T.CRYSTAL]: 'Cristal',
  [T.WOOD]: 'Arbre', [T.LEAVES]: 'Feuillage', [T.BUSH]: 'Buisson à baies',
  [T.PLANK]: 'Mur en planches', [T.BRICK]: 'Mur en pierre',
  [T.LADDER]: 'Échelle', [T.TORCH]: 'Torche', [T.CAMPFIRE]: 'Feu de camp',
  [T.BED]: 'Lit', [T.CHEST]: 'Coffre', [T.BARREL]: 'Baril à eau',
  [T.VENT]: 'Aération', [T.DOOR]: 'Porte', [T.WATER]: 'Eau',
  [T.RUBBLE]: 'Gravats', [T.BEAM]: 'Poutre', [T.LANTERN]: 'Lanterne',
  [T.MUSHROOM]: 'Champignon', [T.COPPER]: 'Minerai de cuivre',
  [T.DIAMOND]: 'Diamant', [T.BOILER]: 'Chaudière à eau',
};

export const ITEMS = {
  dirt: { name: 'Terre', tile: T.DIRT, color: '#8a5a33', desc: 'Bloque la pluie. Basique mais efficace.' },
  stone: { name: 'Pierre', color: '#9a9aa2', desc: 'Matériau de construction et de craft.' },
  wood: { name: 'Bois', color: '#7a5a33', desc: 'Casse les arbres pour en récolter.' },
  fiber: { name: 'Fibres végétales', color: '#7ba05a', desc: 'Casse les buissons et le feuillage.' },
  coal: { name: 'Charbon', color: '#333338', desc: 'Combustible : torches et fonte du fer.' },
  iron_ore: { name: 'Minerai de fer', color: '#c98d5f', desc: 'À fondre au feu de camp.' },
  gold: { name: 'Or', color: '#e8c14a', desc: 'Brillant, mais surtout joli.' },
  crystal: { name: 'Cristal', color: '#7fe3ff', desc: 'Trouvé tout au fond. Sert aux lanternes.' },
  copper_ore: { name: 'Minerai de cuivre', color: '#c96f3f', desc: 'À fondre au feu de camp.' },
  copper: { name: 'Lingot de cuivre', color: '#e08050', desc: 'Fonte : 2 minerais + 1 charbon au feu de camp.' },
  diamond: { name: 'Diamant', color: '#e8f7ff', desc: 'Le trésor des profondeurs. Sert à la pioche ultime.' },
  boiler: { name: 'Chaudière à eau', tile: T.BOILER, color: '#d98e4a', desc: 'Condense l\'air en eau, même sous terre. Clic droit pour boire.' },
  baked_apple: { name: 'Pomme cuite', food: { hunger: 32, thirst: 5 }, color: '#e8a04d' },
  iron: { name: 'Lingot de fer', color: '#d8d8de', desc: 'Fonte : 2 minerais + 1 charbon au feu de camp.' },
  apple: { name: 'Pomme', food: { hunger: 20, thirst: 5 }, color: '#d94f3d' },
  berry: { name: 'Baies', food: { hunger: 10, thirst: 8 }, color: '#b83a6e' },
  mushroom: { name: 'Champignon', food: { hunger: 12 }, color: '#d8c8b8', desc: 'Cru : risque de maladie. Cuisine-le !' },
  cooked_mushroom: { name: 'Champignon cuit', food: { hunger: 38 }, color: '#b8925a' },
  plank: { name: 'Mur en planches', tile: T.PLANK, color: '#9a6b3f', desc: 'Mur de base de ton abri. Ne s\'effondre jamais.' },
  brick: { name: 'Mur en pierre', tile: T.BRICK, color: '#8f8f96', desc: 'Mur solide et durable.' },
  ladder: { name: 'Échelle', tile: T.LADDER, color: '#a97b46', desc: 'Grimpable. Permet aussi à l\'air de circuler.' },
  torch: { name: 'Torche', tile: T.TORCH, color: '#ffb347', desc: 'Éclaire. indispensable sous terre.' },
  lantern: { name: 'Lanterne', tile: T.LANTERN, color: '#ffe9a8', desc: 'Lumière grande et permanente (fer + cristal).' },
  campfire: { name: 'Feu de camp', tile: T.CAMPFIRE, color: '#ff8c42', desc: 'Cuisine et fonte. Clic droit pour l\'utiliser.' },
  bed: { name: 'Lit', tile: T.BED, color: '#c05a78', desc: 'Dors la nuit pour récupérer ton énergie.' },
  chest: { name: 'Coffre', tile: T.CHEST, color: '#8a6b3f', desc: 'Rangement : sélectionne de la nourriture puis clic droit.' },
  barrel: { name: 'Baril à eau', tile: T.BARREL, color: '#7a5230', desc: 'Se remplit sous la pluie s\'il est à l\'air libre. Clic droit pour boire.' },
  vent: { name: 'Aération', tile: T.VENT, color: '#b8c4c0', desc: 'Couvre un puits : laisse passer l\'air, bloque la pluie.' },
  door: { name: 'Porte', tile: T.DOOR, color: '#8a5a33', desc: 'Ferme l\'entrée de l\'abri. Clic droit pour ouvrir/fermer.' },
  beam: { name: 'Poutre de soutien', tile: T.BEAM, color: '#a97b46', desc: 'Empêche les éboulements autour d\'elle.' },
  pickaxe_wood: { name: 'Pioche en bois', tool: { power: 1.6 }, color: '#a08256' },
  pickaxe_stone: { name: 'Pioche en pierre', tool: { power: 2.6 }, color: '#b0b0b8' },
  pickaxe_iron: { name: 'Pioche en fer', tool: { power: 4.2 }, color: '#d8d8de' },
  pickaxe_diamond: { name: 'Pioche en diamant', tool: { power: 6.5 }, color: '#e8f7ff' },
};

export const RECIPES = [
  { out: 'pickaxe_wood', n: 1, cost: { wood: 3, fiber: 2 } },
  { out: 'torch', n: 2, cost: { wood: 1, coal: 1 } },
  { out: 'campfire', n: 1, cost: { wood: 5, stone: 3 } },
  { out: 'ladder', n: 3, cost: { wood: 2 } },
  { out: 'plank', n: 2, cost: { wood: 2 } },
  { out: 'brick', n: 2, cost: { stone: 3 } },
  { out: 'beam', n: 1, cost: { wood: 3 } },
  { out: 'vent', n: 1, cost: { wood: 2, fiber: 3 } },
  { out: 'door', n: 1, cost: { wood: 5 } },
  { out: 'bed', n: 1, cost: { wood: 4, fiber: 3 } },
  { out: 'chest', n: 1, cost: { wood: 6 } },
  { out: 'barrel', n: 1, cost: { wood: 6, fiber: 2 } },
  { out: 'pickaxe_stone', n: 1, cost: { wood: 2, stone: 4, fiber: 1 } },
  { out: 'lantern', n: 1, cost: { iron: 2, crystal: 1 } },
  { out: 'boiler', n: 1, cost: { copper: 3, iron: 1, wood: 2 }, station: 'campfire' },
  { out: 'copper', n: 1, cost: { copper_ore: 2, coal: 1 }, station: 'campfire' },
  { out: 'iron', n: 1, cost: { iron_ore: 2, coal: 1 }, station: 'campfire' },
  { out: 'pickaxe_iron', n: 1, cost: { wood: 2, iron: 3, coal: 2 }, station: 'campfire' },
  { out: 'pickaxe_diamond', n: 1, cost: { wood: 2, diamond: 3, iron: 2 }, station: 'campfire' },
  { out: 'cooked_mushroom', n: 1, cost: { mushroom: 1 }, station: 'campfire' },
  { out: 'baked_apple', n: 1, cost: { apple: 1 }, station: 'campfire' },
];
