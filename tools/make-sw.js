// Writes sw.js with a fingerprint of every file, so that an update only downloads what changed.
// It also puts those fingerprints in index.html, so that a browser never mixes old and new files.
// Run it after any change: node tools/make-sw.js
const fs = require('fs'), crypto = require('crypto'), root = __dirname + '/../';
const print = f => crypto.createHash('sha256').update(fs.readFileSync(root + f)).digest('hex').slice(0, 12);
const page = fs.readFileSync(root + 'index.html', 'utf8').replace(/((?:src|href)=")([\w\/]+\.(?:js|css))[^"]*"/g, (_, start, f) => start + f + '?' + print(f) + '"');
fs.writeFileSync(root + 'index.html', page);
const files = ['index.html', 'app.css'].concat([...page.matchAll(/src="([^"?]+)/g)].map(m => m[1]),
  ['js/openings.txt', 'js/book.txt', 'engine/maia.js', 'engine/maia-1100.bin', 'engine/lozza.js', 'engine/lozza.bin', 'puzzles/puzzles.txt',
    'engine/maia-1500.bin', 'engine/maia-1900.bin']);
const list = files.map(f => "  '" + f + "': ['" + print(f) + "', " + fs.statSync(root + f).size + ']');
const text = fs.readFileSync(root + 'tools/sw-template.js', 'utf8').replace("  'FILES': 0", () => list.join(',\n'));
fs.writeFileSync(root + 'sw.js', text);
console.log(files.length + ' files');
