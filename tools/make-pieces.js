// Packs a folder of piece drawings per style into pieces/<style>.js.
// node tools/make-pieces.js path/to/lila/public/piece
const fs = require('fs');
['mpchess', 'cburnett', 'merida', 'celtic'].forEach(set => {
  const out = {};
  for (const c of 'wb') {
    for (const p of 'PNBRQK') {
      out[c + p] = fs.readFileSync(process.argv[2] + '/' + set + '/' + c + p + '.svg', 'utf8').replace(/\s+/g, ' ').trim();
    }
  }
  fs.writeFileSync(__dirname + '/../pieces/' + set + '.js', 'PIECES.' + set + ' = ' + JSON.stringify(out, null, 1) + ';\n');
});
