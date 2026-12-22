/* The coach: a bot a little above the person's level that stops the game after a big mistake.
   It keeps its own picture of the person, apart from their Elo: how strong to play, and which kind of mistake
   costs them most. Take-backs feed it: what was undone, and whether the next try was better. */
var Coach = (function () {
  'use strict';
  var VALUE = [0, 1, 3, 3, 5, 9, 0], NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  /* shift: added to the Elo to find the coach's level. kinds: how much each kind of mistake has cost lately. */
  var me = Store.get('coach', { shift: Store.get('coachShift', 0), kinds: { mate: 0, loose: 0, missed: 0, plan: 0 } });
  var ABOUT = { mate: 'the safety of the king', loose: 'pieces left unguarded', missed: 'pieces that could be taken', plan: 'what the other side wants to do' };

  function level() {
    var aim = Elo.value() + 50 + me.shift, best = Bots.steps[0];
    Bots.steps.forEach(function (l) { if (Math.abs(l - aim) < Math.abs(best - aim)) { best = l; } });
    return best;
  }

  /* The kind of mistake that has cost the most, once there is enough to go by. */
  function focus() {
    var k, most = '';
    for (k in me.kinds) { if (me.kinds[k] >= 1.5 && (!most || me.kinds[k] > me.kinds[most])) { most = k; } }
    return most;
  }

  /* data.slips: { n: which move, kind, self: noticed without being stopped, then: how the next try went } */
  function slips(d) { d.slips = d.slips || []; return d.slips; }
  function lastAt(d, n) { return slips(d).filter(function (s) { return s.n === n; }).pop(); }

  /* Before the person's last move is taken back. */
  function undone(g, n) {
    var d = g.data, l, s = lastAt(d, n);
    if (d.kind !== 'coach') { return; }
    l = Review.loss(d, n);
    if (!(s && !s.then) && l !== null && l >= 10) { slips(d).push({ n: n, kind: kind(g, n), self: true, then: '' }); }
    s = lastAt(d, n);
    d.retry = s && !s.then ? n : 0;
  }

  /* After a new move in the place of one that was taken back. Returns how it went, once that is known. */
  function retried(d) {
    var l, s = d.retry && lastAt(d, d.retry);
    if (!s || d.moves.length < d.retry) { return ''; }
    if (!s.then) {
      l = Review.loss(d, d.retry);
      if (l === null) { return ''; }
      s.then = l < 5 ? 'found' : l < 15 ? 'better' : 'again';
    }
    return d.retry === d.moves.length ? s.then : '';
  }

  /* A game is over. Winning with many take-backs says less; finding the better move alone says more. */
  function adjust(d) {
    var learned = 0, backs = 0, k;
    if (d.kind !== 'coach' || d.moves.length < 10) { return; }
    retried(d);
    for (k in me.kinds) { me.kinds[k] *= 0.8; }
    slips(d).forEach(function (s) {
      if (s.then) { backs++; }
      learned += s.then === 'found' ? 10 : s.then === 'better' ? 0 : s.then === 'again' ? -20 : -10;
      if (s.self && s.then !== 'again') { learned += 10; }
      me.kinds[s.kind] += s.then === 'found' ? (s.self ? 0.25 : 0.5) : s.then === 'again' ? 1.5 : 1;
    });
    learned = Math.max(-60, Math.min(60, learned));
    if (d.free) { me.shift += 75 * d.result * d.side * (d.result === d.side ? Math.max(0.25, 1 - 0.25 * backs) : 1); } else { me.shift /= 2; }
    me.shift = Math.round(Math.max(-400, Math.min(400, me.shift + learned)));
    Store.set('coach', me);
  }

  /* Was the last move a big mistake? done gets { ask, why }, or null. */
  function check(g, done) {
    var d = g.data, n = d.moves.length, side = d.side;
    Review.note(g, n - 1, function (before) {
      if (!before || Talk.inBook(d, n)) { done(null); return; }
      Review.note(g, n, function (after) {
        var them = side > 0 ? 'Black' : 'White', lost = after ? (Review.chance(before[0]) - Review.chance(after[0])) * side : 0, again;
        if (lost < 20 || before[1] === d.moves[n - 1]) { retried(d); done(null); return; }
        again = retried(d) === 'again' && lastAt(d, n).kind === kind(g, n);
        slips(d).push({ n: n, kind: kind(g, n), then: '' });
        done({ ask: (again ? 'The same question again. ' : '') + question(g, n), why: why(g, n, them, 'It') });
      });
    });
  }

  function kind(g, n) {
    var was = g.line[n - 1], is = g.line[n], before = g.data.notes[n - 1], after = g.data.notes[n];
    var gained = VALUE[Math.abs(was.b[Rules.parse(g.data.moves[n - 1]).t])];
    if (Math.abs(after[0]) > 20000) { return 'mate'; }
    if (VALUE[Math.abs(is.b[Rules.parse(after[1]).t])] - gained >= 2) { return 'loose'; }
    if (VALUE[Math.abs(was.b[Rules.parse(before[1]).t])] >= 3 && !gained) { return 'missed'; }
    return 'plan';
  }

  /* A question first, so that the person can find it themselves. */
  function question(g, n) {
    var k = kind(g, n), them = g.line[n].turn > 0 ? 'White' : 'Black';
    return k === 'mate' ? 'Is the king safe after this move?' : k === 'loose' ? 'What can ' + them + ' take now?' : 'What is ' + them + '\u2019s best answer to this move?';
  }

  /* What was wrong with move n. it: how to begin the sentence. */
  function why(g, n, them, it) {
    var k = kind(g, n), after = g.data.notes[n], mate = 30000 - Math.abs(after[0]);
    if (k === 'mate') { return it + ' lets ' + them + ' give checkmate' + (mate > 1 ? ' in ' + mate + ' moves.' : ' on the next move.'); }
    if (k === 'loose') { return it + ' lets ' + them + ' take the ' + NAMES[Math.abs(g.line[n].b[Rules.parse(after[1]).t])] + '.'; }
    if (k === 'missed') { return 'There was a ' + NAMES[Math.abs(g.line[n - 1].b[Rules.parse(g.data.notes[n - 1][1]).t])] + ' to take instead.'; }
    return it + ' gives ' + them + ' a much better game.';
  }

  return {
    level: level, focus: focus, adjust: adjust, check: check, why: why, undone: undone, retried: retried,
    about: function () { return focus() ? 'Lately the costliest mistakes were about ' + ABOUT[focus()] + '. The notes will come back to that.' : ''; }
  };
})();
