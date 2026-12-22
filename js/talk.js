/* The line of text above the board: what just happened, the opening's name, and the coach's notes.
   Against a bot there are only musings on the person's turn, from musings.js.
   It reads like the notes printed beside a game in a chess book: nobody speaks, and nobody is praised or scolded.
   The coach's notes ask more than they tell, hold one idea each, and give general advice once a game. */
var Talk = (function () {
  'use strict';
  var NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'], VALUE = [0, 1, 3, 3, 5, 9, 100], openings = null, book = '', known = {};

  function load(file, then) {
    var x = new XMLHttpRequest();
    x.open('GET', file);
    x.onload = function () { then(x.responseText); };
    x.send();
  }
  function loadOpenings() {
    if (openings !== null) { return; }
    openings = '';
    load('js/openings.txt', function (t) { openings = t; });
    load('js/book.txt', function (t) { book = t; known = {}; });
  }

  function nameAfter(d, n) {
    var key = '\n' + d.moves.slice(0, n).join('') + '|', at = openings.indexOf(key);
    return at < 0 ? '' : openings.slice(at + key.length, openings.indexOf('\n', at + 1));
  }

  /* The opening's name if it is new: reached with the last move, or with one of the last two. */
  function opening(d, two) {
    var n = d.moves.length, name, k;
    if (d.start || n > 17 || !n || !openings) { return ''; }
    name = nameAfter(d, n);
    if (!name && two) { name = nameAfter(d, --n); }
    for (k = n - 1; name && k > 0; k--) { if (nameAfter(d, k)) { return nameAfter(d, k) === name ? '' : name; } }
    return name;
  }

  /* Does move n lead to a well-known position: from the opening books, or common in real games? */
  function inBook(d, n) {
    var key, p, i;
    if (d.start || n > 16 || n < 1 || !book) { return false; }
    key = d.moves.slice(0, n).join('');
    if (known[key] === undefined) {
      p = Rules.start();
      for (i = 0; i < n; i++) { p = Rules.make(p, Rules.parse(d.moves[i])); }
      known[key] = book.indexOf('\n' + Rules.mark(p) + '\n') >= 0;
    }
    return known[key];
  }

  /* The name the opening had by move n. */
  function openingAt(d, n) { for (n = Math.min(n, 16); n > 0 && openings; n--) { if (nameAfter(d, n)) { return nameAfter(d, n); } } return ''; }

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
    var d = g.data, n = d.moves.length, bot = colour(-d.side), a;
    if (!n) { return bot + ' begins.'; }
    if (d.kind !== 'coach') { return bot + ' is thinking.'; }
    a = about(g, n);
    return join([deed(a), onMove(g, a)]);
  }

  /* A clue for a coach game once the person has thought for a while. It says what to look for, never the move.
     answer: [score for White, best move] */
  function clue(g, answer, second) {
    var pos = Game.now(g), m = Rules.parse(answer[1]), kind = Math.abs(pos.b[m.f]), home = pos.turn > 0 ? 0 : 7, me = colour(pos.turn), risk;
    var took = Math.abs(pos.b[m.t]), next = Rules.make(pos, m);
    if (second) {
      if (kind === 6) { return Math.abs(m.f - m.t) === 2 ? 'Castling is possible.' : 'The king has a good move.'; }
      return (count(pos, kind) > 1 ? 'One of the ' + NAMES[kind] + 's' : 'The ' + NAMES[kind]) + ' has a good move.';
    }
    if (answer[0] * pos.turn > 20000) { return 'There is a forced checkmate here.'; }
    if (Rules.inCheck(pos)) { return took ? 'The check can be answered by taking.' : kind === 6 ? 'The king should move.' : 'The check can be blocked.'; }
    if (took > 1 && (VALUE[took] > VALUE[kind] || !Rules.attacked(pos.b, m.t, -pos.turn))) { return colour(-pos.turn) + ' has left something to take.'; }
    if (Rules.inCheck(next)) { return 'Look at the checks.'; }
    risk = loose(pos, pos.turn);
    if (risk >= 0) { return 'The ' + NAMES[Math.abs(pos.b[risk])] + ' on ' + Rules.name(risk) + ' is in danger.'; }
    if (took) { return 'Look at the captures.'; }
    if (kind === 6 && Math.abs(m.f - m.t) === 2) { return 'The king could be safer.'; }
    if (loose(next, -pos.turn) >= 0 && loose({ b: pos.b, turn: -pos.turn, cas: 0, ep: -1, half: 0, full: 1 }, -pos.turn) < 0) { return me + ' can make a threat.'; }
    if ((kind === 2 || kind === 3) && (m.f >> 3) === home) { return 'Another piece could come out.'; }
    if (kind === 1) { return 'A pawn move is good here.'; }
    return 'One piece has a better square.';
  }
  function count(pos, kind) { return pos.b.filter(function (p) { return p === kind * pos.turn; }).length; }

  /* After the other side's move. */
  function yours(g) {
    var d = g.data, n = d.moves.length, a, name;
    if (!n) { return d.kind === 'coach' ? 'White begins. A centre pawn is a good start.' : 'White begins.'; }
    a = about(g, n);
    if (d.kind === 'coach') { return deed(a) + ' ' + onReply(g, a); }
    name = opening(d, true);
    return join([a.check ? 'Check.' : '', name ? name + '.' : Musings.line(g, a)]);
  }

  /* A note on the person's last move: what it did, never whether they were clever. */
  function onMove(g, a) {
    var d = g.data, n = d.moves.length, loss = Review.loss(d, n), best = d.notes && d.notes[n - 1] && d.notes[n - 1][1] === d.moves[n - 1];
    var bot = colour(-a.side), piece = NAMES[a.kind], before = n > 2 ? Rules.parse(d.moves[n - 3]) : null, last = n > 1 ? Rules.parse(d.moves[n - 2]) : null;
    if (Coach.retried(d) === 'found') { return 'A better move this time.'; }
    if (Coach.retried(d) === 'better') { return 'Better than before, but not the best.'; }
    if (Review.grade(d, n) === 'mistake' || Review.grade(d, n) === 'big') { return 'A mistake. There was something better.'; }
    if (Review.grade(d, n) === 'slight') { return 'An inaccuracy. There was something better.'; }
    if (a.castled) { return 'The king is safer now.'; }
    if (a.took && last && last.t === a.m.t) { return 'An exchange.'; }
    if (a.took > 1 && !Rules.attacked(a.is.b, a.m.t, -a.side)) { return 'It was unguarded.'; }
    if (a.check) { return best ? '' : 'What does the check gain?'; }
    if (n <= 10 && a.kind === 5) { return 'An early queen is easy to chase.'; }
    if (n <= 16 && !a.took && before && before.t === a.m.f && a.kind > 1 && !Rules.attacked(a.was.b, a.m.f, -a.side)) { return 'The same ' + piece + ' again. Others have not moved yet.'; }
    if (n <= 20 && (a.kind === 2 || a.kind === 3) && (a.m.f >> 3) === (a.side > 0 ? 0 : 7)) { return best ? 'A good square for the ' + piece + '.' : 'Another piece is out.'; }
    if (n <= 4 && a.kind === 1 && (a.m.t & 7) > 1 && (a.m.t & 7) < 6) { return 'It takes space in the centre.'; }
    if (inBook(d, n)) { return 'A book move.'; }
    if (best) { return 'The best move.'; }
    return bot + ' is thinking.';
  }

  /* General advice comes once a game. Asking again about the same position gives the same answer. */
  function once(d, key) {
    d.said = d.said || {};
    if (d.said[key] === undefined || d.said[key] > d.moves.length) { d.said[key] = d.moves.length; }
    return d.said[key] === d.moves.length;
  }

  /* Reminders about the kind of mistake that has cost this person most. */
  var FOCUS = {
    loose: 'Are all of {me}\u2019s pieces guarded?', missed: 'Has {them} left anything unguarded?',
    mate: 'Is {me}\u2019s king safe?', plan: 'What does {them} want to do next?'
  };

  /* What to look at next: first what the last move did, then the plan. */
  function onReply(g, a) {
    var d = g.data, b = a.is.b, side = d.side, n = d.moves.length, me = colour(side), name = opening(d, true), own = side > 0 ? 0 : 56, home, s, lead, pieces = 0;
    if (a.check) { return 'Move the king, block, or take.'; }
    if (a.took) {
      return g.legal.some(function (m) { return m.t === a.m.t; }) ? 'Can ' + me + ' safely take back?' : 'It was unguarded.';
    }
    if (loose(a.is, side) >= 0) { return once(d, 'risk') ? 'Something of ' + me + '\u2019s is under attack.' : 'What does it threaten?'; }
    if (name) { return name + '.'; }
    if (n >= 8 && FOCUS[Coach.focus()] && (once(d, 'focus') || (n >= 20 && once(d, 'focus2')) || (n >= 34 && once(d, 'focus3')))) {
      return FOCUS[Coach.focus()].replace('{me}', me).replace('{them}', colour(-side));
    }
    for (s = 0; s < 64; s++) { if (b[s] && Math.abs(b[s]) > 1 && Math.abs(b[s]) < 6) { pieces++; } }
    lead = material(b, side);
    if (n >= 14 && n < 40 && (a.is.cas & (side > 0 ? 3 : 12)) && once(d, 'castle')) { return me + ' has not castled yet.'; }
    if (n >= 14 && n < 40) {
      home = [1, 6, 2, 5].filter(function (f) { return b[own + f] === side * (f === 1 || f === 6 ? 2 : 3); })[0];
      if (home !== undefined && once(d, 'home')) { return 'The ' + NAMES[Math.abs(b[own + home])] + ' on ' + Rules.name(own + home) + ' has not moved yet.'; }
    }
    if (pieces <= 6) {
      if (once(d, 'king')) { return 'The king can join in now.'; }
      if (once(d, 'pawns')) { return 'Which pawn can get through?'; }
    }
    if (lead >= 3 && once(d, 'ahead')) { return me + ' is ahead, so trades help.'; }
    if (lead <= -3 && once(d, 'behind')) { return me + ' is behind. Better to avoid trades.'; }
    if (n >= 12 && once(d, 'forcing')) { return 'Look for checks, captures and threats.'; }
    if (n >= 24 && once(d, 'worst')) { return 'Which of ' + me + '\u2019s pieces is doing the least?'; }
    if (n >= 34 && once(d, 'answer')) { return 'How will ' + colour(-side) + ' reply?'; }
    return me + ' to move.';
  }

  /* Is a piece of the person's in danger, for someone who often loses pieces that way? */
  function risky(g) { return Coach.focus() === 'loose' && loose(Game.now(g), g.data.side) >= 0; }

  return { risky: risky, inBook: inBook, openingAt: openingAt, waiting: waiting, yours: yours, clue: clue, deed: function (g) { return deed(about(g, g.data.moves.length)); }, loadOpenings: loadOpenings, material: material };
})();
