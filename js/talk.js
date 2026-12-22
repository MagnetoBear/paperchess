/* The line of text above the board: what just happened, the opening's name, and the coach's notes.
   It reads like the notes printed beside a game in a chess book: nobody speaks, and nobody is praised or scolded.
   The coach's notes ask more than they tell, hold one idea each, and give general advice once a game. */
var Talk = (function () {
  'use strict';
  var NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'], VALUE = [0, 1, 3, 3, 5, 9, 100], openings = null;

  function loadOpenings() {
    var x;
    if (openings !== null) { return; }
    openings = '';
    x = new XMLHttpRequest();
    x.open('GET', 'js/openings.txt');
    x.onload = function () { openings = x.responseText; };
    x.send();
  }

  function nameAfter(d, n) {
    var key = '\n' + d.moves.slice(0, n).join('') + '|', at = openings.indexOf(key);
    return at < 0 ? '' : openings.slice(at + key.length, openings.indexOf('\n', at + 1));
  }

  /* The opening's name if it is new: reached with the last move, or with one of the last two. */
  function opening(d, two) {
    var n = d.moves.length, name, k;
    if (d.start || n > 11 || !n || !openings) { return ''; }
    name = nameAfter(d, n);
    if (!name && two) { name = nameAfter(d, --n); }
    for (k = n - 1; name && k > 0; k--) { if (nameAfter(d, k)) { return nameAfter(d, k) === name ? '' : name; } }
    return name;
  }

  /* What happened in move n, counting from 1. */
  function about(g, n) {
    var was = g.line[n - 1], is = g.line[n], m = Rules.parse(g.data.moves[n - 1]), side = was.turn, kind = Math.abs(was.b[m.f]);
    return {
      m: m, was: was, is: is, side: side, kind: kind,
      took: Math.abs(was.b[m.t]) || (kind === 1 && (m.f & 7) !== (m.t & 7) ? 1 : 0),
      castled: kind === 6 && Math.abs(m.f - m.t) === 2, check: Rules.inCheck(is)
    };
  }

  function colour(side) { return side > 0 ? 'White' : 'Black'; }

  /* 'White takes the knight', 'Black castles', 'White plays bishop to c4' */
  function deed(a) {
    var who = colour(a.side), end = a.check ? ', check.' : '.';
    if (a.castled) { return who + ' castles' + end; }
    if (a.took) { return who + ' takes the ' + NAMES[a.took] + end; }
    if (a.m.p) { return who + '\u2019s pawn becomes a ' + NAMES[a.m.p] + end; }
    return who + ' plays ' + NAMES[a.kind] + ' to ' + Rules.name(a.m.t) + end;
  }

  function join(parts) { return parts.filter(Boolean).join(' '); }

  /* The value of the cheapest piece of that side that can take on s, or 0. */
  function cheapest(pos, side, s) {
    var p = pos, least = 0;
    if (pos.turn !== side) { p = { b: pos.b, turn: side, cas: 0, ep: -1, half: 0, full: 1 }; }
    Rules.moves(p).forEach(function (m) { var v = VALUE[Math.abs(p.b[m.f])]; if (m.t === s && (!least || v < least)) { least = v; } });
    return least;
  }

  /* The person's most valuable piece that could be lost for less than it is worth, as a square, or -1. */
  function loose(pos, side) {
    var s, v, by, worst = -1;
    for (s = 0; s < 64; s++) {
      v = VALUE[Math.abs(pos.b[s])];
      if (pos.b[s] * side <= 0 || v < 3 || v > 9 || !Rules.attacked(pos.b, s, -side)) { continue; }
      by = cheapest(pos, -side, s);
      if (by && (by < v || !Rules.attacked(pos.b, s, side)) && (worst < 0 || v > VALUE[Math.abs(pos.b[worst])])) { worst = s; }
    }
    return worst;
  }

  function material(b, side) {
    var i, sum = 0;
    for (i = 0; i < 64; i++) { if (b[i] && Math.abs(b[i]) < 6) { sum += VALUE[Math.abs(b[i])] * (b[i] > 0 ? 1 : -1); } }
    return sum * side;
  }

  /* After the person's move, while the bot thinks. */
  function waiting(g) {
    var d = g.data, n = d.moves.length, bot = colour(-d.side), a, name;
    if (!n) { return bot + ' begins.'; }
    a = about(g, n);
    if (d.kind === 'coach') { return join([deed(a), onMove(g, a)]) || bot + ' is thinking.'; }
    name = opening(d);
    return join([deed(a), name ? name + '.' : '', bot + ' is thinking.']);
  }

  /* After the other side's move. */
  function yours(g) {
    var d = g.data, n = d.moves.length, me = colour(d.side), a, name;
    if (!n) { return d.kind === 'coach' ? 'White begins. A pawn in the middle opens the way for the pieces behind it.' : 'White begins.'; }
    a = about(g, n);
    if (d.kind === 'coach') { return deed(a) + ' ' + onReply(g, a); }
    name = opening(d);
    return join([deed(a), name ? name + '.' : '', me + ' to move.']);
  }

  /* A note on the person's last move: what it did, never whether they were clever. */
  function onMove(g, a) {
    var d = g.data, n = d.moves.length, loss = Review.loss(d, n), best = d.notes && d.notes[n - 1] && d.notes[n - 1][1] === d.moves[n - 1];
    var bot = colour(-a.side), piece = NAMES[a.kind], before = n > 2 ? Rules.parse(d.moves[n - 3]) : null, last = n > 1 ? Rules.parse(d.moves[n - 2]) : null;
    if (loss !== null && loss >= 7) { return ['It gives ' + bot + ' a chance.', 'There was something better.', bot + ' may be glad to see it.'][(n >> 1) % 3]; }
    if (a.castled) { return 'The king is safer now, and the rook has joined the game.'; }
    if (a.took && last && last.t === a.m.t) { return 'The exchange is made.'; }
    if (a.took > 1 && !Rules.attacked(a.is.b, a.m.t, -a.side)) { return 'It stood unguarded.'; }
    if (a.check) { return best ? 'The king has to answer.' : 'The king has to answer, but what has the check gained?'; }
    if (n <= 10 && a.kind === 5) { return 'An early queen can be chased while other pieces come out.'; }
    if (n <= 16 && !a.took && before && before.t === a.m.f && a.kind > 1 && !Rules.attacked(a.was.b, a.m.f, -a.side)) { return 'The same ' + piece + ' again, while others wait at home.'; }
    if (n <= 20 && (a.kind === 2 || a.kind === 3) && (a.m.f >> 3) === (a.side > 0 ? 0 : 7)) { return best ? 'The ' + piece + ' finds its best square.' : 'Another piece joins the game.'; }
    if (n <= 4 && a.kind === 1 && (a.m.t & 7) > 1 && (a.m.t & 7) < 6) { return 'It claims space in the middle.'; }
    if (best) { return 'The strongest move here.'; }
    return bot + ' is thinking.';
  }

  /* General advice comes once a game. Asking again about the same position gives the same answer. */
  function once(d, key) {
    d.said = d.said || {};
    if (d.said[key] === undefined || d.said[key] > d.moves.length) { d.said[key] = d.moves.length; }
    return d.said[key] === d.moves.length;
  }

  /* What to look at next: first what the last move did, then the plan. */
  function onReply(g, a) {
    var d = g.data, b = a.is.b, side = d.side, n = d.moves.length, me = colour(side), name = opening(d, true), own = side > 0 ? 0 : 56, home, s, lead, pieces = 0;
    if (a.check) { return 'The king can move away, or the check can be blocked or taken.'; }
    if (a.took) {
      return g.legal.some(function (m) { return m.t === a.m.t; }) ? 'Can ' + me + ' take back, and is it safe?' : 'It stood unguarded.';
    }
    if (loose(a.is, side) >= 0) { return once(d, 'risk') ? 'Something is under attack. What does ' + colour(-side) + ' want to take?' : 'What does it threaten?'; }
    if (name) { return name + '.'; }
    for (s = 0; s < 64; s++) { if (b[s] && Math.abs(b[s]) > 1 && Math.abs(b[s]) < 6) { pieces++; } }
    lead = material(b, side);
    if (n >= 14 && n < 40 && (a.is.cas & (side > 0 ? 3 : 12)) && once(d, 'castle')) { return me + '\u2019s king still stands in the middle. Castling would bring it to safety.'; }
    if (n >= 14 && n < 40) {
      home = [1, 6, 2, 5].filter(function (f) { return b[own + f] === side * (f === 1 || f === 6 ? 2 : 3); })[0];
      if (home !== undefined && once(d, 'home')) { return 'The ' + NAMES[Math.abs(b[own + home])] + ' on ' + Rules.name(own + home) + ' has not moved yet.'; }
    }
    if (pieces <= 6) {
      if (once(d, 'king')) { return 'Few pieces remain. The king can come out and help.'; }
      if (once(d, 'pawns')) { return 'The pawns matter most now. Which of them can get through?'; }
    }
    if (lead >= 3 && once(d, 'ahead')) { return me + ' is ahead, so every trade helps ' + me + '.'; }
    if (lead <= -3 && once(d, 'behind')) { return me + ' is behind. Keeping pieces on the board keeps chances alive.'; }
    if (n >= 12 && once(d, 'forcing')) { return 'Checks first, then captures, then threats.'; }
    if (n >= 24 && once(d, 'worst')) { return 'Which of ' + me + '\u2019s pieces does the least?'; }
    if (n >= 34 && once(d, 'answer')) { return 'Every move has an answer. What would this one be?'; }
    return me + ' to move.';
  }

  return { waiting: waiting, yours: yours, loadOpenings: loadOpenings, material: material };
})();
