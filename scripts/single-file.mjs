// Builds a standalone dist/igra.html (code + styles + models in one file), opens with a double click.
// Usage: npm run single  (runs a normal build first, then inlines it)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

// models as base64 (core/assets.js reads them from window.__MODELS__)
const models = {};
for (const f of fs.readdirSync(path.join(dist, 'models'))) {
  if (f.endsWith('.glb')) models[f] = fs.readFileSync(path.join(dist, 'models', f)).toString('base64');
}

// CSS
html = html.replace(/<link rel="stylesheet"[^>]*href="\.?\/?(assets\/[^"]+\.css)"[^>]*>/, (_, file) =>
  `<style>${fs.readFileSync(path.join(dist, file), 'utf8')}</style>`);

// JS (module): must go at the end of the body, so pull it out of <head>
let js = '';
html = html.replace(/<script type="module"[^>]*src="\.?\/?(assets\/[^"]+\.js)"[^>]*><\/script>/, (_, file) => {
  js = fs.readFileSync(path.join(dist, file), 'utf8').replace(/<\/script/gi, '<\\/script');
  return '';
});
const inline = `<script>window.__MODELS__=${JSON.stringify(models)};</script>\n<script type="module">${js}</script>\n`;
html = html.replace('</body>', () => inline + '</body>');  // function form: avoids special $ patterns
html = html.replace(/<link rel="icon"[^>]*>\s*/, '');

fs.writeFileSync(path.join(dist, 'igra.html'), html);
console.log('dist/igra.html', (html.length / 1048576).toFixed(2), 'MB');
