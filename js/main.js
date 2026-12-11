import { Game } from './game.js';
import { Renderer } from './render.js';
import { UI } from './ui.js';

const canvas = document.getElementById('game');
const game = new Game();
const renderer = new Renderer(canvas, document.getElementById('minimap'));
const ui = new UI(game);
game.ui = ui;
game.renderer = renderer;

document.getElementById('hud').classList.remove('hidden');

const input = game.input;
const gameKeys = new Set([
  'KeyA', 'KeyQ', 'KeyD', 'KeyW', 'KeyZ', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'Space', 'ShiftLeft', 'ShiftRight',
]);

function setKey(code, down) {
  switch (code) {
    case 'KeyA': case 'KeyQ': case 'ArrowLeft': input.left = down; break;
    case 'KeyD': case 'ArrowRight': input.right = down; break;
    case 'KeyW': case 'KeyZ': case 'ArrowUp': input.up = down; break;
    case 'KeyS': case 'ArrowDown': input.down = down; break;
    case 'Space': input.jump = down; break;
    case 'ShiftLeft': case 'ShiftRight': input.sprint = down; break;
    default: break;
  }
}

window.addEventListener('keydown', (e) => {
  if (gameKeys.has(e.code)) {
    e.preventDefault();
    setKey(e.code, true);
    return;
  }
  if (e.repeat) return;
  switch (e.code) {
    case 'Tab':
      e.preventDefault();
      if (game.state !== 'menu') ui.togglePanel('panel-inventory');
      break;
    case 'KeyC':
      if (game.state !== 'menu') ui.togglePanel('panel-craft');
      break;
    case 'KeyH':
      ui.togglePanel('panel-help');
      break;
    case 'KeyE':
      game.interact();
      break;
    case 'KeyF':
      game.eatSelected();
      break;
    case 'Escape':
      ui.escape();
      break;
    default:
      if (/^Digit[1-8]$/.test(e.code)) game.selectSlot(parseInt(e.code.slice(5), 10) - 1);
      break;
  }
});

window.addEventListener('keyup', (e) => setKey(e.code, false));
window.addEventListener('blur', () => {
  setKey('KeyA', false); setKey('KeyD', false); setKey('KeyW', false); setKey('KeyS', false);
  setKey('Space', false); setKey('ShiftLeft', false);
  game.mouse.lmb = false;
});

canvas.addEventListener('mousemove', (e) => {
  game.mouse.x = e.offsetX;
  game.mouse.y = e.offsetY;
});

canvas.addEventListener('mousedown', (e) => {
  game.sfx.ensure();
  if (e.button === 0) game.mouse.lmb = true;
  if (e.button === 2) game.interact();
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) game.mouse.lmb = false;
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  game.cycleSlot(e.deltaY > 0 ? 1 : -1);
}, { passive: false });

window.addEventListener('resize', () => renderer.resize());

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  renderer.draw(game, dt);
  ui.tick();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
