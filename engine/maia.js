/*
 * Runs a Maia chess network (https://github.com/CSSLab/maia-chess, GPL-3.0) in plain JavaScript, in a worker.
 *
 * Messages in:  { id, net, start, moves, spread, floor, slip }
 *   net     which network, 1100, 1500 or 1900
 *   start   a FEN, or '' for the usual start
 *   moves   the moves so far, such as ['e2e4', 'e7e5']
 *   spread  how freely it picks among likely moves (0 = always the likeliest)
 *   floor   moves a human would play less often than this are not considered
 *   slip    how often it picks any legal move at random, for levels below Maia's own
 * Message out: { id, move } or { id, error }. With list: true it adds every legal move and its share.
 */
importScripts('../js/rules.js');

var net = null, loaded = 0, steady = {};

function load(level) {
  if (loaded === level) { return; }
  net = null; loaded = 0; steady = {};
  var x = new XMLHttpRequest();
  x.open('GET', 'maia-' + level + '.bin', false);
  x.responseType = 'arraybuffer';
  x.send();
  if (!x.response || x.response.byteLength < 1000) { throw new Error('Could not load Maia ' + level); }
  var buf = x.response, n = new DataView(buf).getUint32(0, true), bytes = new Uint8Array(buf, 4, n), s = '', i, at = 0;
  for (i = 0; i < n; i++) { s += String.fromCharCode(bytes[i]); }
  var index = JSON.parse(s);
  function next(Type) { var p = index[at++]; return new Type(buf, 4 + n + p[0], p[1]); }
  function plain() {
    var t = next(Int16Array), scale = next(Float32Array)[0], bias = next(Float32Array), f = new Float32Array(t.length), j;
    for (j = 0; j < t.length; j++) { f[j] = t[j] * scale; }
    return { t: f, bias: bias, out: bias.length };
  }
  function wino() { return { w: next(Int8Array), back: next(Float32Array), bias: next(Float32Array), sx: next(Float32Array)[0] }; }
  var made = { first: plain(), blocks: [] };
  for (i = 0; i < 6; i++) { made.blocks.push({ a: wino(), b: wino(), w1: next(Float32Array), b1: next(Float32Array), w2: next(Float32Array), b2: next(Float32Array) }); }
  made.last = wino();
  made.policy = plain();
  net = made; loaded = level;
}

/* Adds what one input value contributes to a plain 3 x 3 convolution. */
function spreadOut(y, L, square, channel, v) {
  var O = L.out, T = L.t, r = square >> 3, f = square & 7, dr, df, R, F, t, d, e;
  for (dr = -1; dr <= 1; dr++) {
    R = r - dr;
    if (R < 0 || R > 7) { continue; }
    for (df = -1; df <= 1; df++) {
      F = f - df;
      if (F < 0 || F > 7) { continue; }
      t = (channel * 9 + (dr + 1) * 3 + df + 1) * O;
      d = (R * 8 + F) * O;
      e = d + O;
      while (d < e) { y[d++] += v * T[t++]; }
    }
  }
}

/* A plane that is the same on every square is worked out once and kept. */
function addPlane(y, plane, v) {
  var p = steady[plane], i;
  if (!p) { p = steady[plane] = new Float32Array(4096); for (i = 0; i < 64; i++) { spreadOut(p, net.first, i, plane, 1); } }
  for (i = 0; i < 4096; i++) { y[i] += v * p[i]; }
}

/* The first layer. Positions are seen from the side to move, with up to 8 moves of history. */
function firstLayer(history) {
  var y = [], L = net.first, now = history[history.length - 1], side = now.turn, i, h, s, v, b;
  for (i = 0; i < 4096; i++) { y.push(L.bias[i & 63]); }
  for (h = 0; h < 8 && h < history.length; h++) {
    b = history[history.length - 1 - h].b;
    for (s = 0; s < 64; s++) {
      v = b[side > 0 ? s : s ^ 56] * side;
      if (v) { spreadOut(y, L, s, h * 13 + (v > 0 ? v - 1 : 5 - v), 1); }
    }
  }
  var c = now.cas, own = side > 0 ? c & 3 : c >> 2, other = side > 0 ? c >> 2 : c & 3;
  if (own & 2) { addPlane(y, 104, 1); }
  if (own & 1) { addPlane(y, 105, 1); }
  if (other & 2) { addPlane(y, 106, 1); }
  if (other & 1) { addPlane(y, 107, 1); }
  if (side < 0) { addPlane(y, 108, 1); }
  if (now.half) { addPlane(y, 109, now.half); }
  addPlane(y, 111, 1);
  for (i = 0; i < 4096; i++) { if (y[i] < 0) { y[i] = 0; } }
  return y;
}

/* One 3 x 3 convolution, 64 channels in and out, in whole numbers (Winograd 4 x 4). */
var X = [], Y = [], P = [];
(function () { var i; for (i = 0; i < 9216; i++) { X.push(0); Y.push(0); } for (i = 0; i < 36; i++) { P.push(0); } })();

function convolve(x, L, relu) {
  var sx = L.sx, W = L.w, back = L.back, bias = L.bias, out = [], t, r0, f0, c, r, f, R, F, i, p, a0, a1, a2, a3, a4, a5, u, base, o, w, v, xi;
  for (i = 0; i < 4096; i++) { out.push(0); }
  for (t = 0; t < 4; t++) {
    r0 = (t >> 1) * 4 - 1; f0 = (t & 1) * 4 - 1;
    for (c = 0; c < 64; c++) {
      p = 0;
      for (r = 0; r < 6; r++) {
        R = r0 + r;
        for (f = 0; f < 6; f++) { F = f0 + f; v = R < 0 || R > 7 || F < 0 || F > 7 ? 0 : x[(R * 8 + F) * 64 + c]; P[p++] = v === 0 ? 0 : (v * sx + (v > 0 ? 0.5 : -0.5)) | 0; }
      }
      for (i = 0; i < 36; i += 6) {
        a0 = P[i]; a1 = P[i + 1]; a2 = P[i + 2]; a3 = P[i + 3]; a4 = P[i + 4]; a5 = P[i + 5];
        P[i] = 4 * a0 - 5 * a2 + a4; P[i + 1] = a3 + a4 - 4 * (a1 + a2); P[i + 2] = 4 * (a1 - a2) - a3 + a4;
        P[i + 3] = 2 * (a3 - a1) - a2 + a4; P[i + 4] = 2 * (a1 - a3) - a2 + a4; P[i + 5] = 4 * a1 - 5 * a3 + a5;
      }
      base = t * 64 + c;
      for (i = 0; i < 6; i++) {
        a0 = P[i]; a1 = P[i + 6]; a2 = P[i + 12]; a3 = P[i + 18]; a4 = P[i + 24]; a5 = P[i + 30];
        X[i * 256 + base] = 4 * a0 - 5 * a2 + a4; X[(6 + i) * 256 + base] = a3 + a4 - 4 * (a1 + a2); X[(12 + i) * 256 + base] = 4 * (a1 - a2) - a3 + a4;
        X[(18 + i) * 256 + base] = 2 * (a3 - a1) - a2 + a4; X[(24 + i) * 256 + base] = 2 * (a1 - a3) - a2 + a4; X[(30 + i) * 256 + base] = 4 * a1 - 5 * a3 + a5;
      }
    }
  }
  /* Nearly all the time goes here: 8 inputs and all 4 board corners at once, so that most steps need no memory. */
  for (u = 0; u < 36; u++) {
    base = u * 256;
    for (o = 0; o < 256; o++) { Y[base + o] = 0; }
    for (c = 0; c < 64; c += 8) {
      xi = base + c;
      var x00 = X[xi], x01 = X[xi + 1], x02 = X[xi + 2], x03 = X[xi + 3], x04 = X[xi + 4], x05 = X[xi + 5], x06 = X[xi + 6], x07 = X[xi + 7],
        x10 = X[xi + 64], x11 = X[xi + 65], x12 = X[xi + 66], x13 = X[xi + 67], x14 = X[xi + 68], x15 = X[xi + 69], x16 = X[xi + 70], x17 = X[xi + 71],
        x20 = X[xi + 128], x21 = X[xi + 129], x22 = X[xi + 130], x23 = X[xi + 131], x24 = X[xi + 132], x25 = X[xi + 133], x26 = X[xi + 134], x27 = X[xi + 135],
        x30 = X[xi + 192], x31 = X[xi + 193], x32 = X[xi + 194], x33 = X[xi + 195], x34 = X[xi + 196], x35 = X[xi + 197], x36 = X[xi + 198], x37 = X[xi + 199];
      w = u * 4096 + c * 64;
      for (o = base, p = base + 64; o < p; o++, w += 8) {
        var w0 = W[w], w1 = W[w + 1], w2 = W[w + 2], w3 = W[w + 3], w4 = W[w + 4], w5 = W[w + 5], w6 = W[w + 6], w7 = W[w + 7];
        Y[o] += x00 * w0 + x01 * w1 + x02 * w2 + x03 * w3 + x04 * w4 + x05 * w5 + x06 * w6 + x07 * w7;
        Y[o + 64] += x10 * w0 + x11 * w1 + x12 * w2 + x13 * w3 + x14 * w4 + x15 * w5 + x16 * w6 + x17 * w7;
        Y[o + 128] += x20 * w0 + x21 * w1 + x22 * w2 + x23 * w3 + x24 * w4 + x25 * w5 + x26 * w6 + x27 * w7;
        Y[o + 192] += x30 * w0 + x31 * w1 + x32 * w2 + x33 * w3 + x34 * w4 + x35 * w5 + x36 * w6 + x37 * w7;
      }
    }
  }
  for (t = 0; t < 4; t++) {
    r0 = (t >> 1) * 4; f0 = (t & 1) * 4;
    for (c = 0; c < 64; c++) {
      base = t * 64 + c;
      for (i = 0; i < 36; i++) { P[i] = Y[i * 256 + base] * back[i * 64 + c]; }
      for (i = 0; i < 6; i++) {
        a0 = P[i]; a1 = P[i + 6] + P[i + 12]; a2 = P[i + 6] - P[i + 12]; a3 = P[i + 18] + P[i + 24]; a4 = P[i + 18] - P[i + 24]; a5 = P[i + 30];
        P[i] = a0 + a1 + a3; P[i + 6] = a2 + 2 * a4; P[i + 12] = a1 + 4 * a3; P[i + 18] = a2 + 8 * a4 + a5;
      }
      o = (r0 * 8 + f0) * 64 + c; v = bias[c];
      for (i = 0; i < 24; i += 6, o += 512) {
        a0 = P[i]; a1 = P[i + 1] + P[i + 2]; a2 = P[i + 1] - P[i + 2]; a3 = P[i + 3] + P[i + 4]; a4 = P[i + 3] - P[i + 4]; a5 = P[i + 5];
        p = a0 + a1 + a3 + v; out[o] = relu && p < 0 ? 0 : p;
        p = a2 + 2 * a4 + v; out[o + 64] = relu && p < 0 ? 0 : p;
        p = a1 + 4 * a3 + v; out[o + 128] = relu && p < 0 ? 0 : p;
        p = a2 + 8 * a4 + a5 + v; out[o + 192] = relu && p < 0 ? 0 : p;
      }
    }
  }
  return out;
}

function run(history) {
  var y = firstLayer(history), n, b, u, g, h, k, i, j, s, c, v, H;
  for (n = 0; n < 6; n++) {
    b = net.blocks[n];
    u = convolve(convolve(y, b.a, true), b.b, false);
    g = []; h = []; k = []; H = b.b1.length;
    for (i = 0; i < 64; i++) { g.push(0); }
    for (i = 0; i < 4096; i++) { g[i & 63] += u[i]; }
    for (j = 0; j < H; j++) { s = b.b1[j]; for (i = 0; i < 64; i++) { s += g[i] / 64 * b.w1[j * 64 + i]; } h.push(s > 0 ? s : 0); }
    for (j = 0; j < 128; j++) { s = b.b2[j]; for (i = 0; i < H; i++) { s += h[i] * b.w2[j * H + i]; } k.push(j < 64 ? 1 / (1 + Math.exp(-s)) : s); }
    for (i = 0; i < 4096; i++) { c = i & 63; v = y[i] + u[i] * k[c] + k[c + 64]; u[i] = v > 0 ? v : 0; }
    y = u;
  }
  return convolve(y, net.last, true);
}

/* Which of the network's 80 outputs stands for a move, both squares seen from the side to move. */
var KNIGHT = ['1,2', '2,1', '2,-1', '1,-2', '-1,-2', '-2,-1', '-2,1', '-1,2'], RAY = ['0,1', '1,1', '1,0', '1,-1', '0,-1', '-1,-1', '-1,0', '-1,1'];
function plane(from, to, piece) {
  var dx = (to & 7) - (from & 7), dy = (to >> 3) - (from >> 3), n = KNIGHT.indexOf(dx + ',' + dy);
  if (n >= 0) { return 56 + n; }
  if (piece > 2) { return 64 + (dx + 1) * 3 + (piece === 4 ? 0 : piece === 3 ? 1 : 2); }
  return RAY.indexOf((dx > 0 ? 1 : dx < 0 ? -1 : 0) + ',' + (dy > 0 ? 1 : dy < 0 ? -1 : 0)) * 7 + Math.max(Math.abs(dx), Math.abs(dy)) - 1;
}

/* The network's output for one move only: working out all 5120 would be wasted effort. */
function score(y, from, out) {
  var L = net.policy, T = L.t, s = L.bias[out], r = from >> 3, f = from & 7, dr, df, i, a, t;
  for (dr = -1; dr <= 1; dr++) {
    if (r + dr < 0 || r + dr > 7) { continue; }
    for (df = -1; df <= 1; df++) {
      if (f + df < 0 || f + df > 7) { continue; }
      a = ((r + dr) * 8 + f + df) * 64;
      t = ((dr + 1) * 3 + df + 1) * 80 + out;
      for (i = 0; i < 64; i++) { s += y[a + i] * T[i * 720 + t]; }
    }
  }
  return s;
}

function choose(q) {
  load(q.net);
  var pos = q.start ? Rules.fromFen(q.start) : Rules.start(), history = [pos], i, legal, y, flip, m, list = [], top = -Infinity, sum = 0, r, to;
  for (i = 0; i < q.moves.length; i++) { pos = Rules.make(pos, Rules.parse(q.moves[i])); history.push(pos); }
  legal = Rules.moves(pos);
  if (q.slip && Math.random() < q.slip) { return { id: q.id, move: Rules.uci(legal[Math.floor(Math.random() * legal.length)]) }; }
  y = run(history);
  flip = pos.turn > 0 ? 0 : 56;
  for (i = 0; i < legal.length; i++) {
    m = legal[i];
    /* The network writes castling as the king taking its own rook. */
    to = Math.abs(pos.b[m.f]) === 6 && Math.abs(m.f - m.t) === 2 ? (m.t > m.f ? m.f + 3 : m.f - 4) : m.t;
    r = score(y, m.f ^ flip, plane(m.f ^ flip, to ^ flip, m.p));
    list.push({ move: Rules.uci(m), share: r });
    if (r > top) { top = r; }
  }
  for (i = 0; i < list.length; i++) { list[i].share = Math.exp(list[i].share - top); sum += list[i].share; }
  list.sort(function (a, b) { return b.share - a.share; });
  for (i = 0; i < list.length; i++) { list[i].share /= sum; }
  var pick = list[0].move;
  if (q.spread) {
    var likely = list.filter(function (a) { return a.share >= q.floor || a === list[0]; }), total = 0;
    likely.forEach(function (a) { a.weight = Math.pow(a.share, 1 / q.spread); total += a.weight; });
    r = Math.random() * total;
    for (i = 0; i < likely.length; i++) { r -= likely[i].weight; if (r <= 0) { pick = likely[i].move; break; } }
  }
  return q.list ? { id: q.id, move: pick, list: list } : { id: q.id, move: pick };
}

onmessage = function (e) {
  var answer;
  try { if (e.data.load) { load(e.data.load); return; } answer = choose(e.data); } catch (err) { answer = { id: e.data.id, error: String(err && err.message || err) }; }
  postMessage(answer);
};
