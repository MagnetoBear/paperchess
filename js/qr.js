/* Turns text into a QR code, as a grid of light and dark (ISO 18004, bytes, lowest error correction). */
var QR = (function () {
  'use strict';
  /* For versions 1 to 40: check bytes in each block, and the number of blocks. */
  var CHECK = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
  var BLOCKS = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];
  var EXP = [], LOG = [], i, x = 1;
  for (i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x << 1 ^ (x > 127 ? 285 : 0); }

  /* How many bytes fit in a version, check bytes included. */
  function room(v) {
    var bits = (16 * v + 128) * v + 64, marks;
    if (v > 1) { marks = Math.floor(v / 7) + 2; bits -= (25 * marks - 10) * marks - 55; if (v > 6) { bits -= 36; } }
    return bits >> 3;
  }
  function space(v) { return room(v) - CHECK[v - 1] * BLOCKS[v - 1]; }

  function bytes(text) { return unescape(encodeURIComponent(text)).split('').map(function (c) { return c.charCodeAt(0); }); }

  /* The remainder that lets a reader repair a block. */
  function check(data, count) {
    var gen = [1], out, k, j, f;
    for (k = 0; k < count; k++) {
      gen.push(0);
      for (j = gen.length - 1; j > 0; j--) { gen[j] ^= gen[j - 1] ? EXP[(LOG[gen[j - 1]] + k) % 255] : 0; }
    }
    out = data.slice();
    for (k = 0; k < count; k++) { out.push(0); }
    for (k = 0; k < data.length; k++) {
      f = out[k];
      if (f) { for (j = 1; j <= count; j++) { out[k + j] ^= EXP[(LOG[f] + LOG[gen[j]]) % 255]; } }
    }
    return out.slice(data.length);
  }

  /* The text with its length, padding and check bytes, in the order they are drawn. */
  function pack(text, v) {
    var bits = [], data = [], out = [], blocks = [], n = BLOCKS[v - 1], size = space(v), short = Math.floor(size / n), at = 0, k, j;
    function put(value, length) { while (length--) { bits.push(value >> length & 1); } }
    put(4, 4);
    put(text.length, v < 10 ? 8 : 16);
    text.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, size * 8 - bits.length));
    while (bits.length % 8) { bits.push(0); }
    for (k = 0; k < bits.length; k += 8) { for (x = 0, j = 0; j < 8; j++) { x = x * 2 + bits[k + j]; } data.push(x); }
    for (k = 0; data.length < size; k++) { data.push(k % 2 ? 17 : 236); }
    for (k = 0; k < n; k++) {
      j = short + (k >= n - size % n ? 1 : 0);
      blocks.push(data.slice(at, at + j));
      at += j;
    }
    for (k = 0; k <= short; k++) { for (j = 0; j < n; j++) { if (k < blocks[j].length) { out.push(blocks[j][k]); } } }
    blocks = blocks.map(function (b) { return check(b, CHECK[v - 1]); });
    for (k = 0; k < CHECK[v - 1]; k++) { for (j = 0; j < n; j++) { out.push(blocks[j][k]); } }
    return out;
  }

  /* { size, dark: size * size of 0 and 1 }, or null if the text is too long. */
  function make(string) {
    var text = bytes(string), v = 1, size, dark, fixed, data, r, c, k, n, up, rem, places, step;
    while (v <= 40 && (text.length + (v < 10 ? 2 : 3)) > space(v)) { v++; }
    if (v > 40) { return null; }
    size = v * 4 + 17;
    dark = new Uint8Array(size * size);
    fixed = new Uint8Array(size * size);
    function set(row, col, on) { if (row >= 0 && col >= 0 && row < size && col < size) { dark[row * size + col] = on ? 1 : 0; fixed[row * size + col] = 1; } }
    function square(row, col, reach, light) {
      var a, b, far;
      for (a = -reach; a <= reach; a++) { for (b = -reach; b <= reach; b++) { far = Math.max(Math.abs(a), Math.abs(b)); set(row + a, col + b, light.indexOf(far) < 0); } }
    }
    function remainder(value, length, by) { var q = value, z; for (z = 0; z < length; z++) { q = q << 1 ^ (q >> length - 1) * by; } return value << length | q; }

    for (k = 0; k < size; k++) { set(6, k, k % 2 === 0); set(k, 6, k % 2 === 0); }
    square(3, 3, 4, [2, 4]); square(3, size - 4, 4, [2, 4]); square(size - 4, 3, 4, [2, 4]);
    if (v > 1) {
      n = Math.floor(v / 7) + 2;
      step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
      places = [6];
      for (k = 0; k < n - 1; k++) { places.push(size - 7 - (n - 2 - k) * step); }
      for (r = 0; r < n; r++) { for (c = 0; c < n; c++) { if (!(r === 0 && c === 0 || r === 0 && c === n - 1 || r === n - 1 && c === 0)) { square(places[r], places[c], 2, [1]); } } }
    }
    /* Which mask (always the first, a chessboard) and which error correction, twice. */
    rem = remainder(8, 10, 1335) ^ 21522;
    for (k = 0; k < 15; k++) {
      n = rem >> k & 1;
      if (k < 6) { set(k, 8, n); } else if (k < 8) { set(k + 1, 8, n); } else if (k === 8) { set(8, 7, n); } else { set(8, 14 - k, n); }
      if (k < 8) { set(8, size - 1 - k, n); } else { set(size - 15 + k, 8, n); }
    }
    set(size - 8, 8, 1);
    if (v > 6) {
      rem = remainder(v, 12, 7973);
      for (k = 0; k < 18; k++) { r = Math.floor(k / 3); c = size - 11 + k % 3; set(r, c, rem >> k & 1); set(c, r, rem >> k & 1); }
    }

    data = pack(text, v);
    k = 0; up = true;
    for (c = size - 1; c > 0; c -= 2) {
      if (c === 6) { c = 5; }
      for (n = 0; n < size * 2; n++) {
        r = up ? size - 1 - (n >> 1) : n >> 1;
        x = r * size + c - (n & 1);
        if (!fixed[x]) { dark[x] = (k < data.length * 8 ? data[k >> 3] >> 7 - (k & 7) & 1 : 0) ^ (r + c - (n & 1) + 1) % 2; k++; }
      }
      up = !up;
    }
    return { size: size, dark: dark };
  }

  return { make: make };
})();
