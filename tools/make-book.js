// Makes js/book.txt: the fingerprints of well-known positions, whatever the order of moves that led there.
// node tools/make-book.js games.jsonl
//
// They come from js/openings.txt and from real games (a sample of the Lichess database, CC0): positions
// within the first 16 half-moves that were reached at least 15 times, by a move that cost little.
// Each line of games.jsonl holds { m: the moves in SAN, e: Stockfish's score for White after each move }.
const fs = require('fs'), vm = require('vm'), { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const c = {};
vm.createContext(c);
vm.runInContext(fs.readFileSync(__dirname + '/../js/rules.js', 'utf8'), c);
const R = c.Rules, chance = s => 100 / (1 + Math.exp(-0.00368208 * Math.max(-3000, Math.min(3000, s))));

if (isMainThread) {
  const book = new Set(), seen = new Map(), threads = 4;
  for (const l of fs.readFileSync(__dirname + '/../js/openings.txt', 'utf8').trim().split('\n')) {
    let p = R.start();
    for (const u of l.split('|')[0].match(/[a-h][1-8][a-h][1-8]/g)) { p = R.make(p, R.parse(u)); book.add(R.mark(p)); }
  }
  const lines = book.size;
  let left = threads;
  for (let i = 0; i < threads; i++) {
    new Worker(__filename, { workerData: { file: process.argv[2], i, threads } }).on('message', part => {
      for (const [k, n, cost] of part) { const o = seen.get(k) || [0, 0]; seen.set(k, [o[0] + n, o[1] + cost]); }
      if (--left) { return; }
      for (const [k, [n, cost]] of seen) { if (n >= 15 && cost / n < 6) { book.add(k); } }
      fs.writeFileSync(__dirname + '/../js/book.txt', '\n' + [...book].sort().join('\n') + '\n');
      console.log(lines + ' positions from openings, ' + book.size + ' with real games');
    });
  }
} else {
  const seen = new Map();
  fs.readFileSync(workerData.file, 'utf8').split('\n').forEach((l, i) => {
    if (!l || i % workerData.threads !== workerData.i) { return; }
    const g = JSON.parse(l), sans = g.m.split(' ');
    let p = R.start();
    for (let n = 0; n < 16 && n < sans.length; n++) {
      const legal = R.moves(p), bare = sans[n].replace(/[+#]/, ''), m = legal.find(x => R.san(p, x, legal).replace(/[+#]/, '') === bare);
      if (!m) { return; }
      p = R.make(p, m);
      const before = n ? g.e[n - 1] : 30, after = g.e[n], cost = before === null || after === null || after === undefined ? 0 : Math.max(0, (n % 2 ? -1 : 1) * (chance(before) - chance(after)));
      const k = R.mark(p), o = seen.get(k) || [0, 0];
      seen.set(k, [o[0] + 1, o[1] + cost]);
    }
  });
  parentPort.postMessage([...seen].filter(x => x[1][0] > 1).map(([k, [n, cost]]) => [k, n, cost]));
}
