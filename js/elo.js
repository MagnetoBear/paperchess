/* The person's Elo. It starts as a wide guess and narrows with every game that counts (after Glickman's
   Glicko system). Results move it most; how well the moves were played nudges it, more so after a full review. */
var Elo = (function () {
  'use strict';
  var me = Store.get('elo', { r: 1100, sd: 350, games: 0 }), Q = Math.LN10 / 400;

  /* One result against an opponent whose own rating is only known to within oppSd. */
  function afterResult(m, opponent, oppSd, score) {
    var g = 1 / Math.sqrt(1 + 3 * Q * Q * oppSd * oppSd / (Math.PI * Math.PI));
    var e = 1 / (1 + Math.pow(10, -g * (m.r - opponent) / 400));
    var v = 1 / (1 / (m.sd * m.sd) + Q * Q * g * g * e * (1 - e));
    return { r: m.r + Q * v * g * (score - e), sd: Math.sqrt(v) };
  }

  /* A direct but rough measurement of the rating. */
  function afterPlay(m, rating, sd) {
    var k = m.sd * m.sd / (m.sd * m.sd + sd * sd);
    return { r: m.r + k * (rating - m.r), sd: Math.sqrt(1 - k) * m.sd };
  }

  /* What rating the moves themselves look like, from the winning chances they gave away.
     Fitted to 500 games between the bots. One game says little: it is off by about 440 on average. */
  function played(losses) {
    var sum = 0;
    losses.forEach(function (l) { sum += Math.min(l, 40); });
    return Math.max(400, Math.min(2300, 2814 - 1065 * Math.log(1 + sum / losses.length)));
  }

  function short(d) { return d.moves.length < 10; }

  /* Called when a game ends, and again when a review knows more about it. */
  function record(d) {
    var m, losses, full;
    if (d.free || short(d)) { return; }
    if (d.counted && (!me.before || me.before.id !== d.id)) { return; }
    if (!d.counted) { d.counted = true; me.before = { r: me.r, sd: me.sd, id: d.id }; me.games++; }
    /* A result with take-backs in it counts for less, and only as far as it was the person's own. */
    m = afterResult(me.before, d.level, 80 + 40 * Math.min(5, Tries.count(d)), (d.result * d.side + 1) / 2 * Tries.kept(d));
    losses = Tries.losses(d);
    full = Review.complete(d);
    if (losses.length >= 10) { m = afterPlay(m, played(losses), full ? 440 : 600); }
    me.r = m.r;
    me.sd = Math.max(60, m.sd);
    Store.set('elo', me);
  }

  function text() {
    return me.sd > 130 ? 'about ' + Math.round(me.r / 50) * 50 : String(Math.round(me.r));
  }

  function line(d) {
    if (d.free) { return 'It doesn\u2019t count towards your Elo.'; }
    if (short(d)) { return 'It was too short to count.'; }
    return 'Your Elo: ' + text() + '.';
  }

  return {
    record: record, line: line, text: text, played: played, afterResult: afterResult,
    known: function () { return me.games > 0; }, value: function () { return me.r; }
  };
})();
