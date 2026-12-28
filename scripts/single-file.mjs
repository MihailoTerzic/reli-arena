// Pravi samostalan dist/igra.html (kod + stil + modeli u jednom fajlu) - radi dvoklikom, bez servera.
// Pokretanje:  npm run single   (prvo napravi obican build pa ga spoji u jedan fajl)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

// modeli kao base64 (ucitava ih core/assets.js iz window.__MODELS__)
const models = {};
for (const f of fs.readdirSync(path.join(dist, 'models'))) {
  if (f.endsWith('.glb')) models[f] = fs.readFileSync(path.join(dist, 'models', f)).toString('base64');
}

// CSS
html = html.replace(/<link rel="stylesheet"[^>]*href="\.?\/?(assets\/[^"]+\.css)"[^>]*>/, (_, file) =>
  `<style>${fs.readFileSync(path.join(dist, file), 'utf8')}</style>`);

// JS (module) - mora u telo posle HTML-a, pa se vadi iz <head> i ubacuje na kraj
let js = '';
html = html.replace(/<script type="module"[^>]*src="\.?\/?(assets\/[^"]+\.js)"[^>]*><\/script>/, (_, file) => {
  js = fs.readFileSync(path.join(dist, file), 'utf8').replace(/<\/script/gi, '<\\/script');
  return '';
});
const inline = `<script>window.__MODELS__=${JSON.stringify(models)};</script>\n<script type="module">${js}</script>\n`;
html = html.replace('</body>', () => inline + '</body>');           // funkcija: bez specijalnih $ obrazaca
html = html.replace(/<link rel="icon"[^>]*>\s*/, '');

fs.writeFileSync(path.join(dist, 'igra.html'), html);
console.log('dist/igra.html', (html.length / 1048576).toFixed(2), 'MB');
