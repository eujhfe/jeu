import { ITEMS, RECIPES, GAME_VERSION } from './constants.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(game) {
    this.game = game;
    this.lastInvV = -1;
    this.lastQuestsV = -1;
    this.craftTab = 'craft';
    this.hotbarEl = $('hotbar');
    this.slots = [];
    for (let i = 0; i < 8; i++) {
      const s = document.createElement('div');
      s.className = 'slot';
      s.innerHTML = `<span class="key">${i + 1}</span><span class="chip"></span><span class="count"></span>`;
      s.addEventListener('click', () => game.selectSlot(i));
      this.hotbarEl.appendChild(s);
      this.slots.push(s);
    }

    $('btn-new').addEventListener('click', () => { game.sfx.ensure(); game.newGame(); });
    $('btn-continue').addEventListener('click', () => { game.sfx.ensure(); game.continueGame(); });
    $('btn-menu-help').addEventListener('click', () => this.togglePanel('panel-help'));
    $('btn-resume').addEventListener('click', () => { game.paused = false; this.showOverlay(null); });
    $('btn-save').addEventListener('click', () => game.saveGame());
    $('btn-pause-help').addEventListener('click', () => this.togglePanel('panel-help'));
    $('btn-pause-new').addEventListener('click', () => game.newGame());
    $('btn-respawn').addEventListener('click', () => game.respawn());
    $('btn-win-continue').addEventListener('click', () => { game.state = 'play'; this.showOverlay(null); });
    $('btn-win-new').addEventListener('click', () => game.newGame());
    $('btn-help-close').addEventListener('click', () => this.closePanels());
    $('btn-craft-close').addEventListener('click', () => this.closePanels());
    $('btn-inv-close').addEventListener('click', () => this.closePanels());
    $('btn-chest-close').addEventListener('click', () => this.closePanels());

    document.querySelectorAll('#panel-craft .tab').forEach((b) => {
      b.addEventListener('click', () => {
        this.craftTab = b.dataset.tab;
        this.renderCraft();
      });
    });
    $('craft-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-recipe]');
      if (btn) game.craft(parseInt(btn.dataset.recipe, 10));
    });
    $('inv-grid').addEventListener('click', (e) => {
      const el = e.target.closest('[data-item]');
      if (el) game.moveToFront(el.dataset.item);
    });
    $('chest-grid').addEventListener('click', (e) => {
      const el = e.target.closest('[data-item]');
      if (el && this.chestIdx !== undefined) game.chestWithdraw(this.chestIdx, el.dataset.item);
    });
    $('chest-inv').addEventListener('click', (e) => {
      const el = e.target.closest('[data-item]');
      if (el && this.chestIdx !== undefined) game.chestDeposit(this.chestIdx, el.dataset.item);
    });

    $('btn-continue').disabled = !game.hasSave();
    $('menu-version').textContent = `version ${GAME_VERSION}`;
    this.updateQuests();
  }

  toast(msg, cls = 'info') {
    const box = $('toasts');
    const el = document.createElement('div');
    el.className = `toast ${cls}`;
    el.textContent = msg;
    box.appendChild(el);
    while (box.children.length > 6) box.removeChild(box.firstChild);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 4200);
  }

  showOverlay(name) {
    document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden'));
    if (name) {
      const el = $(`overlay-${name}`);
      if (el) {
        el.classList.remove('hidden');
        if (name === 'menu') $('btn-continue').disabled = !this.game.hasSave();
        if (name === 'win') this.fillWinStats();
      }
    }
  }

  togglePanel(id) {
    const el = $(id);
    const wasOpen = !el.classList.contains('hidden');
    this.closePanels();
    if (!wasOpen) {
      el.classList.remove('hidden');
      if (id === 'panel-craft') this.renderCraft();
      if (id === 'panel-inventory') this.renderInventory();
    }
  }

  openCraft(tab) {
    this.closePanels();
    this.craftTab = tab || 'craft';
    $('panel-craft').classList.remove('hidden');
    this.renderCraft();
  }

  openChest(idx) {
    this.closePanels();
    this.chestIdx = idx;
    $('panel-chest').classList.remove('hidden');
    this.renderChest();
  }

  closePanels() {
    ['panel-craft', 'panel-inventory', 'panel-help', 'panel-chest'].forEach((id) => $(id).classList.add('hidden'));
    this.chestIdx = undefined;
  }

  anyPanelOpen() {
    return ['panel-craft', 'panel-inventory', 'panel-help', 'panel-chest'].some((id) => !$(id).classList.contains('hidden'));
  }

  escape() {
    const g = this.game;
    if (this.anyPanelOpen()) { this.closePanels(); return; }
    if (g.state === 'win' || g.state === 'dead' || g.state === 'menu') return;
    if (g.paused) { g.paused = false; this.showOverlay(null); }
    else { g.paused = true; g.saveGame(true); this.showOverlay('pause'); }
  }

  renderCraft() {
    const g = this.game;
    document.querySelectorAll('#panel-craft .tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === this.craftTab);
    });
    const nearFire = g.nearCampfire ? g.nearCampfire() : false;
    const list = $('craft-list');
    list.innerHTML = '';
    RECIPES.forEach((r, idx) => {
      const isStation = r.station === 'campfire';
      if (this.craftTab === 'craft' && isStation) return;
      if (this.craftTab === 'campfire' && !isStation) return;
      const item = ITEMS[r.out];
      const can = g.canCraft(r);
      const row = document.createElement('div');
      row.className = 'recipe' + (can ? '' : ' disabled');
      const cost = Object.entries(r.cost).map(([it, n]) => {
        const have = g.inv.get(it) || 0;
        const ok = have >= n;
        return `<span class="cost ${ok ? 'ok' : 'lack'}">${ITEMS[it].name} ${have}/${n}</span>`;
      }).join('');
      const note = isStation && !nearFire ? '<span class="note">Trop loin du feu de camp</span>' : '';
      row.innerHTML = `
        <span class="chip" style="background:${item.color}"></span>
        <span class="rname">${item.name}${r.n > 1 ? ` x${r.n}` : ''}</span>
        <span class="rcost">${cost}${note}</span>
        <button data-recipe="${idx}" ${can ? '' : 'disabled'}>Fabriquer</button>`;
      list.appendChild(row);
    });
    if (!list.children.length) list.innerHTML = '<p class="empty">Aucune recette ici.</p>';
  }

  renderInventory() {
    const g = this.game;
    const grid = $('inv-grid');
    grid.innerHTML = '';
    if (!g.order.length) {
      grid.innerHTML = '<p class="empty">Inventaire vide. Creuse, casse des arbres, ramasse !</p>';
      return;
    }
    for (const item of g.order) {
      const n = g.inv.get(item) || 0;
      if (n <= 0) continue;
      const it = ITEMS[item];
      const el = document.createElement('div');
      el.className = 'inv-item' + (g.order[g.selected] === item ? ' selected' : '');
      el.dataset.item = item;
      el.title = (it.desc ? it.desc + '\n' : '') + 'Cliquer : mettre dans la barre d\'action';
      el.innerHTML = `<span class="chip" style="background:${it.color}"></span><span class="rname">${it.name}</span><span class="count">${n}</span>`;
      grid.appendChild(el);
    }
  }

  renderChest() {
    const g = this.game;
    if (this.chestIdx === undefined) return;
    const grid = $('chest-grid');
    const inv = $('chest-inv');
    grid.innerHTML = '';
    inv.innerHTML = '';
    const store = g.chestStores.get(this.chestIdx);
    if (!store || !store.size) {
      grid.innerHTML = '<p class="empty">Coffre vide.</p>';
    } else {
      for (const [item, n] of store) {
        const it = ITEMS[item];
        const el = document.createElement('div');
        el.className = 'inv-item';
        el.dataset.item = item;
        el.title = `Retirer 1 ${it.name}`;
        el.innerHTML = `<span class="chip" style="background:${it.color}"></span><span class="rname">${it.name}</span><span class="count">${n}</span>`;
        grid.appendChild(el);
      }
    }
    let any = false;
    for (const item of g.order) {
      const n = g.inv.get(item) || 0;
      if (n <= 0) continue;
      any = true;
      const it = ITEMS[item];
      const el = document.createElement('div');
      el.className = 'inv-item';
      el.dataset.item = item;
      el.title = `Déposer 1 ${it.name}`;
      el.innerHTML = `<span class="chip" style="background:${it.color}"></span><span class="rname">${it.name}</span><span class="count">${n}</span>`;
      inv.appendChild(el);
    }
    if (!any) inv.innerHTML = '<p class="empty">Inventaire vide.</p>';
  }

  syncHotbar() {
    const g = this.game;
    for (let i = 0; i < 8; i++) {
      const s = this.slots[i];
      const item = g.order[i];
      const n = item ? (g.inv.get(item) || 0) : 0;
      s.classList.toggle('selected', i === g.selected && n > 0);
      const chip = s.querySelector('.chip');
      const count = s.querySelector('.count');
      if (item && n > 0) {
        chip.style.background = ITEMS[item].color;
        chip.title = ITEMS[item].name;
        count.textContent = n;
      } else {
        chip.style.background = 'transparent';
        chip.title = '';
        count.textContent = '';
      }
    }
  }

  syncStats() {
    const g = this.game;
    if (!g.player) return;
    const p = g.player;
    const set = (id, v, color) => {
      const el = $(id);
      el.style.width = Math.max(0, Math.min(100, v)) + '%';
      el.style.background = color;
    };
    set('bar-hp', p.hp, p.hp > 30 ? '#d94f3d' : '#ff2222');
    set('bar-hunger', p.hunger, '#e8963d');
    set('bar-thirst', p.thirst, '#3d9be8');
    set('bar-energy', p.energy, '#e8d43d');
    set('bar-oxygen', p.oxygen, p.oxygen > 30 ? '#4dd2c0' : '#ff5555');

    const t2 = g.time % 300;
    let hour;
    if (t2 < 200) hour = 6 + (t2 / 200) * 16;
    else hour = 22 + ((t2 - 200) / 100) * 8;
    hour = hour % 24;
    const hh = String(Math.floor(hour)).padStart(2, '0');
    const mm = String(Math.floor((hour % 1) * 60)).padStart(2, '0');
    const icon = g.isNight() ? '🌙' : '☀️';
    let wicon = '';
    if (g.weather && g.weather.intensity > 0) wicon = g.weather.state === 'storm' ? '⛈️' : '🌧️';
    $('clock').textContent = `Jour ${g.day} — ${hh}:${mm} ${icon}${wicon}`;
  }

  updateQuests() {
    const g = this.game;
    const list = $('quest-list');
    list.innerHTML = '';
    for (const q of g.quests) {
      const li = document.createElement('li');
      li.className = q.done ? 'done' : '';
      li.textContent = (q.done ? '✔ ' : '◻ ') + q.label;
      list.appendChild(li);
    }
    this.lastQuestsV = g.questsVersion;
  }

  fillWinStats() {
    const g = this.game;
    $('win-days').textContent = g.day;
    $('win-dug').textContent = g.stats.dug;
    const mins = Math.floor(g.playTime / 60);
    $('win-time').textContent = `${mins} min`;
  }

  tick() {
    const g = this.game;
    if (g.state === 'menu') return;
    this.syncStats();
    if (g.invVersion !== this.lastInvV) {
      this.lastInvV = g.invVersion;
      this.syncHotbar();
      if (!$('panel-inventory').classList.contains('hidden')) this.renderInventory();
      if (!$('panel-craft').classList.contains('hidden')) this.renderCraft();
      if (!$('panel-chest').classList.contains('hidden')) this.renderChest();
    }
    if (g.questsVersion !== this.lastQuestsV) this.updateQuests();
  }
}
