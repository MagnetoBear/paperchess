/* Moving pieces by tapping: first the piece, then where it goes. Used by games and puzzles. */
var Hand = (function () {
  'use strict';
  var v = null, held = -1;

  /* view: { pos, legal, black, turned, marks, arrow, move, promote } - with no legal moves the board can only be looked at.
     move gets the chosen move, such as 'e2e4'. promote gets the possible promotions to offer. */
  function show(view) { v = view; held = -1; draw(); }

  function draw() {
    var marks = {}, s;
    for (s in v.marks) { marks[s] = v.marks[s]; }
    function add(s, mark) { marks[s] = (marks[s] === 'last' ? 'last ' : '') + mark; }
    /* While a piece is held, dots show where it can go, and rings what it can take. */
    if (held >= 0) {
      if (Store.settings.dots) { v.legal.forEach(function (m) { if (m.f === held) { add(m.t, v.pos.b[m.t] ? 'take' : 'to'); } }); }
      add(held, 'sel');
    }
    Board.draw({ b: v.pos.b, black: v.black, turned: v.turned, letters: Store.settings.letters, arrow: v.arrow, marks: marks });
  }

  Board.onTap(function (i) {
    var s, found;
    if (!v || !v.legal.length) { return; }
    s = v.black ? i ^ 7 : i ^ 56;
    if (held >= 0) {
      found = v.legal.filter(function (m) { return m.f === held && m.t === s; });
      if (found.length === 1) { held = -1; v.move(Rules.uci(found[0])); return; }
      if (found.length) { v.promote(found); return; }
    }
    held = v.pos.b[s] * v.pos.turn > 0 && s !== held ? s : -1;
    draw();
  });

  return { show: show };
})();
