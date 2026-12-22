// Makes engine/lozza.js and engine/lozza.bin from the released lozza.js 8.0.
// node tools/make-lozza.js path/to/lozza-8.0.js
const fs = require('fs');
let s = fs.readFileSync(process.argv[2], 'utf8').replace(/\r\n/g, '\n');
const hexMatch = /const WEIGHTS_HEX\s*=\s*`([^`]*)`;/.exec(s);
const bytes = Buffer.from(hexMatch[1].replace(/\s+/g, ''), 'hex');
fs.writeFileSync(__dirname + '/../engine/lozza.bin', bytes);
const swap = (from, to) => { if (s.split(from).length !== 2) { throw new Error('expected once: ' + from); } s = s.replace(from, () => to); };
swap(hexMatch[0], '');
swap('const TTSIZE           = 1 << 24;', 'const TTSIZE           = 1 << 18;');
const a = s.indexOf('function getWeightsBuffer() {'), b = s.indexOf('//}}}', a);
s = s.slice(0, a) + `function getWeightsBuffer() {

  const x = new XMLHttpRequest();
  x.open('GET', 'lozza.bin', false);
  x.responseType = 'arraybuffer';
  x.send();
  return new Uint8Array(x.response);

}

` + s.slice(b);
const loop = /    for \(let j = 0; j < NET_H1_SIZE; j\+\+\) \{\s*net_h1_w_flat\[lozIndex[^\n]*\n[^\n]*\n\s*\}\n/;
if (!loop.test(s)) { throw new Error('network loop not found'); }
s = s.replace(loop, `    const row = dataView.subarray(h, h + NET_H1_SIZE);
    net_h1_w_flat.set(row, lozIndex            * NET_H1_SIZE);  // us
    net_h2_w_flat.set(row, flipIndex(lozIndex) * NET_H1_SIZE);  // them
`);
s = `// Lozza 8.0 by Colin Jenkins, https://github.com/op12no2/lozza (see licences/lozza.txt).
// Changed for PaperChess by tools/make-lozza.js: the network is read from lozza.bin instead of
// text in this file, and the memory table (TTSIZE) is smaller. The chess is the same.
` + s;
fs.writeFileSync(__dirname + '/../engine/lozza.js', s);
console.log('lozza.js', s.length, 'lozza.bin', bytes.length);
