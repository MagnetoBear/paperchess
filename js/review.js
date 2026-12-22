/* Lozza's opinion of a game: gathered while the person thinks, finished afterwards, and shown move by move. */
var Review = (function () {
  'use strict';
  var EACH = 1100; /* milliseconds for a position */

  /* data.notes[n] is about the position after n moves: [score for White in hundredths of a pawn, best move]. */
  function note(g, n, done) {
    var d = g.data, p = g.line[n], over;
    d.notes = d.notes || [];
    if (d.notes[n]) { done(d.notes[n]); return; }
    if (n === d.moves.length && (d.how === 'checkmate' || d.how === 'stalemate')) {
      over = d.notes[n] = [d.result * 30000, ''];
      done(over);
      return;
    }
    Lozza.ask({
      start: d.start, moves: d.moves.slice(0, n), ms: EACH, done: function (a) {
        if (!a) { done(null); return; }
        d.notes[n] = [a.score * p.turn, a.move];
        done(d.notes[n]);
      }
    });
  }

  /* The newest positions first, because what was found there helps with the ones before. */
  function missing(d) {
    var n;
    for (n = d.moves.length; n >= 0; n--) { if (!d.notes || !d.notes[n]) { return n; } }
    return -1;
  }

  function each(g, step, done) {
    var n = missing(g.data);
    if (n < 0) { done(); return; }
    note(g, n, function (a) { if (a) { Store.set(g.data.kind, g.data); step(); each(g, step, done); } });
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

  /* The person's losses, leaving out the first moves, which say little. */
  function losses(d) {
    var out = [], n, l;
    for (n = 9; n <= d.moves.length; n++) { if (own(d, n)) { l = loss(d, n); if (l !== null) { out.push(l); } } }
    return out;
  }

  function best(g, done) {
    Lozza.ask({ start: g.data.start, moves: g.data.moves, ms: 2500, done: function (a) { done(a && a.move); } }, true);
  }

  /* The pages */
  function open(g) {
    var d = g.data, all = d.moves.length + 1, shown = -1, stopped = false;
    function left() { var n, c = 0; for (n = 0; n < all; n++) { if (d.notes && d.notes[n]) { c++; } } return Math.floor(10 * c / all) * 10; }
    function step() {
      var p = left(), e = document.getElementById('done');
      if (p !== shown && e) { shown = p; e.textContent = 'Looking through the game: ' + p + '%'; }
    }
    Lozza.forget();
    Talk.loadOpenings();
    if (missing(d) >= 0) {
      Screen.page([{ title: 'Review' }, { text: 'Looking through the game: ' + left() + '%', id: 'done' },
        { row: 'Back to the board', go: function () { stopped = true; Play.open(d); } }, { row: 'Home', go: function () { stopped = true; App.home(); } }]);
    }
    each(g, step, function () { if (!stopped) { Elo.record(d); Store.set(d.kind, d); summary(g); } });
  }

  function count(d, from, to) {
    var n, c = 0, l;
    for (n = 1; n <= d.moves.length; n++) { if (own(d, n)) { l = loss(d, n); if (l >= from && l < to) { c++; } } }
    return c;
  }

  function summary(g) {
    var d = g.data, l = losses(d);
    Screen.page([
      { title: 'Review' },
      { text: Game.verdict(g) },
      l.length >= 10 ? { text: 'In this game you played like about ' + Math.round(Elo.played(l) / 50) * 50 + '.' } : null,
      { text: 'Mistakes: ' + count(d, 7, 15) + '. Big mistakes: ' + count(d, 15, 101) + '.' },
      { text: Elo.line(d) },
      { row: 'Go through the moves', go: function () { Screen.board(); Screen.count(null, null); walk(g, 1); } },
      { row: 'Back to the board', go: function () { Play.open(d); } },
      { row: 'New game', go: function () { App.fresh(d.kind); } },
      { row: 'Home', go: App.home }
    ].filter(Boolean));
  }

  function sanAt(g, n, uci) {
    var p = g.line[n], legal = Rules.moves(p), m = legal.filter(function (x) { return Rules.uci(x) === uci; })[0];
    return m ? Rules.san(p, m, legal) : '';
  }

  /* What makes move n a key moment, as { text, better }, or null. text follows the move: '12. Nf3' + text. */
  function key(g, n) {
    var d = g.data, side = g.line[n - 1].turn, me = side > 0 ? 'White' : 'Black', them = side > 0 ? 'Black' : 'White';
    var a = d.notes[n - 1], l = loss(d, n), before = loss(d, n - 1), was = side > 0 ? chance(a[0]) : 100 - chance(a[0]), is = was - l;
    if (n === d.moves.length && d.how === 'checkmate') { return { text: ' is checkmate.' }; }
    if (a[0] * side > 20000 && d.notes[n][0] * side < 20000) { return { text: ' misses checkmate in ' + (30000 - Math.abs(a[0])) + '.', better: true }; }
    if (l >= 15) {
      return {
        better: true,
        text: (was >= 80 && is < 65 ? ' lets the win slip.' : was >= 50 && is < 35 ? ' turns the game around.' : ' is a big mistake.') + reason(Coach.why(g, n, them, 'It'))
      };
    }
    if (l >= 7) { return { text: ' is a mistake.', better: true }; }
    if (a[1] === d.moves[n - 1] && before >= 15 && !recapture(d, n)) { return { text: ' is the right answer. ' + me + (is >= 65 ? ' takes over.' : ' is back in the game.') }; }
    if (n > 1 && Talk.inBook(d, n - 1) && !Talk.inBook(d, n)) { return { text: ' leaves the books. The opening was the ' + Talk.openingAt(d, n - 1).replace(/^The /, '') + '.' }; }
    return null;
  }

  /* Leaves out the reason that only repeats what a big mistake is. */
  function reason(why) { return /better game/.test(why) ? '' : ' ' + why; }

  function recapture(d, n) { return n > 1 && d.moves[n - 1].slice(2, 4) === d.moves[n - 2].slice(2, 4); }

  function walk(g, n) {
    var d = g.data, last = d.moves.length, m = Rules.parse(d.moves[n - 1]), l = loss(d, n), better = d.notes[n - 1][1], marks = {}, k = key(g, n), b = null, next = n + 1, text;
    marks[m.f] = marks[m.t] = 'last';
    text = Math.ceil(n / 2) + (n & 1 ? '. ' : '\u2026 ') + sanAt(g, n - 1, d.moves[n - 1]);
    if (k) {
      text += k.text;
      if (k.better && better) { text += ' Better was ' + sanAt(g, n - 1, better) + '.'; b = Rules.parse(better); }
    } else { text += Talk.inBook(d, n) ? ', a book move.' : better === d.moves[n - 1] ? ', the best move.' : l < 3 ? ', a good move.' : ', a fair move.'; }
    while (next <= last && !key(g, next)) { next++; }
    Hand.show({ pos: g.line[n], legal: [], black: d.side < 0, marks: marks, arrow: b && [b.f, b.t] });
    Screen.say(text);
    Screen.row([
      ['Menu', function () { summary(g); }],
      ['Back', function () { if (n > 1) { walk(g, n - 1); } }],
      ['Next', function () { if (n < last) { walk(g, n + 1); } }],
      ['Next key move', function () { if (next <= last) { walk(g, next); } else { Screen.say('No more key moves after this one.'); } }]
    ]);
  }

  return {
    note: note, ahead: ahead, ended: ended, open: open, best: best, loss: loss, losses: losses, chance: chance,
    complete: function (d) { return missing(d) < 0; }
  };
})();
