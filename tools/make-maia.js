// Turns the published Maia networks into the files engine/maia.js reads.
// node tools/make-maia.js path/to/maia_weights 1100 1500 1900
//
// The 3 x 3 convolutions between 64 channels are stored already transformed (Winograd 4 x 4), as
// 8-bit numbers with a scale for each frequency and output, so the Kindle only has to add and multiply.
const fs = require('fs'), zlib = require('zlib');

function fields(b, s, e) {
  const r = {};
  while (s < e) {
    let k = 0, sh = 0, c, v;
    do { c = b[s++]; k += (c & 127) * 2 ** sh; sh += 7; } while (c & 128);
    const type = k & 7;
    if (type === 0) { v = 0; sh = 0; do { c = b[s++]; v += (c & 127) * 2 ** sh; sh += 7; } while (c & 128); }
    else if (type === 2) { let n = 0; sh = 0; do { c = b[s++]; n += (c & 127) * 2 ** sh; sh += 7; } while (c & 128); v = [s, s + n]; s += n; }
    else if (type === 5) { v = b.readFloatLE(s); s += 4; } else { s += 8; }
    (r[k >> 3] = r[k >> 3] || []).push(v);
  }
  return r;
}

function read(file) {
  const b = zlib.gunzipSync(fs.readFileSync(file)), sub = v => fields(b, v[0], v[1]);
  const layer = v => {
    const o = sub(v), lo = o[1] ? o[1][0] : 0, hi = o[2] ? o[2][0] : 0, [s, e] = o[3][0], a = new Float32Array((e - s) / 2);
    for (let i = 0; i < a.length; i++) { a[i] = lo + b.readUInt16LE(s + 2 * i) / 65535 * (hi - lo); }
    return a;
  };
  // A convolution with its normalisation folded in: weights [out][in][9] and one bias per output.
  const conv = v => {
    const o = sub(v), w = layer(o[1][0]);
    if (!o[3]) { return { w, bias: layer(o[2][0]) }; }
    const mean = layer(o[3][0]), varr = layer(o[4][0]), gamma = layer(o[5][0]), beta = layer(o[6][0]), n = w.length / mean.length;
    const bias = new Float32Array(mean.length);
    for (let i = 0; i < mean.length; i++) {
      const q = gamma[i] / Math.sqrt(varr[i] + 1e-5);
      for (let j = 0; j < n; j++) { w[i * n + j] *= q; }
      bias[i] = beta[i] - mean[i] * q;
    }
    return { w, bias };
  };
  const w = sub(fields(b, 0, b.length)[10][0]);
  return {
    first: conv(w[1][0]),
    blocks: w[2].map(r => { const o = sub(r), s = sub(o[3][0]); return { a: conv(o[1][0]), b: conv(o[2][0]), se: [1, 2, 3, 4].map(k => layer(s[k][0])) }; }),
    last: conv(w[11][0]), policy: conv(w[3][0])
  };
}

const G = [[1 / 4, 0, 0], [-1 / 6, -1 / 6, -1 / 6], [-1 / 6, 1 / 6, -1 / 6], [1 / 24, 1 / 12, 1 / 6], [1 / 24, -1 / 12, 1 / 6], [0, 0, 1]];
// The largest activation entering each layer, over positions from human-like games, with room to spare.
const TOP = [11, 9, 12, 7, 14, 8, 15, 10, 28, 13, 33, 13, 30], ROOM = 1000;

function write(net, file) {
  const index = [], parts = [];
  let at = 0;
  const add = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); index.push([at, a.length]); parts.push(b); at += b.length; const pad = (4 - at % 4) % 4; if (pad) { parts.push(Buffer.alloc(pad)); at += pad; } };
  // Plain convolution, stored [in][9][out] as 16-bit numbers.
  const plain = L => {
    const O = L.bias.length, I = L.w.length / O / 9;
    let m = 0;
    for (const v of L.w) { m = Math.max(m, Math.abs(v)); }
    const t = new Int16Array(L.w.length);
    for (let o = 0; o < O; o++) { for (let i = 0; i < I; i++) { for (let k = 0; k < 9; k++) { t[(i * 9 + k) * O + o] = Math.round(L.w[(o * I + i) * 9 + k] / m * 32767); } } }
    add(t); add(Float32Array.of(m / 32767)); add(L.bias);
  };
  let n = 0;
  const wino = L => {
    const sx = ROOM / TOP[n++], w = new Int8Array(36 * 4096), back = new Float32Array(36 * 64);
    for (let u = 0; u < 6; u++) {
      for (let v = 0; v < 6; v++) {
        const f = u * 6 + v;
        for (let o = 0; o < 64; o++) {
          const row = [];
          let m = 1e-9;
          for (let i = 0; i < 64; i++) {
            let s = 0;
            for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) { s += G[u][a] * G[v][b] * L.w[(o * 64 + i) * 9 + a * 3 + b]; } }
            row.push(s); m = Math.max(m, Math.abs(s));
          }
          for (let i = 0; i < 64; i++) { w[f * 4096 + (i >> 3) * 512 + o * 8 + (i & 7)] = Math.round(row[i] / m * 127); }
          back[f * 64 + o] = m / 127 / sx;
        }
      }
    }
    add(w); add(back); add(L.bias); add(Float32Array.of(sx));
  };
  plain(net.first);
  net.blocks.forEach(b => { wino(b.a); wino(b.b); b.se.forEach(add); });
  wino(net.last);
  plain(net.policy);
  let head = JSON.stringify(index);
  while (head.length % 4) { head += ' '; }
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  fs.writeFileSync(file, Buffer.concat([size, Buffer.from(head), ...parts]));
  console.log(file, fs.statSync(file).size);
}

const [dir, ...levels] = process.argv.slice(2);
levels.forEach(l => write(read(dir + '/maia-' + l + '.pb.gz'), __dirname + '/../engine/maia-' + l + '.bin'));
