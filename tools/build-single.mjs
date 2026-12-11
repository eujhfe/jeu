import { readFileSync, writeFileSync } from 'node:fs';

const ORDER = ['constants', 'world', 'player', 'audio', 'render', 'ui', 'game', 'main'];

let js = '';
for (const name of ORDER) {
  let src = readFileSync(new URL(`../js/${name}.js`, import.meta.url), 'utf8');
  src = src.replace(/import\s*\{[^}]*\}\s*from\s*'[^']*';?/g, '');
  src = src.replace(/^export\s+/gm, '');
  js += `// ===== ${name}.js =====\n${src.trim()}\n\n`;
}

let html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');

html = html.replace(
  /<link rel="stylesheet" href="style.css">/,
  () => `<style>\n${css}\n</style>`,
);
html = html.replace(
  /<script type="module" src="js\/main\.js"><\/script>/,
  () => `<script type="module">\n${js}</script>`,
);

if (html.includes('js/main.js') || html.includes('style.css')) {
  throw new Error('inline incomplet : ressources externes restantes');
}

const out = new URL('../mon-abri-souterrain.html', import.meta.url);
writeFileSync(out, html);
console.log(`OK : mon-abri-souterrain.html généré (${(html.length / 1024).toFixed(0)} Ko)`);
