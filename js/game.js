/* A game being played: moves, positions and how it ended. Knows nothing about the screen. */
var Game = (function () {
  'use strict';

  /* data is what gets saved: { kind: 'bot' | 'coach' | 'two', level, side, moves, free, result, how }
     free: undo and hints are allowed, so the game does not count. result: 1 White won, -1 Black, 0 draw. */
  function open(data) {
    var g = { data: data, line: [data.start ? Rules.fromFen(data.start) : Rules.start()], seen: {}, legal: [], taken: { '1': [], '-1': [] } };
    data.moves.forEach(function (s) { step(g, s); });
    look(g);
    return g;
  }

  function now(g) { return g.line[g.line.length - 1]; }

  /* Every piece that was taken, listed under the side that took it. */
  function step(g, s) {
    var p = now(g), k = Rules.key(p, p.ep < 0 ? [] : Rules.moves(p)), m, took;
    g.seen[k] = (g.seen[k] || 0) + 1;
    m = Rules.parse(s);
    took = Math.abs(p.b[m.t]) || (Math.abs(p.b[m.f]) === 1 && m.t === p.ep ? 1 : 0);
    if (took) { g.taken[p.turn].push(took); }
    g.line.push(Rules.make(p, m));
  }

  function look(g) {
    var p = now(g), d = g.data, how;
    g.legal = Rules.moves(p);
    if (d.how) { return; }
    how = Rules.ending(p, g.legal, (g.seen[Rules.key(p, g.legal)] || 0) + 1);
    if (how) { finish(g, how, how === 'checkmate' ? -p.turn : 0); }
  }

  function finish(g, how, result) { g.data.how = how; g.data.result = result; }

  function play(g, s) { step(g, s); g.data.moves.push(s); look(g); }

  function undo(g, count) {
    g.data.moves.splice(Math.max(0, g.data.moves.length - count));
    if (g.data.retry > g.data.moves.length + 1) { g.data.retry = 0; }
    g.data.how = ''; g.data.result = null;
    if (g.data.notes) { g.data.notes.length = Math.min(g.data.notes.length, g.data.moves.length + 1); }
    var again = open(g.data);
    g.line = again.line; g.seen = again.seen; g.legal = again.legal; g.taken = again.taken;
  }

  function moveOf(g, from, to, promotion) {
    return g.legal.filter(function (m) { return m.f === from && m.t === to && (!promotion || m.p === promotion); });
  }

  var HOW = {
    checkmate: 'checkmate', resigned: 'resignation', stalemate: 'stalemate', material: 'too few pieces left',
    repetition: 'the same position three times', fifty: 'fifty moves without progress'
  };
  /* Such as "You won by checkmate." */
  function verdict(g) {
    var d = g.data;
    if (!d.how) { return ''; }
    if (d.result === 0) { return 'Draw by ' + HOW[d.how] + '.'; }
    if (d.kind === 'two') { return (d.result > 0 ? 'White' : 'Black') + ' won by ' + HOW[d.how] + '.'; }
    return (d.result === d.side ? 'You won by ' : 'You lost by ') + HOW[d.how] + '.';
  }

  return { open: open, now: now, play: play, undo: undo, finish: finish, moveOf: moveOf, verdict: verdict };
})();
