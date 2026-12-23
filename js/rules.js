/* PaperChess: the rules of chess. GPL v3 or later. Plain ES5 for old browsers.
   Squares are 0 (a1) to 63 (h8). Pieces are 1-6 for P N B R Q K, negative for Black. */
(function (root) {
  'use strict';
  var N = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  var D = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  var S = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var ALL = S.concat(D);
  var LETTERS = ' PNBRQK';

  function start() {
    var back = [4, 2, 3, 5, 6, 3, 2, 4], b = [], i;
    for (i = 0; i < 64; i++) { b[i] = 0; }
    for (i = 0; i < 8; i++) { b[i] = back[i]; b[8 + i] = 1; b[48 + i] = -1; b[56 + i] = -back[i]; }
    return { b: b, turn: 1, cas: 15, ep: -1, half: 0, full: 1 };
  }

  function fromFen(fen) {
    var p = fen.split(' '), b = [], rows = p[0].split('/'), r, f, i, c, k;
    for (i = 0; i < 64; i++) { b[i] = 0; }
    for (r = 0; r < 8; r++) {
      f = 0;
      for (i = 0; i < rows[r].length; i++) {
        c = rows[r].charAt(i);
        if (c >= '1' && c <= '8') { f += +c; } else {
          k = LETTERS.indexOf(c.toUpperCase());
          b[(7 - r) * 8 + f] = c === c.toUpperCase() ? k : -k;
          f++;
        }
      }
    }
    return {
      b: b, turn: p[1] === 'w' ? 1 : -1,
      cas: (p[2].indexOf('K') >= 0 ? 1 : 0) | (p[2].indexOf('Q') >= 0 ? 2 : 0) | (p[2].indexOf('k') >= 0 ? 4 : 0) | (p[2].indexOf('q') >= 0 ? 8 : 0),
      ep: p[3] && p[3] !== '-' ? sq(p[3]) : -1, half: +p[4] || 0, full: +p[5] || 1
    };
  }

  /* The en passant square is only written when a pawn can really take there. */
  function toFen(pos) {
    var out = '', r, f, p, gap, ep = moves(pos).some(function (m) { return m.t === pos.ep && Math.abs(pos.b[m.f]) === 1; });
    for (r = 7; r >= 0; r--) {
      gap = 0;
      for (f = 0; f < 8; f++) {
        p = pos.b[r * 8 + f];
        if (!p) { gap++; continue; }
        out += (gap || '') + (p > 0 ? LETTERS.charAt(p) : LETTERS.charAt(-p).toLowerCase());
        gap = 0;
      }
      out += (gap || '') + (r ? '/' : '');
    }
    return [out, pos.turn > 0 ? 'w' : 'b', (pos.cas & 1 ? 'K' : '') + (pos.cas & 2 ? 'Q' : '') + (pos.cas & 4 ? 'k' : '') + (pos.cas & 8 ? 'q' : '') || '-',
      ep ? name(pos.ep) : '-', pos.half, pos.full].join(' ');
  }

  function sq(s) { return (s.charCodeAt(1) - 49) * 8 + s.charCodeAt(0) - 97; }
  function name(s) { return String.fromCharCode(97 + (s & 7)) + ((s >> 3) + 1); }

  /* Is square s attacked by the side "by"? */
  function attacked(b, s, by) {
    var r = s >> 3, f = s & 7, i, x, y, p;
    y = r - by;
    if (y >= 0 && y < 8) {
      if (f > 0 && b[y * 8 + f - 1] === by) { return true; }
      if (f < 7 && b[y * 8 + f + 1] === by) { return true; }
    }
    for (i = 0; i < 8; i++) {
      x = f + N[i][0]; y = r + N[i][1];
      if (x >= 0 && x < 8 && y >= 0 && y < 8 && b[y * 8 + x] === 2 * by) { return true; }
    }
    for (i = 0; i < 8; i++) {
      x = f + ALL[i][0]; y = r + ALL[i][1];
      if (x >= 0 && x < 8 && y >= 0 && y < 8 && b[y * 8 + x] === 6 * by) { return true; }
      while (x >= 0 && x < 8 && y >= 0 && y < 8) {
        p = b[y * 8 + x];
        if (p) {
          p *= by;
          if (p === 5 || p === (i < 4 ? 4 : 3)) { return true; }
          break;
        }
        x += ALL[i][0]; y += ALL[i][1];
      }
    }
    return false;
  }

  function king(b, side) { for (var i = 0; i < 64; i++) { if (b[i] === 6 * side) { return i; } } return -1; }
  function inCheck(pos) { return attacked(pos.b, king(pos.b, pos.turn), -pos.turn); }

  /* Play a move {f, t, p} and return the new position. It must be a legal one. */
  function make(pos, m) {
    var b = pos.b.slice(), side = pos.turn, pc = b[m.f], kind = pc * side, cas = pos.cas, ep = -1, took = b[m.t];
    b[m.t] = m.p ? m.p * side : pc;
    b[m.f] = 0;
    if (kind === 1) {
      if (m.t === pos.ep) { b[m.t - 8 * side] = 0; took = 1; }
      if (Math.abs(m.t - m.f) === 16) { ep = m.f + 8 * side; }
    }
    if (kind === 6 && Math.abs(m.t - m.f) === 2) {
      if (m.t > m.f) { b[m.t - 1] = b[m.t + 1]; b[m.t + 1] = 0; } else { b[m.t + 1] = b[m.t - 2]; b[m.t - 2] = 0; }
    }
    if (m.f === 4) { cas &= ~3; }
    if (m.f === 60) { cas &= ~12; }
    if (m.f === 7 || m.t === 7) { cas &= ~1; }
    if (m.f === 0 || m.t === 0) { cas &= ~2; }
    if (m.f === 63 || m.t === 63) { cas &= ~4; }
    if (m.f === 56 || m.t === 56) { cas &= ~8; }
    return { b: b, turn: -side, cas: cas, ep: ep, half: kind === 1 || took ? 0 : pos.half + 1, full: pos.full + (side < 0 ? 1 : 0) };
  }

  function moves(pos) {
    var b = pos.b, side = pos.turn, out = [], ok = [], i, j, s, kind, r, f, x, y, t, dirs, slide, home, n;
    function pawn(from, to) {
      var y2 = to >> 3;
      if (y2 === 0 || y2 === 7) { for (var q = 5; q > 1; q--) { out.push({ f: from, t: to, p: q }); } } else { out.push({ f: from, t: to, p: 0 }); }
    }
    for (s = 0; s < 64; s++) {
      kind = b[s] * side;
      if (kind <= 0) { continue; }
      r = s >> 3; f = s & 7;
      if (kind === 1) {
        t = s + 8 * side;
        if (!b[t]) {
          pawn(s, t);
          if (r === (side > 0 ? 1 : 6) && !b[t + 8 * side]) { out.push({ f: s, t: t + 8 * side, p: 0 }); }
        }
        if (f > 0 && (b[t - 1] * side < 0 || t - 1 === pos.ep)) { pawn(s, t - 1); }
        if (f < 7 && (b[t + 1] * side < 0 || t + 1 === pos.ep)) { pawn(s, t + 1); }
        continue;
      }
      dirs = kind === 2 ? N : kind === 3 ? D : kind === 4 ? S : ALL;
      slide = kind > 2 && kind < 6;
      for (i = 0; i < dirs.length; i++) {
        x = f + dirs[i][0]; y = r + dirs[i][1];
        while (x >= 0 && x < 8 && y >= 0 && y < 8) {
          t = y * 8 + x;
          if (b[t] * side > 0) { break; }
          out.push({ f: s, t: t, p: 0 });
          if (b[t] || !slide) { break; }
          x += dirs[i][0]; y += dirs[i][1];
        }
      }
      home = side > 0 ? 4 : 60;
      if (kind === 6 && s === home && !attacked(b, s, -side)) {
        if ((pos.cas & (side > 0 ? 1 : 4)) && !b[s + 1] && !b[s + 2] && !attacked(b, s + 1, -side)) { out.push({ f: s, t: s + 2, p: 0 }); }
        if ((pos.cas & (side > 0 ? 2 : 8)) && !b[s - 1] && !b[s - 2] && !b[s - 3] && !attacked(b, s - 1, -side)) { out.push({ f: s, t: s - 2, p: 0 }); }
      }
    }
    for (j = 0; j < out.length; j++) {
      n = make(pos, out[j]);
      if (!attacked(n.b, king(n.b, side), -side)) { ok.push(out[j]); }
    }
    return ok;
  }

  /* Two positions repeat only if the same moves are possible, so en passant counts only when it can be played. */
  function key(pos, legal) {
    var ep = -1, i;
    if (pos.ep >= 0) { for (i = 0; i < legal.length; i++) { if (legal[i].t === pos.ep && Math.abs(pos.b[legal[i].f]) === 1) { ep = pos.ep; } } }
    return pos.b.join('') + '|' + pos.turn + '|' + pos.cas + '|' + ep;
  }

  function bareDraw(b) {
    var knights = 0, colours = {}, bishops = 0, i, k;
    for (i = 0; i < 64; i++) {
      k = Math.abs(b[i]);
      if (k === 1 || k === 4 || k === 5) { return false; }
      if (k === 2) { knights++; }
      if (k === 3) { bishops++; colours[((i >> 3) + i) & 1] = 1; }
    }
    if (knights + bishops <= 1) { return true; }
    return knights === 0 && !(colours[0] && colours[1]);
  }

  /* '' while the game goes on, otherwise why it ended. seen = how often this position has occurred. */
  function ending(pos, legal, seen) {
    if (!legal.length) { return inCheck(pos) ? 'checkmate' : 'stalemate'; }
    if (bareDraw(pos.b)) { return 'material'; }
    if (seen >= 3) { return 'repetition'; }
    if (pos.half >= 100) { return 'fifty'; }
    return '';
  }

  function uci(m) { return name(m.f) + name(m.t) + (m.p ? ' pnbrqk'.charAt(m.p) : ''); }
  function parse(s) { return { f: sq(s.substr(0, 2)), t: sq(s.substr(2, 2)), p: s.length > 4 ? ' pnbrqk'.indexOf(s.charAt(4)) : 0 }; }

  /* The move in normal chess notation, such as Nbd7 or exd8=Q+. */
  function san(pos, m, legal) {
    var kind = Math.abs(pos.b[m.f]), take = pos.b[m.t] || (kind === 1 && m.t === pos.ep), s, i, o, same = false, file = false, rank = false, n, after;
    if (kind === 6 && Math.abs(m.t - m.f) === 2) { s = m.t > m.f ? 'O-O' : 'O-O-O'; } else if (kind === 1) {
      s = (take ? name(m.f).charAt(0) + 'x' : '') + name(m.t) + (m.p ? '=' + LETTERS.charAt(m.p) : '');
    } else {
      for (i = 0; i < legal.length; i++) {
        o = legal[i];
        if (o.t === m.t && o.f !== m.f && pos.b[o.f] === pos.b[m.f]) {
          same = true;
          if ((o.f & 7) === (m.f & 7)) { file = true; }
          if ((o.f >> 3) === (m.f >> 3)) { rank = true; }
        }
      }
      s = LETTERS.charAt(kind) + (same ? (!file ? name(m.f).charAt(0) : !rank ? name(m.f).charAt(1) : name(m.f)) : '') + (take ? 'x' : '') + name(m.t);
    }
    n = make(pos, m);
    if (inCheck(n)) { after = moves(n); s += after.length ? '+' : '#'; }
    return s;
  }

  /* A short fingerprint of what stands where and who is to move, for looking positions up in a list. */
  function mark(pos) {
    var h = pos.turn > 0 ? 7 : 11, i;
    for (i = 0; i < 64; i++) { h = (h * 31 + pos.b[i] + 6) % 4294967291; }
    return h.toString(36);
  }

  root.Rules = { start: start, fromFen: fromFen, toFen: toFen, moves: moves, make: make, inCheck: inCheck, attacked: attacked, king: king, key: key, ending: ending, uci: uci, parse: parse, san: san, name: name, mark: mark };
})(typeof window !== 'undefined' ? window : this);
