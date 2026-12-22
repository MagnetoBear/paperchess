// Writes sw.js with a fingerprint of every file, so that an update only downloads what changed.
// Run it after any change: node tools/make-sw.js
const fs = require('fs'), crypto = require('crypto'), root = __dirname + '/../';
const page = fs.readFileSync(root + 'index.html', 'utf8');
const files = ['index.html', 'app.css'].concat([...page.matchAll(/src="([^"]+)"/g)].map(m => m[1]),
  ['js/openings.txt', 'engine/maia.js', 'engine/maia-1100.bin', 'engine/lozza.js', 'engine/lozza.bin', 'puzzles/puzzles.txt',
    'engine/maia-1500.bin', 'engine/maia-1900.bin']);
const list = files.map(f => {
  const b = fs.readFileSync(root + f);
  return "  '" + f + "': ['" + crypto.createHash('sha256').update(b).digest('hex').slice(0, 12) + "', " + b.length + ']';
});
const text = fs.readFileSync(root + 'tools/sw-template.js', 'utf8').replace("  'FILES': 0", () => list.join(',\n'));
fs.writeFileSync(root + 'sw.js', text);
console.log(files.length + ' files');
