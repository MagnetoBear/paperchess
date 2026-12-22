/* The coach: a bot a little above the person's level that stops the game after a big mistake. */
var Coach = (function () {
  'use strict';
  var VALUE = [0, 1, 3, 3, 5, 9, 0], NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

  /* Games with take-backs don't change the Elo, so the coach keeps its own small correction for those. */
  function level() {
    var aim = Elo.value() + 50 + Store.get('coachShift', 0), best = Bots.levels[0];
    Bots.levels.forEach(function (l) { if (Math.abs(l - aim) < Math.abs(best - aim)) { best = l; } });
    return best;
  }

  function adjust(d) {
    var shift = Store.get('coachShift', 0);
    if (d.kind !== 'coach' || d.moves.length < 10) { return; }
    Store.set('coachShift', d.free ? Math.max(-400, Math.min(400, shift + 75 * d.result * d.side)) : Math.round(shift / 2));
  }

  /* Was the last move a big mistake? done gets { ask, why }, or null. */
  function check(g, done) {
    var n = g.data.moves.length, side = g.data.side;
    Review.note(g, n - 1, function (before) {
      if (!before || before[1] === g.data.moves[n - 1] || Talk.inBook(g.data, n)) { done(null); return; }
      Review.note(g, n, function (after) {
        var them = side > 0 ? 'Black' : 'White', lost = after ? (Review.chance(before[0]) - Review.chance(after[0])) * side : 0;
        done(lost < 20 ? null : { ask: question(g, n), why: why(g, n, them, 'It') });
      });
    });
  }

  /* A question first, so that the person can find it themselves. */
  function question(g, n) {
    var after = g.data.notes[n], reply = Rules.parse(after[1]), is = g.line[n], them = is.turn > 0 ? 'White' : 'Black';
    if (Math.abs(after[0]) > 20000) { return 'Is the king safe after this move?'; }
    if (VALUE[Math.abs(is.b[reply.t])] - VALUE[Math.abs(g.line[n - 1].b[Rules.parse(g.data.moves[n - 1]).t])] >= 2) { return 'What can ' + them + ' take now?'; }
    return 'What is ' + them + '\u2019s best answer to this move?';
  }

  /* What was wrong with move n. it: how to begin the sentence. */
  function why(g, n, them, it) {
    var was = g.line[n - 1], is = g.line[n], before = g.data.notes[n - 1], after = g.data.notes[n];
    var m = Rules.parse(g.data.moves[n - 1]), reply = Rules.parse(after[1]), better = Rules.parse(before[1]), mate;
    var gained = VALUE[Math.abs(was.b[m.t])], taken = Math.abs(is.b[reply.t]), missed = Math.abs(was.b[better.t]);
    if (Math.abs(after[0]) > 20000) {
      mate = 30000 - Math.abs(after[0]);
      return it + ' lets ' + them + ' give checkmate' + (mate > 1 ? ' in ' + mate + ' moves.' : ' on the next move.');
    }
    if (VALUE[taken] - gained >= 2) { return it + ' lets ' + them + ' take the ' + NAMES[taken] + '.'; }
    if (VALUE[missed] >= 3 && !gained) { return 'There was a ' + NAMES[missed] + ' to take instead.'; }
    return it + ' gives ' + them + ' a much better game.';
  }

  return { level: level, adjust: adjust, check: check, why: why };
})();
