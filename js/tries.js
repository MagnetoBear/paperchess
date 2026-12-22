/* Moves taken back against the coach. They stay part of what the game says about the person's Elo: what was
   played first, what came after, and how much the take-back rescued. */
var Tries = (function () {
  'use strict';
  /* data.tries: { from: how many moves were left, moves: the whole line that was given up, notes, by }
     by: 'self' taken back before the answer, 'seen' after it, 'warned' by the coach, 'told' why as well. */

  /* How much of the improvement counts. Seeing a mistake without help is a skill, being told is not. */
  var CREDIT = { self: 0.5, seen: 0.25, warned: 0.25, told: 0.1 };

  /* Called just before the moves are taken back. */
  function remember(d, count, by) {
    var from = Math.max(0, d.moves.length - count);
    d.tries = d.tries || [];
    d.tries.push({ from: from, start: d.start, moves: d.moves.slice(), notes: (d.notes || []).map(function (a, n) { return n < from ? null : a; }), by: by });
  }

  /* A position in a line that was given up and has not been looked at yet, as { g, n }, or null. */
  function unknown(d) {
    var i, n, t;
    for (i = 0; i < (d.tries || []).length; i++) {
      t = d.tries[i];
      for (n = t.moves.length; n >= t.from; n--) { if (!t.notes[n]) { return { g: Game.open(t), n: n }; } }
    }
    return null;
  }

  function own(d, n) { return ((n & 1) === 1) === (d.side > 0); }

  /* Another go at the same decision. A better one earns some credit, less each time. A worse one counts as much
     as all before it. */
  function again(turn, loss) {
    turn.again++;
    turn.loss = loss < turn.loss ? turn.loss - (turn.loss - loss) * (CREDIT[turn.by] || 0) / turn.again : (turn.loss + loss) / 2;
  }

  /* What each of the person's decisions gave away. One that was made again counts mostly as it was made first. */
  function losses(d) {
    var turns = {}, order = [];
    function look(line, from, by) {
      var n, key, l;
      for (n = Math.max(9, from + 1); n <= line.moves.length; n++) {
        l = own(d, n) ? Review.loss(line, n) : null;
        if (l === null) { continue; }
        key = line.moves.slice(0, n - 1).join(' ');
        if (!turns[key]) { turns[key] = { loss: l, again: 0 }; order.push(key); } else { again(turns[key], l); }
        turns[key].by = by;
      }
    }
    (d.tries || []).forEach(function (t) { look(t, t.from, t.by); });
    look(d, 0, '');
    return order.map(function (key) { return turns[key].loss; });
  }

  /* The person's chance of winning in practice. A lost position is won more often at a lower level:
     fitted to 15,000 positions from games between the bots. */
  function chance(d, score) {
    var steep = 0.00075 + 0.001 * Math.max(0, Math.min(1, (d.level - 750) / 1150));
    return 1 / (1 + Math.exp(-steep * d.side * Math.max(-3000, Math.min(3000, score))));
  }

  /* The part of the result that is the person's own: how likely it was in the positions they gave up,
     compared with the ones they got instead. 1 if nothing was rescued. */
  function kept(d) {
    var tries = d.tries || [], part = 1;
    tries.forEach(function (t, i) {
      var j = i + 1, next, before = t.notes[t.moves.length], after;
      while (j < tries.length && tries[j].from > t.from) { j++; }
      next = tries[j] || d;
      after = next.notes && next.notes[Math.min(t.from + 1, next.moves.length)];
      part *= before && after ? chance(d, before[0]) / chance(d, after[0]) : 0.7;
    });
    return Math.min(1, part);
  }

  return { remember: remember, unknown: unknown, losses: losses, kept: kept, count: function (d) { return (d.tries || []).length; } };
})();
