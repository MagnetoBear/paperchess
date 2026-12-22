// Makes js/openings.txt from https://github.com/lichess-org/chess-openings (CC0): one line for each
// opening of at most 10 half-moves, as the moves followed by | and the name.
// node tools/make-openings.js folder-with-the-tsv-files
const fs = require('fs'), vm = require('vm'), c = {};
vm.createContext(c);
vm.runInContext(fs.readFileSync(__dirname + '/../js/rules.js', 'utf8'), c);
const R = c.Rules, out = [];
for (const f of 'abcde') {
  for (const l of fs.readFileSync(process.argv[2] + '/' + f + '.tsv', 'utf8').trim().split('\n').slice(1)) {
    const [, name, pgn] = l.split('\t'), sans = pgn.split(' ').filter(t => !/^\d+\./.test(t));
    if (sans.length > 10) { continue; }
    let p = R.start();
    const moves = sans.map(s => {
      const legal = R.moves(p), m = legal.find(x => R.san(p, x, legal).replace(/[+#]/, '') === s.replace(/[+#]/, ''));
      if (!m) { throw new Error('cannot play ' + s + ' in ' + pgn); }
      p = R.make(p, m);
      return R.uci(m);
    });
    // Two parts of a name are enough: "Sicilian Defense, Najdorf Variation".
    out.push(moves.join('') + '|' + name.split(/[:,] /).slice(0, 2).join(', '));
  }
}
fs.writeFileSync(__dirname + '/../js/openings.txt', '\n' + out.join('\n') + '\n');
console.log(out.length);
