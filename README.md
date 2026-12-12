# 🏠 Mon Abri Souterrain

Un jeu de survie 2D complet, dans ton navigateur : **creuse ton jardin et construis l'abri souterrain parfait** avant que la faim, la soif, la pluie et les éboulements ne viennent à bout de toi.

## 🚀 Lancer le jeu

Aucune installation, aucun build : c'est du HTML/JS pur.

### Option 0 — fichier unique (le plus simple)

Ouvre **`mon-abri-souterrain.html`** : tout le jeu (HTML + CSS + JS) est dans ce seul fichier. Tu peux le télécharger tout seul et le double-cliquer n'importe où.

### Option 1 — version modulaire

```bash
# serveur local
python3 -m http.server 8080
# puis ouvrir http://localhost:8080
```

⚠️ Dans ce cas, garde tous les fichiers ensemble (`index.html`, `style.css`, `js/`) — ouvrir `index.html` seul donne une page blanche sans style.

### Regénérer le fichier unique

```bash
node tools/build-single.mjs
```

## 🎮 Gameplay

- **Explore** un grand jardin généré procéduralement (200×110 cases) : arbres, buissons à baies, puis sous terre de la terre, de la pierre, des grottes naturelles, et des minerais : **charbon, cuivre, fer, or, cristal et diamant** (tout au fond).
- **Gère tes besoins** : faim, soif, énergie, oxygène et vie. Mange, bois, dors la nuit au lit.
- **Creuse** (clic gauche maintenu) avec des pioches de plus en plus efficaces : bois → pierre → fer.
- **Construis** : murs en planches ou en pierre, échelles, torches, lanternes, portes, poutres de soutien, coffres, barils à eau, **chaudières** (condensent l'eau même sous terre), feux de camp, aérations.
- **Craft** deux établis : l'atelier (touche `C`) et le feu de camp (clic droit dessus : cuisson, fonte du fer et du cuivre, pioche en diamant).
- **Range** : clic droit sur un **coffre** pour ouvrir le menu de dépôt/retrait de n'importe quel objet.
- **Survis aux éléments** :
  - la **pluie** (et les orages) **remplit les trous et puits ouverts** — couvre-les avec des **aérations** (le feuillage des arbres bloque aussi la pluie) ;
  - sous terre sans ventilation, ton **oxygène** descend : garde un conduit d'air ;
  - la terre suspendue peut s'**effondrer** : place des **poutres** ;
  - les **champignons** poussent dans les grottes sombres — à cuire avant de manger ;
  - les **arbres et buissons repoussent** tout seuls dans le jardin : bois et baies ne s'épuisent jamais ;
  - le **baril** se remplit sous la pluie s'il est à l'air libre (rien au-dessus de lui) ; la **chaudière** condense l'eau lentement, même sous terre. L'eau des flaques rend parfois malade.
- **Objectif final** : un **abri validé** — une pièce close d'au moins 24 cases, aérée, éclairée par 2 sources de lumière minimum, et meublée d'un lit, d'un coffre et d'un baril à eau. Une liste d'objectifs te guide pas à pas.

## ⌨️ Contrôles

| Touche | Action |
|---|---|
| ZQSD / WASD / Flèches | Se déplacer |
| Espace | Sauter |
| Clic gauche maintenu | Creuser / poser l'objet sélectionné / manger |
| Clic droit ou `E` | Interagir (porte, lit, feu, baril, coffre, boire) |
| `F` | Manger la sélection |
| `1-8` / molette | Choisir un objet |
| `Tab` | Inventaire |
| `C` | Fabrication |
| `H` | Aide |
| `Maj` | Courir |
| `Échap` | Pause (sauvegarde automatique) |

## 💾 Sauvegarde

Sauvegarde automatique toutes les 30 s et à chaque pause, dans le `localStorage` du navigateur (monde compressé en RLE).

## 🧪 Tests

```bash
npm test
```

Couvre la génération du monde, la ventilation, la simulation d'eau, les éboulements, les portes et la sérialisation.

## 🗂️ Structure

```
index.html          Page du jeu
style.css           Interface
js/
  constants.js      Tuiles, objets, recettes, équilibrage
  world.js          Monde : génération, eau, ventilation, éboulements, sauvegarde
  player.js         Physique du joueur (marche, saut, nage, échelles, chutes)
  game.js           Boucle de jeu, besoins, actions, quêtes, victoire
  render.js         Rendu canvas : ciel, tuiles, éclairage, météo, minimap
  ui.js             Hotbar, panneaux, menus, notifications
  audio.js          Sons synthétisés (WebAudio, zéro fichier)
  main.js           Bootstrap et entrées clavier/souris
tests/              Tests node:test de la logique du monde
```
