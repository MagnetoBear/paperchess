/* Lozza's opinion of a game: gathered while the person thinks, finished afterwards, and shown move by move. */
var Review = (function () {
  'use strict';
  var EACH = 1100; /* milliseconds for a position */

  /* data.notes[n] is about the position after n moves: [score for White in hundredths of a pawn, best move]. */
  function note(g, n, done) {
    var d = g.data, p = g.line[n], moves = d.moves.slice(0, n), forced = '', legal;
    d.notes = d.notes || [];
    function keep(score, best) { d.notes[n] = [score, best]; done(d.notes[n]); }
    if (d.notes[n]) { done(d.notes[n]); return; }
    if (n === d.moves.length && (d.how === 'checkmate' || d.how === 'stalemate')) { keep(d.result * 30000, ''); return; }
    /* Lozza says nothing about a position with only one move, so look at what comes after it. */
    for (legal = Rules.moves(p); legal.length === 1; legal = Rules.moves(p)) {
      forced = forced || Rules.uci(legal[0]);
      moves.push(Rules.uci(legal[0]));
      p = Rules.make(p, legal[0]);
    }
    if (!legal.length) { keep(Rules.inCheck(p) ? -p.turn * 29999 : 0, forced); return; }
    Lozza.ask({
      start: d.start, moves: moves, ms: EACH, done: function (a) {
        if (!a) { done(null); return; }
        keep(a.score * p.turn, forced || a.move);
      }
    });
  }

  /* The newest positions first, because what was found there helps with the ones before. */
  function missing(d) {
    var n;
    for (n = d.moves.length; n >= 0; n--) { if (!d.notes || !d.notes[n]) { return n; } }
    return -1;
  }

  /* Moves that were taken back come first, because the Elo needs them. */
  function each(g, step, done) {
    var next = Tries.unknown(g.data) || { g: g, n: missing(g.data) };
    if (next.n < 0) { done(); return; }
    note(next.g, next.n, function (a) { if (a) { Store.set(g.data.kind, g.data); step(); each(g, step, done); } });
  }

  /* While the person thinks, look at the game so far. */
  function ahead(g) { if (Store.settings.ahead && g.data.kind !== 'two') { each(g, function () {}, function () {}); } }

  /* A game has just ended. */
  function ended(g, redraw) {
    var d = g.data;
    if (d.kind === 'two') { return; }
    if (!d.closed) {
      d.closed = true;
      Coach.adjust(d);
      Elo.record(d);
      Store.set(d.kind, d);
      redraw();
    }
    if (Store.settings.ahead) { each(g, function () {}, function () { Elo.record(d); }); }
  }

  /* White's chance of winning, in percent. */
  function chance(score) { return 100 / (1 + Math.exp(-0.00294 * Math.max(-3000, Math.min(3000, score)))); }

  /* How much of the winning chance move n (counting from 1) gave away, or null if not known.
     Moves from the opening books give nothing away, whatever a quick look at them says. */
  function loss(d, n) {
    var a = d.notes && d.notes[n - 1], b = d.notes && d.notes[n], white = (n & 1) === 1;
    if (!a || !b) { return null; }
    if (a[1] === d.moves[n - 1] || Talk.inBook(d, n)) { return 0; }
    return Math.max(0, white ? chance(a[0]) - chance(b[0]) : chance(b[0]) - chance(a[0]));
  }

  function own(d, n) { return ((n & 1) === 1) === (d.side > 0); }
  function complete(d) { return missing(d) < 0 && !Tries.unknown(d); }

  function best(g, done) {
    Lozza.ask({ start: g.data.start, moves: g.data.moves, ms: 2500, done: function (a) { done(a && a.move); } }, true);
  }

  /* The pages */
  function open(g) {
    var d = g.data, all = d.moves.length + 1, shown = -1, stopped = false;
    function left() { var n, c = 0; for (n = 0; n < all; n++) { if (d.notes && d.notes[n]) { c++; } } return Math.floor(10 * c / all) * 10; }
    function step() {
      var p = left(), e = document.getElementById('done');
      if (p !== shown && e) { shown = p; e.textContent = 'Reviewing: ' + p + '%'; }
    }
    Lozza.forget();
    Talk.loadOpenings();
    if (!complete(d)) {
      Screen.page([{ title: 'Review' }, { text: 'Reviewing: ' + left() + '%', id: 'done' },
        { row: 'Back to the board', go: function () { stopped = true; Play.open(d); } }, { row: 'Home', go: function () { stopped = true; App.home(); } }]);
    }
    each(g, step, function () { if (!stopped) { Elo.record(d); Store.set(d.kind, d); summary(g); } });
  }

  /* How good a move was. The same words count the moves on the first page. A quick look at a position is
     rough, most of all early in the game, so only a clear loss counts as an inaccuracy: checked against
     Stockfish on real games, about one in fifteen is called that wrongly. */
  function grade(d, n) {
    var l = loss(d, n);
    if (l === null) { return ''; }
    if (Talk.inBook(d, n)) { return 'book'; }
    if (d.notes[n - 1][1] === d.moves[n - 1]) { return 'best'; }
    return l < 5 ? 'good' : l < (n <= 20 ? 12 : 10) ? 'fair' : l < 15 ? 'slight' : l < 20 ? 'mistake' : 'big';
  }

  /* From 0 to 100, worked out the way Lichess describes: moves in sharp positions weigh more,
     and one very bad move cannot hide behind many good ones. */
  function accuracy(d, side) {
    var all = d.notes.map(function (a) { return chance(a[0]); }), size = Math.max(2, Math.min(8, Math.floor(d.moves.length / 10)));
    var n, from, part, mean, sharp, a, sum = 0, weights = 0, inverse = 0, moves = 0;
    for (n = side > 0 ? 1 : 2; n <= d.moves.length; n += 2) {
      from = Math.max(0, Math.min(n - Math.floor(size / 2), all.length - size));
      part = all.slice(from, from + size);
      mean = part.reduce(function (x, y) { return x + y; }, 0) / part.length;
      sharp = Math.sqrt(part.reduce(function (x, y) { return x + (y - mean) * (y - mean); }, 0) / part.length);
      sharp = Math.max(0.5, Math.min(12, sharp));
      a = Math.max(1, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss(d, n)) - 3.1669));
      sum += a * sharp; weights += sharp; inverse += 1 / a; moves++;
    }
    return moves ? Math.round((sum / weights + moves / inverse) / 2) : null;
  }

  function table(d) {
    var box = document.createElement('table'), counts = { '1': {}, '-1': {} }, n, w;
    function row(name, white, black) {
      var tr = document.createElement('tr');
      [name, white, black].forEach(function (t, i) { var c = document.createElement(i ? 'td' : 'th'); c.textContent = t; tr.appendChild(c); });
      box.appendChild(tr);
    }
    for (n = 1; n <= d.moves.length; n++) { w = counts[n & 1 ? 1 : -1]; w[grade(d, n)] = (w[grade(d, n)] || 0) + 1; }
    row('', d.side > 0 ? 'White (you)' : 'White', d.side < 0 ? 'Black (you)' : 'Black');
    row('Accuracy', d.moves.length < 10 ? '\u2013' : accuracy(d, 1) + '%', d.moves.length < 10 ? '\u2013' : accuracy(d, -1) + '%');
    [['Book', 'book'], ['Best', 'best'], ['Good', 'good'], ['Fair', 'fair'], ['Inaccuracies', 'slight'], ['Mistakes', 'mistake'], ['Big mistakes', 'big']].forEach(function (r) { row(r[0], counts[1][r[1]] || 0, counts[-1][r[1]] || 0); });
    return box;
  }

  function graph(g, width, height, go) {
    var keys = [], n;
    for (n = 1; n <= g.data.moves.length; n++) { if (key(g, n)) { keys.push(n); } }
    return Graph.draw(g.data.notes.map(function (a) { return chance(a[0]); }), keys, width, height, go);
  }

  /* n: the move that was on the board, if the person comes from there. */
  function summary(g, n) {
    var d = g.data, l = Tries.losses(d), wide = Math.min(document.documentElement.clientWidth, 640) - 56;
    function through(n) { Screen.board(); walk(g, n, graph(g, document.getElementById('frame').offsetWidth, 22, function (m) { walk(g, m); })); }
    if (!d.moves.length) { Play.open(d); return; }
    Screen.page([
      { title: 'Review' },
      { text: Game.verdict(g) + (l.length >= 10 ? ' You played at about ' + Math.round(Elo.played(l) / 50) * 50 + '.' : '') + ' ' + Elo.line(d) },
      { element: graph(g, wide, Math.max(50, Math.min(120, window.innerHeight - 640)), through) },
      { text: 'Above the line, White is ahead. Tap to see a move.', quiet: true },
      { element: table(d) },
      { row: 'Go through the moves', go: function () { through(1); } },
      { row: 'FEN and PGN', go: function () { Share.open(g.line[n || d.moves.length], g, function () { summary(g, n); }); } },
      { row: 'Back to the board', go: function () { Play.open(d); } },
      { row: 'Home', go: App.home }
    ]);
  }

  function sanAt(g, n, uci) {
    var p = g.line[n], legal = Rules.moves(p), m = legal.filter(function (x) { return Rules.uci(x) === uci; })[0];
    return m ? Rules.san(p, m, legal) : '';
  }

  /* What makes move n a key moment, as { text, better }, or null. text follows the move: '12. Nf3' + text. */
  function key(g, n) {
    var d = g.data, side = g.line[n - 1].turn, me = side > 0 ? 'White' : 'Black', them = side > 0 ? 'Black' : 'White';
    var a = d.notes[n - 1], l = loss(d, n), gr = grade(d, n), before = loss(d, n - 1), was = side > 0 ? chance(a[0]) : 100 - chance(a[0]), is = was - l;
    if (n === d.moves.length && d.how === 'checkmate') { return { text: ' is checkmate.' }; }
    if (a[0] * side > 20000 && d.notes[n][0] * side < 20000) { return { text: ' misses checkmate in ' + (30000 - Math.abs(a[0])) + '.', better: true }; }
    if (gr === 'mistake' || gr === 'big') {
      return {
        better: true,
        text: (was >= 80 && is < 65 ? ' lets the win slip.' : was >= 50 && is < 35 ? ' turns the game around.' : gr === 'big' ? ' is a big mistake.' : ' is a mistake.') + reason(Coach.why(g, n, them, 'It'))
      };
    }
    if (gr === 'slight' && own(d, n)) { return { text: ' is an inaccuracy.', better: true }; }
    if (a[1] === d.moves[n - 1] && before >= 15 && !recapture(d, n)) { return { text: ' is the right answer. ' + me + (is >= 65 ? ' takes over.' : ' is back in the game.') }; }
    if (n > 1 && Talk.inBook(d, n - 1) && !Talk.inBook(d, n) && !Talk.inBook(d, n + 2) && Talk.openingAt(d, n - 1)) { return { text: ' leaves the opening book. Opening: ' + Talk.openingAt(d, n - 1) + '.' }; }
    return null;
  }

  /* Leaves out the reason that only repeats what a big mistake is. */
  function reason(why) { return /big advantage/.test(why) ? '' : ' ' + why; }

  function recapture(d, n) { return n > 1 && d.moves[n - 1].slice(2, 4) === d.moves[n - 2].slice(2, 4); }

  var strip = null;
  function walk(g, n, graph) {
    var d = g.data, last = d.moves.length, m = Rules.parse(d.moves[n - 1]), better = d.notes[n - 1][1], marks = {}, k = key(g, n), b = null, next = n + 1, text;
    if (graph) { strip = graph; Screen.strip(strip); }
    strip.show(n);
    marks[m.f] = marks[m.t] = 'last';
    text = Math.ceil(n / 2) + (n & 1 ? '. ' : '\u2026 ') + sanAt(g, n - 1, d.moves[n - 1]);
    if (k) {
      text += k.text;
      if (k.better && better) { text += ' Better was ' + sanAt(g, n - 1, better) + '.'; b = Rules.parse(better); }
    } else { text += { book: ', a book move.', best: ', the best move.', good: ', a good move.', slight: ', an inaccuracy.' }[grade(d, n)] || ', a fair move.'; }
    while (next <= last && !key(g, next)) { next++; }
    Hand.show({ pos: g.line[n], legal: [], black: d.side < 0, marks: marks, arrow: b && [b.f, b.t] });
    Screen.say(text);
    Screen.row([
      ['Menu', function () { summary(g, n); }],
      ['Back', function () { if (n > 1) { walk(g, n - 1); } }],
      ['Next', function () { if (n < last) { walk(g, n + 1); } }],
      ['Next key move', function () { if (next <= last) { walk(g, next); } else { Screen.say('No more key moves.'); } }]
    ]);
  }

  return {
    note: note, ahead: ahead, ended: ended, open: open, best: best, loss: loss, grade: grade, chance: chance, complete: complete
  };
})();
